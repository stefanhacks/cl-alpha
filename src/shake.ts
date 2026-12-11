// Shake to roll: always on where the device motion sensor can be used; a hard shake of the device calls
// `onShake`. main.ts passes its roll starter, which ignores shakes while a roll is playing.
// iOS needs a permission prompt, which must come from a tap: it's asked once, on the first tap anywhere on the
// page (the Roll button included). If the sensor is missing or access is denied, shake stays silently off.
// Public API: `setupShakeToRoll`.

// How far the measured acceleration must stray from gravity, in m/s².
const SHAKE_THRESHOLD = 18;
// One shake keeps firing events for a while: ignore them for this long after a roll is triggered.
const SHAKE_COOLDOWN_MS = 1200;
const GRAVITY = 9.81;

type MotionPermission = { requestPermission?: () => Promise<string> };

export const setupShakeToRoll = (onShake: () => void) => {
  if (typeof DeviceMotionEvent === "undefined") {
    return;
  }

  let lastShake = 0;

  const listen = () => {
    window.addEventListener("devicemotion", (event) => {
      const accel = event.accelerationIncludingGravity;

      if (!accel) {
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

  // Only iOS Safari has (and needs) `requestPermission`; everywhere else events just arrive.
  const motion = DeviceMotionEvent as unknown as MotionPermission;

  if (!motion.requestPermission) {
    listen();

    return;
  }

  // `click` counts as a user gesture on iOS (a touch `pointerdown` doesn't). Capture runs it before the
  // Roll button's own handler, so the first Roll tap asks too.
  window.addEventListener("click", () => {
    motion.requestPermission?.()
      .then((state) => {
        if (state === "granted") {
          listen();
        }
      })
      .catch(() => undefined);
  }, { once: true, capture: true });
};
