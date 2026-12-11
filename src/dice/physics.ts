import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from "cannon-es";
import { DIE_SIZE } from "./die";

const GRAVITY = -30;
// Low friction and high bounce let a die carry its speed across the table and rebound off the sides.
const FRICTION = 0.02;
const RESTITUTION = 0.7;
const WALL_RESTITUTION = 1;
const START_X = -0.8;
const START_Y = 1.2;
const START_Z = 0.9;
// Invisible walls keep the dice inside the view. Inner edges sit at x = ±1.5 and z = ±1.5.
export const WALL_INNER = 1.5;
const WALL_THICKNESS = 0.5;
const WALL_HEIGHT = 2;

const diceMaterial = new Material("dice");
const wallMaterial = new Material("wall");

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
  // Walls bounce more than the table does, so dice rebound off the sides.
  world.addContactMaterial(
    new ContactMaterial(diceMaterial, wallMaterial, { friction: FRICTION, restitution: WALL_RESTITUTION }),
  );
  // Right, front and back walls stand from the start. The left wall is raised later (see raiseLeftWall).
  const walls: [number, number, number, number, number, number][] = [
    [offset, WALL_HEIGHT, 0, half, WALL_HEIGHT, WALL_INNER + WALL_THICKNESS],
    [0, WALL_HEIGHT, offset, WALL_INNER + WALL_THICKNESS, WALL_HEIGHT, half],
    [0, WALL_HEIGHT, -offset, WALL_INNER + WALL_THICKNESS, WALL_HEIGHT, half],
  ];

  for (const [x, y, z, hx, hy, hz] of walls) {
    const wall = new Body({ mass: 0, shape: new Box(new Vec3(hx, hy, hz)) });

    wall.position.set(x, y, z);
    wall.material = wallMaterial;
    world.addBody(wall);
  }

  return world;
};

// Raises the left wall once the dice have reached the right side, so they rebound off it too.
export const raiseLeftWall = (world: World) => {
  const half = WALL_THICKNESS / 2;
  const wall = new Body({ mass: 0, shape: new Box(new Vec3(half, WALL_HEIGHT, WALL_INNER + WALL_THICKNESS)) });

  wall.position.set(-(WALL_INNER + half), WALL_HEIGHT, 0);
  wall.material = wallMaterial;
  world.addBody(wall);
};

export const createDieBody = (world: World) => {
  const half = DIE_SIZE / 2;
  const body = new Body({ mass: 1, shape: new Box(new Vec3(half, half, half)), material: diceMaterial });

  world.addBody(body);

  return body;
};

// Starts a die from the left side of the table with a random spin and throw.
export const throwDie = (body: Body, index: number) => {
  // Thrown from the left, toward the right wall.
  body.position.set(START_X, START_Y, index === 0 ? -START_Z : START_Z);
  // Starts flat and without spin, so a die meets the walls face-on and rebounds cleanly.
  body.quaternion.set(0, 0, 0, 1);
  body.velocity.set(random(7, 8), random(1, 2), 0);
  body.angularVelocity.set(0, 0, 0);
  body.wakeUp();
};
