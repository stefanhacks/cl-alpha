import "./style.css";
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Euler,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { DIE_SIZE, createDieMesh, restQuaternion, squaredQuaternion } from "./dice/die";
import type { Tray } from "./dice/physics";
import { FRAME_MS, relabelThrow, searchThrow, type Pose, type Throw } from "./dice/throw";

const MAX_RESOLUTION = 2;
const FOV = 35;
// The camera looks down at the table from this angle above the horizontal.
const CAMERA_ELEVATION = (60 * Math.PI) / 180;
// How many die widths fit across the short side of the screen. Higher means smaller dice.
const VIEW_DICE = 4.5;
// Walls sit this far inside the visible edges, so a die against one is still fully on screen.
const TRAY_MARGIN = 0.2;
// Before each throw the dice are picked up from where they lie and brought to the middle of the table.
const GATHER_MS = 450;
const GATHER_HEIGHT = 1.5;
const GATHER_ARC = 1;
// Half the distance between the dice in hand; wide enough that they can't overlap at any orientation.
const GATHER_GAP = 0.9;
const SEARCH_BUDGET_MS = 8;
// The result appears this long before the dice stop.
const RESULT_LEAD_MS = 300;
// Once stopped, the dice slide flat to the middle of the table to show the result.
const PRESENT_MS = 500;
// Half the distance between the shown dice. Squared, they fit side by side even in a portrait tray.
const PRESENT_GAP = 0.75;

type Present = { start: number; from: Pose[]; to: Pose[] };

type Roll = {
  values: number[];
  elapsed: number;
  from: Pose[];
  to: Pose[];
  search: ReturnType<typeof searchThrow>;
  take: Throw | null;
  throwStart: number | null;
  shown: boolean;
  present: Present | null;
};

const randomFace = () => 1 + Math.floor(Math.random() * 6);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const poseOf = (mesh: Mesh): Pose => ({
  x: mesh.position.x,
  y: mesh.position.y,
  z: mesh.position.z,
  qx: mesh.quaternion.x,
  qy: mesh.quaternion.y,
  qz: mesh.quaternion.z,
  qw: mesh.quaternion.w,
});

const quaternionOf = (pose: Pose) => new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw);

const renderer = new WebGLRenderer({ antialias: true });

renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_RESOLUTION));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new Scene();

scene.background = new Color("#1e1e1e");

const camera = new PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 500);

scene.add(new AmbientLight(0xffffff, 0.6));

const sun = new DirectionalLight(0xffffff, 1.2);

sun.position.set(3, 8, 4);
scene.add(sun);

const table = new Mesh(new PlaneGeometry(400, 400), new MeshStandardMaterial({ color: 0x2a2a2a }));

table.rotation.x = -Math.PI / 2;
scene.add(table);

let tray: Tray = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

// Point on the plane at die-top height seen at a screen corner (normalised device coordinates).
const groundAt = (nx: number, ny: number) => {
  const dir = new Vector3(nx, ny, 0.5).unproject(camera).sub(camera.position);
  const t = (DIE_SIZE - camera.position.y) / dir.y;

  return camera.position.clone().addScaledVector(dir, t);
};

