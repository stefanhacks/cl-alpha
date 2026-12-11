// Shake to roll: when the switch (the panel's checkbox, see ui.ts) is on, a hard shake of the device calls
// `onShake`. main.ts passes its roll starter, which ignores shakes while a roll is playing.
// Uses the device motion sensor. iOS needs a permission prompt, which must come from a tap (the checkbox).
// Public API: `ShakeSwitch`, `setupShakeToRoll`.

// How far the measured acceleration must stray from gravity, in m/s².
const SHAKE_THRESHOLD = 18;
// One shake keeps firing events for a while: ignore them for this long after a roll is triggered.
const SHAKE_COOLDOWN_MS = 1200;
const GRAVITY = 9.81;

// The on/off control for shake to roll.
export type ShakeSwitch = {
  isOn: () => boolean;
  setOn: (on: boolean) => void;
  // Called when the user turns it on (not when `setOn` does).
  onTurnOn: (listener: () => void) => void;
  // Tells the user this browser has no motion sensor API.
  markUnsupported: () => void;
};

// Resolves true if motion events may be used. Only iOS Safari has (and needs) `requestPermission`.
const requestMotionAccess = async() => {
  const motion = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };

  if (!motion.requestPermission) {
    return true;
  }

  return (await motion.requestPermission()) === "granted";
};

export const setupShakeToRoll = (toggle: ShakeSwitch, onShake: () => void) => {
  let lastShake = 0;

  // The switch stays on only if motion access is granted.
  toggle.onTurnOn(() => {
    if (typeof DeviceMotionEvent === "undefined") {
      toggle.setOn(false);
      toggle.markUnsupported();
      return;
    }

    requestMotionAccess()
      .then((granted) => {
        toggle.setOn(granted);
      })
      .catch(() => {
        toggle.setOn(false);
      });
  });

  window.addEventListener("devicemotion", (event) => {
    const accel = event.accelerationIncludingGravity;

    if (!toggle.isOn() || !accel) {
      return;
    }

    const magnitude = Math.hypot(accel.x ?? 0, accel.y ?? 0, accel.z ?? 0);
    const now = performance.now();

    if (Math.abs(magnitude - GRAVITY) > SHAKE_THRESHOLD && now - lastShake > SHAKE_COOLDOWN_MS) {
      lastShake = now;
      onShake();
    }
  });
};
