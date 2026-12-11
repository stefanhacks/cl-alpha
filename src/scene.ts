// The 3D stage: renderer, scene, lights, table, and a camera placed so the dice look the same size on any screen.
// It also owns the tray (the walled area the dice are thrown in, fitted to what's visible) and the rest centre.
// The table cloth and the shade near the bottom of the screen come from felt.ts.
// main.ts creates the stage once and calls `resize` on window resize; roll.ts reads `tray` and `restCenter`.
// Public API: `Stage`, `createStage`.
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { DIE_SIZE } from "./dice/die";
import type { Tray } from "./dice/physics";
import { createFeltMaterial, createFeltShade, FELT_BACKGROUND } from "./felt";

// Highest device pixel ratio rendered at: sharper screens are drawn at 2x and scaled up, to save fill rate.
const MAX_RESOLUTION = 2;
// Vertical field of view of the camera, in degrees.
const FOV = 35;
// The camera looks down at the table from this angle above the horizontal.
const CAMERA_ELEVATION = (60 * Math.PI) / 180;
// How many die widths fit across the short side of the screen. Higher means smaller dice.
const VIEW_DICE = 5;
// Walls sit this far inside the visible edges, so a die against one is still fully on screen.
const TRAY_MARGIN = 0.2;
// The dice rest, lift and are shown this far below the middle of the table, away from the panel.
const REST_OFFSET = 0.6;
// Side of the square table plane, in world units.
const TABLE_SIZE = 400;

export type Stage = {
  scene: Scene;
  // The current tray. Replaced on every resize, so read it when needed rather than keeping it.
  tray: () => Tray;
  // Where the dice rest between rolls: the middle of the tray, moved down the screen (toward the camera).
  restCenter: () => Vector3;
  // Matches the canvas to the window and refits the camera and tray.
  resize: () => void;
  render: () => void;
};

// Creates the renderer and appends its canvas to the page, so call this before building any DOM overlay.
export const createStage = (): Stage => {
  const renderer = new WebGLRenderer({ antialias: true });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_RESOLUTION));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.appendChild(renderer.domElement);

  const scene = new Scene();

  scene.background = new Color(FELT_BACKGROUND);

  const camera = new PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 500);

  scene.add(new AmbientLight(0xffffff, 0.6));

  const sun = new DirectionalLight(0xffffff, 1.2);

  sun.position.set(3, 8, 4);
  scene.add(sun);

  const table = new Mesh(
    new PlaneGeometry(TABLE_SIZE, TABLE_SIZE),
    createFeltMaterial(renderer.capabilities.getMaxAnisotropy(), TABLE_SIZE),
  );

  table.rotation.x = -Math.PI / 2;
  scene.add(table);

  const shade = createFeltShade();

  scene.add(shade.mesh);

  let tray: Tray = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };

  // Point on the plane at die-top height seen at a screen corner (normalised device coordinates).
  const groundAt = (nx: number, ny: number) => {
    const dir = new Vector3(nx, ny, 0.5).unproject(camera).sub(camera.position);
    const t = (DIE_SIZE - camera.position.y) / dir.y;

    return camera.position.clone().addScaledVector(dir, t);
  };

  // Places the camera so the dice keep the same size on any screen, then fits the tray to what's visible.
  const fitView = () => {
    const aspect = window.innerWidth / window.innerHeight;
    const distance = (VIEW_DICE * DIE_SIZE) / (2 * Math.tan((FOV * Math.PI) / 360) * Math.min(1, aspect));

    camera.aspect = aspect;
    camera.position.set(0, Math.sin(CAMERA_ELEVATION) * distance, Math.cos(CAMERA_ELEVATION) * distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    shade.fit(camera);

    // The view narrows toward the bottom of the screen (nearer the camera), so the bottom corners set the width.
    const bottomLeft = groundAt(-1, -1);
    const top = groundAt(0, 1);

    tray = {
      minX: bottomLeft.x + TRAY_MARGIN,
      maxX: -bottomLeft.x - TRAY_MARGIN,
      minZ: top.z + TRAY_MARGIN,
      maxZ: bottomLeft.z - TRAY_MARGIN,
    };
  };

  fitView();

  return {
    scene,
    tray: () => tray,
    restCenter: () => new Vector3((tray.minX + tray.maxX) / 2, 0, (tray.minZ + tray.maxZ) / 2 + REST_OFFSET),
    resize: () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      fitView();
    },
    render: () => renderer.render(scene, camera),
  };
};
