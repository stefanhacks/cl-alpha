import { Body } from "cannon-es";
import { Quaternion, Vector3 } from "three";
import { DIE_SIZE, relabelTurn, valueUpFor } from "./die";
import { createDiceWorld, type Tray } from "./physics";

// A roll is never forced: a throw is simulated off-screen from where the dice are held, then each die's
// starting orientation is swapped for a symmetric one that ends on the chosen face. The motion is the
// same, so the recorded frames are played back with that turn applied.

export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };
// World-space angular velocity, in radians per second.
export type Spin = { x: number; y: number; z: number };
export type Throw = { frames: Pose[][]; faces: number[] };

export const FRAME_MS = 1000 / 60;
const SUBSTEPS = 2;
const STEP = 1 / 60 / SUBSTEPS;
// A throw that hasn't come to rest by then is discarded. Long enough for the strongest toss setting.
const MAX_FRAMES = 360;
// Scaled to the tray: a few die widths across, so the dice reach a wall without rattling around it.
const SPEED_MIN = 11;
const SPEED_MAX = 15;
const LIFT_MIN = 2;
const LIFT_MAX = 5;
// A wall touch only counts as a bounce when the die hits it at speed, not when it slides into it.
const HIT_SPEED = 2;
// At least one die should hit a wall. After this many attempts without one, any clean throw is taken,
// so a roll can never stall.
const RELAX_BOUNCE_AFTER = 30;
const FLAT_TOLERANCE = 0.05;
const UPRIGHT_MIN = 0.98;

const random = (min: number, max: number) => min + Math.random() * (max - min);

const poseOf = (body: Body): Pose => ({
  x: body.position.x,
  y: body.position.y,
  z: body.position.z,
  qx: body.quaternion.x,
  qy: body.quaternion.y,
  qz: body.quaternion.z,
  qw: body.quaternion.w,
});

const quaternionOf = (pose: Pose) => new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw);

// Flat on the table, a face straight up: not on an edge, against a wall, or on the other die.
const restsFlat = (pose: Pose) => {
  const up = new Vector3(0, 1, 0).applyQuaternion(quaternionOf(pose).invert());

  const upness = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z));

  return Math.abs(pose.y - DIE_SIZE / 2) < FLAT_TOLERANCE && upness > UPRIGHT_MIN;
};

const simulate = (tray: Tray, start: Pose[], spins: Spin[], toss: number, needBounce: boolean): Throw | null => {
  const { world, dice, walls } = createDiceWorld(tray, start.length);
  // Both dice are tossed in the same direction; only their speed and height vary.
  const heading = Math.random() * Math.PI * 2;
  const hits = dice.map(() => 0);

  dice.forEach((body, index) => {
    const pose = start[index];
    const speed = random(SPEED_MIN, SPEED_MAX) * toss;

    body.position.set(pose.x, pose.y, pose.z);
    body.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
    body.velocity.set(Math.cos(heading) * speed, random(LIFT_MIN, LIFT_MAX), Math.sin(heading) * speed);
    // The dice leave the hand spinning exactly as the hand spun them, so there's no jump at release.
    body.angularVelocity.set(spins[index].x, spins[index].y, spins[index].z);
    body.addEventListener(Body.COLLIDE_EVENT_NAME, (event: { body: Body }) => {
      if (walls.has(event.body) && Math.hypot(body.velocity.x, body.velocity.z) > HIT_SPEED) {
        hits[index] += 1;
      }
    });
  });

  const frames: Pose[][] = [];

  for (let f = 0; f < MAX_FRAMES; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      world.step(STEP);
    }

    frames.push(dice.map(poseOf));

    if (dice.every((body) => body.sleepState === Body.SLEEPING)) {
      const last = frames[frames.length - 1];

      if (!last.every(restsFlat) || (needBounce && hits.every((n) => n === 0))) {
        return null;
      }

      return { frames, faces: last.map((pose) => valueUpFor(quaternionOf(pose))) };
    }
  }

  return null;
};

// Call `step` every frame; it simulates throws for up to `budgetMs` and returns the first clean one.
// Any face can be the result: relabelThrow turns it into the chosen one.
// `toss` scales the throw speed: 1 is the default strength.
export const searchThrow = (tray: Tray, start: Pose[], spins: Spin[], toss = 1) => {
  let found: Throw | null = null;
  let attempts = 0;

  return {
    step: (budgetMs: number) => {
      const end = performance.now() + budgetMs;

      while (!found && performance.now() < end) {
        found = simulate(tray, start, spins, toss, attempts < RELAX_BOUNCE_AFTER);
        attempts += 1;
      }

      return found;
    },
    attempts: () => attempts,
  };
};

const turned = (pose: Pose, turn: Quaternion): Pose => {
  const q = quaternionOf(pose).multiply(turn);

  return { ...pose, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
};

// Makes a found throw land on `values` (die by die) by starting each die turned onto itself.
// Returns the turned start poses, which the dice must reach in hand before the throw, and the turned frames.
export const relabelThrow = (found: Throw, start: Pose[], values: number[]) => {
  const turns = found.faces.map((face, index) => relabelTurn(face, values[index]));

  return {
    start: start.map((pose, index) => turned(pose, turns[index])),
    take: {
      frames: found.frames.map((frame) => frame.map((pose, index) => turned(pose, turns[index]))),
      faces: [...values],
    },
  };
};
