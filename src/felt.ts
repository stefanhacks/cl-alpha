// The table cloth: a dark green poker felt drawn once on a canvas at startup, no image files.
// One square tile holds a fine twill weave and a tone-on-tone jacquard pattern (diagonal bands forming a
// diamond lattice, a card suit in each diamond); the texture repeats it across the table.
// scene.ts builds the table material from it and uses `FELT_BACKGROUND` behind the table.
// Public API: `createFeltMaterial`, `FELT_BACKGROUND`.
import { CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from "three";

// Canvas side in pixels. One tile holds 2 × 2 lattice repeats.
const TILE_PX = 1024;
// World units (die widths) covered by one tile, so a diamond is half this wide.
const TILE_WORLD = 5;
// Base cloth colour, and the slightly lighter yarn of the pattern woven into it.
const BASE_COLOR = "#225a37";
const PATTERN_COLOR = "#28653f";
// Seen far away the cloth averages to about this colour; the scene background uses it so no edge shows.
export const FELT_BACKGROUND = "#1b4a2d";
// Diagonal lattice bands: a wide soft band with a thin line on each side, in pixels.
const BAND_WIDTH = 22;
const BAND_LINE_WIDTH = 3;
const BAND_LINE_GAP = 9;
// Suit height as a share of the diamond width.
const SUIT_SIZE = 0.22;
// Twill: diagonal ribs this many pixels apart, and how much they darken or lighten the yarn (0 to 1).
const TWILL_PERIOD = 4;
const TWILL_DEPTH = 0.07;
// Thread to thread brightness variation, and per pixel fuzz (0 to 1).
const THREAD_VARIATION = 0.05;
const FUZZ = 0.04;
const ROUGHNESS = 0.95;
// Strength of the weave bump. Kept small: the cloth should read as matte, not ridged.
const BUMP_SCALE = 0.4;

type Suit = (ctx: CanvasRenderingContext2D, size: number) => void;

// Each suit is drawn filled, centred on the origin, `size` tall.
const heart: Suit = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.bezierCurveTo(-s * 0.15, s * 0.3, -s * 0.55, s * 0.05, -s * 0.5, -s * 0.2);
  ctx.bezierCurveTo(-s * 0.45, -s * 0.55, -s * 0.05, -s * 0.55, 0, -s * 0.25);
  ctx.bezierCurveTo(s * 0.05, -s * 0.55, s * 0.45, -s * 0.55, s * 0.5, -s * 0.2);
  ctx.bezierCurveTo(s * 0.55, s * 0.05, s * 0.15, s * 0.3, 0, s * 0.5);
  ctx.fill();
};

const stem = (ctx: CanvasRenderingContext2D, s: number) => {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.1);
  ctx.quadraticCurveTo(-s * 0.02, s * 0.4, -s * 0.2, s * 0.5);
  ctx.lineTo(s * 0.2, s * 0.5);
  ctx.quadraticCurveTo(s * 0.02, s * 0.4, 0, s * 0.1);
  ctx.fill();
};

const spade: Suit = (ctx, s) => {
  ctx.save();
  ctx.translate(0, -s * 0.08);
  ctx.scale(1, -0.85);
  heart(ctx, s);
  ctx.restore();
  stem(ctx, s);
};

const diamond: Suit = (ctx, s) => {
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.5);
  ctx.quadraticCurveTo(s * 0.15, -s * 0.15, s * 0.38, 0);
  ctx.quadraticCurveTo(s * 0.15, s * 0.15, 0, s * 0.5);
  ctx.quadraticCurveTo(-s * 0.15, s * 0.15, -s * 0.38, 0);
  ctx.quadraticCurveTo(-s * 0.15, -s * 0.15, 0, -s * 0.5);
  ctx.fill();
};

