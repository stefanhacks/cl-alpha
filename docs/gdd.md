# cl-alpha: Game Design Document

Status: **early draft, prototype playable**. Filled in slowly, a few points at a time. Anything marked TBD is not decided yet. Sections 4 and 5 describe the prototype as it is built on `main`; numbers come from the constants named in each section.

## 1. Overview

- **Working title:** Swipe game (placeholder)
- **Elevator pitch:** a mobile-first one-finger game. Hold from the center to raise a shield, release to fire an arrow at enemies circling the screen.
- **Genre:** TBD
- **Core fantasy** (what the player gets to feel or be): TBD
- **Target audience:** TBD

### Glossary

| Term | Meaning |
|---|---|
| Pivot | The fixed point at the center of the screen. Every angle is measured from it. |
| Touch zone | The circle around the pivot that bounds the drag. Its edge is **the rim**. |
| Drag | A touch that starts near the pivot and is held. |
| Pull | The distance from the pivot to the (clamped) drag point. |
| Bow | The arc drawn opposite the drag. It fires the arrow. |
| Arrow | The player's projectile, fired on release. |
| Shield | The segmented arc that grows toward the drag. Called "wall" in the code (`wall.ts`). |
| Enemy | A target that circles on the rim and fires at the pivot. |
| Projectile | An enemy's shot, aimed at the pivot. |

## 2. Design pillars

Three to five short statements that every feature is checked against. TBD.

## 3. Platform and controls

- **Platform:** mobile first, in the browser (Vite + TypeScript + Pixi.js).
- **Input:** one finger. The player drags from the pivot and releases. Touches that start away from the pivot do nothing.
- **Orientation and resolution targets:** TBD. Everything is sized from the shorter side of the screen, so portrait and landscape both work.

## 4. Core gameplay loop

- **Moment to moment:** the player presses near the pivot and drags outward. While the drag is held, a shield grows toward the drag and a bow is drawn on the opposite side, with a red mark on the rim showing where the arrow will land. Releasing after pulling at least halfway to the rim fires an arrow through the pivot toward that mark. Releasing also drops the shield.
- **The tension this creates:** the same pull that grows the shield also arms the bow. Holding protects the pivot; releasing attacks but leaves it open.
- **Session loop** (one sitting, from start to end): TBD. There is no score, win or lose condition yet.
- **Long-term loop** (why the player comes back): TBD
- **Typical session length:** TBD

## 5. Mechanics and systems

### 5.1 Core controller (locked)

The base of the game. Everything else is adjacent to or centered on this pivot. Animations and other mechanics may deviate from it, but this controller is what makes the game playable.

Implemented in `src/prefabs/slingshot-controller.ts`. Change it only with the owner's approval.

- **Pivot:** a green circle at the center of the screen, 5% of the shorter side.
- **Touch zone:** a faint outline circle at the center, 80% of the shorter side. It is a boundary, not a region to hit.
- **Starting a drag:** a touch starts a drag only when it goes down within a grab radius of 10% of the shorter side around the pivot. Only one finger is tracked at a time.
- **Dragging:** once started, the drag continues anywhere on the screen and is never cancelled by leaving the touch zone. The drag point is clamped to the rim, keeping its angle from the pivot.
- **Feedback while dragging:** a semi-transparent white circle marks the clamped drag point. Its screen coordinates show at the bottom right (debug, stays on screen after release).
- **Hidden feedback:** a light red triangle at the mirror point `2 × pivot − touch` with a line to the pivot. Kept in code behind `SHOW_TARGET_FEEDBACK = false`.
- **Hooks for other mechanics:** the controller calls `onDrag(touch, pivot, zoneRadius)` on every drag update and `onRelease()` on release. This is how the bow and shield follow the drag.
- **Layout:** everything is sized from the shorter side of the screen and re-laid out on resize. The canvas fills the device screen with no page scrolling.

Changes approved since it was locked: the `onDrag`/`onRelease` hooks, and hiding the target triangle.

### 5.2 Bow and arrow

Implemented in `src/prototype/bow.ts` and `src/prototype/arrow.ts`. Shown behind `SHOW_BOW_PROTOTYPE`.

- **Bow:** a 120° arc halfway between the pivot and the rim, always opposite the drag, rotating with it. Drawn at 50% opacity.
- **Strings:** two lines from the bow's ends to the drag point, at 40% opacity.
- **Aim mark:** a short red line crossing the rim, radial to it, at the arrow's landing point. Shown for the whole drag, including pulls too short to fire.
- **Firing:** on release, if the pull reached at least half the zone radius (`ARROW_PULL_RATIO = 0.5`).
- **Flight:** the arrow starts at the release point, crosses the pivot and flies to the rim on the bow's side, in 469 ms (`FLIGHT_MS`). It is removed when it arrives.
- **Hits:** the arrow only checks for enemies after it has passed the pivot, so an enemy under the finger is safe. On the first hit it kills that one enemy and is destroyed.
- **Aiming:** enemies live on the rim and the arrow ends on the rim, so in practice an arrow hits only the enemy at its landing point. The hit radius is 6% of the shorter side (enemy radius plus padding).
- **Side effect:** firing an arrow restores the shield (see 5.3).

