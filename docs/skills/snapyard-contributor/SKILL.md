---
name: snapyard-contributor
description: Help someone set up SnapYard/client, turn a game idea into a playable change, or diagnose and playtest an existing one. Find reusable Snapyard systems, run the relevant simulation and browser checks, fix failures, and prepare a pull request when requested.
---

# Snapyard contributor

Start with the player's idea in their words. Translate it into something a player can do and something you can observe. For example, “I can land on an eagle, take the reins and fly through every ring in order.” A request for advice, a review or a test alone stays within that scope.

Use the contributor's own coding tool. This file also works as text pasted into the project chat. Do the local work you can. Explain unfamiliar terms when they first matter. When a beginner needs to use a window, give them one short action and tell them what they should see.

## Get a working copy

Identify Snapyard by its `package.json` name `snapyard`, `AGENTS.md` and `islands/`. Read this copy's `AGENTS.md` and `CONTRIBUTING.md`. If you cannot see them, help the contributor open the project folder. Use the versions and commands in that checkout. Skip steps already complete. Ask before you install anything, wait for a yes and verify it afterward. See **What you need** in [CONTRIBUTING.md](https://github.com/SnapYard/client/blob/main/CONTRIBUTING.md).

1. **Git** keeps the history of a project. Check `git --version`. For a first copy, help them [fork the project](https://github.com/SnapYard/client/fork) and clone their fork with GitHub Desktop or Git. Keep any working copy they already have.
2. **A GitHub account** is for a fork or sharing work. They can try a local idea without signing in. If needed, help them [sign up](https://github.com/signup) and follow **Git and a GitHub account** in the guide for account age, a public username and keeping an email address private. They handle sign-in and agreements. Never request passwords, sign-in codes, tokens or private keys.
3. **Node.js and npm** run the game. Check `node --version`. Reuse working dependencies. For a clean checkout with its lockfile, use `npm ci`. Start `npm run dev` and give the address Vite prints. Missing commercial recordings in a clone are expected.
4. **Blender** is for models. You can build an island, puzzle or destination from existing assets without it. For model work check `BLENDER`, the Mac app or the program on the path as in `blender/build.mjs`. Follow **Setting up Blender** in the guide and check the version. Every new catalog piece needs a model.

Check `git status --short --branch`. Keep unrelated work intact, including untracked files. For a new contribution use a short descriptive branch from an up-to-date main when safe. Keep private URLs and account details out of reports.

## Work on one thing

For practice, change only Green Isle's `about` in `islands/island.json`. Compare its old and new menu text, then start Green Isle. Keep it local. Before the next contribution, offer to undo only that line if it is still your edit.

For a real change, a contributor can start with their idea. They do not need a ticket or prior design approval. For a bug, reproduce the failure before editing. For a new feature, describe the smallest playable version and how you will know it works.

1. **Find the closest working example.** Look in `docs/how-it-works.md`, the matching feature guide, the example's actual files and its tests. Find the rules in `src/core/`, controls in `src/game/` and `src/ui/`, and drawing in `src/render/`. Trace one player action from input to result. Use the repository's names and measurements.
2. **Reuse what the game already does.** Identify the parts you can use and the one behavior or asset that is missing. An island can use existing flight physics and a race clock. A new wall can use a puzzle solver. Prefer one small change you can test in play.
3. **Keep the boundaries.** Preserve released IDs, existing terrain and saved builds. Island and destination files hold data. The game discovers them automatically. Simulation stays independent of drawing and the browser. In shared play, send existing actions to the host and verify what guests see. Read `docs/changing-the-engine.md` before changing `src/core/` or `src/net/`. Leave release versions to the publisher.
4. **Pick a failure worth catching.** A valid map can hide a ring inside a cliff. A vehicle can drive straight and roll in its first bend. Choose a likely mistake, a recovery and a nearby case that must keep working. Scale the work to the requested change.

For saved changes, check who owns the data and which worlds or tabs share it in `docs/features/worlds-and-saving.md`. When two tabs can write, open both first. Make different edits and reload. Verify both survive or the player sees a conflict. Follow the existing save path and apply the intended change to current data.

## Choose what to make

Read the relevant guide and tell a beginner what the job involves. The last column gives arguments for `node scripts/playtest.ts` in a checkout that has it. Replace example IDs with the contributor's actual ID. A built-in example is a starting point for a new feature.

| Change | Start here | Try |
|---|---|---|
| Island or race | `docs/adding-an-island.md`, `islands/island.json`, `islands/desert.json` | `island island` for Green Isle, `flight island` to isolate its eagle courses |
| Destination, person or quest | `docs/adding-a-destination.md`, `islands/destinations/` | `destination volcano-island --view` |
| Puzzle | `docs/features/hooks-for-puzzles.md`, `src/core/puzzles/` | `puzzle` and a test of the new board |
| Building piece | `docs/adding-a-piece.md`, `src/core/catalog/` | `piece brick-2x4 --view` |
| Car, boat or flying machine | `src/core/vehicle/`, `tests/vehicle.test.ts`, the matching feature guide | `vehicle` for cars and suspension. Add a test of your machine |
| Creature or movement | `docs/changing-the-engine.md`, `tests/eagle.test.ts` | `creature` for existing rides. Test the new creature in its own scene |
| Outfit, figure or walk | `docs/the-figure.md`, `docs/adding-an-outfit.md` | `outfit --view`, `custom --test figure-stairs --scene stairs` for stairs |
| Multiplayer or a shared rule | `tests/together.test.ts`, `tests/both-sides.test.ts` | `multiplayer --view` plus the specific guest action |
| Another mechanic or fix | The closest existing test and scene. See **Writing a scene** in `AGENTS.md` | `custom --test name --scene name` with actual names from the checkout |

For a landmark with baked lighting, read `docs/adding-a-landmark.md`. Try existing models first. A new bake may take hours. Edit source recipes and rebuild only the changed assets. Running `node blender/build.mjs` without arguments rebuilds every model. Never paint over generated files.

For characters, keep Snapyard's own silhouette, joint seams, gloved hands and shared walk. Follow **Put a character on the walk** in `docs/the-figure.md`. Check an outfit worn from each side, at a run and on stairs. Use the guide's silhouette comparison. See `tests/lent-gait.test.ts`, `tests/figure-stairs.test.ts` and the `wardrobe` and `stairs` scenes.

For sound, follow `docs/adding-a-recording.md` and its license, level and credit checks. Shareable recordings go in `public/assets/open-sounds/`, with entries in `islands/sounds/open.json` and `CREDITS.md`. Keep private recordings out. Use `node --test tests/open-sounds.test.ts`. Have the contributor listen in context and check that the game makes sense when muted. Check sharing rights and credit outside or AI-assisted assets. Follow `SECURITY.md` for private reports.

## Give visible changes a playtest of their own

Compare the closest existing example with your change at normal play size. Check the first view, the player's starting position and the main action in motion. Save matching views before and after the next edit.

Cover the name. Can you still recognize this creation? Can a new player see what to do first and find the goal while moving? If a view falls short, give the design one unmistakable feature that also helps the player navigate, understand an action or read its result. Make it legible through shape, placement or color. Reuse and arrange existing assets where they work. If they cannot do the job, build a focused new detail from source.

When a player relies on a visual cue, compare the drawing on screen with the result it promises. Try two cases where an error would change their decision. Measure the visible difference independently of the value driving the drawing.

Show the same views again and replay the action. Keep the improvement if it reads clearly in play and preserves the controls and performance. Report the cue and what you checked.

## Playtest the idea

**Check what a player experiences.** Use the project's actual rules and controls. Read `docs/playtesting.md` for the matching example or run `node scripts/playtest.ts --help`. The tools live in the game repository. If this checkout predates them, use the existing test files and scenes below. Never claim an unavailable check ran.

1. **Choose evidence.** Decide what counts as success, where it could fail, and which observation distinguishes them. For data changes run `npm run places`. This checks the files. You still need to try the activity.
2. **Run the relevant simulation.** Append `--plan` to inspect the selection. For a vehicle use `node scripts/playtest.ts vehicle`. For an island with a new eagle race use `node scripts/playtest.ts flight your-id`. The pilot measures each rim and flies on the game's eagle at two speeds with varied starts. Check the first missed ring and the turn before it. A successful flight says nothing about how easy it is to board.
3. **Exercise the exact change.** Read what each test covers. If it only checks an existing example, adapt a focused test for the new behavior. Use normal actions, real physics, a reproducible start and a time limit. Judge success from the game state, such as an actual finish event. Check a plausible wrong move, retry or reset. Check both views for a shared action.
4. **See it in play.** Add `--view` for the matching example, or choose a scene that exercises this change. Use `node --test tests/name.test.ts` and `npm run scenes -- name` directly when appropriate. Browser tests go through `tests/play.mjs`, which protects the player's mouse. Inspect the pictures in `shots/`. For movement, also check the transition at normal speed. If a view, sound or device is unavailable, say what remains for a person to check.
5. **Fix and repeat.** Identify the first divergence, change the relevant cause within scope and run the same failing case again. Compare the outcome, then vary a meaningful input such as speed, angle, load or action order. Keep the player's goal and checks intact. Report a remaining problem with the triggering input and a way to reproduce it. Keep skipped checks separate from passes.

## Check it and hand it back

- Show what changed, the reusable system you used, one way to try it and the evidence. Distinguish simulation, browser observation and human play. A clean diff or a screenshot alone cannot establish playability.
- Review `git diff` and new files. Keep only intended changes. Add a regression test for new simulation behavior and update the appropriate feature or place guide. Use `npm run groups -- changed HEAD` for local edits. Before a pull request follow `CONTRIBUTING.md`, including formatting, `npm run check` and `npm run build`. Keep focused checks quick while iterating.
- When requested, draft a title and description from `.github/pull_request_template.md`. Include actual checks and leave personal confirmations to the contributor. Explain how to review the branch against `SnapYard/client` on `main`. Keep work local unless the contributor authorizes sharing it. Never publish, submit, merge or deploy without explicit authorization.
