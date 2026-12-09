import { Application, FederatedPointerEvent, Graphics, Text } from "pixi.js";

const PIVOT_SIZE_RATIO = 0.05;
const PIVOT_COLOR = 0x00ff00;
const GRAB_RADIUS_RATIO = 0.1;
const ZONE_SIZE_RATIO = 0.8;
const ZONE_COLOR = 0xffffff;
const ZONE_ALPHA = 0.25;
const TOUCH_SIZE_RATIO = 0.08;
const TOUCH_COLOR = 0xffffff;
const TARGET_COLOR = 0xff6666;
const SHOW_TARGET_FEEDBACK = false;
const TOUCH_ALPHA = 0.5;
const LABEL_MARGIN = 8;

// Locked reference: the core controller of the game. Everything else is adjacent to or centered on this pivot.
// Change only with the owner's approval. See docs/gdd.md section 5.
export type SlingshotListeners = {
  onDrag?: (touch: { x: number; y: number }, pivot: { x: number; y: number }, zoneRadius: number) => void;
  onRelease?: () => void;
};

export const createSlingshotController = (app: Application, listeners: SlingshotListeners = {}) => {
  const zone = new Graphics();
  const pivot = new Graphics();
  const touch = new Graphics();
  const target = new Graphics();
  const guide = new Graphics();
  const label = new Text({
    text: "",
    style: { fill: TOUCH_COLOR, fontFamily: "monospace", fontSize: 14 },
  });

  touch.alpha = TOUCH_ALPHA;
  touch.visible = false;
  target.alpha = TOUCH_ALPHA;
  target.visible = false;
  guide.alpha = TOUCH_ALPHA;
  guide.visible = false;
  label.anchor.set(1, 1);

  app.stage.addChild(zone, pivot, guide, target, touch, label);

  const layout = (width: number, height: number) => {
    const shortSide = Math.min(width, height);
    const touchRadius = (shortSide * TOUCH_SIZE_RATIO) / 2;

    zone.clear().circle(0, 0, (shortSide * ZONE_SIZE_RATIO) / 2).stroke({ width: 2, color: ZONE_COLOR });
    zone.alpha = ZONE_ALPHA;
    zone.position.set(width / 2, height / 2);
    pivot.clear().circle(0, 0, (shortSide * PIVOT_SIZE_RATIO) / 2).fill(PIVOT_COLOR);
    pivot.position.set(width / 2, height / 2);
    touch.clear().circle(0, 0, touchRadius).fill(TOUCH_COLOR);
    const halfHeight = touchRadius;

    // Centered on the local origin with the tip on +x, so rotation aims it away from the pivot.
    target
      .clear()
      .poly([halfHeight, 0, -halfHeight, -touchRadius, -halfHeight, touchRadius])
      .fill(TARGET_COLOR);
    label.position.set(width - LABEL_MARGIN, height - LABEL_MARGIN);
  };

  let activePointerId: number | null = null;

  const clampToZone = (x: number, y: number) => {
    const dx = x - pivot.x;
    const dy = y - pivot.y;
    const distance = Math.hypot(dx, dy);
    const zoneRadius = (Math.min(app.screen.width, app.screen.height) * ZONE_SIZE_RATIO) / 2;

    if (distance <= zoneRadius) {
      return { x, y };
    }

    const scale = zoneRadius / distance;

    return { x: pivot.x + dx * scale, y: pivot.y + dy * scale };
  };

  const showTouch = (event: FederatedPointerEvent) => {
    const { x, y } = clampToZone(event.global.x, event.global.y);
    const mirrorX = 2 * pivot.x - x;
    const mirrorY = 2 * pivot.y - y;

    touch.position.set(x, y);
    touch.visible = true;
    target.position.set(mirrorX, mirrorY);
    target.rotation = Math.atan2(pivot.y - y, pivot.x - x);
    target.visible = SHOW_TARGET_FEEDBACK;
    guide
      .clear()
      .moveTo(pivot.x, pivot.y)
      .lineTo(mirrorX, mirrorY)
      .stroke({ width: 2, color: TARGET_COLOR });
    guide.visible = SHOW_TARGET_FEEDBACK;
    label.text = `x: ${Math.round(x)}  y: ${Math.round(y)}`;
    listeners.onDrag?.(
      { x, y },
      { x: pivot.x, y: pivot.y },
      (Math.min(app.screen.width, app.screen.height) * ZONE_SIZE_RATIO) / 2,
    );
  };

  const hideTouch = () => {
    touch.visible = false;
    target.visible = false;
    guide.visible = false;
    listeners.onRelease?.();
  };

  const isNearPivot = (x: number, y: number) => {
    const grabRadius = Math.min(app.screen.width, app.screen.height) * GRAB_RADIUS_RATIO;
    const dx = x - pivot.x;
    const dy = y - pivot.y;

    return dx * dx + dy * dy <= grabRadius * grabRadius;
  };

  const onPointerDown = (event: FederatedPointerEvent) => {
    if (activePointerId !== null) {
      return;
    }

    if (!isNearPivot(event.global.x, event.global.y)) {
      return;
    }

    activePointerId = event.pointerId;
    showTouch(event);
  };

  const onPointerMove = (event: FederatedPointerEvent) => {
    if (event.pointerId === activePointerId) {
      showTouch(event);
    }
  };

  const onPointerUp = (event: FederatedPointerEvent) => {
    if (event.pointerId === activePointerId) {
      activePointerId = null;
      hideTouch();
    }
  };

  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;
  app.stage.on("pointerdown", onPointerDown);
  app.stage.on("globalpointermove", onPointerMove);
  app.stage.on("pointerup", onPointerUp);
  app.stage.on("pointerupoutside", onPointerUp);
  app.stage.on("pointercancel", onPointerUp);

  app.renderer.on("resize", layout);

  layout(app.screen.width, app.screen.height);
};
