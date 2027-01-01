# Playtest a contribution

What can someone do in the game now? Choose one action you can repeat, what you expect to see, and one plausible mistake. Try both. For a new race, start outside the course, take the reins and finish all the gates. Then miss a turn and try to get back on course.

The [contributor skill](skills/snapyard-contributor/SKILL.md) works with any coding agent that can use the project files. The tools below also work without an agent. Run them from the game folder after [setup](../CONTRIBUTING.md#what-you-need).

## Start small

```sh
node scripts/playtest.ts --help
node scripts/playtest.ts vehicle --plan
node scripts/playtest.ts vehicle
node scripts/playtest.ts vehicle --view
```

The plan lists what will run. By default you get tests of the game in Node. Add `--view` to build and run the matching scene through Snapyard's browser runner. It keeps your mouse free. Open the new pictures in `shots/`. A skipped scene leaves that behavior unverified.

Pick the closest row. Replace example IDs with your own. An island's ID is the name of its JSON file without the extension. Green Isle's ID is `island`.

| After `node scripts/playtest.ts` | What gets exercised                                                                                                                                        | What to check yourself                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `island island`                  | Map checks, island files, a roadster lap if there is a road and course checks if there are races. The browser searches for the named island and starts it. | Walk from spawn to the first activity. Check the view, a wrong turn and the return trip. |
| `flight island`                  | Map checks and the eagle pilot below. The browser opens the island so you can see the starting view.                                                       | Can a new player board, find the start and rejoin after a miss?                          |
| `destination volcano-island`     | Destination and border checks. The browser visits the named destination and tries its activities.                                                          | Travel there from the mainland. Come back after earning a reward.                        |
| `piece brick-2x4`                | Model, search and undo tests. The browser looks for that piece and tries to place it.                                                                      | Rotate, connect, try an overlap, undo, save and reload with a second piece attached.     |
| `vehicle`                        | Existing cars, machines and suspension. The browser drives the starter car.                                                                                | Use your vehicle. Brake, reverse, take a bend at speed and recover from a crash.         |
| `creature`                       | The existing eagle and worm tests. The browser tries the eagle.                                                                                            | Add a test of your creature. Try a blocked approach, loss of the target and recovery.    |
| `puzzle`                         | Puzzle rules, the pairs solver, doors and shared play. The browser visits the temple's wall of pairs.                                                      | Solve your board through the player controls. Try a shortcut, reset and solve again.     |
| `outfit`                         | Appearance, figure wear and emotes. The browser opens the wardrobe.                                                                                        | Look at the new outfit from both sides, on stairs and while holding something.           |
| `multiplayer`                    | Shared state, host and guest updates. The browser runs a local multiplayer scene.                                                                          | Join during the new action, disconnect and come back. Compare both views.                |

`--view` takes test pictures without replacing menu artwork. To make the actual menu image for a new island, follow [Add an island](adding-an-island.md#make-one). The island tests expect that image. During early iterations use `npm run places` or `flight` for an eagle route.

## Test your exact change

Existing tests check what they name. A passing car test tells you nothing about a new boat. Find a relevant example in `tests/` or `tests/scenes/` and check which world, actions and ending it actually uses. For example, the following runs a simulation and a browser scene for climbing stairs.

```sh
node scripts/playtest.ts custom --test figure-stairs --scene stairs
```

Use `--test` with the name of a file in `tests/`, leaving off `.test.ts`. It adds that file to the selected tests. Use `--scene` with a registered scene name to run it in place of the default view. You can repeat either option. Use `custom` for just the names you supply.

When the new behavior lacks coverage, adapt a small [browser scene](../AGENTS.md#writing-a-scene) or simulation test. For a regression capture a failing case first. Use the game's normal actions and check a result that matters to a player. For a puzzle, check that a wrong move leaves the door shut and that solving it opens the door. Give the test a fixed start and a time limit. Keep simulation, browser and hands-on results distinct.

## Check a flight

`node scripts/playtest.ts flight island` uses the actual terrain, eagle movement and race timer in your checkout. It runs locally without changing a save or rewriting the map.

- The map check looks for errors in the files. A valid ring can still cross a hillside.
- The tool samples the lower arc of every eagle ring at 201 positions across its diameter. Both arcs share the same ground. The smallest vertical gap above land or water must be positive. A number close to zero deserves a closer look. The sample can miss a narrow peak between points, buildings and trees.
- For each course and each eagle, a mounted pilot aims at successive ring centers. It tries 12 delays before steering, from zero to three seconds, at cruise and with boost on straight stretches. The game's clock decides whether a crossing counts. Each try ends at a finish, a missed approach, a restart, a different course or three minutes.
- If a rim touches the ground or a course has no simulated finish, the command exits with an error. Partial results are reported so you can inspect specific turns. A pilot can miss a route a human can fly. Decide how forgiving the course should be, then play it.
- A negative gap suggests raising a ring or moving it away from the slope. If the gaps are clear and the pilot misses, inspect the approach from the previous gate and the turn toward the next one. Changing one gate can turn both neighbors.

For a review, try a change in memory. This example raises the second ring of Green Isle’s first course by two meters for one comparison. The original file stays untouched.

```sh
node --input-type=module <<'JS'
import { islandOf } from './src/core/island.ts'
import { reportFlights } from './scripts/playtest/flight.ts'

const original = islandOf('island')
const trial = structuredClone(original)
trial.courses[0].gates[1][1] += 2
reportFlights(original)
reportFlights(trial)
JS
```

## Hand back the evidence

After a fix, run the same inputs again, then change one factor such as approach speed, load or direction. Keep any checks that protect against a regression. Include a short result in the review, for example “The rings cleared the terrain, but boost missed the fourth turn. After widening the approach, the pilot finished 12 of 12 at each speed. Boarding still needs a human try.”

These focused runs complement the [checks before a pull request](../CONTRIBUTING.md#before-you-open-a-pull-request). Keep unrelated work out of the diff and leave publishing to the contributor.