const club: Suit = (ctx, s) => {
  const r = s * 0.2;

  for (const [x, y] of [[0, -s * 0.27], [-s * 0.23, s * 0.07], [s * 0.23, s * 0.07]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillRect(-s * 0.06, -s * 0.15, s * 0.12, s * 0.3);
  stem(ctx, s);
};

// Two by two cells repeat across the tile, so neighbouring diamonds always show different suits.
const SUITS: Suit[] = [spade, heart, club, diamond];

// Draws the flat pattern: base colour, lattice bands and suits. Everything outside the tile is clipped,
// and shapes are drawn at every position that overlaps it, so the tile wraps without seams.
const drawPattern = (ctx: CanvasRenderingContext2D) => {
  const pitch = TILE_PX / 2;

  ctx.fillStyle = BASE_COLOR;
  ctx.fillRect(0, 0, TILE_PX, TILE_PX);
  ctx.fillStyle = PATTERN_COLOR;
  ctx.strokeStyle = PATTERN_COLOR;

  // Bands run along both diagonals, between the diamond centres (which sit where x ± y is a multiple of pitch).
  const band = (offset: number, width: number, sign: number) => {
    for (let k = -2; k <= 4; k++) {
      const c = k * pitch + pitch / 2 + offset;

      ctx.lineWidth = width;
      ctx.beginPath();

      if (sign > 0) {
        // x + y = c
        ctx.moveTo(c + TILE_PX, -TILE_PX);
        ctx.lineTo(c - 2 * TILE_PX, 2 * TILE_PX);
      } else {
        // x - y = c - TILE_PX, so the bands land on the same diagonals mod pitch.
        ctx.moveTo(c - TILE_PX - TILE_PX, -TILE_PX);
        ctx.lineTo(c - TILE_PX + 2 * TILE_PX, 2 * TILE_PX);
      }

      ctx.stroke();
    }
  };

  // Offsets are measured along x, so convert the perpendicular gap.
  const gap = (BAND_WIDTH / 2 + BAND_LINE_GAP) * Math.SQRT2;

  for (const sign of [1, -1]) {
    ctx.globalAlpha = 0.6;
    band(0, BAND_WIDTH, sign);
    ctx.globalAlpha = 1;
    band(gap, BAND_LINE_WIDTH, sign);
    band(-gap, BAND_LINE_WIDTH, sign);
  }

  // Diamond centres at x = (a + b) · pitch / 2, y = (a - b) · pitch / 2.
  for (let a = -2; a <= 6; a++) {
    for (let b = -4; b <= 4; b++) {
      const x = ((a + b) * pitch) / 2;
      const y = ((a - b) * pitch) / 2;

      if (x < -pitch || x > TILE_PX + pitch || y < -pitch || y > TILE_PX + pitch) {
        continue;
      }

      ctx.save();
      ctx.translate(x, y);
      SUITS[(((a % 2) + 2) % 2) + 2 * (((b % 2) + 2) % 2)](ctx, pitch * SUIT_SIZE);
      ctx.restore();
    }
  }
};

// Small, tile periodic integer hash to 0..1.
const hash = (n: number) => {
  const h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) ^ Math.imul(n, 0x297a2d39);

  return ((h ^ (h >>> 12)) >>> 0) / 0xffffffff;
};

// Shades the pattern with the weave: twill ribs, uneven threads and fuzz, so the pattern looks woven in.
const weave = (ctx: CanvasRenderingContext2D) => {
  const image = ctx.getImageData(0, 0, TILE_PX, TILE_PX);
  const data = image.data;

  for (let y = 0; y < TILE_PX; y++) {
    const row = hash(y >> 1) - 0.5;

    for (let x = 0; x < TILE_PX; x++) {
      const column = hash((x >> 1) + 0x10000) - 0.5;
      const rib = Math.sin(((x + y) * 2 * Math.PI) / TWILL_PERIOD);
      const fuzz = hash(y * TILE_PX + x + 0x20000) - 0.5;
      const shade = 1 + rib * TWILL_DEPTH + (row + column) * THREAD_VARIATION + fuzz * FUZZ * 2;
      const i = (y * TILE_PX + x) * 4;

      data[i] *= shade;
      data[i + 1] *= shade;
      data[i + 2] *= shade;
    }
  }

  ctx.putImageData(image, 0, 0);
};

// `maxAnisotropy` comes from the renderer (`renderer.capabilities.getMaxAnisotropy()`); it keeps the
// weave crisp where the table recedes at a grazing angle. `tableSize` is the table plane's side in world units.
export const createFeltMaterial = (maxAnisotropy: number, tableSize: number): MeshStandardMaterial => {
  const canvas = document.createElement("canvas");

  canvas.width = TILE_PX;
  canvas.height = TILE_PX;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  if (!ctx) {
    return new MeshStandardMaterial({ color: new Color(BASE_COLOR), roughness: ROUGHNESS, metalness: 0 });
  }

  drawPattern(ctx);
  weave(ctx);

  const texture = new CanvasTexture(canvas);
  const repeat = tableSize / TILE_WORLD;

  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.generateMipmaps = true;

  return new MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    bumpScale: BUMP_SCALE,
    roughness: ROUGHNESS,
    metalness: 0,
  });
};
