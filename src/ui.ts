// DOM overlay: the Roll button, centred at the bottom, and the controls panel in the top-left corner
// (Forced result: Random or a chosen value per die; Pin dice in place). Built in code so there's no markup
// to keep in sync; the look lives in style.css. It knows nothing about rolling: main.ts reads the controls
// through the returned API and wires the events.
// Public API: `Panel`, `createPanel`.

export type Panel = {
  onRoll: (listener: () => void) => void;
  setRollEnabled: (enabled: boolean) => void;
  // Random is on by default; when off, `pickedValues` gives each die's chosen value (1 to 6).
  isRandom: () => boolean;
  pickedValues: () => number[];
  isPinned: () => boolean;
};

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "") => {
  const node = document.createElement(tag);

  node.className = className;
  return node;
};

// One option of the Random / Choose segmented control: a radio input styled as a segment.
const segment = (text: string, value: string, checked: boolean) => {
  const label = element("label", "segment");
  const input = element("input");
  const caption = element("span");

  input.type = "radio";
  input.name = "forced-result";
  input.value = value;
  input.checked = checked;
  caption.textContent = text;
  label.append(input, caption);
  return { label, input };
};

// Appends the panel and the Roll button to the page. Call it after createStage, so they sit above the canvas.
export const createPanel = (): Panel => {
  const panel = element("div", "panel");
  const button = element("button", "roll-button");

  button.type = "button";
  button.textContent = "Roll";

  // Forced result: random by default, or pick each die's value.
  const forced = element("fieldset", "group");
  const legend = element("legend", "group-title");
  const segments = element("div", "segmented");
  const random = segment("Random", "random", true);
  const choose = segment("Choose", "choose", false);
  const picks = element("div", "picks");
  const selects = [1, 2].map((die) => {
    const label = element("label", "pick");
    const select = element("select");

    for (let value = 1; value <= 6; value++) {
      select.add(new Option(String(value), String(value)));
    }

    label.append(`Die ${die}`, select);
    picks.append(label);
    return select;
  });

  legend.textContent = "Forced result";
  segments.append(random.label, choose.label);
  forced.append(legend, segments, picks);

  // Pin dice in place: a checkbox styled as a switch.
  const pin = element("label", "switch");
  const pinToggle = element("input");

  pinToggle.type = "checkbox";
  pinToggle.setAttribute("role", "switch");
  pin.append(pinToggle, element("span", "switch-track"), "Pin dice in place");

  // The value pickers only show (and apply) when Choose is on.
  const syncPicks = () => {
    picks.hidden = random.input.checked;
    selects.forEach((select) => {
      select.disabled = random.input.checked;
    });
  };

  syncPicks();
  segments.addEventListener("change", syncPicks);
  panel.append(forced, pin);
  document.body.append(panel, button);

  return {
    onRoll: (listener) => button.addEventListener("click", listener),
    setRollEnabled: (enabled) => {
      button.disabled = !enabled;
      button.textContent = enabled ? "Roll" : "Rolling…";
    },
    isRandom: () => random.input.checked,
    pickedValues: () => selects.map((select) => Number(select.value)),
    isPinned: () => pinToggle.checked,
  };
};
