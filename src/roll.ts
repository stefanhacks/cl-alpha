// The two dice meshes and the roll state machine that moves them. A roll goes through these phases:
//   1. search:  a throw that lands well is searched for in small slices of frame time (dice/throw.ts),
//               then relabelled so it lands on the chosen values. Nothing moves until it's found.
//   2. lift:    each die rises a little where it is, keeping its orientation, to its hold spot.
//   3. throw:   the found throw is played back frame by frame. The result is reported just before it ends.
//   4. present: the stopped dice slide flat to the middle of the table, squared to the camera.
// main.ts starts rolls and calls `update` every frame; the panel (ui.ts) only hears back through the callbacks.
// Public API: `randomFace`, `createDice`, `RollerOptions`, `createRoller`.
import { Vector3, type Mesh, type Scene } from "three";
import { DIE_SIZE, restQuaternion, squaredQuaternion } from "./dice/die";
import type { Tray } from "./dice/physics";
import { poseOf, quaternionOf, type Pose } from "./dice/pose";
import { FRAME_MS, relabelThrow, searchThrow, type Throw, type ThrowSearch } from "./dice/throw";

// Before each throw the dice lift a little where they are, keeping their orientation, then are flicked.
// The lift also gives them time in the air, where the result turn is blended in (see throw.ts).
const LIFT_MS = 250;
const LIFT_HEIGHT = 0.6;
// Half the distance between the lifted dice: wide enough that they can't overlap at any orientation.
const HOLD_GAP = 0.9;
// How far a lifted die reaches sideways at most (a die turned 45° flat): keeps it inside a narrow portrait tray.
const HOLD_REACH = 0.71;
// Frame time given to the throw search on each frame until it finds one.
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
  // Time since the roll started, counted only once the throw is found.
  elapsed: number;
  // Poses when the roll started, and the hold poses the dice lift to.
  from: Pose[];
  to: Pose[];
  // Dice only turn; their positions stay where the roll started.
  pinned: boolean;
  search: ThrowSearch;
  // The throw to play, relabelled to land on `values`. Null while still searching.
  take: Throw | null;
  // `elapsed` when the lift ended and the throw began. Null while lifting.
  throwStart: number | null;
  // Whether the result has been reported.
  shown: boolean;
  // Set once the throw has played out. Null until then.
  present: Present | null;
};

export const randomFace = () => 1 + Math.floor(Math.random() * 6);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

// Puts the mesh at the blend of two poses: position lerped, orientation slerped.
const applyPose = (mesh: Mesh, a: Pose, b: Pose, t: number) => {
  mesh.position.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
  mesh.quaternion.slerpQuaternions(quaternionOf(a), quaternionOf(b), t);
};

// -1 if the die at `index` is the left one of the two, 1 if it's the right one.
const sideOf = (poses: Pose[], index: number) => {
  const firstIsLeft = poses[0].x <= poses[1].x;

  return (index === 0) === firstIsLeft ? -1 : 1;
};

// Die indices from left to right.
const slotOrder = (poses: Pose[]) => poses.map((_pose, index) => index).sort((a, b) => poses[a].x - poses[b].x);

// Adds two copies of `model` (see `loadDieMesh`) to the scene, 1 up, in their present spots around `restCenter`,
// and returns their meshes.
export const createDice = (scene: Scene, restCenter: Vector3, model: Mesh) =>
  [-1, 1].map((side) => {
    const mesh = model.clone();

    mesh.position.copy(restCenter).add(new Vector3(side * PRESENT_GAP, DIE_SIZE / 2, 0));
    mesh.quaternion.copy(restQuaternion(1, 0));
    scene.add(mesh);

    return mesh;
  });

export type RollerOptions = {
  dice: Mesh[];
  // Read at the start of each roll, so a resize applies from the next roll.
  tray: () => Tray;
  restCenter: () => Vector3;
  // Optional: called once per roll, just before the dice stop, with the values ordered left to right
  // as they'll be shown.
  onResult?: (values: number[]) => void;
  // Called when the dice have settled and a new roll can start.
  onDone: () => void;
};

