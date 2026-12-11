// The table cloth: a dark green poker felt drawn once on a canvas at startup, no image files.
// One square tile holds a fine, low contrast weave and a tone-on-tone jacquard pattern (diagonal bands forming a
// diamond lattice, a card suit in each diamond); the texture repeats it across the table.
// It also makes the shade: a soft dark pool on the cloth nearest the camera, so the bottom of the screen
// falls off gently into shadow while the play area keeps its colour.
// scene.ts builds the table material, adds the shade and refits it on resize, and uses `FELT_BACKGROUND`
// behind the table.
// Public API: `createFeltMaterial`, `createFeltShade`, `FeltShade`, `FELT_BACKGROUND`.
import {
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Camera,
} from "three";

// Canvas side in pixels. One tile holds 2 × 2 lattice repeats.
const TILE_PX = 1024;
// World units (die widths) covered by one tile, so a diamond is half this wide.
const TILE_WORLD = 5;
// Base cloth colour, and the slightly lighter yarn of the pattern woven into it.
const BASE_COLOR = "#2a7646";
const PATTERN_COLOR = "#317f4d";
// Seen far away the cloth averages to about this colour; the scene background uses it so no edge shows.
export const FELT_BACKGROUND = "#245d39";
// Diagonal lattice bands: a wide soft band with a thin line on each side, in pixels.
const BAND_WIDTH = 22;
const BAND_LINE_WIDTH = 3;
const BAND_LINE_GAP = 9;
// Suit height as a share of the diamond width.
const SUIT_SIZE = 0.22;
// Weave, kept to short marks: anything that runs along whole rows, columns or diagonals reads as scratches
// on high DPI screens. All strengths are brightness shares (0 to 1).
// Twill: diagonal ribs this many pixels apart. Their depth changes every few pixels, so no rib runs long.
const TWILL_PERIOD = 4;
const TWILL_DEPTH = 0.035;
// Threads are 2 px wide and vary in brightness in segments this many pixels long.
const THREAD_SEGMENT = 4;
const THREAD_VARIATION = 0.03;
// Per pixel fuzz.
const GRAIN = 0.025;
// Strength of the weave bump: just enough to catch the light like cloth, not ridges.
const BUMP_SCALE = 0.1;
const ROUGHNESS = 0.95;
// Shade: a radial darkening centred on the point of the table right below the camera (off the bottom of the
// screen). Sizes are shares of the camera's distance to the table centre, so the shade sits at the same
// place on screen at any aspect ratio. Fully dark up to SHADE_INNER, fading out by SHADE_OUTER.
const SHADE_INNER = 0.12;
const SHADE_OUTER = 0.62;
// How dark the shade gets at its centre: the opacity of black laid over the cloth.
const SHADE_OPACITY = 0.32;
const SHADE_PX = 256;
// Height above the table, enough to never fight it for depth while staying under any die.
const SHADE_HEIGHT = 0.002;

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
    for (let k = -3; k <= 4; k++) {
      const c = k * pitch + pitch / 2 + offset;

      ctx.lineWidth = width;
      ctx.beginPath();

      if (sign > 0) {
        // x + y = c
        ctx.moveTo(c + TILE_PX, -TILE_PX);
        ctx.lineTo(c - 2 * TILE_PX, 2 * TILE_PX);
      } else {
        // x - y = c
        ctx.moveTo(c - TILE_PX, -TILE_PX);
        ctx.lineTo(c + 2 * TILE_PX, 2 * TILE_PX);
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

// Shades the pattern with the weave, so it looks woven in rather than painted on.
const weave = (ctx: CanvasRenderingContext2D) => {
  const image = ctx.getImageData(0, 0, TILE_PX, TILE_PX);
  const data = image.data;
  // Each noise hashes its own range of inputs (offset by multiples of `cells`), so they don't line up.
  const cells = TILE_PX * TILE_PX;

  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const i = y * TILE_PX + x;
      // Warp (vertical) and weft (horizontal) threads, each split into short segments.
      const warp = hash(Math.floor(y / THREAD_SEGMENT) * TILE_PX + (x >> 1)) - 0.5;
      const weft = hash(cells + Math.floor(x / THREAD_SEGMENT) * TILE_PX + (y >> 1)) - 0.5;
      // 2/2 twill: warp and weft take turns on top every 2 px along the diagonal.
      const thread = (x + y) & 2 ? warp : weft;
      const ribDepth = hash(2 * cells + ((y >> 3) * TILE_PX + (x >> 3))) * TWILL_DEPTH;
      const rib = Math.sin(((x + y) * 2 * Math.PI) / TWILL_PERIOD) * ribDepth;
      const fuzz = hash(3 * cells + i) - 0.5;
      const shade = 1 + rib + thread * THREAD_VARIATION * 2 + fuzz * GRAIN * 2;

      data[i * 4] *= shade;
      data[i * 4 + 1] *= shade;
      data[i * 4 + 2] *= shade;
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

export type FeltShade = {
  mesh: Mesh;
  // Re-centres and resizes the shade for the camera's current position. Call after moving the camera.
  fit: (camera: Camera) => void;
};

// Opacity at a share t (0 at the centre, 1 at the rim) of the shade radius: flat, then a smooth fade.
const shadeAt = (t: number) => {
  const inner = SHADE_INNER / SHADE_OUTER;
  const u = Math.min(1, Math.max(0, (t - inner) / (1 - inner)));

  return SHADE_OPACITY * (1 - u * u * (3 - 2 * u));
};

// A black disc whose opacity fades smoothly to nothing at the rim. It's transparent and doesn't write depth,
// so the dice (opaque, drawn first, above it) are never darkened.
export const createFeltShade = (): FeltShade => {
  const canvas = document.createElement("canvas");

  canvas.width = SHADE_PX;
  canvas.height = SHADE_PX;

  const ctx = canvas.getContext("2d");

  if (ctx) {
    const image = ctx.createImageData(SHADE_PX, SHADE_PX);
    const centre = (SHADE_PX - 1) / 2;

    for (let y = 0; y < SHADE_PX; y++) {
      for (let x = 0; x < SHADE_PX; x++) {
        const t = Math.hypot(x - centre, y - centre) / centre;
        // A little noise breaks the 8 bit steps of a slow gradient into grain instead of visible rings.
        const dither = (hash(y * SHADE_PX + x + 0x40000) - 0.5) / 255;

        image.data[(y * SHADE_PX + x) * 4 + 3] = Math.round(Math.max(0, shadeAt(t) + dither) * 255);
      }
    }

    ctx.putImageData(image, 0, 0);
  }

  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new MeshBasicMaterial({
      color: 0x000000,
      map: new CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );

  mesh.rotation.x = -Math.PI / 2;

  return {
    mesh,
    fit: (camera) => {
      mesh.position.set(camera.position.x, SHADE_HEIGHT, camera.position.z);
      mesh.scale.setScalar(camera.position.length() * SHADE_OUTER);
    },
  };
};
