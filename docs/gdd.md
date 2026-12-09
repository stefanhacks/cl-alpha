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

### 5.1 Core controller (locked)

The base of the game. Everything else is adjacent to or centered on this pivot. Animations and other mechanics may deviate from it, but this controller is what makes the game playable.

Implemented in `src/prefabs/slingshot-controller.ts`. Change it only with the owner's approval.

- **Pivot:** a green circle at the center of the screen, 5% of the shorter side.
- **Touch zone:** a faint outline circle at the center, 80% of the shorter side. It is a boundary, not a region to hit.
- **Starting a drag:** a touch starts a drag only when it goes down within a grab radius of 10% of the shorter side around the pivot. Touches elsewhere are ignored for input.
- **Dragging:** once started, the drag continues anywhere on the screen and is never cancelled by leaving the touch zone. The touch point is clamped to the zone circle, keeping its angle from the pivot.
- **Feedback while dragging:** a semi-transparent white circle shows the (clamped) touch point, and its screen coordinates appear at the bottom right. A semi-transparent light red triangle sits at the mirror point opposite the touch, `2 × pivot − touch`, with its tip pointing away from the pivot. A thin line joins the triangle to the pivot.
- **Release:** the feedback hides. Nothing else is recorded yet.
- **Recorded per drag:** angle (from the pivot), distance, and hold time. Speed is still open.
- **Layout:** everything is sized from the shorter side of the screen and re-laid out on resize. The canvas fills the device screen with no page scrolling.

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
