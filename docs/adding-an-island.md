# Add an island

An island is one JSON file in `islands/`: its hills, road, ground, plants, buildings, colors, sky and sounds. It is data, not code, so you can make a whole new place without touching the engine. If you want it in the game for everybody, build it and send the pull request: nobody has to be asked first. A draft pull request, as soon as there is something to see, shows others that this island is being built.

To play it in your own copy, that one file is all. A pull request adds two more beside it, and edits no file that others share:

| File | Made by |
|---|---|
| `islands/your-island.json` | You |
| `public/assets/ui/world-your-island.jpg`, its menu picture | `ISLAND=your-island npm run scenes -- postcards`, which takes it in a browser: [step 5](#make-one) |
| `docs/places/your-island.md`, half a page about it | You: [step 8](#make-one) |

## Make one

1. Copy `tests/fixtures/frost.json`, the smallest complete island, to `islands/your-island.json`. The file name and the `id` inside must be the same. **The id is permanent**: people's saves use it.
2. That is all it takes to be in the game: every file in `islands/` is. The menu shows it after the islands that have an `order`, by its file name. To put it further up, give it one: `"order": 2.5` is between those with 2 and 3. Keep it above 0, which is Green Isle, where the game starts.
3. If players may look for it by other words than its `name` and `about`, list them in `search`: `"search": "snow ice skating"`. A `name` has room for 40 characters, `about` for 80 and `search` for 160.
4. Run `npm run dev`, choose **Browse all** and search for your island. **Popular Islands** only shows up to six. Pick your island to preview it, then press **Start**. The page reloads as you edit the file.
5. Run `ISLAND=your-island npm run scenes -- postcards` to take its menu picture, `public/assets/ui/world-your-island.jpg`. Commit it: a test fails without one. It needs [a Chromium for tests](../CONTRIBUTING.md#what-you-need). The view is from beside the yard, looking north. For another, change the last `fly(…)` in the `postcards` scene in `tests/scenes/views.mjs` (where the camera is, `x`, height, `z`, then the point it looks at), take the picture, and put the line back: every other island uses it too. Before you commit, `git status` must not show `tests/scenes/views.mjs`. The picture works for every screen size. You can also provide [separate wide, tall and thumbnail views](features/islands.md) for a closer fit.
6. Run `npm run check`. If something in the file is wrong, it says what and where. `npm run places` says only that, in a moment, and prints nothing when all is well. `npm run dev` says it over the page, and `npm run build` stops at it. While you work, `node --test tests/islands.test.ts` and `node --test tests/lap.test.ts` are the two tests to run: the second [drives a car around your road](#road). Run `node --test tests/places.test.ts` once at the end.
7. Try `node scripts/playtest.ts island your-island --view` for a simulation and a visit through the menu. For a race, `node scripts/playtest.ts flight your-island` [checks the rings and flies the route](playtesting.md#check-a-flight) even before you have the menu picture. An island made only of data needs no tests of its own: those there are read every file in `islands/`. If you do write some, tests of your island alone go in a group named after it in `tests/groups.mjs`. A test file or a scene that is not listed there counts as the engine's. With a group, `npm run test:group -- your-island` and `npm run scenes -- @your-island` check your island without the others.
8. Describe your island in `docs/places/your-island.md`, a file of its own: [places](places/README.md) says what goes in it. Leave the list of islands in `README.md` as it is.

`islands/island.json` (Green Isle) and `islands/desert.json` (Amber Reach) show everything in use.

## The map

Distances are in meters, the middle of the map is 0, 0, and it reaches 268 m each way. `x` grows to the east and `z` to the south. The building yard is always there: level ground 27 m around the middle, blending into the land by 50 m. The sea is at height 0.

The player starts on the yard, 9 m south of the middle and facing north, and the file cannot move that. Only a `battle` has a `start` of its own, and in a `match` everybody starts on a plot.

To learn the height of the land somewhere, start your island, open the browser's console and run `game.sim.terrain.heightAt(48, 52)` with your `x` and `z`. `game.sim.character.pos` says where you stand.

`npm run places` refuses a landmark that hangs in the air or is down in the ground, and gives the height to use. **It does not look at where anything else stands.** A building in the sea or on the road, one whose own `y` is wrong and a pier on dry land all pass, so go and see each one.

## heights

Everything here is added together.

| Field | What it makes |
|---|---|
| `base` | The height you start from, 0.8 to 20. 3 to 4 is good |
| `noise` | Rolling ground. `scale` is how tight the bumps are (0.01 is broad), `height` how tall, `octaves` how much detail |
| `mountains` | Rounded mountains with sharp ridges: a middle, half widths `rx` and `rz`, `height`, and `ridge` for the extra height of the ridges |
| `mesas` | Flat-topped table mountains with sheer sides |
| `basins` | Hollows. Deeper than the land is high, they fill with water |
| `loose` | An oval of firm ground with deep sand outside it. `from` and `to` say where the change begins and ends, as multiples of the oval's size |
| `dunes` | Long dunes, tall in the loose sand and `calm` (a share) on firm ground |
| `coast` | Sea all around: how far out the shore is (`radius`, 80 to 240), and how much that varies. For a long island, cut the sides off with wide `basins`. Leave it out and the land runs to the horizon, with a wall at the edge of the map |

`seed` is any whole number. A different one gives a different shape of the same kind.

## road

Points on a closed loop, joined by smooth curves. Keep them, and the curves between them, at least 26 m from the middle, and avoid tight corners and steep hills: the road smooths itself, but cars still have to climb it. `tests/lap.test.ts` drives a roadster around the road of every island: it must get round in 100 seconds without tipping over or losing a part. Green Isle's road, 1,270 m, is the longest so far.

An island need not have a road: write `"road": []` and leave out `gates`. `tests/lap.test.ts` then has nothing to drive on it.

## ground

A list of rules. For each tile, **the first rule that fits decides**, so put special cases first and end with one that only names a ground. The kinds are `grass`, `sand`, `rock`, `snow` and `dirt`. The road and the yard look after themselves.

    { "ground": "snow", "height": { "above": 33 }, "slope": { "below": 1.5 } }

A rule fits when everything it asks is true. It can ask about:

| Field | Meaning |
|---|---|
| `height` | Meters above the sea |
| `slope` | Meters up for each meter along. 0.6 is steep |
| `road` | Meters from the middle of the road, up to 22. Its edge is at 4.2 |
| `mesa` | Height added by table mountains |
| `loose` | 0 on firm ground, 1 out in the deep sand |
| `edge` | Meters in from the edge of the map |
| `near` | Meters from the point `x`, `z`. `stretch` makes the area longer along `x`: 2 is twice as long, 0.5 half |
| `noise` | Patches: true where the noise is above or below a value, about -0.5 to 0.5 |
| `on` | The kinds of ground it applies to. Not for `ground` itself |
| `luck` | A second roll of the dice, 0 to 1. For `plants` |

Each takes `above`, `below` or both. To make a border ragged, give the rule a `wobble` noise, and give the limit a `wobble` that says how far it may move:

    { "ground": "rock", "height": { "above": 24, "wobble": 8 }, "wobble": { "scale": 0.06, "seed": 31, "octaves": 3 } }

`stepped` is the same kind of rule: where it fits, the ground goes up in whole bricks and looks built. `soft` says where worms can go.

## plants

Rules again, with `plant`: the share of tiles that get each kind.

    { "plant": { "pine": 0.012, "birch": 0.004 }, "on": ["grass"], "road": { "above": 7.4 } }

Each tile rolls the dice once. When several rules cover the same ground, give the later ones a `from` so that they use another part of the roll, for example `"from": 0.5`. `patches` thickens and thins a rule with noise, for meadows and groves. `waterside` is for reeds along the shore.

Keep plants off the road with `"road": { "above": 7.4 }`. Aim for fewer than 5,000 in all.

| | Kinds |
|---|---|
| Plants and rocks | `pine` `oak` `birch` `bush` `flower` `reed` `rock` `boulder` `palm` `cactus` `scrub` `stone` `crag` `bones` |
| Buildings | `hall` `tower` `dew` `gate` `shade` `lighthouse` |
| Castle | `rampart` `stair` `bastion` `gatehouse` `terrace` `keep` `cottage` |
| Arena | `fort-blue` `fort-red` `fort-green` `fort-yellow` `bridge` `cover` `pillar` |

`flower`, `reed`, `scrub` and `bones` can be walked through. All the others are solid, a `bush` too: keep them off the way to a pier with a rule's `near`.

## A pier, and places out at sea

A building island with a coast can have a pier, like Green Isle's:

    "pier": { "at": [170.8, 105], "out": 1, "name": "Lighthouse Pier", "deck": 11 }

`at` is where the jetty stands, `out` is 1 when its far end points east and -1 when west, `name` is what the map calls it and `deck` is its height in plates of 0.14 m, from 4 to 20. Leave room for a 16 m approach from the land behind it, and open water on both sides of the outer 6 m for the two berths.

Nothing levels the ground for an island's pier, as is done for a destination's. So choose a shore where the land that the deck reaches, 16 m inland of `at`, is as high as the deck or up to 2 plates lower: that is as much as somebody walks up without jumping. Both berths need at least 1.4 m of water. [`game.sim.terrain.heightAt(x, z)`](#the-map) says how high the land is, and below 0 how deep the water.

With a pier, players can launch boats, and the island can have destinations: places out at sea with land, landmarks, people and things to find of their own. Each is a file of its own that names the island it belongs to. See [Add a destination](adding-a-destination.md).

An island without a coast has no pier. It can have destinations too: they stand in the open sand and players ride there on a worm, so the island then needs `worms`. See [Dry worlds](adding-a-destination.md#dry-worlds).

## Everything else

- `buildings`: a `kind`, a place, and `turn` in quarter turns, counterclockwise seen from above: `{ "kind": "cottage", "x": 40, "z": 62, "turn": 2 }`. The ground is leveled for each. With `y` it stands at that height instead. Keep them 21 m or more from the middle, along `x` or `z`. Most are about 7 m across, and `foot` in `src/core/scenery.ts` is half the width of each.
- `gates`: arches over the road, as shares of the way around it.
- `colors`: a list of shades for each of `grass`, `sand`, `rock`, `snow`, `dirt`, `yard` and `road`, picked at random for each tile. All seven are needed, also those your island has none of. Two to four shades are usual. `floor` is the sea bed, or what lies under the land beyond the map. `beyond` is that land, needed when there is no coast. `tarmac` tints the road.
- `sky`: `map` is `sky` (a clear day), `sky-desert` (warm and dusty) or `sky-dusk` (a low golden sun), `light` the color of the sun, and `haze` how thick the air is, about 0.001 to 0.003. `horizon` is optional: the color of the haze far away, as red, green and blue from 0 to 4 (`[1.55, 1.3, 1.02]` in Amber Reach). Otherwise it comes from the sky.
- `sound`: `songs` from the list in `src/songs.ts` (you will not hear them in your copy), or [one that you bring](adding-a-recording.md), which plays in every copy. Use `"shore": true` for grass in the breeze and waves by the sea, `"wind": true` for desert wind, and `water` for a pool you can hear, at its `x` and `z`. All are optional. You can also use `{}`.
- `labels`: up to 12 names on the map, each `{ "text": "Watchtower", "x": 34, "z": -42 }`.
- `outfits`: `desert` puts the desert clothes first in the wardrobe. Leave it out for the usual order.
- `vehicles`: the `car` (`roadster` or `buggy`) and `flyer` (`plane` or `skiff`) waiting on their jacks. Optional `pit` adds either a two-bay `rally` garage with a start gantry or a single open `outpost`. Both expect a clear, level 100 by 100 stud platform at the origin.
- `worms`: up to three hoopworms, each `[x, z, heading, seconds before it first comes up]`. They need `soft` ground.
- `courses`: timed runs on an `eagle` or a `worm` (`ride`), each with a `name`, 3 to 40 `gates` as `[x, height above the sea, z]`, and a `board` for the best times at `x`, `z` with quarter turns `turn` (0 faces south). The first gate starts the clock and the last stops it. Gates turn themselves to face along the way. Rings are 26 m across and must hang clear of the land; arches stand on the ground whatever their height says, and need deep sand 15 m to each side. An eagle turns in about 18 m and a worm in about 20 m. `tests/course.test.ts` flies and rides each released course from start to finish.
- `engineering` with `{ "yard": "proving-ground" }` lays out the nine workbenches, access paths and test sites on [Rivet Works](../islands/rivet-works.json). This layout needs a coast and keeps the vehicle garages, free building, combat and racing modes off the sites. [Rivet Works](engineering.md) explains its parts and scoring.
- `landmarks` places up to 16 models on the main island. Each entry has a `kind` and world coordinates `x`, `y`, `z` in meters, with `y` [the height of the land there](#the-map), or of the top of a building or of another landmark that it stands on. `npm run places` says what `y` should be when it is more than half a plate too high, or more than a brick too low. It cannot judge a model with nothing solid in it, such as a `sunlamp`, which hangs: look at those yourself. The kinds are `grotto`, `castaway`, `windsock` and `geode`, and the names under `sites` in the packs in `islands/models/`. `grotto` is a cave, `castaway` a wreck, `windsock` a striped mast 6 m high and `geode` a crystal: with a `pier` these four add nothing to download. There is no signpost: use a `windsock` to mark a place from afar, and `labels` to name it on the map. An island cannot put out catalog pieces; a destination can, with `builds`. Everybody who starts your island downloads the whole pack: one `brazier` brings all of `temple.glb`, 4.7 MB. Optional `turn` is in radians. A landmark with baked light belongs only at the site it was lit for, at full scale. For other models you can give `scale`.
- `football` adds an 11-on-11 stadium with a 100-yard field and up to two human players per side. Start from [Blitz Bay](../islands/blitz-bay.json). Set `quarter` to `180` or `300` for timed football with special teams. A value of `0` or no value starts in Quick Play. The host can switch formats in the lobby. Set `drives` to the Quick Play possessions per side, a whole number from 1 through 4. Set `huddle` to the play clock in seconds, from 10 through 60. Keep a flat area at the center with room for the stands and plaza. Leave `road` empty and omit `buildings`, `courses`, `match`, `battle` and `pier`.
- `match`: a game the island is made for, for four players. `plots` are the middles of the building plots, in whole multiples of 0.35 so that they sit on the studs; `half` is studs from the middle to each side, `tall` the height limit in meters, `money` what everyone may spend, `build` and `play` the seconds for each part. The first plot is the player's. `siege` is the only `game` so far. An island with a match has no vehicles put out, and forgets what was built when you leave.
- `battle`: heroes against a horde. `start` is where the heroes begin, `gates` where the horde comes from, `waves` how many there are and `rest` the seconds between them. `first` is how far along the first wave already is (1 is gentle, 4 or 5 can knock somebody out) and `climb` how much further each one is than the last. `more` can add to single waves, in order, where that leaves some too easy. That is enough for an open arena.
  - Set `gatehouses` to `true` for the working entrances in `training-ground.json`. Put each gate at least 31 meters from `start`. They face the starting area along the nearest grid axis. Leave room for a 57 meter wall, a clear approach and a few ranks of foes behind it. The first gate gets the training targets and banners. The host cycles through the gates in list order. Give the arena a `field` too, the corners of the ground that foes and bots find their way over, well outside the walls. This option is for open horde arenas only.
  - For a castle to hold, as in `beacon-keep.json`, add the following fields.
  - `beacon`: the flame they must keep alight, and `field`, the corners of the battlefield as `[x, z, x, z]`, from 20 to 220 m each way. Paths are worked out inside it, so it must hold the start, the beacon and every gate of the horde.
  - `gate`: where the portcullis hangs, in the arch of a `gatehouse`.
  - `ladders`: `[x, z]` of the foot, then of the top. More of them go up as the waves pass.
  - `sites`: where defenses can be bought, each a `kind` (`ballista`, `cauldron`, `stakes`, `font`, or `gate` and `beacon` for mending those) at `x`, `z`.

  An island with a battle has no building, vehicles or outfits, and cannot also have a `match`.

- `battle.contest`: capture the flag, everyone for themselves, instead of a horde. See `four-forts.json`. `flag` is where the flag stands, `homes` where each of the 2 to 4 players has to bring it, `camps` where each begins and comes back, and `time` the seconds it lasts. It also needs `start`, where they line up before it begins, and `field`. Leave out `gates`, `waves`, `rest` and everything that belongs to a castle. Make every side the same, turned: a test checks that all four forts are equally far from the flag.
- `heights.moat`: a ring of water around the middle, `r` meters out and `width` across, with banks `bank` wide and a bed `depth` meters under the sea. Bots do not swim, so give it bridges.
- `heights.isles`: separate flat-topped islets with sea between them, instead of one island. Each has a middle `x`, `z`, a radius `r` and a `height`. Needs `heights.coast`. With islets, `road` is usually an empty list.
- `eagles`: one or two giant eagles. Each has a `path`, a closed loop of 3 to 32 points `[x, height above the sea, z]`. It climbs over land that is in the way. Keep the points, and the rings of an eagle course, within 240 m of the middle: eagles turn back at 250.

## New models

A new kind of plant or building needs a model as well. Add it to `blender/scenery.py`, `desert.py`, `castle.py` or `arena.py` beside the others, build it with `node blender/build.mjs scenery`, `desert`, `castle` or `arena`, and list it in `src/core/scenery.ts` with what you bump into. Plants come in three variants, named 0 to 2.

Players can take a building apart if `src/core/blueprints.ts` has a plan for it: the same building laid out in catalog pieces, in studs and plates. Without a plan it always stands whole. `tests/buildings.test.ts` checks that each plan holds together and that no two pieces overlap. `node tests/scenes-run.mjs buildings` takes pictures of each building whole and in pieces, which should look alike.

## What makes a good one

- Clear, open ground around the yard, and a road worth driving.
- One thing you can see from far away and want to reach.
- Something you can only do there.
- An original place, with its own name. Not one from a film or another game.

Once an island is released, the ground under it must stay put, because people have built there. `tests/islands.test.ts` checks that for Green Isle and Amber Reach. It asks nothing of a new island.
