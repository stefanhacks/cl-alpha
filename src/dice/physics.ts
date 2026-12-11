import { Body, Box, Plane, Vec3, World } from "cannon-es";
import { DIE_SIZE } from "./die";

const GRAVITY = -30;
const FRICTION = 0.35;
const RESTITUTION = 0.4;
const START_X = -1.2;
const START_Y = 2.2;
// Invisible walls keep the dice inside the view. Inner edges sit at x = ±1.5 and z = ±1.5.
const WALL_INNER = 1.5;
const WALL_THICKNESS = 0.5;
const WALL_HEIGHT = 2;

const random = (min: number, max: number) => min + Math.random() * (max - min);

export const createPhysicsWorld = () => {
  const world = new World({ gravity: new Vec3(0, GRAVITY, 0) });

  world.defaultContactMaterial.friction = FRICTION;
  world.defaultContactMaterial.restitution = RESTITUTION;

  // Plane faces +Z by default; turn it so it faces up as the table.
  const table = new Body({ mass: 0, shape: new Plane() });

  table.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(table);

  const half = WALL_THICKNESS / 2;
  const offset = WALL_INNER + half;
  const walls: [number, number, number, number, number, number][] = [
    [offset, WALL_HEIGHT, 0, half, WALL_HEIGHT, WALL_INNER + WALL_THICKNESS],
    [-offset, WALL_HEIGHT, 0, half, WALL_HEIGHT, WALL_INNER + WALL_THICKNESS],
    [0, WALL_HEIGHT, offset, WALL_INNER + WALL_THICKNESS, WALL_HEIGHT, half],
    [0, WALL_HEIGHT, -offset, WALL_INNER + WALL_THICKNESS, WALL_HEIGHT, half],
  ];

  for (const [x, y, z, hx, hy, hz] of walls) {
    const wall = new Body({ mass: 0, shape: new Box(new Vec3(hx, hy, hz)) });

    wall.position.set(x, y, z);
    world.addBody(wall);
  }

  return world;
};

export const createDieBody = (world: World) => {
  const half = DIE_SIZE / 2;
  const body = new Body({ mass: 1, shape: new Box(new Vec3(half, half, half)) });

  world.addBody(body);

  return body;
};

// Starts a die from the left side of the table with a random spin and throw.
export const throwDie = (body: Body, index: number) => {
  body.position.set(START_X, START_Y, index === 0 ? -0.6 : 0.6);
  body.quaternion.setFromEuler(random(0, Math.PI * 2), random(0, Math.PI * 2), random(0, Math.PI * 2));
  body.velocity.set(random(4.5, 6.5), random(1, 2.5), random(-1.2, 1.2));
  body.angularVelocity.set(random(-35, 35), random(-35, 35), random(-35, 35));
  body.wakeUp();
};
