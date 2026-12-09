import "./style.css";
import { Application } from "pixi.js";
import { createSlingshotController } from "./prefabs/slingshot-controller";
import { createBow } from "./prototype/bow";

const MAX_RESOLUTION = 2;

const app = new Application();

await app.init({
  resizeTo: window,
  background: "#1e1e1e",
  resolution: Math.min(window.devicePixelRatio, MAX_RESOLUTION),
  autoDensity: true,
});

document.body.appendChild(app.canvas);

const bow = createBow(app);

createSlingshotController(app, {
  onDrag: (touch, pivot, radius) => {
    bow.draw(touch, pivot, radius);
  },
  onRelease: () => {
    bow.hide();
  },
});
