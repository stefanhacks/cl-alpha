import { Application, Graphics } from "pixi.js";

const WALL_SPAN_DEG = 120;
const WALL_SEGMENTS = 4;
const WALL_MAX_REACH_RATIO = 0.5;
const WALL_THICKNESS = 12;
const WALL_GAP = 0.9;
const WALL_COLOR = 0x6fa8dc;
const WALL_MAX_HITS = 3;
const MIN_PULL = 1;

type Point = { x: number; y: number };

export type ShieldSegment = {
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  halfLen: number;
  halfThick: number;
};

export const createWall = (app: Application) => {
  const wall = new Graphics();
  const segmentRad = (WALL_SPAN_DEG / WALL_SEGMENTS) * (Math.PI / 180);
  const offsets = Array.from({ length: WALL_SEGMENTS }, (_, i) => (i - (WALL_SEGMENTS - 1) / 2) * segmentRad);
  let lastAngle = 0;
  let segments: ShieldSegment[] = [];
  let hits = 0;
  let broken = false;

  app.stage.addChild(wall);
  wall.visible = false;

  const draw = (touch: Point, pivot: Point, radius: number) => {
    if (broken) {
      return;
    }

    const pullX = touch.x - pivot.x;
    const pullY = touch.y - pivot.y;
    const pullLength = Math.hypot(pullX, pullY);

    if (pullLength >= MIN_PULL) {
      // Walls follow the cursor's direction from the pivot.
      lastAngle = Math.atan2(pullY, pullX);
    }

    // Grows from the pivot as the pull grows, up to halfway between the pivot and the rim.
    const reach = (Math.min(pullLength, radius) / radius) * radius * WALL_MAX_REACH_RATIO;
    const half = reach * Math.sin(segmentRad / 2) * WALL_GAP;
    const halfThickness = WALL_THICKNESS / 2;

    wall.clear();
    segments = [];

    for (const offset of offsets) {
      const angle = lastAngle + offset;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      const tx = -ny;
      const ty = nx;
      const cx = pivot.x + reach * nx;
      const cy = pivot.y + reach * ny;

      segments.push({ cx, cy, nx, ny, halfLen: half, halfThick: halfThickness });

      wall
        .poly([
          cx + tx * half + nx * halfThickness,
          cy + ty * half + ny * halfThickness,
          cx + tx * half - nx * halfThickness,
          cy + ty * half - ny * halfThickness,
          cx - tx * half - nx * halfThickness,
          cy - ty * half - ny * halfThickness,
          cx - tx * half + nx * halfThickness,
          cy - ty * half + ny * halfThickness,
        ])
        .fill(WALL_COLOR);
    }

    wall.alpha = 1 - hits / WALL_MAX_HITS;
    wall.visible = true;
  };

  const hide = () => {
    wall.visible = false;
    wall.clear();
    segments = [];
  };

  // A projectile was blocked. After enough hits the shield is down until the next arrow is fired.
  const registerHit = () => {
    if (broken) {
      return;
    }

    hits += 1;

    if (hits >= WALL_MAX_HITS) {
      broken = true;
      hide();
    } else {
      wall.alpha = 1 - hits / WALL_MAX_HITS;
    }
  };

  // Called when an arrow is fired: the shield is restored for the next drag.
  const reset = () => {
    hits = 0;
    broken = false;
    wall.alpha = 1;
  };

  const getSegments = () => segments;

  return { draw, hide, getSegments, registerHit, reset };
};
