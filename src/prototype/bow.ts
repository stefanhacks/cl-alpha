import { Application, Graphics } from "pixi.js";

const BOW_SPAN_DEG = 120;
const BOW_DISTANCE_RATIO = 0.5;
const BOW_COLOR = 0xc8a165;
const STRING_COLOR = 0xffffff;
const BOW_WIDTH = 6;
const STRING_WIDTH = 2;
const MIN_PULL = 1;

export const createBow = (app: Application) => {
  const bow = new Graphics();
  const halfSpan = (BOW_SPAN_DEG * Math.PI) / 360;
  let lastAngle = 0;

  app.stage.addChild(bow);

  const draw = (touch: { x: number; y: number }, pivot: { x: number; y: number }, radius: number) => {
    const pullX = touch.x - pivot.x;
    const pullY = touch.y - pivot.y;

    if (Math.hypot(pullX, pullY) >= MIN_PULL) {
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
      .stroke({ width: BOW_WIDTH, color: BOW_COLOR })
      .moveTo(tipAx, tipAy)
      .lineTo(touch.x, touch.y)
      .moveTo(tipBx, tipBy)
      .lineTo(touch.x, touch.y)
      .stroke({ width: STRING_WIDTH, color: STRING_COLOR });
    bow.visible = true;
  };

  const hide = () => {
    bow.visible = false;
  };

  bow.visible = false;

  return { draw, hide };
};
