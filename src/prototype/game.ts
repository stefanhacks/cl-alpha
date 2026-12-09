import { Application, Text, Ticker } from "pixi.js";
import type { BossStatus, Difficulty } from "./enemies";

// Difficulty ramps from the first to the last value over RAMP_SECONDS, then holds.
const RAMP_SECONDS = 75;
// A new level, and one more enemy slot, every LEVEL_SECONDS.
const LEVEL_SECONDS = 10;
const START_ENEMIES = 2;
const MAX_ENEMIES = 8;
const SPAWN_DELAY_MIN_MS: [number, number] = [1500, 400];
const SPAWN_DELAY_MAX_MS: [number, number] = [3500, 1200];
const IDLE_MIN_MS: [number, number] = [2500, 500];
const IDLE_MAX_MS: [number, number] = [5000, 1200];
const BLINK_MS: [number, number] = [600, 400];
const STILL_MS: [number, number] = [600, 300];
const SPIN: [number, number] = [0.15, 0.35];
const PROJECTILE_SPEED: [number, number] = [0.6, 1.1];
// Chance that a new enemy is armored (yellow), and how many armored ones may be on screen at once.
const ARMORED_CHANCE: [number, number] = [0.15, 0.3];
const ARMORED_MAX_EARLY = 1;
const ARMORED_MAX_PEAK = 2;

// Lives at the start of a run, and the most a boss kill can restore to.
const MAX_LIVES = 3;

const HUD_MARGIN = 8;
const HUD_ALPHA = 0.85;
const BANNER_MS = 2500;
const BANNER_FADE_MS = 500;
const BANNER_TOP_RATIO = 0.12;
const BANNER_GAP = 12;
const BEST_KEY = "cl-alpha-best";

type Run = {
  timeMs: number;
  // Run time when the current stretch of normal play began: the start, or the last boss kill.
  phaseStartMs: number;
  lives: number;
  kills: number;
  bosses: number;
  bossHits: number;
  shots: number;
  blocks: number;
};
type Best = { timeMs: number; kills: number };

const lerp = ([from, to]: [number, number], t: number) => from + (to - from) * t;

const formatTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

const newRun = (): Run => ({
  timeMs: 0,
  phaseStartMs: 0,
  lives: MAX_LIVES,
  kills: 0,
  bosses: 0,
  bossHits: 0,
  shots: 0,
  blocks: 0,
});

// Best run is kept per browser; storage can be unavailable, so every access is guarded.
const loadBest = (): Best => {
  try {
    const raw = localStorage.getItem(BEST_KEY);

    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Best>;

      return { timeMs: Number(parsed.timeMs) || 0, kills: Number(parsed.kills) || 0 };
    }
  } catch {
    // Storage unavailable: start without a best run.
  }

  return { timeMs: 0, kills: 0 };
};

const saveBest = (best: Best) => {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage unavailable: the best run only lasts this session.
  }
};

