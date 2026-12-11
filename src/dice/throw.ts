import { Body } from "cannon-es";
import { Quaternion, Vector3 } from "three";
import { DIE_SIZE, relabelTurn, valueUpFor } from "./die";
import { createDiceWorld, type Tray } from "./physics";

// A roll is never forced: a throw is simulated off-screen from where the dice are held. Each die then gets a
// turn onto itself (the cube looks the same after it) that makes it end on the chosen face. The turn is
// blended in during the first frames of flight, while the die spins fast and before it touches anything,
// so it can't be seen; from there on the frames are the physics frames with the full turn applied.

export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };
// `firstContact`: per die, the first frame it touches the table, a wall or the other die.
export type Throw = { frames: Pose[][]; faces: number[]; firstContact: number[] };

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
// Spin given by the flick, in radians per second. Above about 45 rad/s (45° a frame) a cube looks like it
// spins backwards.
const FLICK_SPIN_MIN = 25;
const FLICK_SPIN_MAX = 37;
// The result turn is blended in over this many frames of flight, fewer if the die touches something sooner.
const BLEND_FRAMES = 12;
// Throws where a die touches something sooner than this are skipped: the turn would show.
const MIN_BLEND_FRAMES = 6;
// A wall touch only counts as a bounce when the die hits it at speed, not when it slides into it.
const HIT_SPEED = 2;
// At least one die should hit a wall, and stay in the air long enough for the blend. After this many
// attempts, any throw that ends flat is taken, so a roll can never stall.
const RELAX_AFTER = 30;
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

const simulate = (tray: Tray, start: Pose[], toss: number, strict: boolean): Throw | null => {
  const { world, dice, walls } = createDiceWorld(tray, start.length);
  // Both dice are tossed in the same direction; only their speed and height vary.
  const heading = Math.random() * Math.PI * 2;
  const hits = dice.map(() => 0);
  const firstContact = dice.map(() => -1);
  let frame = 0;

  dice.forEach((body, index) => {
    const pose = start[index];
    const speed = random(SPEED_MIN, SPEED_MAX) * toss;

    body.position.set(pose.x, pose.y, pose.z);
    body.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
    body.velocity.set(Math.cos(heading) * speed, random(LIFT_MIN, LIFT_MAX), Math.sin(heading) * speed);
    const spin = new Vector3().randomDirection().multiplyScalar(random(FLICK_SPIN_MIN, FLICK_SPIN_MAX));

    body.angularVelocity.set(spin.x, spin.y, spin.z);
    body.addEventListener(Body.COLLIDE_EVENT_NAME, (event: { body: Body }) => {
      if (firstContact[index] < 0) {
        firstContact[index] = frame;
      }

      if (walls.has(event.body) && Math.hypot(body.velocity.x, body.velocity.z) > HIT_SPEED) {
        hits[index] += 1;
      }
    });
  });

  const frames: Pose[][] = [];

  for (; frame < MAX_FRAMES; frame++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      world.step(STEP);
    }

    frames.push(dice.map(poseOf));

    if (dice.every((body) => body.sleepState === Body.SLEEPING)) {
      const last = frames[frames.length - 1];

      const bounced = hits.some((n) => n > 0);
      const airborne = firstContact.every((f) => f >= MIN_BLEND_FRAMES);

      if (!last.every(restsFlat) || (strict && (!bounced || !airborne))) {
        return null;
      }

      return { frames, faces: last.map((pose) => valueUpFor(quaternionOf(pose))), firstContact };
    }
  }

  return null;
};

// Call `step` every frame; it simulates throws for up to `budgetMs` and returns the first clean one.
// Any face can be the result: relabelThrow turns it into the chosen one.
// `toss` scales the throw speed: 1 is the default strength.
export const searchThrow = (tray: Tray, start: Pose[], toss = 1) => {
  let found: Throw | null = null;
  let attempts = 0;

  return {
    step: (budgetMs: number) => {
      const end = performance.now() + budgetMs;

      while (!found && performance.now() < end) {
        found = simulate(tray, start, toss, attempts < RELAX_AFTER);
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

const turnAngle = (q: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

// Makes a found throw land on `values`, in either order: [2, 6] is the same result as [6, 2]. The order
// needing the smaller turns is used. The start pose is untouched, so the throw begins exactly where the
// dice are held; each die's turn grows from none to full before its first contact.
export const relabelThrow = (found: Throw, values: number[]) => {
  const orders = [values, [values[1], values[0]]];
  const turnsFor = (order: number[]) => found.faces.map((face, index) => relabelTurn(face, order[index]));
  const options = orders.map((order) => ({ order, turns: turnsFor(order) }));
  const cost = (turns: Quaternion[]) => turns.reduce((sum, turn) => sum + turnAngle(turn), 0);
  const { order, turns } = cost(options[0].turns) <= cost(options[1].turns) ? options[0] : options[1];
  const identity = new Quaternion();

  const frames = found.frames.map((frame, k) =>
    frame.map((pose, index) => {
      const blendFrames = Math.max(1, Math.min(BLEND_FRAMES, found.firstContact[index]));
      const t = Math.min((k + 1) / blendFrames, 1);

      // Linear, so the extra turn per frame stays as low as it can (at most 180° over 6 frames, 30° a frame).
      // The fast flick spin hides where it starts and stops.
      return turned(pose, identity.clone().slerp(turns[index], t));
    }),
  );

  return { frames, faces: [...order], firstContact: found.firstContact };
};
