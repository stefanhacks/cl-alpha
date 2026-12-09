import { Application, Graphics, Ticker } from "pixi.js";
import type { ShieldSegment } from "./wall";

const ZONE_SIZE_RATIO = 0.8;
const ENEMY_RADIUS_RATIO = 0.03;
const ENEMY_HIT_PAD_RATIO = 0.03;
const ENEMY_COLOR = 0xff4444;
const ARMORED_COLOR = 0xffd84a;
const BLINK_STEP_MS = 100;
const PROJECTILE_RADIUS_RATIO = 0.012;
const PIVOT_RADIUS_RATIO = 0.025;
const FLASH_MS = 250;
const FLASH_COLOR = 0xffffff;
const FIRST_SPAWN_MS = 1000;
const SPAWN_SPACING_RAD = 0.35;
const SPAWN_TRIES = 8;
const FULL_TURN = Math.PI * 2;

export type Difficulty = {
  maxEnemies: number;
  spawnDelayMs: [number, number];
  idleMs: [number, number];
  blinkMs: number;
  stillMs: number;
  spin: number;
  projectileSpeed: number;
  armoredChance: number;
  maxArmored: number;
};

type EnemyHooks = {
  getDifficulty: () => Difficulty;
  getShield: () => ShieldSegment[];
  onShieldHit: () => void;
  onKill: () => void;
  onPivotHit: () => void;
};

// Armored enemies are yellow and can't be killed until they fire; then they turn red for good.
type Enemy = {
  armored: boolean;
  radius: number;
  angle: number;
  spin: number;
  phase: "idle" | "blink" | "still";
  timer: number;
  blinkClock: number;
  graphic: Graphics;
};
type Projectile = { x: number; y: number; speed: number; graphic: Graphics };

const random = (min: number, max: number) => min + Math.random() * (max - min);

const angleGap = (a: number, b: number) => {
  const d = (((a - b) % FULL_TURN) + FULL_TURN) % FULL_TURN;

  return Math.min(d, FULL_TURN - d);
};

