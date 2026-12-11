/**
 * Plain-data die poses, shared by the physics search (`throw.ts`) and the playback in the app.
 *
 * Public API:
 * - `Pose`: one die's position and orientation in one frame (re-exported from `throw.ts`).
 * - `poseOf(object)`: snapshot a cannon-es body or a three.js mesh into a `Pose`.
 * - `quaternionOf(pose)`: the pose's orientation as a new three.js `Quaternion`.
 * - `turnedPose(pose, turn)`: the same pose with an extra rotation applied in the die's own frame.
 *
 * Poses are plain objects (no three.js or cannon-es instances) so throws can be stored and replayed cheaply.
 */
import { Quaternion } from "three";

/**
 * One die in one frame. `x`, `y`, `z`: centre position in world units (a die is 1 wide, the table is y = 0).
 * `qx`, `qy`, `qz`, `qw`: orientation as a unit quaternion.
 */
export type Pose = { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number };

/** Anything with a position and an orientation: a cannon-es `Body` or a three.js `Mesh`. */
type Posed = {
  position: { x: number; y: number; z: number };
  quaternion: { x: number; y: number; z: number; w: number };
};

/** Snapshot of the object's current position and orientation. */
export const poseOf = (object: Posed): Pose => ({
  x: object.position.x,
  y: object.position.y,
  z: object.position.z,
  qx: object.quaternion.x,
  qy: object.quaternion.y,
  qz: object.quaternion.z,
  qw: object.quaternion.w,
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
