// Choosing a throw that looks like pure physics but lands on a result picked in advance.
// How a roll works:
// 1. The app picks the result first, then calls `searchThrow` from the dice's held poses.
// 2. `searchThrow` simulates throws off-screen with cannon-es (shared random heading, per-die speed, lift and
//    random spin) and records one `Pose` per die every 1/60 s frame until both dice sleep. The heading is
//    drawn among those that leave room to fly `MIN_BLEND_FRAMES` frames before a wall, so on a narrow
//    portrait tray the dice are thrown along its length. A throw is
//    rejected when a die doesn't end flat, no die hit a wall at speed, or a die touched anything within
//    `MIN_BLEND_FRAMES` frames; those two rules are dropped after `RELAX_AFTER` attempts. Frames at the end
//    where nothing visibly moves (the dice still have to fall asleep) are cut, and a throw still moving
//    after `MAX_PLAY_FRAMES` (a die leaning on a wall slides down slowly) is always rejected.
// 3. `relabelThrow` gives each die the smallest of the cube's 24 self-rotations (`relabelTurn`) that puts
//    the wanted value on the face that landed up, trying both orders of the value pair and keeping the
//    cheaper. The turn is blended in linearly over the first frames of flight, finishing before the die's
//    first contact, while it spins fast, so it can't be seen. The playback then ends on the chosen values.
// Units: world units (a die is 1 wide), radians, seconds for physics, frames at 60 fps, ms for budgets.
// Public API: `FRAME_MS`, `Throw`, `searchThrow`, `ThrowSearch`, `relabelThrow`.
import { Body } from "cannon-es";
import { Quaternion, Vector3 } from "three";
import { DIE_SIZE, relabelTurn, upInDieFrame, valueUpFor } from "./die";
import { createDiceWorld, type Tray } from "./physics";
import { poseOf, quaternionOf, turnedPose, type Pose } from "./pose";

// A recorded throw. `frames[k][i]`: pose of die `i` at frame `k` (frame 0 is 1/60 s after release; the held
// pose itself is not included). The last frame is the rest pose. `faces[i]`: value up on die `i` at rest.
// `firstContact[i]`: first frame die `i` touches the table, a wall or the other die.
export type Throw = { frames: Pose[][]; faces: number[]; firstContact: number[] };

// Duration of one recorded frame in ms (60 fps). Playback at this rate is real time.
export const FRAME_MS = 1000 / 60;
// Physics substeps per recorded frame, and the resulting step in seconds.
const SUBSTEPS = 2;
const STEP_SECONDS = 1 / 60 / SUBSTEPS;
// A throw that still moves after this many frames (2 s) is rejected, even in a relaxed search: it only
// rejects a few percent of throws, and the slow ones look like the dice hang before landing.
const MAX_PLAY_FRAMES = 120;
// A throw that hasn't come to rest within this many frames is discarded without waiting further: the
// dice take about 20 still frames to fall asleep after their last visible motion.
const MAX_FRAMES = 150;
// Trailing frames closer than this to the rest pose are cut: position in world units, and the turn as
// 1 - |dot| of the quaternions (1e-6 is about 0.16°).
const STILL_DISTANCE = 0.001;
const STILL_TURN = 1e-6;

// Horizontal speed in world units/s, scaled to the tray: a few die widths across, so the dice reach a wall
// without rattling around it.
const SPEED_MIN = 5.5;
const SPEED_MAX = 7.5;
// Upward speed at release, in world units/s.
const LIFT_MIN = 2;
const LIFT_MAX = 5;
// Spin given by the flick, in radians per second, about a random axis. Above about 45 rad/s (45° a frame)
// a cube looks like it spins backwards.
const FLICK_SPIN_MIN = 25;
const FLICK_SPIN_MAX = 37;

// The result turn is blended in over this many frames of flight, fewer if the die touches something sooner.
const BLEND_FRAMES = 12;
// Throws where a die touches something sooner than this (frames) are skipped: the turn would show.
const MIN_BLEND_FRAMES = 6;
// How far a die reaches sideways from its centre at most while flat (a die turned 45°), in world units.
const FLAT_REACH = 0.71;
// Headings drawn per attempt to find one with room to fly; the roomiest is used if none has enough.
const HEADING_TRIES = 24;

