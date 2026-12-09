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
- **Session loop** (one sitting, from start to end): survive as long as possible while enemies get more numerous and aggressive, with a boss fight every 30 s of normal play. Each projectile reaching the pivot costs one of 3 lives, and a boss kill gives one back. Losing the last life ends the run; the next run starts immediately. See section 6.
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
- **Aim mark:** a short red line crossing the rim, radial to it, at the arrow's landing point. Shown for the whole drag, including pulls too short to fire (decided: keep it that way).
- **Firing:** on release, if the pull reached at least half the zone radius (`ARROW_PULL_RATIO = 0.5`).
- **Flight:** the arrow starts at the release point, crosses the pivot and flies to the rim on the bow's side, in 469 ms (`FLIGHT_MS`). It is removed when it arrives.
- **Hits:** the arrow only checks for enemies after it has passed the pivot, so an enemy under the finger is safe. On the first hit it kills that one enemy and is destroyed (decided: it does not pass through).
- **Aiming:** enemies live on the rim and the arrow ends on the rim, so in practice an arrow hits only the enemy at its landing point. The hit radius is 6% of the shorter side (enemy radius plus padding).
- **Side effect:** firing an arrow restores the shield (see 5.3).

### 5.3 Shield

Implemented in `src/prototype/wall.ts`. Shown behind `SHOW_WALL_PROTOTYPE`.

- **Shape:** four rectangles along a 120° arc, centered on the drag's direction (the opposite side from the bow).
- **Growth:** it starts at the pivot and moves outward with the pull, reaching halfway to the rim at full pull. The segments get longer as they move out; their thickness is fixed.
- **Lifetime:** exists only while the drag is held. It disappears on release.
- **Blocking:** it blocks enemy projectiles. It does not block the player's arrows.
- **Damage:** each blocked projectile is one hit. Opacity drops to 1 − hits/3, and after 3 hits the shield breaks and disappears.
- **Recovery:** a broken shield stays down, across drags, until the player fires an arrow. Every shot restores it fully, so damage does not carry over between shots (decided). Within one hold it keeps fading with each hit.

### 5.4 Enemies and projectiles

Implemented in `src/prototype/enemies.ts`. Always on.

How many enemies there are and how fast they act comes from the difficulty curve in section 6; the values below are the start → max of that curve.

- **Placement:** on the rim of the touch zone (decided: they stay on the rim, not the screen edge). A new enemy spawns at a random angle, picked to keep its distance (about 20°) from the others where possible.
- **Spawning:** while there are fewer enemies than the current cap, one spawns every 1.5–3.5 s → 0.4–1.2 s. The first enemy of a run comes after 1 s, and a newly opened slot (level-up) is filled right away.
- **Movement:** while idle, each enemy circles the rim in its own random direction, at 0.15 → 0.35 rad/s.
- **Behavior cycle:** idle for a random 2.5–5 s → 0.5–1.2 s, blink for 0.6 → 0.4 s, stand still for 0.6 → 0.3 s, fire one projectile at the pivot, then idle again.
- **Projectile:** flies straight at the pivot at 0.6 → 1.1 zone radii per second (about 1.6 s → 0.9 s from the rim). Its speed is fixed when it is fired. It keeps flying if its enemy dies.
- **Death:** an enemy hit by an arrow vanishes and frees its slot.

#### Armored enemy

- **Look:** yellow instead of red.
- **Invulnerable until it fires:** an arrow that reaches it stops there and does nothing. It still counts as a shot, not a kill.
- **After firing:** it turns red at the moment it fires and stays red. From then on it is a normal enemy and dies to one arrow.
- **Behavior:** otherwise the same as a red enemy (same idle, blink, stand still and fire cycle).
- **Rarity:** each new enemy has a 15% → 30% chance of being armored. At most one yellow enemy is on screen at a time, two once the difficulty curve has peaked (1:15). Red, already-fired armored enemies don't count toward that limit.
- **Reaching the pivot:** the projectile is removed, the pivot flashes white for 250 ms and the player loses a life (section 6).

### 5.5 Boss

Implemented in `src/prototype/enemies.ts` (constants starting with `BOSS_`).

- **When:** after 30 s of normal play. The counter pauses during the fight and restarts once the boss and all its minions are dead.
- **Arrival:** every enemy and projectile on screen is removed, the field stays empty for 1 s, then the boss appears at a random spot on the rim.
- **Minions:** the first boss of a run comes alone. Each later boss brings one more minion (regular enemies, which can be armored), up to 3.
- **Look:** a blue circle, half again as large as a regular enemy.
- **Movement:** circles the rim like the others, in a random direction, at a random 0.5× to 2× the current enemy speed.
- **Attack cycle:** idle (blue, moving) → warning (blinks red and blue, standing still) → fires one projectile at the pivot like any enemy → stays red for 2 s → blinks blue for 0.8 s → blue again.
- **Vulnerability:** arrows only damage it from the moment it fires until it turns blue again (red and blinking blue). At any other time an arrow that reaches it stops with no effect.
- **Health:** at least 3 hits: 3 for the first boss of a run, one more for each later boss, up to 6.
- **Reward:** killing a boss restores one life, up to the maximum of 3.
- **During the fight:** no regular enemies spawn. Difficulty time keeps running.
- **After the fight:** normal spawning resumes from an empty field.
- **Design note:** the shield faces the drag and the arrow lands opposite it, so the player can't aim at the boss and block its shot with the same drag. Blocking the shot, then re-aiming within the 2.8 s vulnerable window, is the intended challenge.