export const createRoller = ({ dice, tray, restCenter, onResult, onDone }: RollerOptions) => {
  let roll: Roll | null = null;

  // Where the dice are held just before the throw: lifted over the middle, side by side, as they lay.
  // Each die keeps the side it's on, so they don't cross while lifting.
  const holdPoses = (from: Pose[]) => {
    const center = restCenter();
    const { minX, maxX } = tray();
    const gap = Math.min(HOLD_GAP, (maxX - minX) / 2 - HOLD_REACH);

    return from.map((pose, index) => ({
      ...pose,
      x: center.x + sideOf(from, index) * gap,
      y: DIE_SIZE / 2 + LIFT_HEIGHT,
      z: center.z,
    }));
  };

  // Where the stopped dice are shown: flat in the middle, left and right of each other, squared to the
  // camera with the same face up. Each die takes the spot on its own side, so their paths don't cross.
  const presentPoses = (from: Pose[]) => {
    const center = restCenter();

    return from.map((pose, index): Pose => {
      const q = squaredQuaternion(quaternionOf(pose));

      return {
        x: center.x + sideOf(from, index) * PRESENT_GAP,
        y: DIE_SIZE / 2,
        z: center.z,
        qx: q.x,
        qy: q.y,
        qz: q.z,
        qw: q.w,
      };
    });
  };

  const advanceSearch = (current: Roll) => {
    const found = current.search.step(SEARCH_BUDGET_MS);

    if (found) {
      current.take = relabelThrow(found, current.values);
    }
  };

  // Each die rises to its hold spot, keeping its orientation.
  const stepLift = (current: Roll) => {
    const t = easeOut(Math.min(current.elapsed / LIFT_MS, 1));

    dice.forEach((mesh, index) => applyPose(mesh, current.from[index], current.to[index], t));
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

  // Moves the dice one frame through the current phase (lift, throw or present).
  const updateRoll = (dtMs: number) => {
    const current = roll;

    // Nothing moves until a throw is found, which is almost always right away.
    if (!current?.take) {
      return;
    }

    current.elapsed += dtMs;

    if (current.throwStart === null) {
      stepLift(current);

      if (current.elapsed >= LIFT_MS) {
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
        onDone();
      }

      return;
    }

    const take = current.take;
    const throwMs = current.elapsed - current.throwStart;

    if (!current.shown && throwMs >= take.frames.length * FRAME_MS - RESULT_LEAD_MS) {
      current.shown = true;
      // Ordered as the dice will sit once moved to the middle, so the values match the table.
      const final = take.frames[take.frames.length - 1];
      // Pinned dice never move to the display spots, so they're read in the order they sit.
      const slots = current.pinned ? current.from : presentPoses(final);

      onResult?.(slotOrder(slots).map((index) => take.faces[index]));
    }

    if (stepThrow(take, throwMs)) {
      const from = dice.map(poseOf);

      current.present = { start: current.elapsed, from, to: presentPoses(from) };
    }
  };

  return {
    isRolling: () => roll !== null,
    // Starts a roll that lands on `values` (one per die). The outcome is chosen before anything moves;
    // the throw is turned to land on it. Ignored while a roll is playing.
    start: (values: number[], pinned: boolean) => {
      if (roll) {
        return;
      }

      const from = dice.map(poseOf);
      const to = holdPoses(from);

      roll = {
        values,
        elapsed: 0,
        from,
        to,
        pinned,
        search: searchThrow(tray(), to),
        take: null,
        throwStart: null,
        shown: false,
        present: null,
      };
      // Usually done here, so the lift starts on the next frame.
      advanceSearch(roll);
    },
    // Call once per frame with the time since the last one.
    update: (dtMs: number) => {
      if (roll && !roll.take) {
        advanceSearch(roll);
      }

      const active = roll;

      updateRoll(dtMs);

      // Pinned: the roll plays out as usual, then each die is put back where it started, keeping only its turn.
      if (active?.pinned) {
        dice.forEach((mesh, index) => {
          mesh.position.set(active.from[index].x, active.from[index].y, active.from[index].z);
        });
      }
    },
  };
};
