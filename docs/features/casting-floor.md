# The casting floor

In the Cinder Forge on Volcano Island nine crucibles stand on a floor of studs, each with a number in pips.
Pour each one's number of cells around it, as one rectangle in its own color, until no stud is bare.
Point at a crucible and press C to take its color, with the floor's own tile.
A plate lies on one whole cell, never across two.
Hold the button and sweep, and a plate goes on every bare cell that is crossed; on a phone, press and hold, then slide.
A mold fills with metal from its crucible outwards once the patch of its color around the crucible is exactly its own rectangle, the one that the only answer has.
Another rectangle of its number stays plates, so what is full is right.
When every stud has the color that the only answer needs, the molds flare one after another, and then the sluice gate between the hall and the dock sinks under the water.
Forgemaster Odell stands beside the floor and asks for it.

- `src/core/puzzles/molds.ts` is the kind, and `rects.ts` the solver that proves there is one answer.
  `board.ts` has what it shares with `pairs.ts`: a field of cells, stones on it, a board and a frame.
- `cellAt` in `src/core/solving.ts` says which cell of a board a place is over.
  `onCell` in `src/game/builder.ts` moves a flat piece that is exactly one cell onto the whole of that cell, on the sun wall too.
  `press`, `repeat` and `release` there are the sweep: while the button is held, one piece on each new bare cell of that puzzle and nowhere else.
  A puzzle whose tile has a groove has no sweep, because each of its tiles must be turned.
  On a phone `pour` in `src/game/board.ts` begins a sweep when a finger has waited on a cell.
- A puzzle that faces `up` lies on the floor.
  `wallOf` in `src/core/puzzles/wall.ts` says where: across is east, up the board is north, and out is to the sky.
  Everything else asks `wallOf`, so the same code puts up a wall and a floor.
- `src/core/solving.ts` keeps a mold as a `Pair` whose two ends are its one crucible, with its number in `count`.
  Its `home` is the cells that the answer gives it, and its `way` is those same cells while it is poured.
  `linked`, `unlinked` and `solved` are told as for pairs, and the door waits the same `BURST` seconds.
- Its pieces are in `src/core/catalog/casting.ts`: a crucible, the plate that is cast from it, beds of sand and the rail around them.
  Builders have them too.
  The crucible's definition says where a puzzle draws its number (`signs`).
  `src/render/parts/casting.ts` has their finishes: metal that glows in the color of the piece, and iron that catches that light.
- `src/render/world/molds/spill.ts` lays the light of the crucibles on the sand, the plates and the floor around them.
  They never move, so it is worked out once, into one small picture that is drawn in one go.
- `src/render/world/molds.ts` draws the numbers (`molds/pips.ts`) and the poured metal (`molds/pool.ts`), and lights what stands over it (`molds/glow.ts`), from times in `molds/timing.ts`.
  `src/render/world/board.ts` says where a board is, for this and for the wall of pairs.
- `src/audio/wall.ts` plays it, as it does the wall of pairs, from a bank of its own (`BANKS`): metal that runs into its mold and a note of struck iron as it gets to the far corner, the largest mold the lowest.
  All nine are overtones of one deep A.
  A mold that is broken up sinks away with a breath of steam.
