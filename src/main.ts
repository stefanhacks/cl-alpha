import "./style.css";
import { Application } from "pixi.js";
import { createSlingshotController } from "./prefabs/slingshot-controller";
import { createBow } from "./prototype/bow";
import { createWall } from "./prototype/wall";
import { createEnemies } from "./prototype/enemies";

const MAX_RESOLUTION = 2;
// Bow and arrow prototype.
const SHOW_BOW_PROTOTYPE = true;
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

const wall = SHOW_WALL_PROTOTYPE ? createWall(app) : null;
const bowHooks = {
  onArrowFrame: (x: number, y: number) => {
    enemies.hitAt(x, y);
  },
  onFire: () => {
    wall?.reset();
  },
};
const bow = SHOW_BOW_PROTOTYPE ? createBow(app, bowHooks) : null;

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

const enemies = createEnemies(
  app,
  () => wall?.getSegments() ?? [],
  () => {
    wall?.registerHit();
  },
);
