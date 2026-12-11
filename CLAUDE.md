# cl-alpha

Browser game client. Vite + TypeScript + Three.js, with cannon-es for physics (`three` and `cannon-es` are the only runtime dependencies).

For how the dice roller works and which file owns what, read the "How a roll works" and "Code map" sections of `README.md` first. Keep the code map and each module's header comment (role, users, closing `Public API:` line) up to date when files or exports change.

## Commands

- `npm run dev`: local dev server
- `npm run typecheck`: `tsc`
- `npm run lint`: eslint
- `npm run build`: Vite build into `dist`
- `npm run preview`: serve the `dist` build locally
- `npm run check`: `typecheck`, `lint`, and `build` in sequence

If `node_modules` is missing, install with `npm ci`. Run `npm run check` (`typecheck`, `lint`, and `build`) before every push (`build` is `vite build`, which doesn't typecheck, and it's what Netlify runs). If they can't run (no network for installs), say so in the report instead of skipping silently.

## Testing

- Test behaviour that can break: rules, edge cases, timing, wiring between parts. Don't write tests that restate a constant, a data table or a one-line mapping.
- While working, run only the tests that cover what changed. Run long suites (the full end-to-end run, every device) once, when the task is mostly done.
- Tag tests that take over about 10 s as `@slow`, with a script that skips them, so iterating stays fast.
- There is no test runner yet (no `test` script). Adding one is a new dev dependency: state the trade-off and ask first.

## Ask, don't assume

- If a request is ambiguous or can be read two ways, ask before acting. Don't guess scope, names, or intent.
- The owner's first language is PT-BR and their English can slip. If wording is unclear, ask instead of interpreting.
- Don't assume state you haven't checked: build status, whether a branch or PR exists, what is on `main`.

## Git workflow

- Never commit or push to `main`. Always work on a branch.
- Branch names are flat, lowercase, hyphenated, with no slashes, and start with `cl-`: `cl-fix-spin-button`, not `fix/spin-button`. The branch name gives the task name in the answer header.
- If the session or harness assigns a branch that breaks this rule (e.g. `claude/<something>`), don't push to it. Use a `cl-<task-name>` branch instead.
- Create new branches from a freshly fetched `origin/main`, never from whatever is checked out, unless the user says otherwise.
- Push after each requested change.
- Never force-push or rewrite history that is already pushed. Never delete remote branches. GitHub deletes head branches automatically after a merge.
- Never commit secrets: `.env` files, tokens, keys.
- Never open a branch on your own initiative. Keep working on the current branch unless the user asks for a new one. If it is unclear whether a request counts as a "new feature", ask.
- Exception: once the last task's PR is merged, a new request starts a new task. Create a new `cl-<task-name>` branch and draft PR for it without asking.

## Pull request lifecycle

| The user says | You do |
|---|---|
| "new branch" or "new feature" | Create the branch, push it, and immediately open a PR from it flagged as **draft**. |
| "ready to merge" | Remove the draft flag. Then wait. Don't merge. |
| An explicit instruction to merge | Check first, then squash-merge and report the production URL. Confirm GitHub auto-deleted the branch; if it didn't, tell the user. Without the instruction, the user merges manually. |

- Before merging, confirm the PR has no conflicts and its Netlify deploy preview is `ready`. If either check fails, don't merge. Report it instead.
- Always squash-merge.
- `main` is protected on GitHub and only changes through PRs. Never try to push to it directly.
- Every PR description is one condensed paragraph, shortened as much as possible, saying what was done. Update it after each push so it stays accurate.
- If the user's wording doesn't clearly match a row above (for example "approved" or "looks good"), ask what they mean.

## Netlify

- `<repo>` below is the repository name, the same as this file's title.
- The template repository (`pixi-claude-template`) has no Netlify site. Only projects made from it are deployed, each to its own site named `<repo>`. Config lives in `netlify.toml` (build `npm run build`, publish `dist`, Node 22).
- Deploys go through PRs: branch deploys are not enabled, so only PRs get a preview.
- PR preview: `https://deploy-preview-<pr-number>--<repo>.netlify.app`
- Production (builds from `main`): `https://<repo>.netlify.app`
- Start every answer with a header: the task name and the PR preview link of the current branch's PR, then the GitHub PR link, then a horizontal rule. The task name is the branch name without `cl-`, in title case. With a working branch but no open PR yet, use the production link and omit the PR line. With no working branch, use the production link. Nothing else in the header: no notes on build status.

  ```md
  Spin Button: https://deploy-preview-3--cl-alpha.netlify.app

  PR: https://github.com/stefanhacks/cl-alpha/pull/3

  ---
  ```

  Keep the blank lines: without them Markdown merges the two link lines into one, and turns the line above `---` into a heading.
