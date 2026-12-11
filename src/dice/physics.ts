/**
 * The cannon-es world a throw is simulated in: a table, four walls around the tray, and the dice bodies.
 *
 * Public API:
 * - `Tray`: the playable rectangle on the table, chosen by the app.
 * - `DiceWorld`: what `createDiceWorld` returns.
 * - `createDiceWorld(tray, count)`: a fresh world with `count` dice bodies, not yet positioned.
 *
 * Used only by `throw.ts`, which builds a new world per simulated throw and steps it off-screen.
 * Units: world units (a die is `DIE_SIZE` = 1 wide), seconds, mass 1 per die. The table is the y = 0 plane.
 */
import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from "cannon-es";
import { DIE_SIZE } from "./die";

// --- Tuning ------------------------------------------------------------------------------------------------------
// Gravity along y, in world units / s². Strong, so dice the size of 1 unit fall and settle briskly.
const GRAVITY = -60;
// Felt-like table: dice grip and tumble instead of sliding. Also the default for die-die contacts.
const TABLE_FRICTION = 0.25;
const TABLE_RESTITUTION = 0.35;
// Die-wall contacts: walls give back about half the speed.
const WALL_FRICTION = 0.2;
const WALL_RESTITUTION = 0.55;
// Linear and angular damping of each die (cannon-es fraction lost per second).
const DAMPING = 0.1;
// Wall size in world units. Walls are invisible and tall enough that no die clears them.
const WALL_THICKNESS = 1;
const WALL_HEIGHT = 6;
// A die falls asleep after moving slower than SLEEP_SPEED (units/s) for SLEEP_TIME seconds.
const SLEEP_SPEED = 0.15;
const SLEEP_TIME = 0.25;

/** Inner edges of the walls on the table plane, in world units. */
export type Tray = { minX: number; maxX: number; minZ: number; maxZ: number };

/** A simulation world: `dice` in creation order, and the four wall bodies (to tell wall hits apart). */
export type DiceWorld = { world: World; dice: Body[]; walls: Set<Body> };

const diceMaterial = new Material("dice");
const wallMaterial = new Material("wall");

// A static box wall centred at (x, z) with half extents hx, hz, standing on the table.
const addWall = (world: World, x: number, z: number, hx: number, hz: number) => {
  const wall = new Body({ mass: 0, shape: new Box(new Vec3(hx, WALL_HEIGHT / 2, hz)), material: wallMaterial });

  wall.position.set(x, WALL_HEIGHT / 2, z);
  world.addBody(wall);

  return wall;
};

/**
 * A closed tray: table plus four invisible walls whose inner faces sit on the `tray` edges, and `count`
 * die bodies at the origin with no velocity. Sleeping is enabled; the caller positions, throws and steps.
 */
export const createDiceWorld = (tray: Tray, count: number): DiceWorld => {
  const world = new World({ gravity: new Vec3(0, GRAVITY, 0), allowSleep: true });

  world.defaultContactMaterial.friction = TABLE_FRICTION;
  world.defaultContactMaterial.restitution = TABLE_RESTITUTION;
  world.addContactMaterial(
    new ContactMaterial(diceMaterial, wallMaterial, { friction: WALL_FRICTION, restitution: WALL_RESTITUTION }),
  );

  // Plane faces +Z by default; turn it so it faces up as the table.
  const table = new Body({ mass: 0, shape: new Plane() });

  table.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(table);

  // Each wall reaches one thickness past the tray at both ends, so the corners are closed.
  const halfThickness = WALL_THICKNESS / 2;
  const centerX = (tray.minX + tray.maxX) / 2;
  const centerZ = (tray.minZ + tray.maxZ) / 2;
  const halfSpanX = (tray.maxX - tray.minX) / 2 + WALL_THICKNESS;
  const halfSpanZ = (tray.maxZ - tray.minZ) / 2 + WALL_THICKNESS;
  const walls = new Set([
    addWall(world, tray.minX - halfThickness, centerZ, halfThickness, halfSpanZ),
    addWall(world, tray.maxX + halfThickness, centerZ, halfThickness, halfSpanZ),
    addWall(world, centerX, tray.minZ - halfThickness, halfSpanX, halfThickness),
    addWall(world, centerX, tray.maxZ + halfThickness, halfSpanX, halfThickness),
  ]);

  const dice = Array.from({ length: count }, () => {
    const body = new Body({
      mass: 1,
      shape: new Box(new Vec3(DIE_SIZE / 2, DIE_SIZE / 2, DIE_SIZE / 2)),
      material: diceMaterial,
      linearDamping: DAMPING,
      angularDamping: DAMPING,
      sleepSpeedLimit: SLEEP_SPEED,
      sleepTimeLimit: SLEEP_TIME,
    });

    world.addBody(body);

    return body;
  });

  return { world, dice, walls };
};
