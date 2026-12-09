# cl-alpha: Game Design Document

Status: **early draft**. Filled in slowly, a few points at a time. Anything marked TBD is not decided yet.

## 1. Overview

- **Working title:** Swipe game (placeholder)
- **Elevator pitch:** a mobile-first swipe game.
- **Genre:** TBD
- **Core fantasy** (what the player gets to feel or be): TBD
- **Target audience:** TBD

## 2. Design pillars

Three to five short statements that every feature is checked against. TBD.

## 3. Platform and controls

- **Platform:** mobile first, in the browser (Vite + TypeScript + Pixi.js).
- **Input:** touch. The player swipes on the screen.
- **Orientation and resolution targets:** TBD

## 4. Core gameplay loop

- **Moment to moment:** the player drags on the screen from one point to another, like pulling a slingshot. A fixed **center point** is the slingshot's pivot: a game object and a core mechanic, not only a position on screen. Every angle is drawn from it. Recorded per drag: angle, distance, and how long the drag is held. Other variables may follow.
- **Session loop** (one sitting, from start to end): TBD
- **Long-term loop** (why the player comes back): TBD
- **Typical session length:** TBD

## 5. Mechanics and systems

Rules, entities, and how they interact. TBD.

## 6. Progression and difficulty

Levels, unlocks, scoring, failure states, difficulty curve. TBD.

## 7. Content

Levels, stages or procedural generation; amount of content for a first playable. TBD.

## 8. Art direction

Visual style, palette, references, asset pipeline (sprites, vector, generated). TBD.

## 9. Audio

Music, sound effects, feedback cues. TBD.

## 10. UI and UX

Screens and flow (title, game, pause, results), HUD, onboarding and tutorial. TBD.

## 11. Technical notes

Constraints that shape design: performance budget, save data (local only or none), offline support, accessibility. TBD.

## 12. Scope and milestones

- **Stage:** prototype first, growing later.
- **First playable:** TBD
- **Out of scope for now:** TBD

## 13. Open questions

Decisions still waiting on the owner. Add them here as they come up.

- Does drag speed matter, in addition to distance and hold time?