// A wall touch only counts as a bounce when the die's horizontal speed is above this (world units/s), not
// when it slides into it.
const HIT_SPEED = 2;
// At least one die should hit a wall, and stay in the air long enough for the blend. After this many
// attempts, any throw that ends flat is taken, so a roll can never stall.
const RELAX_AFTER = 30;
// Resting flat: centre height within this of DIE_SIZE / 2 (world units), and the up axis in die space at
// least this close to a face normal (largest absolute component).
const FLAT_TOLERANCE = 0.05;
const UPRIGHT_MIN = 0.98;

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

// How far the die at `pose` can travel along `heading` before it reaches a wall, in world units.
const roomAlong = (tray: Tray, pose: Pose, heading: number) => {
  const dx = Math.cos(heading);
  const dz = Math.sin(heading);
  const toX = dx > 0 ? tray.maxX - FLAT_REACH - pose.x : pose.x - tray.minX - FLAT_REACH;
  const toZ = dz > 0 ? tray.maxZ - FLAT_REACH - pose.z : pose.z - tray.minZ - FLAT_REACH;

  return Math.min(toX / Math.abs(dx), toZ / Math.abs(dz));
};

// A random heading (radians, on the table) that lets every die in `start` fly at full speed for
// `MIN_BLEND_FRAMES` frames before it reaches a wall. On a wide tray almost any heading does; on a narrow one
// only those along its length. If none of the tries has enough room, the roomiest is used.
const pickHeading = (tray: Tray, start: Pose[]) => {
  const needed = (SPEED_MAX * MIN_BLEND_FRAMES * FRAME_MS) / 1000;
  let best = { heading: 0, room: -Infinity };

  for (let i = 0; i < HEADING_TRIES; i++) {
    const heading = Math.random() * Math.PI * 2;
    const room = Math.min(...start.map((pose) => roomAlong(tray, pose, heading)));

    if (room >= needed) {
      return heading;
    }

    if (room > best.room) {
      best = { heading, room };
    }
  }

  return best.heading;
};

// Whether two poses of the same die look the same on screen.
const looksStill = (a: Pose, b: Pose) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < STILL_DISTANCE &&
  1 - Math.abs(a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw) < STILL_TURN;

// `frames` without the trailing ones that look the same as the last (the rest pose, which is kept).
const trimStill = (frames: Pose[][]) => {
  const rest = frames[frames.length - 1];
  let end = frames.length - 1;

  while (end > 0 && frames[end - 1].every((pose, index) => looksStill(pose, rest[index]))) {
    end -= 1;
  }

  return [...frames.slice(0, end), rest];
};

// Flat on the table, a face straight up: not on an edge, against a wall, or on the other die.
const restsFlat = (pose: Pose) => {
  const up = upInDieFrame(quaternionOf(pose));
  const upness = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z));

  return Math.abs(pose.y - DIE_SIZE / 2) < FLAT_TOLERANCE && upness > UPRIGHT_MIN;
};

