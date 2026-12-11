# cl-alpha

Browser dice roller built with Vite, TypeScript, Three.js and cannon-es.

## How a roll works

The result is chosen first (RNG or the panel's value pickers). The motion only shows it:

1. **Search** (`src/dice/throw.ts`, `searchThrow`): one throw of both dice is simulated off-screen with cannon-es from where the dice will be held, in a random direction that leaves room to fly a few frames before a wall (on a narrow portrait tray, along its length), and one pose per 1/60 s frame is recorded until they stop. Throws that end tilted, still move after 2 s (a die leaning on a wall), hit no wall, or touch something within 6 frames are rejected (the last two rules are dropped after 30 attempts). Still frames at the end, while the dice fall asleep, are cut. Usually the first attempt is kept, in a few ms.
2. **Relabel** (`relabelThrow`): a cube looks the same after any of 24 rotations, and turning a die by one of them doesn't change how it moves. For each die, the smallest such turn that puts the chosen value on the face that landed up is blended into the first frames of flight, finishing before the die touches anything, while it spins too fast for the turn to show.
3. **Lift → throw → present** (`src/roll.ts`): the dice rise a little where they lie, the recorded frames play back, and the stopped dice slide to the middle, squared to the camera.

Every device shows the same recorded motion; nothing is simulated live on screen.

## Code map

| File | Owns |
|---|---|
| `src/main.ts` | Entry point: wires the modules below and runs the frame loop. |
| `src/scene.ts` | Renderer, scene, lights, camera, and the tray (walled area fitted to the visible table). |
| `src/felt.ts` | Procedural poker felt for the table (canvas texture drawn at startup, no image files) and the shade that darkens the bottom of the screen. |
| `src/roll.ts` | The two dice meshes and the roll state machine (search, lift, throw, present). |
| `src/ui.ts` | DOM overlay: Roll button (bottom centre) and controls panel (Forced result: Random or a value per die; Pin dice in place). Styles in `src/style.css`. |
| `src/shake.ts` | Shake to roll via the device motion sensor: always on where available (iOS asks on the first tap). |
| `src/dice/die.ts` | Die mesh (loaded from `src/assets/die.glb`), face table (value ↔ side), and rotation helpers (rest, squared, relabel turn). |
| `src/assets/` | The die model and `CREDITS.md` for it. |
| `src/dice/physics.ts` | cannon-es world for one simulated throw: table, walls, dice bodies, materials. |
| `src/dice/throw.ts` | Throw search and relabelling (steps 1 and 2 above). |
| `src/dice/pose.ts` | `Pose` (plain position + quaternion) and helpers shared by the physics and the playback. |

Units: world units where a die is 1 wide, the table is y = 0, angles in radians, time in ms unless a name says otherwise. Each module starts with a `//` header comment: its role, who uses it, then a closing `Public API:` line (except `main.ts`, the entry point); tuning values are named constants at the top of each file.

## Requirements

Node 22 (see `.nvmrc`).

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build into `dist` |
| `npm run preview` | Serve the `dist` build locally |
| `npm run typecheck` | `tsc` |
| `npm run lint` | ESLint |
| `npm run check` | Typecheck, lint and build, in that order |

## Deploys

The template itself isn't deployed. Each project made from it gets its own Netlify site named after its repository, which builds `main` and every PR (`netlify.toml`); branch deploys are off:

- Production (`main`): `https://<repo>.netlify.app`
- PR preview: `https://deploy-preview-<pr-number>--<repo>.netlify.app`

## License

[Unlicense](LICENSE) (public domain).