### 5.6 Interactions

| | Enemy | Projectile | Pivot | Shield |
|---|---|---|---|---|
| **Arrow** | Kills one red enemy; stops without effect on a yellow one. Damages a red (vulnerable) boss; stops without effect on a blue one. Arrow destroyed either way (only after the pivot) | Passes through | Passes through | Passes through |
| **Projectile** | – | – | Flash, projectile removed | Blocked, shield takes a hit |

## 6. Progression and difficulty

Implemented in `src/prototype/game.ts`.

- **Lives:** a run starts with 3. Each projectile that reaches the pivot costs one ("Hit! 2 lives left" banner). Each boss kill restores one, never above 3. There is no invulnerability after a hit, so two shots landing close together cost two lives.
- **Failure state:** losing the last life ends the run. Everything resets (enemies, projectiles, boss, shield, timer, stats, lives) and a new run starts right away, with a short "Run over" banner showing the run's time and kills.
- **Levels:** a new level every 10 s of normal play. Each level adds one enemy slot: 2 enemies at level 1, up to 8 at level 7 (1:00). Levels restart at 1 after each boss kill.
- **Bosses:** every 30 s of normal play (see 5.5). Each boss in a run has more health and more minions.
- **Difficulty curve:** every timing and speed in 5.4 moves linearly from its start to its max value over the first 75 s (1:15) of normal play, then holds. The ramp restarts from its start values after each boss kill, so the field comes back gentle while the boss itself keeps scaling (more HP and minions). The shortening idle time means enemies, including newly spawned ones, fire sooner as the run goes on.
- **Score:** survival time and kills (bosses are counted separately). Time and kills are tracked per run, and the best of each is kept (see section 10).
- **Unlocks, scoring beyond that, win condition:** TBD.

## 7. Content

Levels, stages or procedural generation; amount of content for a first playable. TBD.

## 8. Art direction

TBD. The prototype uses flat placeholder shapes: green pivot, tan bow, white strings, yellow arrow, blue shield, red enemies, projectiles and aim mark, on a dark gray background.

## 9. Audio

Music, sound effects, feedback cues. TBD. The prototype has no audio.

## 10. UI and UX

- **In game:** the aim mark on the rim and the shield's opacity are the gameplay feedback. The bottom-right coordinate label is debug output.
- **HUD** (top left, prototype text): run time, level and lives; kills, bosses killed and shots with accuracy (shots that did damage / shots); shield blocks; a boss line (countdown to the next boss, "Boss incoming!", the boss's HP, or "Clear the minions"); best time and best kills; the last run's time and kills.
- **Best run:** the best time and best kills are tracked separately and saved in the browser (`localStorage`), so they survive a reload on the same device.
- **Banner:** a red line under the HUD for 2.5 s: lives left after a hit, "Boss down!" (with the life gained, if any), or "Run over" with the finished run's time and kills.
- **Screens and flow** (title, pause, results), onboarding and tutorial: TBD. There is no title or pause; the game starts on load.

## 11. Technical notes

- **Prototype status:** `src/prototype/` is written to test the feel, not as final architecture.
- **Feature flags** in `src/main.ts`: `SHOW_BOW_PROTOTYPE`, `SHOW_WALL_PROTOTYPE`. Enemies and the game loop have no flag.
- **Tuning:** the difficulty curve's start and max values are constants at the top of `src/prototype/game.ts`.
- **Duplicated sizes:** `enemies.ts` repeats the zone size (80%) and pivot size (5%) instead of reading them from the controller. Changing either in the controller means changing it there too.
- **Resize:** enemies and projectiles are sized when they're created, so they don't rescale on rotation or resize until they respawn.
- **Performance budget, save data, offline support, accessibility:** TBD.

## 12. Scope and milestones

- **Stage:** prototype, playable. Controller, bow and arrow, shield, enemies, difficulty ramp, lose condition and a stats HUD are in.
- **First playable:** TBD
- **Out of scope for now:** art, audio, menus.

## 13. Open questions

Decisions still waiting on the owner. Add them here as they come up.

- **Difficulty numbers:** the curve in section 6 was sped up once, then sped up again and rolled back as too hard. Does a run feel right at the start, around 0:30 and past 1:15?
- **Armored rarity:** is 15% → 30%, with one at a time (two at peak), rare enough?
- **Boss window:** the boss is vulnerable for 2.8 s after firing, and its shot reaches the pivot in about 1–1.6 s. Is that window fair?
- **Hit recovery:** should the player get a short invulnerability after losing a life, so two close shots don't cost two lives?

### Deferred

Known, but deliberately not being worked on now.

- **Hold time and drag speed:** nothing uses them. Not a concern for now.
- **Aiming width:** an arrow only hits the enemy at its landing point. Not being tuned now.
