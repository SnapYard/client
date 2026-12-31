# Add a destination

A destination is a place that players travel to from an island. Most are out at sea, and you sail, swim or fly there: Volcano Island, off Green Isle. On an island with no sea, a dry world, it stands in the open sand and you ride there on a worm: see [Dry worlds](#dry-worlds). Each is one JSON file in `islands/destinations/`: its land, its pier, its landmarks, the pieces that stand there, the things to find and the people who live there. It is data, not code, so a new one needs no change to the engine.

## Make one

1. Copy `tests/fixtures/gull-rock.json`, a small complete destination, to `islands/destinations/your-place.json`. For a [dry world](#dry-worlds) copy `tests/fixtures/sun-shelf.json` instead. The file name and the `id` inside must be the same. **The id is permanent**: what players find there is remembered by it.
2. That is all it takes to be in the game: every file in `islands/destinations/` is. They are listed by an optional `order`, a number from 0 to 1000 with the least first, then the rest by file name.
3. Set `world` to the id of the island it is reached from, and `at` to where its middle is. Do not leave it where the example was: the tests keep Gull Rock at -560, -420 off Green Isle, and fail when another place is within 250 m of it. An island with a sea needs a `pier` (see [Add an island](adding-an-island.md)).
4. Run `npm run dev` and start that island. Fly out with the starting plane, or press **M** and **V** for the pier and sail. The page reloads as you edit the file.
5. Run `npm run places`. If something in the file is wrong, it says what and where, in under a second, and `npm run dev` says the same over the page. That includes two pieces or two builds in one place, a build off the stud grid, a find inside a build and somebody whose walk goes through one. When it says nothing, all of that is sound. `node --test tests/destinations.test.ts` looks at how everything stands on the land, in a few seconds: a find in the air, somebody walking into the sea and a ring on dry land are all reported, with the number to use. `npm run check` does both, with every other test, and [the scene](#try-it) says most of it before it sets out, but not what is in one place with something else.

`islands/destinations/volcano-island.json` shows most of this in use at sea, and `sunstone-temple.json` beside it in the sand. New land with a pier, a person and things to find needs no Blender. Only [new models](#new-models) do. [Limits](#limits) has how many of each a place may have, and [Before you send it](#before-you-send-it) what else belongs to a new one.

## Where it goes

`at` is `[x, z]` in the island's own meters: the island's middle is 0, 0, `x` grows to the east and `z` to the south. Put it at least 410 m out one way, at most 850, in whole multiples of 0.7 so that its studs line up with the island's, and keep 250 m between the middles of two destinations, east to west or north to south: 200 m each way is too near. The check names the one that is in the way, and the map (**M**) shows the free sea.

A straight way over open water from the island's pier is marked with buoys and drawn on the map. A place behind the island has neither: players sail round or fly.

**Everything else in the file is measured from the destination's own middle**, in meters, up to 104 each way. Heights are meters above the sea unless they say plates. A plate is 0.14 m, and three make a brick.

## land

| Field | What it makes |
|---|---|
| `base` | The height of ordinary ground |
| `rough` | The large roughness: `scale` is how tight the bumps are, `height` how many meters they add, `seed` any whole number, `octaves` how much detail |
| `fine` | The same, for small bumps |
| `coast` | `radius` is meters from the middle to the waterline and `beach` how wide the shore is. Optional: `stretch` makes it oval (`[0.93, 1.08]`), `rough` makes the coastline follow the large roughness, and `wander` is a noise that moves it in and out by `height` meters |
| `stepped` | Above this height the ground goes up in whole bricks and looks built |
| `forms` | Shapes, added in order. Later ones are laid over earlier ones |

Each shape has a `name` of its own, which the ground rules use, and a middle `x`, `z`.

| `shape` | What it is | Its numbers |
|---|---|---|
| `hill` | A round hill. With a `height` below 0, a hollow | `rx`, `rz` half widths, `height` in meters |
| `flat` | Level ground to build on | `rx`, `rz`, `plates` for its height, `blend` meters over which it meets the land |
| `oval` | A level oval with a ragged edge: a beach, a sand bar | `rx`, `rz`, `plates`. Optional `edge` (`[1.4, 0.9]`: where it ends and where it is whole, as multiples of its size) and `ragged` |
| `ramp` | A path that climbs | `rx`, `rz`, `blend`, then `from` and `to`: each a place along `x` and the height there in plates. `"along": "z"` climbs north to south instead |
| `airstrip` | A runway along `z` | `rx`, `rz`, `plates`, `blend`. `"lights": true` adds lamps along both edges |
| `volcano` | A mountain with a crater that smokes | `height` and `rim` in meters, `crater` and `foot` as distances from its middle, and `lava`: rivers as `[direction in radians from east, length, width]` |
| `falls` | Cliffs with a waterfall, a pool and a stream running north | Only its middle. It comes with its own rock columns and plants |

## surfaces and ground

`surfaces` names the kinds of ground and gives each a color. **The first is the sea bed**, or on a dry world the open sand. A color that glows, for lava, is `{ "color": "#ff4717", "glow": 0.64 }`, with a glow from 0 to 1.

`ground` is a list of rules, as on an island: for each tile **the first rule that fits decides**, so put special cases first and end with one that only names a ground.

    { "ground": "stripe", "in": "strip.lines" }
    { "ground": "beach", "height": { "below": 1.68 } }
    { "ground": "jungle" }

A rule fits when everything it asks is true. It can ask about:

| Field | Meaning |
|---|---|
| `in` | A shape, by its name. `over` says how far the shape must have taken hold, 0 to 1 (0.97 unless given), so a lower number spreads the ground onto its edges |
| `height` | Meters above the sea |
| `x`, `z` | Meters from the middle |
| `noise` | Patches: true where a noise is above or below a value, about -0.5 to 0.5 |

`height`, `x`, `z` and `noise` take `above`, `below` or both. To make a border ragged, give the rule a `wobble` noise and give the limit a `wobble` that says how far it may move.

Some shapes have parts, named after a dot:

| Shape | Parts |
|---|---|
| `airstrip` | `strip.lines` (edge lines, dashes and piano keys) and `strip.ends` (the threshold bars) |
| `volcano` | `peak.fire` (the hottest lava), `peak.lava` (all of it) and `peak.crater` |
| `falls` | `falls.pool` |

## pier

    "pier": { "at": [-109.9, -49], "out": -1, "name": "Cinder Pier", "deck": 10 }

`at` is where the jetty stands, `out` is 1 when its far end points east and -1 when west, and `deck` is its height in plates. Put it about 7 m outside the coast's `radius`, with land behind it and at least 1.4 m of water on both sides for the two berths. The shore is leveled for it, two plates below the deck. Without a pier a place can only be flown or swum to.

## Dry worlds

An island whose file has no `heights.coast`, like Amber Reach, has no sea. When it has a destination, the world goes on past its edge: open sand that you can walk, drive and ride over, but never build on, as far as 1,075 m from the middle. What is different:

| | At sea | In the sand |
|---|---|---|
| Where you arrive | `pier` | `landing`, which it must have |
| `at` | Whole multiples of 0.7 | Whole multiples of 2.8, so that the sand can be cut out around it |
| Heights | Meters above the sea | Meters on the same scale as the island's. The dunes round Amber Reach are 3 to 15 m high |
| Past the `coast` | The land sinks to the sea bed | The land blends into the dunes over `beach` meters. A shape can still raise ground out there |
| The first of `surfaces` | The sea bed | The open sand. It shows wherever the land has given way, and must be `soft` |
| Quests | With `rings`, or about a puzzle | About a [puzzle](#puzzles). Rings are for water |

**Soft sand** is where worms can go. Give a surface `"soft": true` for it:

    "surfaces": { "sand": { "color": "#d9a766", "soft": true }, "rock": "#a8593a" }

Anything else is hard ground: a ridden worm turns away from it, and one that runs into it dives and throws its rider off. People and things to find must stand on hard ground.

    "landing": { "at": [-30, 0], "out": -1, "name": "Sun Landing", "deck": 115 }

A **landing** is the straight edge of a rock shelf, running north and south through `at`. `out` is 1 when the sand is to the east of it and -1 when west. The worm lies in a lane beside it, 2 to 15 m out from the edge, with its head level with `at`. `deck` is the height of the shelf in plates. A worm's back is 10.6 m above the sand it lies on, so the shelf stands 75 plates above the lane. Unlike at a pier, nothing is leveled for you. Make both with a `flat`:

- One for the lane, 8.5 m out from the edge, with a wide `blend`. It must be level for 30 m each way, and soft for 80 m each way so that a worm can leave. Nothing solid may stand in it for those 80 m, whether from `sites`, from `scatter` or with a shape. The survey names what does.
- One for the shelf after it in the list, with a small `blend` so that its edge is steep, and a ground rule that makes it hard, down to its foot: `{ "ground": "rock", "in": "shelf", "over": 0.05 }`.

`npm run check` measures all this, and says what `deck` should be.

Nothing stands on the open sand: the compass and the map show the straight way from the island to each landing. The dunes in between come from the island's own `heights`, so there is nothing to describe.

**What worms do.** A dry island needs `worms` in its own file, because nobody can get out to a destination without one. They never go out into the open sand by themselves. One that is being ridden can be hauled anywhere on it. When its rider gets off out there, it dives, comes up in the lane of the nearest landing and lies still with its head at the mark until somebody fires the harpoons again. If the island is nearer than any landing, or another worm has the lane, it goes home. It also goes home when nobody has been within 250 m of it for a minute.

## sites, scatter and labels

`sites` are landmarks, each a `kind` at `x`, `z`. Optional: `y` to stand at a height instead of on the ground, `scale`, and `turn` in radians.

| | Kinds |
|---|---|
| Landmarks | `grotto` `castaway` `windsock` `geode`, and any from a [file of models](#new-models) |
| Plants and rocks | `coconut` `ginger` `columns` |
| Lights and buoys | `taxi` `buoyRed` `buoyGreen` |

`scatter` grows plants wild: `tries` is how many places are tried (up to 4,000), `height` the range of heights they grow at, `clear` a list of boxes `[x, z, half width, half depth]` that stay empty, and `plants` says, for the kinds of ground in `on`, the share of tries that become each plant.

`labels` are names on the map, shown when it is large.

## builds

Ordinary pieces that stand there when an island is new: a workshop, supplies. Players can take them away or build on them, and that is saved like anything else they build.

    { "x": -50.4, "z": 71.05, "plates": 4, "pieces": [["plate-4x6", "Brown", -15, 0, 0], ["brick-4x4", "Teal", -15, 1, 0]] }

`plates` is the height of the ground they stand on, so put them on a `flat`. Each piece is its id, its color, studs east, plates up, studs south, and optionally eighths of a turn. The numbers are of the middle of its underside, so a piece that is an odd number of studs wide goes on a half: a `brick-1x1` on the ground at 0.5, 0, 0.5. Take whole multiples of 0.35, one stud, for the `x` and `z` of the entry: the check refuses any other, and gives the nearest. Every piece needs something under it to hold on to: list them from the ground up. Each entry of `builds` must hold together by itself: its pieces hold on to the ground, to a jack of their own or to pieces listed before them in the same entry, never to another entry or to a building. `npm run places` names one that has nothing, and two that are in one place, in the same entry or in two. A thruster, motor, balloon, antigravity core or hover pad can go on to name its channel, the number key that works it, and then `true` if it starts switched on: `["antigravity", "Teal", 0, 11, 5, 0, 4, true]`. A hover pad is on unless this is `false`. Ids are those of the pieces in `src/core/catalog/`, mostly the name in the pieces window in small letters: `plate-4x6` for Plate 4×6. With a wrong one the check lists those like it. Colors are those in `src/core/catalog/colors.ts`. `"prefab": "hangar"` in place of `pieces` puts up the open repair bay.

## finds

Something to pick up, once for each player. It is remembered in their browser, on their own island and on visits to friends.

| Field | Meaning |
|---|---|
| `id` | Permanent, like the destination's |
| `at` | `[x, height above the sea, z]`. About 0.4 m above the ground there |
| `model` | `cinderPrize` (a crown on a stand), `boatPlans` (a rolled chart), or one from a [file of models](#new-models). `"faces": true` turns it to face the player instead of spinning |
| `glow` | The color of its light |
| `take` | What **F** says there: `Take Cinder Crown` |
| `guide` | What the compass calls the way to it: `Crystal cave` |
| `outfit` | A `name` and a `look`: it appears in **Wardrobe** |
| `build` | A `name` and `pieces`: it goes into **My builds**. It needs a `jack`, with every other piece joined to what stands on it. With floats and a motor, **G** at any pier puts it in the water, and **U** the second such boat of a world |
| `berth` | Instead of `model`, for a `build` that floats: [the ship itself lies there](#a-ship-in-a-berth) until it is taken. With a `floor`, [any build with a seat stands there](#an-aircraft-on-a-stand) |

A find has either an `outfit` or a `build`. A build is always a find: the `reward` of a [quest](#people) can only be an outfit.

The pieces of a `build` are written like those in [builds](#builds). The jack is the first, at 0, 0, 0. It is 9 plates high, so what stands on it is 9 plates up. The skiff in `gull-rock.json` is a small boat to start from.

The `id` of a find, and of a person, is one word of letters and numbers that begins with a small letter, with no dashes and at most 20 letters: `tuningFork`. The ids of destinations, puzzles, doors and rooms are small letters and numbers, and those do take dashes: `sun-wall`.

A `look` gives each part of the figure as `item color trim`: `"shirt": "sailor navy white"`. The parts and their items are in `src/core/look/`. Anything left out is bare. `npm run check` lists the choices when one is wrong.

### A ship in a berth

A boat or a ship can be found afloat, as the thing itself and not as plans. The Emberkeel lies like this in the forge's dock:

    {
      "id": "emberkeel",
      "at": [49.9, 1.94, -6.2],
      "glow": "#ff8a2c",
      "take": "Take the Emberkeel",
      "guide": "Forge dock",
      "berth": { "at": [48.3, 3.5], "bow": "east", "after": "casting-floor" },
      "build": { "name": "Emberkeel", "pieces": [ ... ] }
    }

| Field | Meaning |
|---|---|
| `at` in `berth` | `[x, z]` of the middle of the ship |
| `bow` | Which way it points: `north`, `east`, `south` or `west`. Point it the way out |
| `after` | Optional: the `id` of a [puzzle](#puzzles) here. Nobody can take the ship before it is solved. Shut the dock off with the puzzle's [door](#doors) too, so that nobody stands before a ship they cannot have |

The find's own `at` is where the player stands to take it: on the quay, up to 8 m from the ship's side, with a ring of light in the color of `glow`. Put it beside the helm. The build needs a seat, a motor, and floats or a hull. It lies there made of its own pieces, on the waves. It is solid, and nobody can drive it, build on it or take pieces off it.

**F** on the quay turns it into a build like any other, in the very same place, with the player at the wheel. Once nothing shuts it in, **F** does the same for anybody within 5 m of the ship itself, of any of its pieces: whoever stands or swims at its side is plainly there for it. Where another find has its own `at`, that find comes first. From then on every pier has it, and it is among **My builds**. A ship is there as long as anybody in the world has still to take one. When a player sails off with theirs, the berth fills again for the next, once nobody is near, or once it has been clear for 12 seconds and nobody is swimming there. Whoever is there to see it watches the ship being put together, from the keel up.

`npm run check` says when the berth is too shallow for the ship or runs onto land, when the quay is too far off, or when no puzzle is called what `after` says. It does not know how wide your way out is: sail it.

### An aircraft on a stand

Anything with a seat can wait on a floor in the same way: an aircraft in its hangar, a car in a workshop. Give the berth a `floor`, and the build stands there instead of floating. This also works in a dry world.

      "berth": { "at": [10.5, -73.9], "bow": "south", "floor": 5.74, "after": "great-shutter" },

| Field | Meaning |
|---|---|
| `floor` | The height of the floor that it stands on, in meters: the land there, or the top of what a [model](#new-models) has as a solid block there |
| `bow` | Which way its nose points. Point it at the way out |

The middle of the build stands on `at`, with all of it a finger's breadth over the floor. It needs a seat, and nothing else. It does not move whatever runs into it. Put the find's own `at` just clear of it, up to 8 m away, in front of the nose: nobody can stand inside the space it takes up while it is still to come.

**F** there, or anywhere within 5 m of the build itself, turns it into a build like any other, where it stood, with the player in the seat, and it is among **My builds** from then on. Another stands there for the next player as a ship does.

`npm run check` says when there is no floor of that height under its middle, and what the height should be, or when the ground rises into it. It does not know what else stands in the hall, nor how wide the door is: if something solid is in the space the build needs, it never appears. Take it, and drive or fly it out.

Where it stands in a [room](#rooms) its lift stays off until it is out from under the roof, so give it a way out along the ground: thrusters and skids, or wheels.

Let the land itself be the floor that it leaves over, from where it stands to the open air: raise the island's ground to the floor's height with a land form, and draw the floor on top. A craft that slides out on skids is knocked into the air at the joint between two solid blocks laid side by side, however level they are, and sometimes on one very large block. On the land it never is.

## people

Up to four people who live there. Each is [the figure](the-figure.md#a-new-character) in clothes from the wardrobe: they need no model. Each has an `id` (permanent, and one word like [a find's](#finds)), a `name`, a `look`, a `greeting`, and a `walk`: the round they walk, as `[x, z]` points on level ground. They meet arrivals at the first point. Optional: `short`, what hints call them (`Finn`, for Captain Finn), `size`, and `lift`, meters above the ground that they stand and walk. Use it for somebody on the floor of a building: Priestess Sahra has `"lift": 0.14`, because the temple's floor is one plate above the rock.

Somebody can ask one thing of each visitor, a `quest`:

| Field | Meaning |
|---|---|
| `title` | Its name: `Light the way` |
| `offer`, `helping`, `ready` | What they say when they ask, while you are at it, and when it is done. In `helping`, `{left}` becomes the number of rings still to do, or of squares in the puzzle that still have a stud with nothing on it: a square is the place of one tile on a wall of pairs or of one plate on a board of molds, `cell` studs each way, and a single stud in a picture with gaps. It never tells whether what is on them is right |
| `stuck` | For a puzzle, if you like: what they say instead of `helping` when no stud is bare and it is still not solved. Remind them of the rule, and say nothing about where it is wrong |
| `finished` | The heading when it is done: `Lights on!` |
| `rings` | Gold rings to sail or swim through, in any order, each `[x, z, dx, dz]`: where it is, over deep water, and the way through it (`0, 1` for north to south). Keep them to one side of the jetty: [the scene](#try-it) takes the boat straight to each, and for a ring in line with the jetty it is caught on it |
| `solve` | The `id` of a [puzzle](#puzzles) here to solve, instead of `rings`. A quest has one or the other |
| `reward` | An outfit: a `name` and a `look` |

A quest with `solve` is ready to be thanked for once the puzzle is solved in that world, whoever solved it. Somebody who comes when it is solved already hears `ready` at once and is given the reward, so that line should make sense to them too. Asking and the reward are still each visitor's own.

    "quest": { "title": "The sun wall", "helping": "Dark squares: {left}.", "solve": "sun-wall", … }

Write only the rule of the puzzle in `offer`, `helping` and `stuck`. How it is done with the controls is written by the game, for stones to join and for crucibles: under the words of whoever asks, beside the keys while a builder stands at the puzzle, and beside the buttons on a touch screen. It calls things by the names of the puzzle's own pieces without their sizes: the topmost piece of `stone` (`sun stone`, `crucible`) and the `tile` (`sun tile`, `cast plate`). So give those pieces names that a visitor would use.

Whoever has solved the puzzle and has thanks to collect is called back, if the voice has a recorded `call`.

Keep what people say short: under 90 letters. `voice` names recorded lines: `captain-finn` for Captain Finn's, `priestess-sahra` for Priestess Sahra's, `forgemaster-odell` for Forgemaster Odell's and `rigger-wren` for Rigger Wren's. They say the words of those four, so leave it out for anybody else, who speaks in writing, or [bring or ask for a sound](#a-sound-that-is-not-there-yet). `npm run places` does not know the voices: `npm run check` refuses one that is neither recorded nor asked for. You can record somebody in your own voice. When you change a line that is recorded, take it out of `VOICES` in `src/audio/voices.ts` until it is recorded again: it is then only read. `tests/forge-sound.test.ts` compares what Sahra and Odell say with what is written, and `tests/skyworks-sound.test.ts` what Wren says.

## puzzles

A puzzle is a wall to build on, or a [hoist](#a-hoist): a rail to hang lift on. There are three kinds of wall: [pairs](#a-wall-of-pairs) to join, [molds](#a-floor-of-molds) to pour, and a [picture](#a-picture-with-gaps) to finish. All walls have these, and a hoist has the first two:

| Field | Meaning |
|---|---|
| `id` | Permanent: a saved world remembers by it that the puzzle is solved |
| `kind` | `pairs`, `molds`, `mosaic` or `hoist`. Without it, it is a mosaic. A kind that the game does not know is refused by the check |
| `at` | `[x, z]` of the lower left corner of the **back** of the wall, **as seen from the room**. Somebody who looks at a wall that faces north is looking south, so its left end is the eastern one |
| `plates` | The height of its bottom edge |
| `faces` | The way the studs point, out into the room: `north`, `south`, `east` or `west`. Molds may also face `up`: then the board [lies on the floor](#a-floor-of-molds) |
| `size` | Studs across (4 to 48) and up (4 to 24). A stud is 0.35 m. A board that lies on the floor may be 48 each way |

Nobody can take, move or break the pieces of the wall. What players put on it is theirs, so a wrong piece comes out again. Any flat piece will do: what counts is the color of whatever has its underside on the stud. The wall needs room in front for a brick: a niche 0.7 m deep is right. Nobody reaches higher than 8.5 m above where they stand.

A puzzle belongs to the world, not to the visitor. It is solved for everybody, is saved, and stays solved whatever is taken out of it afterwards. Starting the island over puts it back as new.

### A wall of pairs

Stones stand on a bare board, two of each color. Join each two with a path of their own color. A path is one cell wide, paths never cross, and together they fill the board. When two stones are joined they light up, and light runs along the path from one to the other. Join them all and the whole wall lights up. Each pair also has a note of its own, the longest path the lowest. There are seven notes; an eighth pair shares the lowest.

`sunstone-temple.json` has one of 10 by 7 cells with seven pairs. A small one looks like this:

    "puzzles": [{
      "id": "star-wall",
      "kind": "pairs",
      "at": [4, 6],
      "plates": 20,
      "faces": "north",
      "size": [8, 8],
      "field": { "at": [0, 0], "cells": [4, 4], "cell": 2 },
      "key": { "a": "Red", "b": "Blue", "c": "White" },
      "solution": ["cbaa",
                   "cbab",
                   "cbab",
                   "cbbb"],
      "stones":   ["cb.a",
                   "...b",
                   "..a.",
                   "c..."],
      "board": [["plate-4x4", "Navy", 0, 0, 0, 0, 2, 2]],
      "frame": [],
      "stone": [["tile-2x2", "pair", 0, 0, 1]],
      "heart": 0.2
    }]

| Field | Meaning |
|---|---|
| `field` | Where the cells are: `at`, the studs across and up to its **lower left** corner, `cells` across and up, and `cell`, how many studs wide a cell is |
| `key` | The color of each pair, by its name in `src/core/catalog/colors.ts`. No two alike |
| `solution` | The finished wall: a line for each row of cells, **the top row first**, with the letter of the path that goes through each |
| `stones` | The same, with only the stones. Each letter is there twice, at the ends of its path, and `.` is a cell to fill |
| `board` | The pieces with studs that everything stands on. They must give every cell all its studs |
| `frame` | The pieces around it. They stay off the cells |
| `stone` | The pieces of one stone, measured from the lower left corner of its cell. The color `pair` is the pair's own |
| `signs` | If you like: another sign for some of the pairs, as `{ "a": "cross" }`. The game draws one in the heart of both stones of each pair, so that players who cannot tell some colors apart can still see which belong together. The first pair gets the first of `disc`, `ring`, `crescent`, `star-4`, `star-6`, `star-8`, `lozenge`, `triangle`, `square`, `cross`, `bars` and `dots`, and so on. No two alike |
| `heart` | If you like: the radius in meters of a jewel that the game sets on each stone. Leave it out when the stone's piece has a `glow` of its own, which is lit in its place |
| `tile` | If you like: the piece a builder gets by pointing at a stone and pressing C, in the color of its pair. With another flat piece of the wall already in hand, only its color changes. A plain 2×2 tile if you leave it out |
| `corner` | For a `tile` with a groove along its top, such as `sun-tile-2x2`: the piece that takes the groove around a bend, such as `sun-tile-corner`. C on the stone a second time gives it, and a third time gives `tile` again. `npm run check` asks for it |

Each piece is `[id, color, across, up, out, turn, columns, rows]`: its lower left corner in studs, how many plates out from the back it starts, how many quarter turns it has made, and how many of it to lay side by side. The last three can be left out. To give a wall other pieces, change their names here and nothing else.

A plain tile joins two stones by its color alone. A tile with a groove joins them only when the groove runs from stone to stone without a break: straight where the path is straight, with a bend where it turns, and each piece turned the right way. The right colors with a broken groove light nothing and solve nothing, and the game tells the builder that the groove is broken. A piece has a groove when its entry in `src/core/catalog/` gives it a `channel`.

A `tile` that is flat and exactly one cell wide and deep is put on a whole cell, never across two. Where it has no groove, a builder can hold the button and sweep, or on a phone press and hold and then slide, and one goes on every bare cell that is crossed. None of this needs anything in the file.

`npm run check` proves the wall. It says so when a path is not one unbroken line, one cell wide, from stone to stone, when a cell is left over, and when the stones could be joined in another way too. Only one way may be right, because then a player can work it out and never has to guess. The proof takes a few hundredths of a second for the wall in the temple. One that cannot be proved within a second or so is refused: make it smaller, or give it more stones.

Such walls are hard to make by hand. This prints the best one that it finds in 30 seconds, of 8 cells by 6 with five pairs, ready to paste:

    npm run pairs -- 8 6 5 1 30

Another number in place of the `1` gives others. The letters come as `a`, `b`, `c`: give each a color in `key`. For small children take 5 by 5 with four pairs. Do not use two colors that are hard to tell apart, such as `Tan` and `Sand`.

### A floor of molds

Crucibles stand on a bare board, each with a number. A crucible pours as many cells as its number, in its own color, as one rectangle with itself inside. The rectangles never lie over one another, and together they fill the board. The game shows each number as the pips of a die, on top of the crucible and, on a floor, on its four sides. So nobody has to tell colors apart to solve it, and the number reads the same from every side. A mold that is poured rightly fills with metal, from its crucible outwards, and stays full. Pour them all and each flares once in its turn.

The board may stand on a wall like any other puzzle. With `"faces": "up"` it lies on the floor, and people walk on it:

| Field | On a floor |
|---|---|
| `at` | `[x, z]` of its **south-west** corner |
| `plates` | The height of its underside, which is the height of the ground there |
| `size` | Studs to the east, then to the north: up to 48 each way |
| rows | **The northern row first**, each from west to east, as on a map |

Volcano Island has one of 7 by 7 cells in the Cinder Forge, with nine crucibles:

    "puzzles": [{
      "id": "casting-floor",
      "kind": "molds",
      "at": [68.25, -5.95],
      "plates": 9,
      "faces": "up",
      "size": [30, 30],
      "field": { "at": [1, 1], "cells": [7, 7], "cell": 4 },
      "key": { "a": "Orange", "b": "Yellow", "c": "Orange", "d": "Yellow", "e": "Yellow",
               "f": "White", "g": "White", "h": "Orange", "i": "Teal" },
      "solution": ["aaabccd",
                   "aaabccd",
                   "aaabccd",
                   "effbggd",
                   "effhggd",
                   "effhggd",
                   "effiiii"],
      "stones":   [".......",
                   "...b...",
                   "..a.c.d",
                   ".......",
                   "e..hg..",
                   "..f....",
                   "....i.."],
      "board": [["mould-bed-4x4", "Dark Gray", 1, 1, 0, 0, 7, 7]],
      "frame": [["casting-edge-4x1", "Black", 1, 0, 0, 2, 7], …, ["casting-corner-1x1", "Black", 0, 0, 0], …],
      "stone": [["cast-plate-4x4", "pair", 0, 0, 1], ["crucible-4x4", "pair", 0, 0, 2]],
      "tile": "cast-plate-4x4"
    }]

The fields are those of [a wall of pairs](#a-wall-of-pairs), and these mean something else:

| Field | Meaning |
|---|---|
| `key` | The color of each mold. Two may be alike, but never two that touch along a side: they would run into one |
| `solution` | The finished board, with the letter of the mold on each cell. Each letter is one filled rectangle of 2 to 9 cells. That count is the number on its crucible, so it is written nowhere |
| `stones` | The same, with only the crucibles. Each letter is there **once**, inside its own mold |
| `stone` | The pieces of one crucible. The color `pair` is the mold's own. A crucible piece has places of its own for the number, on its lid and its sides (`signs` in its definition). With other pieces, let the pile end in a flat one that is as wide as `heart`: the number is drawn on that |
| `heart` | If you like: the side in meters of the number on top. If you leave it out it is as large as the crucible's own place for it, or a little over a third of a cell on other pieces |
| `tile` | As for pairs. Choose a piece as wide as a cell, so that one click pours one cell |

There are no `signs`: the numbers do that.

**Level with the floor.** On a floor, give the ground a form of its own under the board, lower than the floor around it by the board and by what is poured. The forge's hall stands on a `flat` at 10 plates and its floor is one plate above that, at 11. The `flat` called `castingBed` is at 9: one plate of board, one plate of tile, and the tiles end level with the floor. Make that form as large as the board with its frame, with a `blend` of 0.5. `npm run check` says if any of the board is then in the ground or above it. The building's model needs a hole there, in what is drawn and in what is solid.

**One answer only.** `npm run check` proves the board, as it does a wall of pairs: it lists every rectangle that each crucible could pour, and looks for two ways to fill the board with them. For a board of 7 by 7 that takes about a thousandth of a second. If it says the board can be poured in more than one way, this is how to mend it:

1. Draw the rectangles first, then put a crucible in each. Where a crucible stands is all that a player is told, so that is what to move.
2. Look for two or three molds that together make a larger rectangle. They can often be cut the other way: two bars of 2 side by side are also two bars of 2 end to end. Put their crucibles in one row or one column of that rectangle, so that the other cut would give one mold both.
3. A number with one shape is safer than one with many. 2, 3, 5 and 7 are always bars. 4, 6, 8 and 9 can be bars or blocks, so pin them: put the crucible in a corner of the board, against the frame, or beside another crucible, where only one shape fits.
4. Let no mold be a bar that could slide along itself. A bar of 3 in a free row of 5 has three places, unless its neighbors' crucibles stand in the cells at its ends.
5. Keep a few large molds and a few small ones. Many 2s and 3s make many answers, and a board of large blocks is no puzzle.

A mold counts as poured only where the file has it: the patch of its color around its crucible must be exactly its own rectangle. Another rectangle of its number stays as it was laid, and so does the right one while more of its color lies against it. So what a player sees full is right, and stays right while the rest is worked out. The board is solved when every stud has the color that the one answer needs.

### A picture with gaps

A mosaic is a picture in flat pieces, with some cells left bare. It is solved when every bare cell holds a piece of the color that the picture needs there. A small one looks like this:

    "puzzles": [{
      "id": "sun-picture",
      "at": [14.7, 23.2],
      "plates": 116,
      "faces": "north",
      "size": [8, 4],
      "back": "Dark Gray",
      "key": { "t": "Teal", "y": "Yellow" },
      "picture": ["ttyyyytt",
                  "tyyyyyyt",
                  "tyyyyyyt",
                  "tttttttt"],
      "gaps": [[0, 1, 2, 3], [6, 0, 2, 1]]
    }]

| Field | Meaning |
|---|---|
| `back` | The color of the bare wall. Use one that is not in the picture, so that the gaps show |
| `key` | The color of each letter, by its name in `src/core/catalog/colors.ts` |
| `picture` | A line for each row of studs, **the top row first**, with a letter for each stud from left to right as seen from the room |
| `gaps` | Boxes of cells left bare: `[across, up, width, height]`, counted from 0 at the **lower left** |

The game chooses the pieces: plates for the back, and over them the largest tiles that fit each area of one color. Tiles have no studs, so nothing goes on top of the finished part. At most 400 pieces. The wall is 0.28 m thick.

**Make it a puzzle.** The picture should follow rules that can be seen in what is left, such as two sides that mirror each other. Put gaps where a rule must be used, across two or three colors, and never where nothing left on the wall settles the color. A picture that only has to be copied is no puzzle.

### A hoist

Something heavy has a lifting rail: a row of studs, one stud deep, a hand's reach above the floor. A builder puts real lifting pieces on it, from a small tray that belongs to the rail, and pulls the lever beside it. It goes up when the lift on the rail is at least what it weighs and no more than it takes, and, where the file says so, when the middle of that lift sits over its weight. The great shutter of the Skyworks is raised like this:

    "puzzles": [{
      "id": "great-shutter",
      "kind": "hoist",
      "name": "Great shutter",
      "at": [9.275, -60.025],
      "plates": 48,
      "faces": "south",
      "rail": 10,
      "blocked": [5, 6],
      "tray": { "balloon": 2, "balloon-small": 3, "windhover-core-small": 2 },
      "load": 1900,
      "most": 2050,
      "center": 4,
      "tolerance": 0.15,
      "lever": [4.2, 0.175],
      "frame": [["plate-1x6", "Dark Gray", -0.5, -2, -1, 1], ["plate-1x6", "Dark Gray", 10.5, -2, -1, 1]]
    }],
    "doors": [{ "id": "shutter", "model": "skyworksShutter", "at": [10.5, 5.6, -61.65], "opens": "great-shutter", "rises": 8.84, "seconds": 11 }]

| Field | Meaning |
|---|---|
| `name` | Optional: what its read-out calls it, up to 20 letters |
| `at` | `[x, z]` of the left end of the back edge of the rail, as seen from the side that a builder stands on. Whole multiples of 0.175 m: half a stud lets a stud stand over the middle of the thing |
| `plates` | The height of the top of the rail, which the studs stand on: 0.6 to 1.3 m above the floor in front of it |
| `faces` | The side that a builder stands on: `north`, `south`, `east` or `west`. Stud 1 is the left end as seen from there |
| `rail` | Studs along, 2 to 16 |
| `blocked` | Optional: studs that something sits on, counted from 1. The game puts a black box on them, over and under the rail, and nothing goes there |
| `tray` | The lifting pieces that belong to it, by their ids, and 1 to 6 of each: up to four kinds. Only square pieces that lift. The game takes what each lifts from the piece itself, as its shelf says: a Large Balloon 917 kg, a Small Balloon 255 kg, a Small Lift Stone 499 kg. They come to hand in this order |
| `load`, `most` | What it weighs, and the most lift that it takes, in kilograms |
| `center`, `tolerance` | Optional, and only together: where its weight is along the rail, in studs, the middle of stud 1 being 1, and how many studs from there the middle of the lift may be. Without them only the lift counts |
| `lever` | `[east, south]` in meters from `at`: where its lever stands, on the floor that a builder stands on, and at least 4.2 m from where anybody walks who is spoken to: any nearer, F there would be theirs. It goes up with the thing |
| `color` | Optional: the color of the rail. Without it, dark gray |
| `frame` | Optional: up to 24 pieces that hold the rail and stay with it, each `[id, color, studs along, studs out, plates up, quarter turns]`: from the left end, from the back edge toward the builder to the middle of the piece, and from the top of the rail to its underside. Keep them off the studs of the rail, above and below |
| `was` | Optional: the `id`s of puzzles that stood here before it. A world that had solved one of them has this one solved, and what is left of the old one is cleared away |
| `looks` | Optional: what it is made with instead of a plain post and an arrow, in the table below |

`looks` changes no rule. Places in it are `[along, up, out]` in meters: along the rail from its left end, up from its top, and out from its back edge toward the builder.

| Field | Meaning |
|---|---|
| `style` | One of the `rigs` in a [file of models](adding-a-landmark.md): `skyworksRig`. It brings a lever with a dial of the lift on its stand, and for a hoist with a `center` the rider that runs along a rule over the rail and stands over the middle of the lift. The beam around the rail, the rule and the arrow at the weight belong to the model of the door |
| `stands` | Optional: `true` for a lever that stays on the floor when the thing goes up. It stays solid too |
| `stops` | Optional, up to 8: what the thing jumps against when there is too much lift. Put them as far over what they catch as it jumps: 0.4 m for half a metric ton, less for what is heavier, and as much more as its foot stands under the floor in front (`jumpOf` in `rig.ts`). Each has a spring over it that is pressed. Each is a place and which way its finger points along the rail: `[along, up, out, 1]` to the right, `-1` to the left. They swing away when it goes up |
| `latches` | Optional, up to 8, written the same way: what swings under it once it is all the way up |
| `chains` | Optional, up to 6: `[along, up, out, along, up, out]`, from the rail to what it lifts. They hang slack, tighten as pieces go on, and are taut while the lever is tried |
| `light` | Optional: the color of the light behind the thing, as `#cfe2ff`. It shows under its foot and falls on the floor in front as that comes up, and as a wedge if one end does |

A hoist opens a [door](#doors) that has `rises`: that door is the thing it raises. The check refuses a hoist without one.

**What counts** is read from what stands on the rail: every piece of the tray that sits square on free studs, one to a stud. A piece with tubes stands on the rail, and one that holds on by the studs on its top, like a lift stone, hangs under it, so leave 0.3 m clear below. The game refuses anything else that would hold on to the rail, its frame or a piece on it, with the reason by the crosshair: `Use a lifting piece from this rig’s tray`, `This rig’s tray has no more of those`, `Lifting pieces go on the rail itself`, `Set it square on free studs of the rail`, `That stud of the rail is taken`. Balloons and stones on a rail stand full and lift nothing.

**C** on the rail, or on anything on it, gives the next lifting piece from the tray, and again the next kind. **X** takes a piece off, and it is back in the tray. **F** at the lever tries what is there, and whoever runs the world decides: too little lift strains and settles, too much jumps against the stops and is let down, enough lift out of balance tips and binds, and the right lift raises it for good. Only the lever solves it, never the last piece. While it plays nothing can be built on that rail. When it is up, the lifting pieces have left the world, and the rail stays on the raised thing: none of it is in anybody's way. The balloons are seen to draw their envelopes in, and the stones to go dark, on the rail that they raised.

While somebody stands at a hoist that is still down, a read-out shows what it weighs, the lift on the rail, how much is missing or too much, how far the lift is off balance and to which side, and what is left in the tray.

Write only the rule in the quest's `offer`, `helping` and `stuck`: `stuck` is said once the lever has been tried and the thing is still down. The game writes how it is done with the keys. `{left}` means nothing for a hoist.

`npm run check` says when nothing in the tray could raise it, when it has more ways to lay its pieces than can be tried (give it a shorter rail or a smaller tray), when the rail is not 0.6 to 1.3 m above the floor in front of it, when the lever stands on another floor or within reach of somebody who is spoken to, or when the rail is more than 14 m from its door. The same sums tell you how hard it is: `answersOf` in `src/core/puzzles/hoist.ts` gives a line like `10 of 150 ways with enough lift raise it, with 2 sets of pieces`. One set of pieces and a handful of ways make a puzzle. A tray that can only be laid one way round is a chore.

## doors

A door is shut until its puzzle is solved. Then it sinks into the ground, over 4 seconds unless the file says otherwise, for everybody and for good. The door of a wall of pairs waits 3.3 seconds first, until the light has burst out over the wall, and so does the door of a board of molds, while they flare. Starting the island over shuts it again, once nobody is in the room behind it. So turn its front to where people come from.

    "doors": [{ "id": "vault", "model": "templeDoor", "at": [-2.1, 16.14, 23.3], "turn": 3.14159, "opens": "sun-wall" }]

| Field | Meaning |
|---|---|
| `id` | Its name |
| `model` | A door from a [file of models](#new-models), which says how big it is and how far it sinks. Or leave it out and give `size` |
| `size`, `color` | Instead of `model`: `[width, height, thickness]` in meters of a plain block, 0.2 to 30 m wide and high and 0.1 to 10 m thick, and its color, tan without one. For something that has no model yet |
| `rises` | Optional: meters that it goes up when it opens, 0.2 to 30, instead of sinking. It stays solid where it hangs, so let it end clear of what passes under it. The door of a [hoist](#a-hoist) needs it |
| `at` | `[x, height, z]` of the middle of its foot when it is shut. It must stand on hard ground, within 0.5 m of it. The top ends level with the floor when the height is chosen for that: height, plus the size of the door, less how far it `sinks`. At sea a door may stand in the water, on the bed: the forge's sluice gate does, with its foot 2.8 m down, and sinks until its top is under the bed, so that a boat goes over it |
| `turn` | Optional, in radians. With none its front faces south, and 3.14159 turns it to the north |
| `opens` | The `id` of the puzzle that opens it |
| `seconds` | Optional: how long it takes to sink, from 1 to 20. Without it, 4. A very large one looks and sounds better with more |
| `sound` | Optional: its recording. `stone-door` for stone on stone, which is what it has without this, `iron-gate` for heavy iron on chains going down into water, `great-shutter` for a wall of riveted slats on winches, or `hoist-rise` for a small load going up on tackle to its latch. For another, [bring or ask for a sound](#a-sound-that-is-not-there-yet). They are listed as `DOORS` in `src/audio/temple.ts`. The recording of a door is played slower or faster to last as long as the door: `stone-door` was made for 4 seconds, `iron-gate` for 7, `great-shutter` for 11 and `hoist-rise` for 4.8 |
| `room` | Optional: `[width, depth]` of the room behind it, in meters. The door stands in the middle of the width, and the depth is measured from the door to the far wall. The door never shuts while somebody is in there, so cover all of the floor and nothing outside the walls. Without it, 6 by 6 |

`npm run check` says when a puzzle runs into a landmark or the ground, is out of reach, lies on the floor above the ground, or has a door or a quest that names no puzzle.

## rooms

A room says where indoors is, so that a building sounds like one. Inside, the wind and the island's music sink away, the room has a sound of its own, and footsteps, voices, stone doors and the clicks of placing pieces ring in it. The first time somebody walks in on a visit, there is a moment of its own as well. Outside nothing changes, but that the room can just be made out from near its entrance.

    "rooms": [
      { "id": "hall", "at": [4.2, 16.24, 10.85], "size": [22, 8, 24.9], "entrance": "north", "sound": "stone-hall" },
      { "id": "vault", "at": [-2.1, 16.24, 28.9], "size": [12, 7, 11.2], "entrance": "north", "sound": "stone-vault", "behind": "vault" }
    ]

| Field | Meaning |
|---|---|
| `id` | Its name |
| `at` | `[x, height, z]` of the middle of its floor |
| `size` | `[west to east, up, north to south]`, in meters |
| `entrance` | The side that people come in by, at its middle: `north`, `south`, `east` or `west`. The sound grows over the first 6 m from there |
| `sound` | Which recordings it has: `stone-hall` for a vast stone hall, with the crackle of any `brazier` nearby, `stone-vault` for a small treasure room that keeps the air of the hall in front of it and adds single touches of glass, `forge-hall` for a great hall of iron and fire, `forge-dock` for a sea cave with a ship in it, `hangar-hall` for a vast windy hall that is open to the sea, or `star-dome` for a still room under a dome that keeps a treasure. What belongs to a treasure and not to the room goes with it: once a player has taken everything there is to find in the room, the vault is silent for them, and the dock keeps its air, its water and its drips but has no moment of coming in and no ropes that creak. They are listed in `src/audio/rooms.ts`. Use one of these, or [bring or ask for a sound](#a-sound-that-is-not-there-yet): `npm run check` refuses any other name |
| `behind` | Optional: the `id` of the [door](#doors) that shuts it off. Nothing is heard through it until it opens |
| `sources` | Optional: what burns, pours or laps in there, each heard from where it is: `[{ "kind": "hearth", "at": [73.5, 2.5, -18.2] }]`, with `at` as `[x, height, z]` inside the room. `forge-hall` has `lava-fall`, `hearth` and `water` (the edge of a channel, on stone), `forge-dock` has `mooring` (water between a hull and a quay) and `hearth`, and `hangar-hall` has `mouth-wind` (wind at a great opening), `canvas-stir` (sails that hang and stir) and `rigging-creak` (ropes under load). `works-hearth` is a small hearth in a workshop. Any room may use any of them, or [bring or ask for a sound](#a-sound-that-is-not-there-yet). Landmarks need no entry when their own kind has a sound, as `brazier` has in `stone-hall`. A few are enough: each is heard for 24 m |

Start the box at the outside of the front wall, so that the doorway is its first few meters. Stay under the lowest roof that somebody can stand on. Where one room leads to another, let them touch and not overlap: somebody between two rooms would be outdoors for a moment. A room whose entrance opens out of another counts as further in.

A room is also where a roof is overhead. Lift is not switched on in one: whoever sits in a machine there and presses a key for balloons, lift stones or antigravity cores that would be enough to carry it is told `A roof is overhead`, and nothing moves. It goes by where the seat is. Lift that is on already stays on for a machine that flies in, lift too little to raise the machine switches as ever, and a roof that a player builds of bricks is no room. So cover every roofed place that a machine can stand in with a room, and none of the open air.

A room whose floor is less than 2 m above the sea may have the sea in it, like the hall and the dock of the forge. The waves come in by the entrance and die away over the first 7 m, and farther in the water only breathes, by a centimeter or two. Boats, swimmers and the picture all go by the same water, so nothing has to be set. Behind a boat, or any other machine, in any room the camera stays in the lower 65 hundredths of its height: hang beams, lamps and cranes above that, or out of the way. A machine that is higher than that is seen from level with it.

The moment of coming in is heard once for each visit. It is ready again when somebody has been 40 m or more from the entrance for two minutes, or has gone 160 m away.

### A sound that is not there yet

**Bring your own.** Put the recording in `public/assets/open-sounds/`, add an entry to `islands/sounds/open.json`, and use its name in your destination. It must be yours, or public domain, CC0, CC BY 4.0 or CC BY-SA 4.0. [Add a recording](adding-a-recording.md) has the format, how loud it may be and the fields.

#### Ask for a sound

If you cannot make it, ask the maintainers. Add a line to `islands/sounds/wanted.json` and use its name in your destination at once:

    [{ "name": "mill-wheel", "for": "source", "what": "A slow wooden wheel turning in a stream, close by.", "meanwhile": "water" }]

| Field | Meaning |
|---|---|
| `name` | Lower-case words joined by hyphens, which no recording has yet |
| `for` | `room`, `source`, `door` or `voice` |
| `what` | What should be heard, for whoever records it. For a `voice`, what the person is like |
| `meanwhile` | Optional: the recorded sound of the same kind to play until then. Without it there is silence. A voice has none, for it would say somebody else's words |

Once it is recorded, `npm run check` says to take it off the list. The destination stays as it is.

## havens

A room that a boat can sail into, so that people find it, and can get out of the boat in there. Optional.

    "havens": [{ "name": "Cinder Forge", "room": "forge-hall", "stairs": [84.5, -1.6], "ashore": [79.6, 1.54, -4.6], "walk": [[-88, -47], …, [82.9, -18]] }]

| Field | Meaning |
|---|---|
| `name` | What the compass calls it, to a skipper who has never been in there and who sets out from the island's pier or comes by its entrance |
| `room` | The `id` of the [room](#rooms) that its entrance leads into. Boats are led to the middle of the water in it |
| `stairs` | `[x, z]` of the foot of its stairs, at the water. A boat that is slow within 9 m of it has **Step ashore**, and a swimmer within 5 m **Climb the stairs** |
| `ashore` | `[x, height, z]` where they stand then |
| `walk` | Optional: the way there on foot, `[x, z]` of each turn, from near the island's pier to just inside a door on the land side. The compass leads along it to whatever is to be found in there, and to nobody's door through the rock. Try it in the game: it may go through water that can be swum, but nobody climbs more than 3 plates at a step |

An empty boat that is left in the way of a ship in a [berth](#finds) is moved to the island's pier when somebody takes the ship.

## New models

A new landmark, thing to find or door needs a model, made with Blender. [Add a landmark](adding-a-landmark.md) says how: the pack and its file in `islands/models/`, a whole example to copy, [baked light](adding-a-landmark.md#baked-light) for a building that people walk into, and [fire and cloth](adding-a-landmark.md#fire-and-cloth).

## Limits

The check says so when one of these is passed, with the field and the number. They are here so that you can plan with them.

| What | Limit |
|---|---|
| The `id` | 40 letters: small letters, numbers and dashes. The `name` has 40 too |
| `land.forms` | 40 shapes |
| `land.coast` | `radius` 20 to 104 m, and `beach` 4 to 60 m and less than the radius |
| `land.base` | 0.5 to 20 m |
| `surfaces` | 2 to 32 |
| `ground` | 1 to 40 rules |
| Pier `deck` | 6 to 20 plates |
| `sites` | 400. `y` from -8 to 120 m, `scale` 0.2 to 4 |
| `scatter` | 4,000 `tries`, 40 boxes in `clear`, 16 entries in `plants` |
| `builds` | 12, of 1 to 200 pieces each |
| `finds` | 8. `take` 30 letters, `guide` 20. A `build` to find has 2 to 120 pieces |
| `people` | 4. `name` 30 letters, `short` 14, each line 90, a quest's `title` and `finished` 30. `walk` 1 to 12 points, `size` 0.8 to 1.3, `lift` up to 2 m |
| A quest's `rings` | 1 to 9 |
| `puzzles` | 6 |
| A hoist | `rail` 2 to 16 studs, `blocked` 8 studs, `tray` 4 kinds of 1 to 6 pieces, `load` and `most` 1 to 100,000 kg, `tolerance` 0.05 to 8 studs, `lever` within 12 m each way, `frame` 24 pieces, `was` 4 ids |
| `doors` and `rooms` | 12 of each |
| `havens` | 4 |
| `labels` | 8, of 30 letters each |
| Where things stand | Within 104 m of the middle, east to west and north to south. A pier may stand 112 m out and a label 130 m, and a person's `walk` and a quest's `rings` may go out to 250 m |

## Try it

    DESTINATION=your-id npm run scenes -- destination

A figure goes to your destination in a real browser as a player would: by boat, or by worm in a dry world, with the crossing cut short. It walks to every person, find, door, room and puzzle, and to one landmark of each kind. It takes the quests, lays the answers of the puzzles, raises each hoist with an answer from its own tray and F at its lever, goes through the doors that open and collects the rewards. That takes about a minute for a place as full as Volcano Island, and a quarter of that for a small one. There is a picture of each stop in `shots/`, named `your-id-…`: look at them all.

It ends with a list of what is wrong, by the names in your file: a place that nobody can get to and how near one can come, a person or a find that cannot be used or is not drawn, a quest that cannot be finished, a fall through the ground, an error in the page. `later` before a line means that a door or a puzzle is still in the way, and it goes back there. `DESTINATION=path/to/a-file.json` tries a file that is not in the game yet.

No check sees a build, a find or a walk that goes through a landmark, or a build over a puzzle: look for those in the pictures. Nor does one see somebody who cuts a corner: they leave their round to meet an arrival, straight to where it begins. The scene cannot tell whether a puzzle can be worked out, whether a ship gets out of its berth, how anything sounds, or whether it is any good. Play it yourself as well.

## What makes a good one

- A shape you can tell from the island, and want to reach.
- Somewhere level to land a plane or build.
- Something to find that is worth the trip, and a way to it that you can see.
- An original place, with its own name. Not one from a film or another game.

Once a destination is released, the ground under it must stay put, because people have built there. A test checks that for Volcano Island.

## Before you send it

- **The file is sound.** `npm run places`, then `node --test tests/destinations.test.ts`, which makes the land as well. Both take seconds.
- **It plays.** `DESTINATION=your-id npm run scenes -- destination` ends with `nothing is wrong`, you have looked at its pictures, and you have been there yourself.
- **The island's file.** The menu's search reads the island's file and not its destinations. If players may look for your place, add its name to the island's `search`, as Green Isle has `volcano island`. Leave the island's `about` as it is unless your place is the reason to go there: Green Isle's is `Build a boat, fly or sail to Volcano Island`, and Amber Reach's does not name its temple.
- **How it works.** Write `docs/places/your-place.md`, a file of its own, on how a player gets there and what there is to do: [places](places/README.md) says what goes in it. Two older places have a file among the features to learn from: [Sailing to Volcano Island](features/sailing-to-volcano-island.md) and [Riding to the Sunstone Temple](features/riding-to-the-sunstone-temple.md).
- **Credits.** Models from your own script in `blender/` are covered by the first line of [CREDITS.md](../CREDITS.md). Add a line there for anything that came from somewhere else, or that an AI tool made.
- **Sounds.** A sound that the game does not have yet is a recording that you bring, or a line in `islands/sounds/wanted.json` that asks for one, as [above](#a-sound-that-is-not-there-yet). The place makes sense without either.
- **Tests of your own** go in the group of the island that it is reached from, in `tests/groups.mjs`: `island` for Green Isle, `desert` for Amber Reach. `npm run groups -- changed` names the groups to run.
- Then the list in [CONTRIBUTING.md](../CONTRIBUTING.md#before-you-open-a-pull-request).
