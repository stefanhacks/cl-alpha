/**
 * Plain-data die poses, shared by the physics search (`throw.ts`) and the playback in the app.
 *
 * Public API:
 * - `Pose`: one die's position and orientation in one frame (re-exported from `throw.ts`).
 * - `poseOf(body)`: snapshot a cannon-es body into a `Pose`.
 * - `quaternionOf(pose)`: the pose's orientation as a new three.js `Quaternion`.
 * - `turnedPose(pose, turn)`: the same pose with an extra rotation applied in the die's own frame.
 *
 * Poses are plain objects (no three.js or cannon-es instances) so throws can be stored and replayed cheaply.
 */
import type { Body } from "cannon-es";
import { Quaternion } from "three";

/**
 * One die in one frame. `x`, `y`, `z`: centre position in world units (a die is 1 wide, the table is y = 0).
 * `qx`, `qy`, `qz`, `qw`: orientation as a unit quaternion.
 */
export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };

/** Snapshot of a physics body's current position and orientation. */
export const poseOf = (body: Body): Pose => ({
  x: body.position.x,
  y: body.position.y,
  z: body.position.z,
  qx: body.quaternion.x,
  qy: body.quaternion.y,
  qz: body.quaternion.z,
  qw: body.quaternion.w,
});

/** The pose's orientation as a new `Quaternion` (safe to mutate). */
export const quaternionOf = (pose: Pose) => new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw);

/**
 * The pose with `turn` applied after its orientation (orientation * turn), i.e. rotated in the die's local
 * frame. Position is unchanged.
 */
export const turnedPose = (pose: Pose, turn: Quaternion): Pose => {
  const q = quaternionOf(pose).multiply(turn);

  return { ...pose, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
};
