import { Application, Graphics, Ticker } from "pixi.js";

const ARROW_LENGTH = 40;
const ARROW_COLOR = 0xffd27f;
const SHAFT_WIDTH = 3;
const HEAD_SIZE = 10;
const FLIGHT_MS = 469;

export const createArrowShot = (app: Application) => {
  const fire = (
    start: { x: number; y: number },
    end: { x: number; y: number },
    onFrame?: (x: number, y: number) => boolean,
  ) => {
    const arrow = new Graphics()
      .moveTo(-ARROW_LENGTH / 2, 0)
      .lineTo(ARROW_LENGTH / 2, 0)
      .stroke({ width: SHAFT_WIDTH, color: ARROW_COLOR })
      .poly([ARROW_LENGTH / 2, -HEAD_SIZE / 2, ARROW_LENGTH / 2 + HEAD_SIZE, 0, ARROW_LENGTH / 2, HEAD_SIZE / 2])
      .fill(ARROW_COLOR);
    let elapsed = 0;

    arrow.position.set(start.x, start.y);
    arrow.rotation = Math.atan2(end.y - start.y, end.x - start.x);
    app.stage.addChild(arrow);

    const update = (ticker: Ticker) => {
      elapsed += ticker.deltaMS;

      const t = Math.min(elapsed / FLIGHT_MS, 1);

      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;

      arrow.position.set(x, y);

      // onFrame returns true when the arrow hits something; the arrow is then destroyed.
      const hit = onFrame?.(x, y) ?? false;

      if (hit || t >= 1) {
        app.ticker.remove(update);
        arrow.destroy();
      }
    };

    app.ticker.add(update);
  };

  return { fire };
};
