import "./style.css";
import { Application } from "pixi.js";
import { createSlingshotController } from "./prefabs/slingshot-controller";
import { createBow } from "./prototype/bow";
import { createWall } from "./prototype/wall";
import { createEnemies } from "./prototype/enemies";
import { createGame } from "./prototype/game";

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
  onArrowFrame: (x: number, y: number) => enemies.hitAt(x, y),
  onFire: () => {
    wall?.reset();
    game.recordShot();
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

const enemies = createEnemies(app, {
  getDifficulty: () => game.difficulty(),
  getShield: () => wall?.getSegments() ?? [],
  onShieldHit: () => {
    wall?.registerHit();
    game.recordBlock();
  },
  onKill: () => {
    game.recordKill();
  },
  onBossHit: () => {
    game.recordBossHit();
  },
  onBossKill: () => {
    game.recordBossKill();
  },
  // Each hit costs a life; the last one ends the run and resets the field.
  onPivotHit: () => {
    if (game.loseLife()) {
      return true;
    }

    enemies.reset();
    wall?.reset();
    game.endRun();

    return false;
  },
});

// Created last so the HUD draws on top of everything.
const game = createGame(app, () => enemies.bossStatus());
