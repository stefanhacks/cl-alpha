import "./style.css";
import { Application } from "pixi.js";
import { createSlingshotController } from "./prefabs/slingshot-controller";

const MAX_RESOLUTION = 2;

const app = new Application();

await app.init({
  resizeTo: window,
  background: "#1e1e1e",
  resolution: Math.min(window.devicePixelRatio, MAX_RESOLUTION),
  autoDensity: true,
});

document.body.appendChild(app.canvas);

createSlingshotController(app);
