import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";

export const DIE_SIZE = 1;

const TEXTURE_PX = 256;
const PIP_RADIUS = 0.09;
const UP = new Vector3(0, 1, 0);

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

const faceFor = (value: number) => {
  const face = FACES.find((f) => f.value === value);

  if (!face) {
    throw new Error(`No die face for value ${value}`);
  }

  return face;
};

const faceTexture = (value: number) => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  canvas.width = TEXTURE_PX;
  canvas.height = TEXTURE_PX;

  if (!ctx) {
    throw new Error("2D canvas is not available");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, TEXTURE_PX, TEXTURE_PX);
  ctx.fillStyle = "#111111";

  for (const [x, y] of PIPS[value]) {
    ctx.beginPath();
    ctx.arc(x * TEXTURE_PX, y * TEXTURE_PX, PIP_RADIUS * TEXTURE_PX, 0, Math.PI * 2);
    ctx.fill();
  }

  return new CanvasTexture(canvas);
};

export const createDieMesh = () => {
  const materials = FACES.map((f) => new MeshStandardMaterial({ map: faceTexture(f.value), roughness: 0.35 }));

  return new Mesh(new BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE), materials);
};

// Orientation where the given value's face points straight up, turned around the vertical axis by `yaw`.
export const restQuaternion = (value: number, yaw: number) => {
  const align = new Quaternion().setFromUnitVectors(faceFor(value).normal, UP);

  return new Quaternion().setFromAxisAngle(UP, yaw).multiply(align);
};

// All 24 ways to turn a cube onto itself: any face up, in any of four quarter turns.
const CUBE_TURNS = FACES.flatMap((face) => [0, 1, 2, 3].map((k) => restQuaternion(face.value, (k * Math.PI) / 2)));

// A turn of the die onto itself that brings `wanted`'s face to where `landed`'s face is: of the four that
// do, the smallest. The cube's shape doesn't change under it, so a die turned this way moves exactly the
// same, and ends with `wanted` on top instead of `landed`.
export const relabelTurn = (landed: number, wanted: number) => {
  const target = faceFor(landed).normal;
  const source = faceFor(wanted).normal;
  const options = CUBE_TURNS.filter((turn) => source.clone().applyQuaternion(turn).dot(target) > 0.99);

  // The larger |w|, the smaller the rotation.
  return options.reduce((best, turn) => (Math.abs(turn.w) > Math.abs(best.w) ? turn : best));
};

// Same face up, turned to the nearest quarter turn so its sides line up with the screen.
// The camera only tilts up and down, so lining up with the world axes is lining up with the screen.
export const squaredQuaternion = (q: Quaternion) => {
  const value = valueUpFor(q);
  const turn = q.clone().multiply(restQuaternion(value, 0).invert());
  const yaw = 2 * Math.atan2(turn.y, turn.w);
  const quarter = Math.PI / 2;

  return restQuaternion(value, Math.round(yaw / quarter) * quarter);
};

// Which value is face-up for a die in the given orientation.
export const valueUpFor = (q: Quaternion) => {
  const localUp = UP.clone().applyQuaternion(q.clone().invert());
  let best = FACES[0];

  for (const face of FACES) {
    if (face.normal.dot(localUp) > best.normal.dot(localUp)) {
      best = face;
    }
  }

  return best.value;
};
