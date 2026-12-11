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
import type { Body } from "cannon-es";
import { createDieBody, createPhysicsWorld } from "./dice/physics";
import { DIE_SIZE, createDieMesh, headingOf, restQuaternion } from "./dice/die";

const MAX_RESOLUTION = 2;
// Total roll length is split: the first 80% is physics, the last 20% eases each die onto its chosen face.
const PHYSICS_MS = 1760;
const TAIL_MS = 440;
const PHYSICS_STEP = 1 / 60;
const REST_X = 0.9;
const START_X = -3.5;
const START_Y = 2.2;

type Die = { mesh: Mesh; body: Body };
type Tail = { from: Quaternion[]; fromPos: Vector3[]; to: Quaternion[]; toPos: Vector3[] };
type Roll = { elapsed: number; values: number[]; tail: Tail | null };

const random = (min: number, max: number) => min + Math.random() * (max - min);
const randomFace = () => 1 + Math.floor(Math.random() * 6);
const restPosition = (index: number) => new Vector3(index === 0 ? -REST_X : REST_X, DIE_SIZE / 2, 0);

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

const physics = createPhysicsWorld();
const dice: Die[] = [0, 1].map((index) => {
  const mesh = createDieMesh();
  const body = createDieBody(physics);

  const rest = restPosition(index);

  mesh.position.copy(rest);
  mesh.quaternion.copy(restQuaternion(1, 0));
  body.position.set(rest.x, rest.y, rest.z);
  scene.add(mesh);

  return { mesh, body };
});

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

  // The outcome is chosen before anything moves; the motion below only shows it.
  const values = [randomFace(), randomFace()];

  dice.forEach((die, index) => {
    const start = new Vector3(START_X, START_Y, index === 0 ? -0.6 : 0.6);

    die.body.position.set(start.x, start.y, start.z);
    die.body.quaternion.setFromEuler(random(0, Math.PI * 2), random(0, Math.PI * 2), random(0, Math.PI * 2));
    die.body.velocity.set(random(4.5, 6.5), random(0, 1.5), random(-1, 1));
    die.body.angularVelocity.set(random(-18, 18), random(-18, 18), random(-18, 18));
    die.body.wakeUp();
  });

  roll = { elapsed: 0, values, tail: null };
  result.textContent = "Rolling...";
  button.disabled = true;
};

const copyPhysicsToMeshes = () => {
  dice.forEach(({ mesh, body }) => {
    mesh.position.set(body.position.x, body.position.y, body.position.z);
    mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  });
};

// Captures where each die is now and where it must end up, keeping its current heading so it doesn't spin back.
const beginTail = (current: Roll) => {
  const tail: Tail = {
    from: dice.map((die) => die.mesh.quaternion.clone()),
    fromPos: dice.map((die) => die.mesh.position.clone()),
    to: dice.map((die, index) => restQuaternion(current.values[index], headingOf(die.mesh.quaternion))),
    toPos: dice.map((_die, index) => restPosition(index)),
  };

  current.tail = tail;
};

const stepTail = (current: Roll, t: number) => {
  const tail = current.tail;

  if (!tail) {
    return;
  }

  const eased = 1 - Math.pow(1 - t, 3);

  dice.forEach((die, index) => {
    die.mesh.position.lerpVectors(tail.fromPos[index], tail.toPos[index], eased);
    die.mesh.quaternion.slerpQuaternions(tail.from[index], tail.to[index], eased);
  });
};

const updateRoll = (dtMs: number) => {
  const current = roll;

  if (!current) {
    return;
  }

  current.elapsed += dtMs;

  if (current.elapsed <= PHYSICS_MS) {
    physics.step(PHYSICS_STEP, dtMs / 1000, 3);
    copyPhysicsToMeshes();
    return;
  }

  if (!current.tail) {
    beginTail(current);
  }

  const t = Math.min((current.elapsed - PHYSICS_MS) / TAIL_MS, 1);

  stepTail(current, t);

  if (t >= 1) {
    showResult(current.values);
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
