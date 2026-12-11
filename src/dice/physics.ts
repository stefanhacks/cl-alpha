import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from "cannon-es";
import { DIE_SIZE } from "./die";

const GRAVITY = -60;
// Felt-like table: dice grip and tumble instead of sliding. Walls give back about half the speed.
const TABLE_FRICTION = 0.25;
const TABLE_RESTITUTION = 0.35;
const WALL_FRICTION = 0.2;
const WALL_RESTITUTION = 0.55;
const DAMPING = 0.1;
const WALL_THICKNESS = 1;
const WALL_HEIGHT = 6;
const SLEEP_SPEED = 0.15;
const SLEEP_TIME = 0.25;

// Inner edges of the walls, on the table plane.
export type Tray = { minX: number; maxX: number; minZ: number; maxZ: number };

export type DiceWorld = { world: World; dice: Body[]; walls: Set<Body> };

const diceMaterial = new Material("dice");
const wallMaterial = new Material("wall");

const addWall = (world: World, x: number, z: number, hx: number, hz: number) => {
  const wall = new Body({ mass: 0, shape: new Box(new Vec3(hx, WALL_HEIGHT / 2, hz)), material: wallMaterial });

  wall.position.set(x, WALL_HEIGHT / 2, z);
  world.addBody(wall);

  return wall;
};

// A closed tray: table plus four invisible walls that stand the whole time.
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

  const half = WALL_THICKNESS / 2;
  const cx = (tray.minX + tray.maxX) / 2;
  const cz = (tray.minZ + tray.maxZ) / 2;
  const hx = (tray.maxX - tray.minX) / 2 + WALL_THICKNESS;
  const hz = (tray.maxZ - tray.minZ) / 2 + WALL_THICKNESS;
  const walls = new Set([
    addWall(world, tray.minX - half, cz, half, hz),
    addWall(world, tray.maxX + half, cz, half, hz),
    addWall(world, cx, tray.minZ - half, hx, half),
    addWall(world, cx, tray.maxZ + half, hx, half),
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
