# pixi-claude-template

Browser game client built with Vite, TypeScript and Pixi.js (the only runtime dependency).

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
