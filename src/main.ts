import "./style.css";
import { Application, Graphics } from "pixi.js";

const PIVOT_SIZE_RATIO = 0.05;
const PIVOT_COLOR = 0x00ff00;
const MAX_RESOLUTION = 2;

const app = new Application();

await app.init({
  resizeTo: window,
  background: "#1e1e1e",
  resolution: Math.min(window.devicePixelRatio, MAX_RESOLUTION),
  autoDensity: true,
});

document.body.appendChild(app.canvas);

const pivot = new Graphics();

app.stage.addChild(pivot);

const layout = (width: number, height: number) => {
  const radius = (Math.min(width, height) * PIVOT_SIZE_RATIO) / 2;

  pivot.clear().circle(0, 0, radius).fill(PIVOT_COLOR);
  pivot.position.set(width / 2, height / 2);
};

app.renderer.on("resize", layout);

layout(app.screen.width, app.screen.height);
