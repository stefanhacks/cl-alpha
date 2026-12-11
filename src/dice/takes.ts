import { Quaternion, Vector3 } from "three";
import { DIE_SIZE, valueUpFor } from "./die";
import { WALL_INNER, createDieBody, createPhysicsWorld, raiseLeftWall, throwDie } from "./physics";

// A take is a recorded natural throw of two dice. Only the first 80% of a roll is physics; the
// rest is eased onto the chosen faces, so each take is recorded for the physics part only.
export const TAKE_FRAMES = 156; // about 2.6 s at 60 fps
const SETTLE_FRAMES = 6;
// The left wall rises when a die reaches the right side; this frame is the fallback if none does.
const LEFT_WALL_FALLBACK_FRAME = 90;
const SETTLE_DISTANCE = 0.02;
const FLAT_TOLERANCE = 0.05;
const UPRIGHT_MIN = 0.98;
const STEP = 1 / 60;

export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };
export type Take = { frames: Pose[][]; settled: boolean; clean: boolean; faces: number[]; sideBounces: number[] };

// A die counts as bouncing off a side when it's close to a wall and its horizontal speed reverses.
// A tilted die touches the wall with a corner, so the contact zone is wider than half a die.
const SIDE_NEAR = WALL_INNER - DIE_SIZE / 2 - 0.3;
const SIDE_MIN_SPEED = 0.5;
export const MIN_SIDE_BOUNCES = 2;

type BodyState = {
  position: { x: number; y: number; z: number };
  quaternion: { x: number; y: number; z: number; w: number };
};

const poseOf = (body: BodyState): Pose => ({
  x: body.position.x,
  y: body.position.y,
  z: body.position.z,
  qx: body.quaternion.x,
  qy: body.quaternion.y,
  qz: body.quaternion.z,
  qw: body.quaternion.w,
});

const distance = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const recordTake = (): Take => {
  const world = createPhysicsWorld();
  const bodies = [0, 1].map(() => createDieBody(world));
  const frames: Pose[][] = [];
  const sideBounces = [0, 0];

  bodies.forEach((body, index) => throwDie(body, index));
  const prevVx = bodies.map((body) => body.velocity.x);
  const prevVz = bodies.map((body) => body.velocity.z);

  let leftRaised = false;

  for (let f = 0; f < TAKE_FRAMES; f++) {
    if (!leftRaised && (bodies.some((body) => body.position.x > SIDE_NEAR) || f === LEFT_WALL_FALLBACK_FRAME)) {
      raiseLeftWall(world);
      leftRaised = true;
    }

    world.step(STEP);
    frames.push(bodies.map((body) => poseOf(body)));

    bodies.forEach((body, index) => {
      const vx = body.velocity.x;
      const vz = body.velocity.z;
      const nearX = Math.abs(body.position.x) > SIDE_NEAR;
      const nearZ = Math.abs(body.position.z) > SIDE_NEAR;

      if (nearX && prevVx[index] * vx < 0 && Math.abs(prevVx[index]) > SIDE_MIN_SPEED) {
        sideBounces[index] += 1;
      }

      if (nearZ && prevVz[index] * vz < 0 && Math.abs(prevVz[index]) > SIDE_MIN_SPEED) {
        sideBounces[index] += 1;
      }

      prevVx[index] = vx;
      prevVz[index] = vz;
    });
  }

  // "Settled": both dice barely moved over the last few frames.
  const last = frames[TAKE_FRAMES - 1];
  const earlier = frames[TAKE_FRAMES - 1 - SETTLE_FRAMES];
  const settled = last.every((pose, index) => distance(pose, earlier[index]) < SETTLE_DISTANCE);

  // Which face each die ended on; a take is used when these match the chosen result.
  const faces = last.map((pose) => valueUpFor(new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw)));

  // "Clean": both dice lie flat on the table, not on top of each other or on an edge, and don't overlap.
  const flatAndUpright = (pose: Pose) => {
    const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw).invert());

    const upness = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z));

    return Math.abs(pose.y - DIE_SIZE / 2) < FLAT_TOLERANCE && upness > UPRIGHT_MIN;
  };
  const clean = last.every(flatAndUpright) && distance(last[0], last[1]) >= DIE_SIZE;

  return { frames, settled, clean, faces, sideBounces };
};

// Picks a take whose faces match the most of the chosen result, at random among equals.
export const pickTake = (takes: Take[], values: number[]) => {
  const score = (take: Take) => take.faces.filter((face, index) => face === values[index]).length;
  const best = Math.max(...takes.map(score));
  const pool = takes.filter((take) => score(take) === best);

  return pool[Math.floor(Math.random() * pool.length)];
};

// Takes are recorded in small batches so the page stays responsive: a minimum set is ready at
// startup, and the rest are added in the background, a few per frame.
export const createTakeBank = (target: number) => {
  const clean: Take[] = [];
  let attempts = 0;

  const recordBatch = () => {
    const take = recordTake();

    attempts += 1;

    // Only takes where both dice bounced off the sides enough are kept.
    if (take.clean && take.sideBounces.every((n) => n >= MIN_SIDE_BOUNCES)) {
      clean.push(take);
    }
  };

  return {
    clean,
    // Records until at least `minClean` clean takes exist (or the target is reached).
    recordUntil: (minClean: number) => {
      while (clean.length < minClean && attempts < target) {
        recordBatch();
      }
    },
    // Records for up to `budgetMs`, then returns so the frame can finish.
    recordWithin: (budgetMs: number) => {
      const end = performance.now() + budgetMs;

      while (attempts < target && performance.now() < end) {
        recordBatch();
      }
    },
    done: () => attempts >= target,
  };
};
