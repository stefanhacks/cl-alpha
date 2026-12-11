import "./style.css";
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { DIE_SIZE, createDieMesh, headingOf, restQuaternion } from "./dice/die";
import { TAKE_FRAMES, recordTakes, type Pose, type Take } from "./dice/takes";

const MAX_RESOLUTION = 2;
const TAKE_COUNT = 24;
// Total roll length is split: the first 80% plays a recorded take, the last 20% eases each die onto its chosen face.
const PHYSICS_MS = 1760;
const TAIL_MS = 440;
const FRAME_MS = 1000 / 60;
const REST_X = 0.9;

type Tail = { from: Quaternion[]; fromPos: Vector3[]; to: Quaternion[]; toPos: Vector3[] };
type Roll = { elapsed: number; values: number[]; take: Take; tail: Tail | null };

const randomFace = () => 1 + Math.floor(Math.random() * 6);
const restPosition = (index: number) => new Vector3(index === 0 ? -REST_X : REST_X, DIE_SIZE / 2, 0);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const renderer = new WebGLRenderer({ antialias: true });

renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_RESOLUTION));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new Scene();

scene.background = new Color("#1e1e1e");

// Fixed, slightly angled view from above.
const camera = new PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);

camera.position.set(0, 9, 7);
camera.lookAt(0, 0, 0);

scene.add(new AmbientLight(0xffffff, 0.6));

const sun = new DirectionalLight(0xffffff, 1.2);

sun.position.set(3, 8, 4);
scene.add(sun);

const table = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: 0x2a2a2a }));

table.rotation.x = -Math.PI / 2;
scene.add(table);

const dice = [0, 1].map((index) => {
  const mesh = createDieMesh();

  mesh.position.copy(restPosition(index));
  mesh.quaternion.copy(restQuaternion(1, 0));
  scene.add(mesh);

  return mesh;
});

// Takes are recorded once, up front, so a roll never waits on physics.
const takes = recordTakes(TAKE_COUNT);

// DOM overlay: the result and the roll button. Created here so there's no markup to keep in sync.
const panel = document.createElement("div");
const result = document.createElement("div");
const button = document.createElement("button");

panel.style.cssText = "position:fixed;left:16px;top:16px;color:#eee;font:16px monospace;";
button.textContent = "Roll";
button.style.cssText = "margin-top:12px;padding:8px 16px;font:16px monospace;";
result.textContent = "Press Roll";
panel.append(result, button);
document.body.appendChild(panel);

let roll: Roll | null = null;

const showResult = (values: number[]) => {
  const total = values.reduce((sum, v) => sum + v, 0);

  result.textContent = `Result: ${values[0]} + ${values[1]} = ${total}`;
};

const startRoll = () => {
  if (roll) {
    return;
  }

  // The outcome is chosen before anything moves; the motion only shows it.
  const values = [randomFace(), randomFace()];
  const take = takes[Math.floor(Math.random() * takes.length)];

  roll = { elapsed: 0, values, take, tail: null };
  result.textContent = "Rolling...";
  button.disabled = true;
};

// Places both dice at the pose of a recorded frame, blending between neighbouring frames.
const applyTake = (take: Take, elapsed: number) => {
  const frame = Math.min(elapsed / FRAME_MS, TAKE_FRAMES - 1);
  const i = Math.floor(frame);
  const t = frame - i;
  const j = Math.min(i + 1, TAKE_FRAMES - 1);

  dice.forEach((mesh, index) => {
    const a: Pose = take.frames[i][index];
    const b: Pose = take.frames[j][index];

    mesh.position.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
    mesh.quaternion.slerpQuaternions(
      new Quaternion(a.qx, a.qy, a.qz, a.qw),
      new Quaternion(b.qx, b.qy, b.qz, b.qw),
      t,
    );
  });
};

// Captures where each die is now and where it must end up, keeping its current heading so it doesn't spin back.
const beginTail = (current: Roll) => {
  current.tail = {
    from: dice.map((mesh) => mesh.quaternion.clone()),
    fromPos: dice.map((mesh) => mesh.position.clone()),
    to: dice.map((mesh, index) => restQuaternion(current.values[index], headingOf(mesh.quaternion))),
    toPos: dice.map((_mesh, index) => restPosition(index)),
  };
};

const stepTail = (tail: Tail, t: number) => {
  const eased = 1 - Math.pow(1 - t, 3);

  dice.forEach((mesh, index) => {
    mesh.position.lerpVectors(tail.fromPos[index], tail.toPos[index], eased);
    mesh.quaternion.slerpQuaternions(tail.from[index], tail.to[index], eased);
  });
};

const updateRoll = (dtMs: number) => {
  const current = roll;

  if (!current) {
    return;
  }

  current.elapsed += dtMs;

  if (current.elapsed <= PHYSICS_MS) {
    applyTake(current.take, current.elapsed);
    return;
  }

  if (!current.tail) {
    beginTail(current);
    // The result is shown as the dice start to settle, before they have stopped.
    showResult(current.values);
  }

  const t = Math.min((current.elapsed - PHYSICS_MS) / TAIL_MS, 1);

  if (current.tail) {
    stepTail(current.tail, t);
  }

  if (t >= 1) {
    roll = null;
    button.disabled = false;
  }
};

button.addEventListener("click", startRoll);

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

let lastTime = performance.now();

const frame = (now: number) => {
  const dtMs = Math.min(now - lastTime, 50);

  lastTime = now;
  updateRoll(dtMs);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
