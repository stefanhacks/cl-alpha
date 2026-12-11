// DOM overlay in the top-left corner: the result text, the Roll button and the outcome controls
// (Random, a value per die, Shake to roll, Pin dice in place). Built in code so there's no markup to keep in sync.
// It knows nothing about rolling: main.ts reads the controls through the returned API and wires the events,
// and shake.ts drives the Shake to roll checkbox through `shake`.
// Public API: `Panel`, `createPanel`.
import type { ShakeSwitch } from "./shake";

export type Panel = {
  onRoll: (listener: () => void) => void;
  setRollEnabled: (enabled: boolean) => void;
  // Random is on by default; when off, `pickedValues` gives each die's chosen value (1 to 6).
  isRandom: () => boolean;
  pickedValues: () => number[];
  isPinned: () => boolean;
  setText: (text: string) => void;
  showResult: (values: number[]) => void;
  shake: ShakeSwitch;
};

// Appends the panel to the page. Call it after createStage, so the panel sits above the canvas.
export const createPanel = (): Panel => {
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
  const pinToggle = document.createElement("input");
  const pinLabel = document.createElement("label");

  randomToggle.type = "checkbox";
  randomToggle.checked = true;
  randomLabel.append(randomToggle, " Random");
  shakeToggle.type = "checkbox";
  shakeLabel.append(shakeToggle, " Shake to roll");
  pinToggle.type = "checkbox";
  pinLabel.append(pinToggle, " Pin dice in place");
  controls.style.cssText = "margin-top:12px;";
  controls.append(
    randomLabel,
    selects[0],
    selects[1],
    document.createElement("br"),
    shakeLabel,
    document.createElement("br"),
    pinLabel,
  );

  // The value selects only apply when Random is off.
  const syncSelects = () => {
    selects.forEach((select) => {
      select.disabled = randomToggle.checked;
    });
  };

  syncSelects();
  randomToggle.addEventListener("change", syncSelects);
  panel.append(result, button, controls);
  document.body.appendChild(panel);

  return {
    onRoll: (listener) => button.addEventListener("click", listener),
    setRollEnabled: (enabled) => {
      button.disabled = !enabled;
    },
    isRandom: () => randomToggle.checked,
    pickedValues: () => selects.map((select) => Number(select.value)),
    isPinned: () => pinToggle.checked,
    setText: (text) => {
      result.textContent = text;
    },
    showResult: (values) => {
      const total = values.reduce((sum, v) => sum + v, 0);

      result.textContent = `Result: ${values[0]} + ${values[1]} = ${total}`;
    },
    shake: {
      isOn: () => shakeToggle.checked,
      setOn: (on) => {
        shakeToggle.checked = on;
      },
      onTurnOn: (listener) => {
        shakeToggle.addEventListener("change", () => {
          if (shakeToggle.checked) {
            listener();
          }
        });
      },
      markUnsupported: () => shakeLabel.append(" (not supported here)"),
    },
  };
};
