// The die itself: its mesh, which value sits on which face, and orientation maths for face-up values.
// Used by the app to build and pose die meshes, and by `throw.ts` to read and change throw results.
// The mesh is `assets/die.glb` (credits in `assets/CREDITS.md`): a unit cube centred on its origin, pips modelled.
// Public API: `DIE_SIZE`, `FLAT_REACH`, `loadDieMesh`, `restQuaternion`, `squaredQuaternion`, `valueUpFor`,
// `upInDieFrame`, `relabelTurn`.
import { Mesh, Quaternion, Vector3, type BufferGeometry, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import dieModelUrl from "../assets/die.glb?url";

// Edge length of a die in world units. Every other size in `src/dice/` is scaled to it.
export const DIE_SIZE = 1;
// How far a die lying flat reaches sideways from its centre at most (turned 45°): half its face diagonal.
export const FLAT_REACH = DIE_SIZE * Math.SQRT1_2;

// World up; the table is the y = 0 plane.
const UP = new Vector3(0, 1, 0);
const QUARTER_TURN = Math.PI / 2;

// A face of the cube: its pip value and outward normal in the die's local frame.
type Face = { value: number; normal: Vector3 };

// Where the model's pips are, in its local frame. Opposite faces always sum to 7.
const FACES: Face[] = [
  { value: 5, normal: new Vector3(1, 0, 0) },
  { value: 2, normal: new Vector3(-1, 0, 0) },
  { value: 1, normal: new Vector3(0, 1, 0) },
  { value: 6, normal: new Vector3(0, -1, 0) },
  { value: 3, normal: new Vector3(0, 0, 1) },
  { value: 4, normal: new Vector3(0, 0, -1) },
];

// The face showing `value` (1 to 6); throws on anything else.
const faceFor = (value: number) => {
  const face = FACES.find((f) => f.value === value);

  if (!face) {
    throw new Error(`No die face for value ${value}`);
  }

  return face;
};

// Loads the die model as one mesh, `DIE_SIZE` wide and centred on its origin. Its parts (body, pips) are merged
// into one geometry with a material group each. `clone()` the result for each die: clones share geometry and
// materials. Rejects if the file can't be loaded.
export const loadDieMesh = async() => {
  const gltf = await new GLTFLoader().loadAsync(dieModelUrl);
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];

  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (node instanceof Mesh) {
      // glTF gives one material per mesh part.
      const part = node as Mesh<BufferGeometry, Material>;

      geometries.push(part.geometry.clone().applyMatrix4(part.matrixWorld));
      materials.push(part.material);
    }
  });

  const geometry = mergeGeometries(geometries, true);

  if (!geometry) {
    throw new Error("Die model parts could not be merged");
  }

  geometry.scale(DIE_SIZE, DIE_SIZE, DIE_SIZE);

  return new Mesh(geometry, materials);
};

// Orientation where `value`'s face (1 to 6) points straight up, then turned about the vertical axis by `yaw`
// radians. Returns a new `Quaternion`.
export const restQuaternion = (value: number, yaw: number) => {
  const align = new Quaternion().setFromUnitVectors(faceFor(value).normal, UP);

  return new Quaternion().setFromAxisAngle(UP, yaw).multiply(align);
};

// All 24 ways to turn a cube onto itself: any face up, in any of four quarter turns.
const CUBE_TURNS = FACES.flatMap((face) => [0, 1, 2, 3].map((k) => restQuaternion(face.value, k * QUARTER_TURN)));

// The smallest of the cube's 24 self-rotations that brings `wanted`'s face to where `landed`'s face is
// (both 1 to 6). The cube's shape is unchanged by it, so a die turned this way (applied in its local frame,
// `orientation * turn`) moves exactly the same and ends with `wanted` on top instead of `landed`.
// Returns one of the shared `CUBE_TURNS` instances: clone it before mutating.
export const relabelTurn = (landed: number, wanted: number) => {
  const target = faceFor(landed).normal;
  const source = faceFor(wanted).normal;
  // Four turns do it (one per quarter turn about that face's axis).
  const options = CUBE_TURNS.filter((turn) => source.clone().applyQuaternion(turn).dot(target) > 0.99);

  // The larger |w|, the smaller the rotation angle.
  return options.reduce((best, turn) => (Math.abs(turn.w) > Math.abs(best.w) ? turn : best));
};

// World up (+Y) expressed in the local frame of a die with orientation `q`. Returns a new `Vector3`.
export const upInDieFrame = (q: Quaternion) => UP.clone().applyQuaternion(q.clone().invert());

// Which value (1 to 6) faces up for a die in orientation `q`: the face whose normal is closest to up.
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

// Same face up as `q`, turned about the vertical to the nearest quarter turn so the die's sides line up
// with the world axes. The camera only tilts up and down, so that also lines them up with the screen.
// Returns a new `Quaternion`.
export const squaredQuaternion = (q: Quaternion) => {
  const value = valueUpFor(q);
  const turn = q.clone().multiply(restQuaternion(value, 0).invert());
  const yaw = 2 * Math.atan2(turn.y, turn.w);

  return restQuaternion(value, Math.round(yaw / QUARTER_TURN) * QUARTER_TURN);
};
