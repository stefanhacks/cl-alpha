import { Quaternion } from "three";
import { valueUpFor } from "./die";
import { createDieBody, createPhysicsWorld, throwDie } from "./physics";

// A take is a recorded natural throw of two dice. Only the first 80% of a roll is physics; the
// rest is eased onto the chosen faces, so each take is recorded for the physics part only.
export const TAKE_FRAMES = 106; // about 1.76 s at 60 fps
const SETTLE_FRAMES = 6;
const SETTLE_DISTANCE = 0.02;
const STEP = 1 / 60;

export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };
export type Take = { frames: Pose[][]; settled: boolean; faces: number[] };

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

  bodies.forEach((body, index) => throwDie(body, index));

  for (let f = 0; f < TAKE_FRAMES; f++) {
    world.step(STEP);
    frames.push(bodies.map((body) => poseOf(body)));
  }

  // "Settled": both dice barely moved over the last few frames.
  const last = frames[TAKE_FRAMES - 1];
  const earlier = frames[TAKE_FRAMES - 1 - SETTLE_FRAMES];
  const settled = last.every((pose, index) => distance(pose, earlier[index]) < SETTLE_DISTANCE);

  // Which face each die ended on; a take is used when these match the chosen result.
  const faces = last.map((pose) => valueUpFor(new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw)));

  return { frames, settled, faces };
};

// Records a set of takes up front, keeping the settled ones when there are any.
export const recordTakes = (count: number) => {
  const all = Array.from({ length: count }, () => recordTake());
  const settled = all.filter((take) => take.settled);

  return settled.length > 0 ? settled : all;
};

// Picks a take whose faces match the most of the chosen result, at random among equals.
export const pickTake = (takes: Take[], values: number[]) => {
  const score = (take: Take) => take.faces.filter((face, index) => face === values[index]).length;
  const best = Math.max(...takes.map(score));
  const pool = takes.filter((take) => score(take) === best);

  return pool[Math.floor(Math.random() * pool.length)];
};