// One throw attempt from `start` (one pose per die). Returns null when it is rejected. `strict` adds the
// wall-bounce and minimum-airtime rules on top of the always-on "ends flat" rule.
const simulateThrow = (tray: Tray, start: Pose[], strict: boolean): Throw | null => {
  const { world, dice, walls } = createDiceWorld(tray, start.length);
  // Both dice are tossed in the same direction; only their speed and height vary.
  // Random draws happen in a fixed order: heading, then per die speed, lift, spin axis, spin rate.
  const heading = pickHeading(tray, start);
  const wallHits = dice.map(() => 0);
  const firstContact = dice.map(() => -1);
  let frame = 0;

  dice.forEach((body, index) => {
    const pose = start[index];
    const speed = randomBetween(SPEED_MIN, SPEED_MAX);

    body.position.set(pose.x, pose.y, pose.z);
    body.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
    body.velocity.set(Math.cos(heading) * speed, randomBetween(LIFT_MIN, LIFT_MAX), Math.sin(heading) * speed);
    const spin = new Vector3().randomDirection().multiplyScalar(randomBetween(FLICK_SPIN_MIN, FLICK_SPIN_MAX));

    body.angularVelocity.set(spin.x, spin.y, spin.z);
    // Fires during world.step, so `frame` is the index of the frame being simulated.
    body.addEventListener(Body.COLLIDE_EVENT_NAME, (event: { body: Body }) => {
      if (firstContact[index] < 0) {
        firstContact[index] = frame;
      }

      if (walls.has(event.body) && Math.hypot(body.velocity.x, body.velocity.z) > HIT_SPEED) {
        wallHits[index] += 1;
      }
    });
  });

  const frames: Pose[][] = [];

  for (; frame < MAX_FRAMES; frame++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      world.step(STEP_SECONDS);
    }

    frames.push(dice.map(poseOf));

    if (dice.every((body) => body.sleepState === Body.SLEEPING)) {
      const restPoses = frames[frames.length - 1];
      const played = trimStill(frames);
      const bounced = wallHits.some((n) => n > 0);
      const airborne = firstContact.every((f) => f >= MIN_BLEND_FRAMES);
      const brisk = played.length <= MAX_PLAY_FRAMES;

      if (!restPoses.every(restsFlat) || !brisk || (strict && (!bounced || !airborne))) {
        return null;
      }

      return { frames: played, faces: restPoses.map((pose) => valueUpFor(quaternionOf(pose))), firstContact };
    }
  }

  return null;
};

// Starts an incremental search for a clean throw from `start` (the held pose of each die) inside `tray`.
// Returns `step(budgetMs)`: call once per animation frame; it simulates attempts for up to `budgetMs` ms of
// wall time and returns the found `Throw`, or null while still searching. Once found, it keeps returning it.
// The found throw can land on any faces: pass it to `relabelThrow` to get the chosen ones.
export const searchThrow = (tray: Tray, start: Pose[]) => {
  let found: Throw | null = null;
  let attempts = 0;

  return {
    step: (budgetMs: number) => {
      const end = performance.now() + budgetMs;

      while (!found && performance.now() < end) {
        found = simulateThrow(tray, start, attempts < RELAX_AFTER);
        attempts += 1;
      }

      return found;
    },
  };
};

// The handle `searchThrow` returns: call `step` each frame until it gives a throw.
export type ThrowSearch = ReturnType<typeof searchThrow>;

// Rotation angle of a unit quaternion in radians, 0 to π (q and -q count as the same rotation).
const turnAngle = (q: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));

// Sum of rotation angles, in radians: how far the relabel turns move the dice in total.
const totalTurn = (turns: Quaternion[]) => turns.reduce((sum, turn) => sum + turnAngle(turn), 0);

// Makes a found throw (two dice) land on `values` (two values, 1 to 6) in either order: [2, 6] is the same
// result as [6, 2], and the order needing the smaller total turn is used. Returns a new `Throw` with the
// same frame count and `firstContact`, and `faces` set to the values in the order the dice now show them.
// The held pose is untouched (it isn't a frame), so the throw starts exactly where the dice are held; each
// die's turn grows linearly from none to full over its first max(1, min(BLEND_FRAMES, firstContact)) frames.
export const relabelThrow = (found: Throw, values: number[]): Throw => {
  const orders = [values, [values[1], values[0]]];
  const turnsFor = (order: number[]) => found.faces.map((face, index) => relabelTurn(face, order[index]));
  const options = orders.map((order) => ({ order, turns: turnsFor(order) }));
  const { order, turns } = totalTurn(options[0].turns) <= totalTurn(options[1].turns) ? options[0] : options[1];
  const identity = new Quaternion();

  const frames = found.frames.map((frame, k) =>
    frame.map((pose, index) => {
      const blendFrames = Math.max(1, Math.min(BLEND_FRAMES, found.firstContact[index]));
      const t = Math.min((k + 1) / blendFrames, 1);

      // Linear, so the extra turn per frame stays as low as it can (at most 180° over 6 frames, 30° a frame).
      // The fast flick spin hides where it starts and stops.
      return turnedPose(pose, identity.clone().slerp(turns[index], t));
    }),
  );

  return { frames, faces: [...order], firstContact: found.firstContact };
};