// Places the camera so the dice keep the same size on any screen, then fits the tray to what's visible.
const fitView = () => {
  const aspect = window.innerWidth / window.innerHeight;
  const distance = (VIEW_DICE * DIE_SIZE) / (2 * Math.tan((FOV * Math.PI) / 360) * Math.min(1, aspect));

  camera.aspect = aspect;
  camera.position.set(0, Math.sin(CAMERA_ELEVATION) * distance, Math.cos(CAMERA_ELEVATION) * distance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // The view narrows toward the bottom of the screen (nearer the camera), so the bottom corners set the width.
  const bottomLeft = groundAt(-1, -1);
  const top = groundAt(0, 1);

  tray = {
    minX: bottomLeft.x + TRAY_MARGIN,
    maxX: -bottomLeft.x - TRAY_MARGIN,
    minZ: top.z + TRAY_MARGIN,
    maxZ: bottomLeft.z - TRAY_MARGIN,
  };
};

fitView();

const trayCenter = () => new Vector3((tray.minX + tray.maxX) / 2, 0, (tray.minZ + tray.maxZ) / 2);

const dice = [-1, 1].map((side) => {
  const mesh = createDieMesh();

  mesh.position.copy(trayCenter()).add(new Vector3(side * GATHER_GAP, DIE_SIZE / 2, 0));
  mesh.quaternion.copy(restQuaternion(1, 0));
  scene.add(mesh);

  return mesh;
});

// Dice line up along the tray's longer side, since a portrait tray is too narrow for them across.
const alongX = () => tray.maxX - tray.minX >= tray.maxZ - tray.minZ;

// Side by side over the middle: side -1 is left (or far), +1 is right (or near).
const middleSpot = (side: number) => {
  const center = trayCenter();
  const offset = side * GATHER_GAP;

  return alongX() ? { x: center.x + offset, z: center.z } : { x: center.x, z: center.z + offset };
};

// Where the dice are held just before the throw, in a random orientation.
const gatherPoses = () =>
  [-1, 1].map((side) => {
    const q = new Quaternion().setFromEuler(
      new Euler(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2),
    );

    return { ...middleSpot(side), y: GATHER_HEIGHT, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
  });

// Where the stopped dice are shown: flat in the middle, left and right of each other, squared to the
// camera with the same face up. Each die takes the spot on its own side, so their paths don't cross.
const presentPoses = (from: Pose[]) => {
  const center = trayCenter();
  const firstIsLeft = from[0].x <= from[1].x;

  return from.map((pose, index) => {
    const side = (index === 0) === firstIsLeft ? -1 : 1;
    const q = squaredQuaternion(new Quaternion(pose.qx, pose.qy, pose.qz, pose.qw));

    return { x: center.x + side * PRESENT_GAP, y: DIE_SIZE / 2, z: center.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w };
  });
};

// Die indices from left to right.
const slotOrder = (poses: Pose[]) => poses.map((_pose, index) => index).sort((a, b) => poses[a].x - poses[b].x);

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

  // The outcome is chosen before anything moves; the throw is turned to land on it.
  const values = randomToggle.checked ? [randomFace(), randomFace()] : selects.map((select) => Number(select.value));
  const to = gatherPoses();

  roll = {
    values,
    elapsed: 0,
    from: dice.map(poseOf),
    to,
    search: searchThrow(tray, to),
    take: null,
    throwStart: null,
    shown: false,
    present: null,
  };
  result.textContent = "Rolling...";
  button.disabled = true;
  // Usually done here, so the pickup starts on the next frame.
  advanceSearch(roll);
};

// Once a throw is found, the hold orientation is replaced by the turned one, before the pickup starts.
const advanceSearch = (current: Roll) => {
  const found = current.search.step(SEARCH_BUDGET_MS);

  if (found) {
    const { start, take } = relabelThrow(found, current.to, current.values);

    current.to = start;
    current.take = take;
  }
};

const applyPose = (mesh: Mesh, a: Pose, b: Pose, t: number) => {
  mesh.position.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
  mesh.quaternion.slerpQuaternions(quaternionOf(a), quaternionOf(b), t);
};

// Lifts each die from where it lies, in an arc, to its spot in hand.
const stepGather = (current: Roll) => {
  const t = Math.min(current.elapsed / GATHER_MS, 1);
  const eased = easeInOut(t);

  dice.forEach((mesh, index) => {
    applyPose(mesh, current.from[index], current.to[index], eased);
    mesh.position.y += Math.sin(Math.PI * t) * GATHER_ARC;
  });
};

// Plays the found throw, blending between neighbouring recorded frames. Returns true when it's over.
const stepThrow = (take: Throw, ms: number) => {
  const last = take.frames.length - 1;
  const frame = Math.min(ms / FRAME_MS, last);
  const i = Math.floor(frame);
  const j = Math.min(i + 1, last);

  dice.forEach((mesh, index) => {
    applyPose(mesh, take.frames[i][index], take.frames[j][index], frame - i);
  });

  return frame >= last;
};

const updateRoll = (dtMs: number) => {
  const current = roll;

  // The pickup's end orientation depends on the throw, so nothing moves until one is found.
  if (!current?.take) {
    return;
  }

  current.elapsed += dtMs;

  if (current.throwStart === null) {
    stepGather(current);

    if (current.elapsed >= GATHER_MS) {
      current.throwStart = current.elapsed;
    }

    return;
  }

  if (current.present) {
    const t = Math.min((current.elapsed - current.present.start) / PRESENT_MS, 1);
    const { from, to } = current.present;

    dice.forEach((mesh, index) => applyPose(mesh, from[index], to[index], easeInOut(t)));

    if (t >= 1) {
      roll = null;
      button.disabled = false;
    }

    return;
  }

  const take = current.take;
  const throwMs = current.elapsed - current.throwStart;

  if (!current.shown && throwMs >= take.frames.length * FRAME_MS - RESULT_LEAD_MS) {
    current.shown = true;
    // Ordered as the dice will sit once moved to the middle, so the text matches the table.
    const final = take.frames[take.frames.length - 1];
    const slots = presentPoses(final);

    showResult(slotOrder(slots).map((index) => take.faces[index]));
  }

  if (stepThrow(take, throwMs)) {
    const from = dice.map(poseOf);

    current.present = { start: current.elapsed, from, to: presentPoses(from) };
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

// A resize mid-roll keeps the throw already found; the new tray applies from the next roll.
window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitView();
});

let lastTime = performance.now();

const frame = (now: number) => {
  const dtMs = Math.min(now - lastTime, 50);

  lastTime = now;

  if (roll && !roll.take) {
    advanceSearch(roll);
  }

  updateRoll(dtMs);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