### 5.3 Shield

Implemented in `src/prototype/wall.ts`. Shown behind `SHOW_WALL_PROTOTYPE`.

- **Shape:** four rectangles along a 120° arc, centered on the drag's direction (the opposite side from the bow).
- **Growth:** it starts at the pivot and moves outward with the pull, reaching halfway to the rim at full pull. The segments get longer as they move out; their thickness is fixed.
- **Lifetime:** exists only while the drag is held. It disappears on release.
- **Blocking:** it blocks enemy projectiles. It does not block the player's arrows.
- **Damage:** each blocked projectile is one hit. Opacity drops to 1 − hits/3, and after 3 hits the shield breaks and disappears.
- **Recovery:** a broken shield stays down, across drags, until the player fires an arrow. Firing also clears any damage on a shield that wasn't broken.

### 5.4 Enemies and projectiles

Implemented in `src/prototype/enemies.ts`. Always on.

- **Placement:** on the rim of the touch zone (not the screen edge). Three at a time, each spawning at a random angle.
- **Movement:** while idle, every enemy circles the rim in the same direction at 0.15 rad/s.
- **Behavior cycle:** idle for a random 2–5 s, blink for 0.6 s, stand still for 0.6 s, fire one projectile at the pivot, then idle again.
- **Projectile:** flies straight at the pivot at 0.8 zone radii per second (about 1.25 s from the rim). It keeps flying if its enemy dies.
- **Death:** an enemy hit by an arrow vanishes. A replacement spawns 1–3 s later at a random angle.
- **Reaching the pivot:** the projectile is removed and the pivot flashes white for 250 ms. Nothing else happens yet.

### 5.5 Interactions

| | Enemy | Projectile | Pivot | Shield |
|---|---|---|---|---|
| **Arrow** | Kills one, arrow destroyed (only after the pivot) | Passes through | Passes through | Passes through |
| **Projectile** | – | – | Flash, projectile removed | Blocked, shield takes a hit |

## 6. Progression and difficulty

- **Failure state:** a projectile reaching the pivot is meant to be bad. For now it only flashes; there is no health or lose condition.
- **Scoring, levels, unlocks, difficulty curve:** TBD. Enemy count, timings and speeds are fixed.

## 7. Content

Levels, stages or procedural generation; amount of content for a first playable. TBD.

## 8. Art direction

TBD. The prototype uses flat placeholder shapes: green pivot, tan bow, white strings, yellow arrow, blue shield, red enemies, projectiles and aim mark, on a dark gray background.

## 9. Audio

Music, sound effects, feedback cues. TBD. The prototype has no audio.

## 10. UI and UX

- **In game:** the aim mark on the rim and the shield's opacity are the only gameplay feedback. The bottom-right coordinate label is debug output.
- **Screens and flow** (title, game, pause, results), HUD, onboarding and tutorial: TBD.

## 11. Technical notes

- **Prototype status:** `src/prototype/` is written to test the feel, not as final architecture.
- **Feature flags** in `src/main.ts`: `SHOW_BOW_PROTOTYPE`, `SHOW_WALL_PROTOTYPE`. Enemies have no flag.
- **Duplicated sizes:** `enemies.ts` repeats the zone size (80%) and pivot size (5%) instead of reading them from the controller. Changing either in the controller means changing it there too.
- **Resize:** enemies and projectiles are sized when they're created, so they don't rescale on rotation or resize until they respawn.
- **Performance budget, save data, offline support, accessibility:** TBD.

## 12. Scope and milestones

- **Stage:** prototype, playable. Controller, bow and arrow, shield and enemies are in.
- **First playable:** TBD
- **Out of scope for now:** lose condition, scoring, art, audio.

## 13. Open questions

Decisions still waiting on the owner. Add them here as they come up.

- **Hold time and speed:** section 4 originally listed hold time as recorded per drag. Nothing uses hold time or drag speed yet. Do either of them matter?
- **Enemy placement:** enemies sit on the touch-zone rim. The original description said the edges of the screen. Is the rim right?
- **Aiming width:** an arrow only hits the enemy at its landing point. Is that the intended skill, or should arrows hit a wider area?
- **Arrow on hit:** the arrow stops at the first enemy. Should it pass through instead?
- **Shield recovery:** firing restores the shield fully, even if it wasn't broken. Should damage carry over between shots?
- **Aim mark before the threshold:** it shows even when the pull is too short to fire. Should it only appear once a shot is armed?
- **Lose condition and health:** what happens when projectiles reach the pivot?
- **Spawning:** fixed at three enemies with instant respawn. How should enemy count and pacing change over time?
