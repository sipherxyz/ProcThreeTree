# Contributing to TreeGen Studio

This is the Ather Labs / S2 fork of [SamG-Coder/ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) (MIT). Anyone on the S2 team can contribute: artists, designers, engineers and Vesper agents. Every change goes through a pull request. Nobody pushes to `main`.

## Who decides

- **Tin Nguyen** owns direction and releases of the S2 build.
- **Vu Truong Duc** (DevOps) reviews and merges pull requests.
- If you are unsure whether an idea fits, open an issue first.

## What to work on

- Pick an open issue, or open one with the templates in this repo.
- S2 additions (for example **Import GLB** for comparing Unreal and Tripo trees) live in this fork. Fixes to the generators themselves may be offered upstream later; a human decides that, not an agent.
- Do not change the species library, seeds or asset IDs unless the issue says so. Existing presets and seeds must keep producing the same tree.

## Set up

Node 24 and a Chromium or Chrome for the browser tests.

```sh
git clone https://github.com/sipherxyz/ProcThreeTree
cd ProcThreeTree
npm ci
npm run dev        # editor at the URL Vite prints; entry is editor/index.html
```

## Make a change

1. Branch from the latest `main`: `git switch -c <you>/<short-topic>` (agents: `<agent-name>/<short-topic>`).
2. Keep the change small and on one topic. One pull request, one idea.
3. Match the style: Prettier (`.prettierrc`: no semicolons, single quotes, width 105). Run `npx prettier --write <files you changed>`.
4. Add or update a test with the change (see below).
5. If the editor behaves differently for users, update `docs/studio.md` in the same pull request. Add a line to `CHANGELOG.md` only when the maintainer is cutting a release.
6. Open a pull request against `main` with the template filled in.

## Test before you open the pull request

| You changed | Run |
| --- | --- |
| Anything | `npm test` (fast, Node only) |
| Presets, species or thumbnails | `npm run library:stats`, commit the result, then `npm run library:stats -- --check` |
| Editor UI | `npm run build`, then `npm run test:editor` |
| Compare (and Import, once that pull request is merged) | `npm run build`, then `npm run test:editor` (and `npm run test:import` after Import lands) |
| Forest | `npm run build`, then `npm run test:forest` |
| Rendering, LOD, export | `npm run test:gpu` and `npm run test:exports` |

Browser tests use headless Chromium with SwiftShader. Set `CHROME` to the browser path if `chromium` is not on `PATH`; add `CI_NO_SANDBOX=1` when running as root or in a container. Images from the run are written to `dist/test/`. Continuous integration runs all of this on every pull request, and a red check blocks merge.

## What a good pull request says

- What changes for the person using the Studio, in plain words.
- What you ran, with the result (for example `npm test: 86/86`). Say what you did **not** test.
- For anything visible, a screenshot from `dist/test/` or from the running editor.

## Rules for assets and licences

- Everything the Studio generates is procedural. Do not commit scanned or purchased textures, models or fonts.
- Imported models stay in the browser session. Never commit game assets (Kanas or other S2 trees) to this repo.
- Do not commit tokens, keys or the `dist/` folder. `dist/` is ignored.
- `index.html` in the repo root is a generated Pages fallback. Regenerate it with `npm run build:pages` only when you are asked to; do not edit it by hand.

## For agents

Read [AGENTS.md](AGENTS.md) first. It has the same rules in a form that is short enough to keep in context.
