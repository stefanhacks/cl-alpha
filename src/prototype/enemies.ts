import { Application, Graphics, Ticker } from "pixi.js";
import type { ShieldSegment } from "./wall";

const ZONE_SIZE_RATIO = 0.8;
const ENEMY_COUNT = 3;
const ENEMY_RADIUS_RATIO = 0.03;
const ENEMY_HIT_PAD_RATIO = 0.03;
const ENEMY_COLOR = 0xff4444;
const ENEMY_SPIN = 0.15;
const IDLE_MIN_MS = 2000;
const IDLE_MAX_MS = 5000;
const BLINK_MS = 600;
const BLINK_STEP_MS = 100;
const STILL_MS = 600;
const RESPAWN_MIN_MS = 1000;
const RESPAWN_MAX_MS = 3000;
const PROJECTILE_SPEED = 0.8;
const PROJECTILE_RADIUS_RATIO = 0.012;
const PIVOT_RADIUS_RATIO = 0.025;
const FLASH_MS = 250;
const FLASH_COLOR = 0xffffff;

type Enemy = { angle: number; phase: "idle" | "blink" | "still"; timer: number; blinkClock: number; graphic: Graphics };
type Projectile = { x: number; y: number; graphic: Graphics };

const random = (min: number, max: number) => min + Math.random() * (max - min);

export const createEnemies = (app: Application, getShield: () => ShieldSegment[], onShieldHit: () => void) => {
  const enemies: Enemy[] = [];
  const projectiles: Projectile[] = [];
  const respawns: number[] = [];
  const flash = new Graphics();
  let flashTimer = 0;

  const geometry = () => {
    const shortSide = Math.min(app.screen.width, app.screen.height);

    return {
      x: app.screen.width / 2,
      y: app.screen.height / 2,
      radius: (shortSide * ZONE_SIZE_RATIO) / 2,
      shortSide,
    };
  };

  const rimPoint = (angle: number, g: ReturnType<typeof geometry>) => ({
    x: g.x + g.radius * Math.cos(angle),
    y: g.y + g.radius * Math.sin(angle),
  });

  const createEnemy = (angle: number): Enemy => {
    const g = geometry();
    const graphic = new Graphics().circle(0, 0, g.shortSide * ENEMY_RADIUS_RATIO).fill(ENEMY_COLOR);
    const start = rimPoint(angle, g);

    // Place it on the rim before it's added, so it never shows up at the default position.
    graphic.position.set(start.x, start.y);
    app.stage.addChild(graphic);

    return { angle, phase: "idle", timer: random(IDLE_MIN_MS, IDLE_MAX_MS), blinkClock: 0, graphic };
  };

  const shoot = (enemy: Enemy, g: ReturnType<typeof geometry>) => {
    const from = rimPoint(enemy.angle, g);
    const graphic = new Graphics().circle(0, 0, g.shortSide * PROJECTILE_RADIUS_RATIO).fill(ENEMY_COLOR);

    graphic.position.set(from.x, from.y);
    app.stage.addChild(graphic);
    projectiles.push({ x: from.x, y: from.y, graphic });
  };

  const updateEnemy = (enemy: Enemy, dtMs: number, g: ReturnType<typeof geometry>) => {
    enemy.timer -= dtMs;

    if (enemy.phase === "idle") {
      enemy.angle += ENEMY_SPIN * (dtMs / 1000);

      if (enemy.timer <= 0) {
        enemy.phase = "blink";
        enemy.timer = BLINK_MS;
        enemy.blinkClock = 0;
      }
    } else if (enemy.phase === "blink") {
      enemy.blinkClock += dtMs;
      enemy.graphic.visible = Math.floor(enemy.blinkClock / BLINK_STEP_MS) % 2 === 0;

      if (enemy.timer <= 0) {
        enemy.phase = "still";
        enemy.timer = STILL_MS;
        enemy.graphic.visible = true;
      }
    } else if (enemy.timer <= 0) {
      shoot(enemy, g);
      enemy.phase = "idle";
      enemy.timer = random(IDLE_MIN_MS, IDLE_MAX_MS);
    }

    const position = rimPoint(enemy.angle, g);

    enemy.graphic.position.set(position.x, position.y);
  };

  const inShield = (x: number, y: number, segments: ShieldSegment[], projectileRadius: number) =>
    segments.some((s) => {
      const dx = x - s.cx;
      const dy = y - s.cy;
      const across = dx * s.nx + dy * s.ny;
      const along = -dx * s.ny + dy * s.nx;

      return Math.abs(across) <= s.halfThick + projectileRadius && Math.abs(along) <= s.halfLen + projectileRadius;
    });

  const updateProjectiles = (dtSec: number, g: ReturnType<typeof geometry>) => {
    const segments = getShield();
    const projectileRadius = g.shortSide * PROJECTILE_RADIUS_RATIO;
    const pivotRadius = g.shortSide * PIVOT_RADIUS_RATIO;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      const dx = g.x - p.x;
      const dy = g.y - p.y;
      const distance = Math.hypot(dx, dy);
      const step = Math.min(PROJECTILE_SPEED * g.radius * dtSec, distance);

      p.x += (dx / distance) * step;
      p.y += (dy / distance) * step;
      p.graphic.position.set(p.x, p.y);

      const blocked = inShield(p.x, p.y, segments, projectileRadius);
      const hitPivot = Math.hypot(g.x - p.x, g.y - p.y) <= pivotRadius + projectileRadius;

      if (blocked || hitPivot) {
        if (blocked) {
          onShieldHit();
        } else {
          flashTimer = FLASH_MS;
        }

        p.graphic.destroy();
        projectiles.splice(i, 1);
      }
    }
  };

  // Kills at most one enemy per call and reports whether it did.
  const hitAt = (x: number, y: number) => {
    const g = geometry();
    const hitRadius = g.shortSide * (ENEMY_RADIUS_RATIO + ENEMY_HIT_PAD_RATIO);

    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      const position = rimPoint(enemy.angle, g);

      if (Math.hypot(x - position.x, y - position.y) <= hitRadius) {
        enemy.graphic.destroy();
        enemies.splice(i, 1);
        respawns.push(random(RESPAWN_MIN_MS, RESPAWN_MAX_MS));

        return true;
      }
    }

    return false;
  };

  const update = (ticker: Ticker) => {
    const dtMs = ticker.deltaMS;
    const g = geometry();

    enemies.forEach((enemy) => updateEnemy(enemy, dtMs, g));
    updateProjectiles(dtMs / 1000, g);

    for (let i = respawns.length - 1; i >= 0; i--) {
      respawns[i] -= dtMs;

      if (respawns[i] <= 0) {
        respawns.splice(i, 1);
        enemies.push(createEnemy(random(0, Math.PI * 2)));
      }
    }

    flash.position.set(g.x, g.y);
    flash.visible = flashTimer > 0;
    flash.alpha = Math.max(flashTimer / FLASH_MS, 0);
    flashTimer = Math.max(flashTimer - dtMs, 0);
  };

  flash.circle(0, 0, geometry().shortSide * PIVOT_RADIUS_RATIO * 2).fill(FLASH_COLOR);
  flash.visible = false;
  app.stage.addChild(flash);

  for (let i = 0; i < ENEMY_COUNT; i++) {
    enemies.push(createEnemy(random(0, Math.PI * 2)));
  }

  app.ticker.add(update);

  return { hitAt };
};
