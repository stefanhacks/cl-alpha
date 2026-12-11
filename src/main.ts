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
import { TAKE_FRAMES, createTakeBank, pickTake, type Pose, type Take } from "./dice/takes";

const MAX_RESOLUTION = 2;
const TAKE_COUNT = 3000;
const TAKE_MIN_READY = 60;
const TAKE_BUDGET_MS = 6;
// Total roll length is split: the first 80% plays a recorded take, the last 20% eases each die onto its chosen face.
const PHYSICS_MS = (TAKE_FRAMES * 1000) / 60;
const TAIL_MS = 600;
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
const bank = createTakeBank(TAKE_COUNT);

bank.recordUntil(TAKE_MIN_READY);

// DOM overlay: the result and the roll button. Created here so there's no markup to keep in sync.
const panel = document.createElement("div");
const result = document.createElement("div");
const button = document.createElement("button");

panel.style.cssText = "position:fixed;left:16px;top:16px;color:#eee;font:16px monospace;";
button.textContent = "Roll";
button.style.cssText = "margin-top:12px;padding:8px 16px;font:16px monospace;";
result.textContent = "Press Roll";

// Outcome controls: random by default, or pick each die's value.
const controls = document.createElement("div");
const randomToggle = document.createElement("input");
const randomLabel = document.createElement("label");
const selects = [0, 1].map(() => {
  const select = document.createElement("select");

  for (let value = 1; value <= 6; value++) {
    select.add(new Option(String(value), String(value)));
  }

  select.style.cssText = "margin-left:8px;font:16px monospace;";
  return select;
});
const shakeToggle = document.createElement("input");
const shakeLabel = document.createElement("label");

randomToggle.type = "checkbox";
randomToggle.checked = true;
randomLabel.append(randomToggle, " Random");
shakeToggle.type = "checkbox";
shakeLabel.append(shakeToggle, " Shake to roll");
controls.style.cssText = "margin-top:12px;";
controls.append(randomLabel, selects[0], selects[1], document.createElement("br"), shakeLabel);

const syncSelects = () => {
  selects.forEach((select) => {
    select.disabled = randomToggle.checked;
  });
};

syncSelects();
randomToggle.addEventListener("change", syncSelects);
panel.append(result, button, controls);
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
  const values = randomToggle.checked ? [randomFace(), randomFace()] : selects.map((select) => Number(select.value));
  const take = pickTake(bank.clean, values);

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

// Shake to roll uses the device motion sensor. iOS needs a permission prompt, which must come from a tap.
const SHAKE_THRESHOLD = 18;
const SHAKE_COOLDOWN_MS = 1200;
const GRAVITY = 9.81;
let lastShake = 0;

const requestMotionAccess = async() => {
  const motion = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };

  if (!motion.requestPermission) {
    return true;
  }

  return (await motion.requestPermission()) === "granted";
};

shakeToggle.addEventListener("change", () => {
  if (!shakeToggle.checked) {
    return;
  }

  if (typeof DeviceMotionEvent === "undefined") {
    shakeToggle.checked = false;
    shakeLabel.append(" (not supported here)");
    return;
  }

  requestMotionAccess()
    .then((granted) => {
      shakeToggle.checked = granted;
    })
    .catch(() => {
      shakeToggle.checked = false;
    });
});

window.addEventListener("devicemotion", (event) => {
  const accel = event.accelerationIncludingGravity;

  if (!shakeToggle.checked || !accel) {
    return;
  }

  const magnitude = Math.hypot(accel.x ?? 0, accel.y ?? 0, accel.z ?? 0);
  const now = performance.now();

  if (Math.abs(magnitude - GRAVITY) > SHAKE_THRESHOLD && now - lastShake > SHAKE_COOLDOWN_MS) {
    lastShake = now;
    startRoll();
  }
});

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

let lastTime = performance.now();

const frame = (now: number) => {
  const dtMs = Math.min(now - lastTime, 50);

  lastTime = now;
  if (!bank.done()) {
    bank.recordWithin(TAKE_BUDGET_MS);
  }
  updateRoll(dtMs);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