export const createEnemies = (app: Application, hooks: EnemyHooks) => {
  const enemies: Enemy[] = [];
  const projectiles: Projectile[] = [];
  const flash = new Graphics();
  let flashTimer = 0;
  let spawnTimer = FIRST_SPAWN_MS;
  // Infinity so a reset never counts as a level-up that spawns instantly.
  let lastMaxEnemies = Number.POSITIVE_INFINITY;

  const geometry = () => {
    const shortSide = Math.min(app.screen.width, app.screen.height);

    return {
      x: app.screen.width / 2,
      y: app.screen.height / 2,
      radius: (shortSide * ZONE_SIZE_RATIO) / 2,
      shortSide,
    };
  };

  type Geometry = ReturnType<typeof geometry>;

  const rimPoint = (angle: number, g: Geometry) => ({
    x: g.x + g.radius * Math.cos(angle),
    y: g.y + g.radius * Math.sin(angle),
  });

  // Tries a few random angles and keeps the one farthest from existing enemies, so they don't stack.
  const pickSpawnAngle = () => {
    let best = random(0, FULL_TURN);
    let bestGap = -1;

    for (let i = 0; i < SPAWN_TRIES; i++) {
      const angle = random(0, FULL_TURN);
      const gap = enemies.reduce((min, enemy) => Math.min(min, angleGap(angle, enemy.angle)), Math.PI);

      if (gap > bestGap) {
        best = angle;
        bestGap = gap;
      }

      if (gap >= SPAWN_SPACING_RAD) {
        break;
      }
    }

    return best;
  };

  const createEnemy = (angle: number, d: Difficulty): Enemy => {
    const g = geometry();
    const armoredOnScreen = enemies.filter((enemy) => enemy.armored).length;
    const armored = armoredOnScreen < d.maxArmored && Math.random() < d.armoredChance;
    const radius = g.shortSide * ENEMY_RADIUS_RATIO;
    const graphic = new Graphics().circle(0, 0, radius).fill(armored ? ARMORED_COLOR : ENEMY_COLOR);
    const start = rimPoint(angle, g);

    // Place it on the rim before it's added, so it never shows up at the default position.
    graphic.position.set(start.x, start.y);
    app.stage.addChild(graphic);

    return {
      armored,
      radius,
      angle,
      spin: d.spin * (Math.random() < 0.5 ? -1 : 1),
      phase: "idle",
      timer: random(...d.idleMs),
      blinkClock: 0,
      graphic,
    };
  };

  const shoot = (enemy: Enemy, g: Geometry, d: Difficulty) => {
    const from = rimPoint(enemy.angle, g);
    const graphic = new Graphics().circle(0, 0, g.shortSide * PROJECTILE_RADIUS_RATIO).fill(ENEMY_COLOR);

    graphic.position.set(from.x, from.y);
    app.stage.addChild(graphic);
    projectiles.push({ x: from.x, y: from.y, speed: d.projectileSpeed, graphic });
  };

  const updateEnemy = (enemy: Enemy, dtMs: number, g: Geometry, d: Difficulty) => {
    enemy.timer -= dtMs;

    if (enemy.phase === "idle") {
      enemy.angle += enemy.spin * (dtMs / 1000);

      if (enemy.timer <= 0) {
        enemy.phase = "blink";
        enemy.timer = d.blinkMs;
        enemy.blinkClock = 0;
      }
    } else if (enemy.phase === "blink") {
      enemy.blinkClock += dtMs;
      enemy.graphic.visible = Math.floor(enemy.blinkClock / BLINK_STEP_MS) % 2 === 0;

      if (enemy.timer <= 0) {
        enemy.phase = "still";
        enemy.timer = d.stillMs;
        enemy.graphic.visible = true;
      }
    } else if (enemy.timer <= 0) {
      shoot(enemy, g, d);

      if (enemy.armored) {
        enemy.armored = false;
        enemy.graphic.clear().circle(0, 0, enemy.radius).fill(ENEMY_COLOR);
      }
      enemy.phase = "idle";
      enemy.timer = random(...d.idleMs);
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

  // Moves projectiles; returns true if one reached the pivot.
  const updateProjectiles = (dtSec: number, g: Geometry) => {
    const segments = hooks.getShield();
    const projectileRadius = g.shortSide * PROJECTILE_RADIUS_RATIO;
    const pivotRadius = g.shortSide * PIVOT_RADIUS_RATIO;

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      const dx = g.x - p.x;
      const dy = g.y - p.y;
      const distance = Math.hypot(dx, dy);
      const step = Math.min(p.speed * g.radius * dtSec, distance);

      p.x += (dx / distance) * step;
      p.y += (dy / distance) * step;
      p.graphic.position.set(p.x, p.y);

      if (inShield(p.x, p.y, segments, projectileRadius)) {
        p.graphic.destroy();
        projectiles.splice(i, 1);
        hooks.onShieldHit();
      } else if (Math.hypot(g.x - p.x, g.y - p.y) <= pivotRadius + projectileRadius) {
        return true;
      }
    }

    return false;
  };

  // Clears every enemy and projectile and restarts the spawn timer.
  const reset = () => {
    enemies.forEach((enemy) => enemy.graphic.destroy());
    projectiles.forEach((p) => p.graphic.destroy());
    enemies.length = 0;
    projectiles.length = 0;
    spawnTimer = FIRST_SPAWN_MS;
    lastMaxEnemies = Number.POSITIVE_INFINITY;
  };

  // Reports whether the arrow hit an enemy (the arrow then stops). Kills at most one, and never an armored one.
  const hitAt = (x: number, y: number) => {
    const g = geometry();
    const hitRadius = g.shortSide * (ENEMY_RADIUS_RATIO + ENEMY_HIT_PAD_RATIO);

    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      const position = rimPoint(enemy.angle, g);

      if (Math.hypot(x - position.x, y - position.y) <= hitRadius) {
        if (enemy.armored) {
          return true;
        }

        enemy.graphic.destroy();
        enemies.splice(i, 1);
        hooks.onKill();

        return true;
      }
    }

    return false;
  };

  const updateSpawning = (dtMs: number, d: Difficulty) => {
    // A new enemy slot opening up (level-up) brings an enemy in right away.
    if (d.maxEnemies > lastMaxEnemies) {
      spawnTimer = Math.min(spawnTimer, 0);
    }

    lastMaxEnemies = d.maxEnemies;

    if (enemies.length >= d.maxEnemies) {
      return;
    }

    spawnTimer -= dtMs;

    if (spawnTimer <= 0) {
      enemies.push(createEnemy(pickSpawnAngle(), d));
      spawnTimer = random(...d.spawnDelayMs);
    }
  };

  const update = (ticker: Ticker) => {
    const dtMs = ticker.deltaMS;
    const g = geometry();
    const d = hooks.getDifficulty();

    enemies.forEach((enemy) => updateEnemy(enemy, dtMs, g, d));

    if (updateProjectiles(dtMs / 1000, g)) {
      reset();
      flashTimer = FLASH_MS;
      hooks.onPivotHit();
    } else {
      updateSpawning(dtMs, d);
    }

    flash.position.set(g.x, g.y);
    flash.visible = flashTimer > 0;
    flash.alpha = Math.max(flashTimer / FLASH_MS, 0);
    flashTimer = Math.max(flashTimer - dtMs, 0);
  };

  flash.circle(0, 0, geometry().shortSide * PIVOT_RADIUS_RATIO * 2).fill(FLASH_COLOR);
  flash.visible = false;
  app.stage.addChild(flash);
  app.ticker.add(update);

  return { hitAt, reset };
};
