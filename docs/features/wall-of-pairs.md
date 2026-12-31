# The wall of pairs

Inside the [Sunstone Temple](riding-to-the-sunstone-temple.md), seven pairs of sun-stones stand on a dark wall.
Join each pair with a path of sun tiles in its own color.
A path is one tile wide, and paths never cross.
Each sun tile has a groove, and a pair is joined only when the groove runs unbroken from one stone to the other: a straight tile where the path is straight, a corner where it turns, each turned the right way.
Point at a stone and press C to get a sun tile in its color, C again for the corner, and C once more for the straight tile.
Tiles of the right color whose groove is broken light nothing, and the game says that the groove is broken.
Both stones of a pair have the same sign in their hearts, for players who cannot tell the colors apart.
When two stones are joined they blaze up and throw rays, and light runs along the path from one to the other and stays there, glowing softly.
Break the path and it fades.
When every stud has the color that the only solution needs and every groove runs through, light gathers from all the paths in the middle and goes out over the wall as a ring of gold.
Then the stone door beside it sinks into the floor over four seconds.
The vault is then open, for everybody there.
Sahra, who stands in the hall, says how many studs are still dark.
When none is and the wall still sleeps, she says to look for a strayed color or a broken groove, and never which.
The pieces of the wall itself cannot be taken, moved or broken, and yours can.

Once solved it stays solved, whatever is taken out again.
Only **Start over** puts the wall up fresh and shuts the door.
The door never shuts on anybody: while somebody is in the vault, or stands over the slot it comes up through, it stays down, and if it is on its way up it goes down again.

- `src/core/puzzles.ts` puts up a puzzle and checks it, whichever kind it is, and refuses a kind that it does not know.
  `src/core/puzzles/` has the kinds: `pairs.ts`, `molds.ts`, `mosaic.ts` and `hoist.ts`, with `wall.ts` for what they share and `paths.ts` for the solver that proves there is one solution.
  `stock` in `src/core/pit.ts` puts it up on a new island.
  Its pieces are marked `kept`, which is what protects them; the mark is saved and sent with them.
- A hoist is the kind that is not a wall: a rail to hang lifting pieces on, and a lever.
  `src/core/puzzles/hoist.ts` has its rules and its sums (`judge`, `solve`), `rig.ts` reads one rail as it stands, with what is on it and what the lever would do, and `hoists.ts` is all of them in a world (`sim.puzzles.hoists`): it refuses what may not go on a rail, and its lever is the act `pull`, decided by whoever runs the world.
  What counts is read from what stands on the rail, so nothing about it is saved.
  The lever sends everybody the event `pull` with what it did (`short`, `over`, `tilt` or `up`) and what was on the rail.
  `up` solves the puzzle and takes the rail and the lifting pieces out of the world in the same act: `src/render/world/hoist.ts` draws them going up with the door that `rises` and then giving out where they are: balloons draw their envelopes in and stones go dark.
  The bare rail stays on the raised thing.
  A hoist whose file has `looks` (`looks.ts`) is made with models of a pack: `src/render/world/rigs.ts` draws its lever, chains, stops and latches, and its dial and balance, which read the same `lift` and `off` as the read-out.
  What a wrong try looks like is `swayOf` in `rig.ts`, and it is only drawn: `sim.bodyPose` asks `hoists.drawn` where the pieces that are fixed to a rail are shown.
  `src/game/rigging.ts` has the keys and the read-out (`src/ui/hoist.ts`), and `HOIST` in `src/audio/wall.ts` has a sound for each thing the lever does.
- `src/core/solving.ts` counts the right studs and looks which pairs are joined, whenever something is built.
  A cell has a color when all its studs are covered in it, and two stones are joined when cells of their color lead from one to the other.
  Everybody works this out for themselves from what is built, so no message is sent about it.
  Only whoever runs the world says that a puzzle is solved.
- `sim.puzzles.listeners` hear `linked`, `unlinked` and `solved` as they happen.
  What was so already when you came, or when a save was loaded, is not reported.
  `src/audio/wall.ts` listens there.
- `src/render/world/pairs.ts` draws the light, over whatever is built, with one call each for the paths, the stones, the floor and the finale.
  All of it follows from the time at which each pair was joined (`pairs/timing.ts`), and it is drawn only for somebody in front of the wall and near it.
  `pairs/ribbon.ts` lays the light along the paths and `ribbon-light.ts` has its shaders, with the pulses and the specks that rise from it.
  `stones.ts` lights the stones, `signs.ts` draws their signs, `pool.ts` puts the colors on the floor and around the niche, and `finale.ts` is the end.
  A stone whose piece has a `glow` is lit by `src/render/parts/hearts.ts`.
- `src/core/terrain/doors.ts` has the doors and says who keeps one open (`holds`).
  `moveDoors` in `src/core/terrain.ts` moves them, and `src/core/terrain/solids.ts` moves the solid box with them.
  A shut door of a wall of pairs waits `BURST` seconds (`src/core/puzzles/pairs.ts`) after the wall is solved, by the clock of each world.
  The light and the sound use the same number.
  `src/render/world/doors.ts` draws each where the simulation has it.
- `terrain.solved` holds the keys of the solved puzzles, as `sunstone-temple/sun-wall`.
  The save keeps them as `solved`, and guests are sent them with the pieces (`terrain.told`).
  `terrain.fresh` has those solved while you were there, so that the chime plays once and not again after a reload.
  Each computer then moves the doors by itself, from the same rule and from where it sees everybody.
  A door that is open only because somebody is still inside is named in `ajar`, so that it is open too for a guest who comes just then, and after a reload.

[Puzzles](../adding-a-destination.md#puzzles) and [doors](../adding-a-destination.md#doors) say how to make one.
