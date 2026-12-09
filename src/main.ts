import "./style.css";
import { Application } from "pixi.js";
import { createSlingshotController } from "./prefabs/slingshot-controller";
import { createBow } from "./prototype/bow";
import { createWall } from "./prototype/wall";

const MAX_RESOLUTION = 2;
// Bow and arrow prototype: kept in the project, hidden while the sister mechanic is in development.
const SHOW_BOW_PROTOTYPE = false;
// Sister mechanic: walls grow from the pivot while dragging and disappear on release.
const SHOW_WALL_PROTOTYPE = true;

const app = new Application();

await app.init({
  resizeTo: window,
  background: "#1e1e1e",
  resolution: Math.min(window.devicePixelRatio, MAX_RESOLUTION),
  autoDensity: true,
});

document.body.appendChild(app.canvas);

const bow = SHOW_BOW_PROTOTYPE ? createBow(app) : null;
const wall = SHOW_WALL_PROTOTYPE ? createWall(app) : null;

createSlingshotController(app, {
  onDrag: (touch, pivot, radius) => {
    bow?.draw(touch, pivot, radius);
    wall?.draw(touch, pivot, radius);
  },
  onRelease: () => {
    bow?.hide();
    wall?.hide();
  },
});
