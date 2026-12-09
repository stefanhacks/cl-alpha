import { Application, Graphics } from "pixi.js";
import { createArrowShot } from "./arrow";

const BOW_SPAN_DEG = 120;
const BOW_DISTANCE_RATIO = 0.5;
const ARROW_PULL_RATIO = 0.5;
const BOW_COLOR = 0xc8a165;
const BOW_ALPHA = 0.5;
const STRING_COLOR = 0xffffff;
const STRING_ALPHA = 0.4;
const CROSSHAIR_COLOR = 0xffffff;
const CROSSHAIR_ALPHA = 0.8;
const CROSSHAIR_RADIUS_RATIO = 0.12;
const CROSSHAIR_TICK_RATIO = 1.5;
const BOW_WIDTH = 6;
const STRING_WIDTH = 2;
const MIN_PULL = 1;

type Point = { x: number; y: number };
type DragState = { pullLength: number; touch: Point; pivot: Point; radius: number; angle: number };

type BowHooks = {
  onArrowFrame?: (x: number, y: number) => boolean;
  onFire?: () => void;
};

export const createBow = (app: Application, hooks: BowHooks = {}) => {
  const bow = new Graphics();
  const crosshair = new Graphics();
  const shooter = createArrowShot(app);
  const halfSpan = (BOW_SPAN_DEG * Math.PI) / 360;
  let lastAngle = 0;
  let lastDrag: DragState | null = null;

  app.stage.addChild(bow, crosshair);

  const draw = (touch: Point, pivot: Point, radius: number) => {
    const pullX = touch.x - pivot.x;
    const pullY = touch.y - pivot.y;
    const pullLength = Math.hypot(pullX, pullY);

    if (pullLength >= MIN_PULL) {
      // The bow sits opposite the drag, so its center angle is the pull direction plus half a turn.
      lastAngle = Math.atan2(pullY, pullX) + Math.PI;
    }

    const bowRadius = radius * BOW_DISTANCE_RATIO;
    const start = lastAngle - halfSpan;
    const end = lastAngle + halfSpan;
    const tipAx = pivot.x + bowRadius * Math.cos(start);
    const tipAy = pivot.y + bowRadius * Math.sin(start);
    const tipBx = pivot.x + bowRadius * Math.cos(end);
    const tipBy = pivot.y + bowRadius * Math.sin(end);

    bow
      .clear()
      .arc(pivot.x, pivot.y, bowRadius, start, end)
      .stroke({ width: BOW_WIDTH, color: BOW_COLOR, alpha: BOW_ALPHA })
      .moveTo(tipAx, tipAy)
      .lineTo(touch.x, touch.y)
      .moveTo(tipBx, tipBy)
      .lineTo(touch.x, touch.y)
      .stroke({ width: STRING_WIDTH, color: STRING_COLOR, alpha: STRING_ALPHA });
    bow.visible = true;

    // Crosshair marks where the arrow will land: the rim point on the bow's side.
    const landing = { x: pivot.x + radius * Math.cos(lastAngle), y: pivot.y + radius * Math.sin(lastAngle) };
    const crossRadius = radius * CROSSHAIR_RADIUS_RATIO;
    const tick = crossRadius * CROSSHAIR_TICK_RATIO;

    crosshair
      .clear()
      .circle(0, 0, crossRadius)
      .stroke({ width: 2, color: CROSSHAIR_COLOR, alpha: CROSSHAIR_ALPHA })
      .moveTo(-tick, 0)
      .lineTo(tick, 0)
      .moveTo(0, -tick)
      .lineTo(0, tick)
      .stroke({ width: 2, color: CROSSHAIR_COLOR, alpha: CROSSHAIR_ALPHA });
    crosshair.position.set(landing.x, landing.y);
    crosshair.visible = true;

    lastDrag = {
      pullLength,
      touch: { x: touch.x, y: touch.y },
      pivot: { x: pivot.x, y: pivot.y },
      radius,
      angle: lastAngle,
    };
  };

  const hide = () => {
    bow.visible = false;
    crosshair.visible = false;

    if (lastDrag && lastDrag.pullLength >= lastDrag.radius * ARROW_PULL_RATIO) {
      // The arrow leaves the release point, crosses the pivot and lands on the rim on the bow's side.
      const { touch, pivot, radius, angle } = lastDrag;
      const to = { x: pivot.x + radius * Math.cos(angle), y: pivot.y + radius * Math.sin(angle) };

      // Arrow hits only count once the arrow has passed the pivot, so a target under the cursor is safe.
      const dirX = to.x - touch.x;
      const dirY = to.y - touch.y;
      const afterPivot = (x: number, y: number) => {
        if ((x - pivot.x) * dirX + (y - pivot.y) * dirY < 0) {
          return false;
        }

        return hooks.onArrowFrame?.(x, y) ?? false;
      };

      shooter.fire(touch, to, afterPivot);
      hooks.onFire?.();
    }

    lastDrag = null;
  };

  bow.visible = false;
  crosshair.visible = false;

  return { draw, hide };
};
