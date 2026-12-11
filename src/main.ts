// Entry point: builds the stage (scene.ts), the dice and roller (roll.ts), the panel (ui.ts) and
// shake to roll (shake.ts), wires them together (Roll button, Space key, shake), and runs the frame loop.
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
  onDone: () => panel.setRollEnabled(true),
});

const startRoll = () => {
  if (roller.isRolling()) {
    return;
  }

  const values = panel.isRandom() ? [randomFace(), randomFace()] : panel.pickedValues();

  roller.start(values, panel.isPinned());
  panel.setRollEnabled(false);
};

panel.onRoll(startRoll);

// Space rolls too, except while a form control (the pickers, the Pin switch) has focus, so they keep their keys.
// preventDefault stops the page scrolling and a focused Roll button from also being clicked by the same press.
window.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement | null;

  if (event.code !== "Space" || target?.closest("input, select, textarea")) {
    return;
  }

  event.preventDefault();

  if (!event.repeat) {
    startRoll();
  }
});
setupShakeToRoll(startRoll);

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
