# AGENTS.md (TreeGen Studio)

Instructions for AI agents working in this repo. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md). `CLAUDE.md` points here.

## Rules

- Work on a branch named `<agent-name>/<short-topic>` and open a pull request to `main`. Never push to `main`, never force-push someone else's branch, never merge your own pull request.
- Name yourself in the pull request body ("opened by <agent>") and name the person who asked.
- Keep the change to one topic. Do not reformat files you did not change.
- Do not change species, seeds or asset IDs unless the issue asks. A saved recipe must still produce the same tree.
- Never commit game assets, purchased textures, tokens, `dist/` or `node_modules/`.
- Do not edit the root `index.html` or `editor/library-stats.json` by hand. They are generated (`npm run build:pages`, `npm run library:stats`).
- Do not claim a test passed unless you ran it. Report the command and the result. Say what you did not run.

## Map

- `src/` is the library (`threejs-tree-gen`): tree, plants, rocks, foliage, bark, LOD, impostors, forest. Pure JS, no DOM.
- `editor/` is the Studio UI. Entry `editor/index.html`, logic in `editor/app.js`; `editor/compare.js` is Compare A/B; `editor/library.js` the library panel.
- `test/*.test.js` run in Node (`npm test`). `test/*.js` without `.test` are browser fixtures started by `test/gpu.js`.
- `docs/` is the user guide (`studio.md` is the editor guide). `scripts/` has `library-stats.js` and `release.js`.

## Commands

```sh
npm ci
npm test                          # Node tests, fast
npm run build                     # dist/TreeGen.html and dist/ site; run before any browser suite
npm run test:editor               # editor, growth, mobile, impostors (desktop + mobile), effects
npm run test:forest               # forest and workspace tools
npm run test:gpu                  # rendering: base, --lods, --conditions, --advanced
npm run test:trace                # path trace
npm run test:formats              # round trip, rig, rig and Roblox panels on mobile
npm run test:models-1             # whole-plant exports, shard 1/3 (also -2, -3; test:exports runs all)
npm run test:bridge               # engine bridge
npm run test:guide                # user guide
npm run test:studies              # Studies, desktop and mobile (not in CI)
npx prettier --write <files>      # no semicolons, single quotes, width 105
```

Browser suites need Chromium (`CHROME=/path`, `CI_NO_SANDBOX=1` if root).
Upstream is [SamG-Coder/ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree). We sync by fast-forwarding `main` from upstream, then rebasing our branches; our S2-only features (Import GLB) are the only commits we carry on top.

Browser fixtures write screenshots to `dist/test/`. Look at them before you say a UI change works.

## Before you open the pull request

1. `npm test` passes.
2. The browser suite for the area you touched passes (table in CONTRIBUTING.md).
3. User-visible change: `docs/studio.md` updated.
4. Pull request template filled in, including "Not tested".

## Publishing the Studio to Vesper

The shared Site `s2-treegen-studio` serves `dist/TreeGen.html` as `index.html`. Do not overwrite it from a feature branch. Publish only after the pull request is merged, and only on request from Tin Nguyen, Tung Nguyen or Vu Truong Duc.
