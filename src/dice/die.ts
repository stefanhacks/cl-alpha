/**
 * The die itself: its mesh, which value sits on which face, and orientation maths for face-up values.
 *
 * Public API:
 * - `DIE_SIZE`: edge length in world units (1).
 * - `createDieMesh()`: a textured three.js cube for one die.
 * - `restQuaternion(value, yaw)`: orientation with `value` face up.
 * - `squaredQuaternion(q)`: same face up, snapped to the nearest quarter turn about the vertical.
 * - `valueUpFor(q)`: which value is face up for an orientation.
 * - `upInDieFrame(q)`: world up expressed in the die's own frame.
 * - `relabelTurn(landed, wanted)`: smallest self-rotation of the cube that swaps which value ends on top.
 *
 * Used by the app to build and pose die meshes, and by `throw.ts` to read and change throw results.
 * The cube's local axes match three.js `BoxGeometry` (face order +X, -X, +Y, -Y, +Z, -Z).
 */
import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";

/** Edge length of a die in world units. Every other size in `src/dice/` is scaled to it. */
export const DIE_SIZE = 1;

// --- Look --------------------------------------------------------------------------------------------------------
// Side of each face's square canvas texture, in pixels.
const TEXTURE_PX = 256;
// Pip radius as a fraction of the face width.
const PIP_RADIUS = 0.09;
const FACE_COLOR = "#ffffff";
const PIP_COLOR = "#111111";
const ROUGHNESS = 0.35;

// World up; the table is the y = 0 plane.
const UP = new Vector3(0, 1, 0);
const QUARTER_TURN = Math.PI / 2;

/** A face of the cube: its pip value and outward normal in the die's local frame. */
type Face = { value: number; normal: Vector3 };

// Same order as BoxGeometry's material groups: +X, -X, +Y, -Y, +Z, -Z. Opposite faces always sum to 7.
const FACES: Face[] = [
  { value: 1, normal: new Vector3(1, 0, 0) },
  { value: 6, normal: new Vector3(-1, 0, 0) },
  { value: 2, normal: new Vector3(0, 1, 0) },
  { value: 5, normal: new Vector3(0, -1, 0) },
  { value: 3, normal: new Vector3(0, 0, 1) },
  { value: 4, normal: new Vector3(0, 0, -1) },
];

// Pip positions as fractions of the face, from the top-left corner.
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.25, 0.25], [0.75, 0.75]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.5], [0.75, 0.5], [0.25, 0.75], [0.75, 0.75]],
};

// The face showing `value` (1 to 6); throws on anything else.
const faceFor = (value: number) => {
  const face = FACES.find((f) => f.value === value);

  if (!face) {
    throw new Error(`No die face for value ${value}`);
  }

  return face;
};

// A white square with black pips for `value`.
const faceTexture = (value: number) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  canvas.width = TEXTURE_PX;
  canvas.height = TEXTURE_PX;

  if (!ctx) {
    throw new Error("2D canvas is not available");
  }

  ctx.fillStyle = FACE_COLOR;
  ctx.fillRect(0, 0, TEXTURE_PX, TEXTURE_PX);
  ctx.fillStyle = PIP_COLOR;

  for (const [x, y] of PIPS[value]) {
    ctx.beginPath();
    ctx.arc(x * TEXTURE_PX, y * TEXTURE_PX, PIP_RADIUS * TEXTURE_PX, 0, Math.PI * 2);
    ctx.fill();
  }

  return new CanvasTexture(canvas);
};

/** A new die mesh, `DIE_SIZE` wide, centred on its origin, one pip texture per face. Needs a DOM (canvas). */
export const createDieMesh = () => {
  const materials = FACES.map((f) => new MeshStandardMaterial({ map: faceTexture(f.value), roughness: ROUGHNESS }));

  return new Mesh(new BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE), materials);
};

/**
 * Orientation where `value`'s face (1 to 6) points straight up, then turned about the vertical axis by `yaw`
 * radians. Returns a new `Quaternion`.
 */
export const restQuaternion = (value: number, yaw: number) => {
  const align = new Quaternion().setFromUnitVectors(faceFor(value).normal, UP);

  return new Quaternion().setFromAxisAngle(UP, yaw).multiply(align);
};

// All 24 ways to turn a cube onto itself: any face up, in any of four quarter turns.
const CUBE_TURNS = FACES.flatMap((face) => [0, 1, 2, 3].map((k) => restQuaternion(face.value, k * QUARTER_TURN)));

/**
 * The smallest of the cube's 24 self-rotations that brings `wanted`'s face to where `landed`'s face is
 * (both 1 to 6). The cube's shape is unchanged by it, so a die turned this way (applied in its local frame,
 * `orientation * turn`) moves exactly the same and ends with `wanted` on top instead of `landed`.
 * Returns one of the shared `CUBE_TURNS` instances: clone it before mutating.
 */
export const relabelTurn = (landed: number, wanted: number) => {
  const target = faceFor(landed).normal;
  const source = faceFor(wanted).normal;
  // Four turns do it (one per quarter turn about that face's axis).
  const options = CUBE_TURNS.filter((turn) => source.clone().applyQuaternion(turn).dot(target) > 0.99);

  // The larger |w|, the smaller the rotation angle.
  return options.reduce((best, turn) => (Math.abs(turn.w) > Math.abs(best.w) ? turn : best));
};

/** World up (+Y) expressed in the local frame of a die with orientation `q`. Returns a new `Vector3`. */
export const upInDieFrame = (q: Quaternion) => UP.clone().applyQuaternion(q.clone().invert());

/** Which value (1 to 6) faces up for a die in orientation `q`: the face whose normal is closest to up. */
export const valueUpFor = (q: Quaternion) => {
  const localUp = upInDieFrame(q);
  let best = FACES[0];

  for (const face of FACES) {
    if (face.normal.dot(localUp) > best.normal.dot(localUp)) {
      best = face;
    }
  }

  return best.value;
};

/**
 * Same face up as `q`, turned about the vertical to the nearest quarter turn so the die's sides line up
 * with the world axes. The camera only tilts up and down, so that also lines them up with the screen.
 * Returns a new `Quaternion`.
 */
export const squaredQuaternion = (q: Quaternion) => {
  const value = valueUpFor(q);
  const turn = q.clone().multiply(restQuaternion(value, 0).invert());
  const yaw = 2 * Math.atan2(turn.y, turn.w);

  return restQuaternion(value, Math.round(yaw / QUARTER_TURN) * QUARTER_TURN);
};
