// Entry point: builds the stage (scene.ts), the dice and roller (roll.ts), the panel (ui.ts) and
// shake to roll (shake.ts), wires them together, and runs the frame loop. No logic of its own beyond that.
import "./style.css";
import { loadDieMesh } from "./dice/die";
import { createRoller, createDice, randomFace } from "./roll";
import { createStage } from "./scene";
import { setupShakeToRoll } from "./shake";
import { createPanel } from "./ui";

// Longest step the animation takes in one frame, so a stalled or hidden tab doesn't jump ahead.
const MAX_FRAME_MS = 50;

const stage = createStage();
// The die model is fetched before anything else is built; the page waits on it (top-level await).
const dice = createDice(stage.scene, stage.restCenter(), await loadDieMesh());
const panel = createPanel();
const roller = createRoller({
  dice,
  tray: stage.tray,
  restCenter: stage.restCenter,
  onResult: panel.showResult,
  onDone: () => panel.setRollEnabled(true),
});

const startRoll = () => {
  if (roller.isRolling()) {
    return;
  }

  const values = panel.isRandom() ? [randomFace(), randomFace()] : panel.pickedValues();

  roller.start(values, panel.isPinned());
  panel.setText("Rolling...");
  panel.setRollEnabled(false);
};

panel.onRoll(startRoll);
setupShakeToRoll(panel.shake, startRoll);

// A resize mid-roll keeps the throw already found; the new tray applies from the next roll.
window.addEventListener("resize", stage.resize);

let lastTime = performance.now();

const frame = (now: number) => {
  const dtMs = Math.min(now - lastTime, MAX_FRAME_MS);

  lastTime = now;
  roller.update(dtMs);
  stage.render();
  requestAnimationFrame(frame);
};

requestAnimationFrame(frame);
