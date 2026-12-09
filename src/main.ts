import "./style.css";
import { Application, FederatedPointerEvent, Graphics, Text } from "pixi.js";

const PIVOT_SIZE_RATIO = 0.05;
const PIVOT_COLOR = 0x00ff00;
const TOUCH_SIZE_RATIO = 0.08;
const TOUCH_COLOR = 0xffffff;
const TARGET_COLOR = 0xff6666;
const TOUCH_ALPHA = 0.5;
const LABEL_MARGIN = 8;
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
const touch = new Graphics();
const target = new Graphics();
const label = new Text({
  text: "",
  style: { fill: TOUCH_COLOR, fontFamily: "monospace", fontSize: 14 },
});

touch.alpha = TOUCH_ALPHA;
touch.visible = false;
target.alpha = TOUCH_ALPHA;
target.visible = false;
label.anchor.set(1, 1);

app.stage.addChild(pivot, target, touch, label);

const layout = (width: number, height: number) => {
  const shortSide = Math.min(width, height);
  const touchRadius = (shortSide * TOUCH_SIZE_RATIO) / 2;

  pivot.clear().circle(0, 0, (shortSide * PIVOT_SIZE_RATIO) / 2).fill(PIVOT_COLOR);
  pivot.position.set(width / 2, height / 2);
  touch.clear().circle(0, 0, touchRadius).fill(TOUCH_COLOR);
  const triangleHeight = touchRadius * 2;

  // Base sits on the local origin and the tip points along +x, so rotation aims it.
  target
    .clear()
    .poly([0, -touchRadius, triangleHeight, 0, 0, touchRadius])
    .fill(TARGET_COLOR);
  label.position.set(width - LABEL_MARGIN, height - LABEL_MARGIN);
};

let activePointerId: number | null = null;

const showTouch = (event: FederatedPointerEvent) => {
  const { x, y } = event.global;
  touch.position.set(x, y);
  touch.visible = true;
  target.position.copyFrom(pivot.position);
  target.rotation = Math.atan2(pivot.y - y, pivot.x - x);
  target.visible = true;
  label.text = `x: ${Math.round(x)}  y: ${Math.round(y)}`;
};

const hideTouch = () => {
  touch.visible = false;
  target.visible = false;
};

const onPointerDown = (event: FederatedPointerEvent) => {
  if (activePointerId !== null) {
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