export const createGame = (app: Application, getBossStatus: () => BossStatus) => {
  const hud = new Text({
    text: "",
    style: { fill: 0xffffff, fontFamily: "monospace", fontSize: 14, lineHeight: 18 },
  });
  const banner = new Text({
    text: "",
    style: { fill: 0xff6666, fontFamily: "monospace", fontSize: 18, lineHeight: 24, align: "center" },
  });
  let run = newRun();
  let last: Run | null = null;
  const best = loadBest();
  let bannerMs = 0;

  hud.alpha = HUD_ALPHA;
  banner.anchor.set(0.5, 0);
  banner.visible = false;
  app.stage.addChild(hud, banner);

  // Levels and the difficulty ramp count from the last boss kill, so the field doesn't come back at max strength.
  const phaseMs = () => run.timeMs - run.phaseStartMs;
  const level = () => 1 + Math.floor(phaseMs() / 1000 / LEVEL_SECONDS);

  const difficulty = (): Difficulty => {
    const ramp = Math.min(phaseMs() / 1000 / RAMP_SECONDS, 1);

    return {
      maxEnemies: Math.min(START_ENEMIES + level() - 1, MAX_ENEMIES),
      spawnDelayMs: [lerp(SPAWN_DELAY_MIN_MS, ramp), lerp(SPAWN_DELAY_MAX_MS, ramp)],
      idleMs: [lerp(IDLE_MIN_MS, ramp), lerp(IDLE_MAX_MS, ramp)],
      blinkMs: lerp(BLINK_MS, ramp),
      stillMs: lerp(STILL_MS, ramp),
      spin: lerp(SPIN, ramp),
      projectileSpeed: lerp(PROJECTILE_SPEED, ramp),
      armoredChance: lerp(ARMORED_CHANCE, ramp),
      maxArmored: ramp >= 1 ? ARMORED_MAX_PEAK : ARMORED_MAX_EARLY,
    };
  };

  const hudText = () => {
    // Accuracy counts every shot that did damage: kills plus hits on a vulnerable boss.
    const accuracy = run.shots > 0 ? Math.round(((run.kills + run.bossHits) / run.shots) * 100) : 0;
    const boss = getBossStatus();
    const bossLine = {
      normal: `Boss in ${formatTime(boss.bossInMs + 999)}`,
      clearing: "Boss incoming!",
      boss: boss.bossHp > 0 ? `BOSS   HP ${boss.bossHp}/${boss.bossMaxHp}` : "Clear the minions",
    }[boss.mode];
    const lines = [
      `Time   ${formatTime(run.timeMs)}   Level ${level()}   Lives ${run.lives}/${MAX_LIVES}`,
      `Kills  ${run.kills}   Bosses ${run.bosses}   Shots ${run.shots} (${accuracy}%)`,
      `Blocks ${run.blocks}`,
      bossLine,
      `Best   ${formatTime(best.timeMs)} · ${best.kills} kills`,
    ];

    if (last) {
      lines.push(`Last   ${formatTime(last.timeMs)} · ${last.kills} kills`);
    }

    return lines.join("\n");
  };

  const recordShot = () => {
    run.shots += 1;
  };

  const recordKill = () => {
    run.kills += 1;
  };

  const recordBlock = () => {
    run.blocks += 1;
  };

  const recordBossHit = () => {
    run.bossHits += 1;
  };

  const showBanner = (text: string) => {
    banner.text = text;
    bannerMs = BANNER_MS;
  };

  // A boss kill restores one life, up to the starting number.
  const recordBossKill = () => {
    run.bosses += 1;
    run.phaseStartMs = run.timeMs;

    if (run.lives < MAX_LIVES) {
      run.lives += 1;
      showBanner(`Boss down! +1 life (${run.lives}/${MAX_LIVES})`);
    } else {
      showBanner("Boss down!");
    }
  };

  // The pivot was hit: costs a life. Returns whether the run goes on.
  const loseLife = () => {
    run.lives -= 1;

    if (run.lives > 0) {
      showBanner(`Hit! ${run.lives} ${run.lives === 1 ? "life" : "lives"} left`);
    }

    return run.lives > 0;
  };

  // Out of lives: the run ends, its stats are kept as "last", and a new run starts.
  const endRun = () => {
    last = run;
    best.timeMs = Math.max(best.timeMs, run.timeMs);
    best.kills = Math.max(best.kills, run.kills);
    saveBest(best);
    showBanner(`Run over\n${formatTime(run.timeMs)} · ${run.kills} kills`);
    run = newRun();
  };

  const update = (ticker: Ticker) => {
    run.timeMs += ticker.deltaMS;
    bannerMs = Math.max(bannerMs - ticker.deltaMS, 0);

    const text = hudText();

    // Only re-render the text when it changes (about once a second).
    if (hud.text !== text) {
      hud.text = text;
    }

    hud.position.set(HUD_MARGIN, HUD_MARGIN);
    // Below the HUD, so the two never overlap.
    const bannerTop = Math.max(app.screen.height * BANNER_TOP_RATIO, hud.y + hud.height + BANNER_GAP);

    banner.position.set(app.screen.width / 2, bannerTop);
    banner.visible = bannerMs > 0;
    banner.alpha = Math.min(bannerMs / BANNER_FADE_MS, 1);
  };

  app.ticker.add(update);

  return { difficulty, recordShot, recordKill, recordBlock, recordBossHit, recordBossKill, loseLife, endRun };
};
