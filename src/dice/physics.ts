import { Body, Box, Plane, Vec3, World } from "cannon-es";
import { DIE_SIZE } from "./die";

const GRAVITY = -30;
const FRICTION = 0.35;
const RESTITUTION = 0.25;

export const createPhysicsWorld = () => {
  const world = new World({ gravity: new Vec3(0, GRAVITY, 0) });

  world.defaultContactMaterial.friction = FRICTION;
  world.defaultContactMaterial.restitution = RESTITUTION;

  // Plane faces +Z by default; turn it so it faces up as the table.
  const table = new Body({ mass: 0, shape: new Plane() });

  table.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(table);

  return world;
};

export const createDieBody = (world: World) => {
  const half = DIE_SIZE / 2;
  const body = new Body({ mass: 1, shape: new Box(new Vec3(half, half, half)) });

  world.addBody(body);

  return body;
};