- In the template repository there are no Netlify links. The header's first line is the task name alone, or `https://github.com/stefanhacks/pixi-claude-template` with no working branch, and the merge check skips the deploy preview (conflicts and `npm run check` only).
- If the user pastes a failed build log, find the cause first, then fix it.

## Working rules

- Show only changed code unless asked for the full file. Flag risks: performance, breaking changes, browser compatibility.
- Match the existing code style. This codebase is shared by engineers of different levels, so when styles conflict, ask, and prefer the style written by Stefan (the owner, `stefanhacks`).
  - Functions are `const` arrow functions, and object members that are functions are arrow-function properties (`{ update: () => { … } }`), not method shorthand (`{ update() { … } }`). Class methods stay as they are.
- Don't invent APIs, config options, or library functions. If unsure something exists, say so.
- Don't add dependencies without stating the trade-off first. Prefer not adding any.
- Watch for machine-written code in the repo; it may be outdated or written under weak instructions. Verify before building on it.
- Never write or sign anything as the user. Every GitHub action runs through the owner's account, so mark Claude's work as Claude's.
  - Commits carry the Claude `Co-Authored-By` line.
  - PR descriptions, comments, and reviews written by Claude say so (e.g. the Claude Code footer).

## Commit messages

- About 60 characters, lowercase, in the form `<prefix>: <message>`. Example: `wip: adding files to repository`.
- Prefix every commit with one of these contexts:
  - `wip:` commits while the PR is a draft.
  - `add:` commits after the PR leaves draft that fit none of the prefixes below.
  - `fix:` commits focused only on hotfixes and tests.
  - `pcr:` commits added after a review (post code review), including fixes from reviewing agents. Applies whether or not the PR is a draft.
  - `mrg:` the squash-merge commit on `main`, titled after the PR with its number, e.g. `mrg: auto delete branches (#3)`.

## New project from template

When the user asks for a new project, follow these steps in order.

- Template: `stefanhacks/pixi-claude-template`. Keep this line unchanged when renaming a project made from the template, so copies still point at the template.

1. **Name.** Projects are named `cl-<greek letter>`, in this order: `alpha`, `beta`, `gamma`, `delta`, `epsilon`, `zeta`, `eta`, `theta`, `iota`, `kappa`, `lambda`, `mu`, `nu`, `xi`, `omicron`, `pi`, `rho`, `sigma`, `tau`, `upsilon`, `phi`, `chi`, `psi`, `omega`. Use the next free one. If you can't check which names exist, ask the user for the last one used.
2. **Creation link.** Give the user `https://github.com/new?template_owner=stefanhacks&template_name=pixi-claude-template&owner=stefanhacks&name=cl-<letter>`. If the name doesn't pre-fill, the user types it on `https://github.com/stefanhacks/pixi-claude-template/generate`.
3. **Remind the user of the manual steps.** List all of them; Claude can't do these:
   - Create the repository from the link.
   - GitHub access: if the Claude GitHub App only has access to selected repositories, add the new one at https://github.com/apps/claude/installations/select_target.
   - Netlify site: create a site linked to the new repository, named after it, with deploy previews on and branch deploys off.
   - GitHub settings, which a template copy doesn't inherit: branch protection on `main`, auto-delete head branches, squash merging.
4. **Wait.** Do nothing else, and don't test access, until the user confirms every step above is done.
5. **Open a session.** Start a new Claude Code session on `https://github.com/stefanhacks/cl-<letter>` if you have a tool for it. Otherwise tell the user to start one at https://claude.ai/code with that repository selected. Its first message asks it to:
   - Check access: push a `cl-` branch, open a draft PR, and confirm the Netlify deploy preview appears.
   - In that PR, replace the old project name with `cl-<letter>` in `package.json`, `package-lock.json` (`npm install --package-lock-only`), `README.md`, `index.html`, and the `CLAUDE.md` title, leaving every other mention of `pixi-claude-template` in `CLAUDE.md` unchanged.
   - Report anything that failed, naming the manual step it points to.
