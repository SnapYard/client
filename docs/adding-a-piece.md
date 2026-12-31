# Add a piece

A piece is one entry in `src/core/catalog/` and a recipe that models it. Physics, snapping, search, the pieces window and saving all work from the entry. Every piece needs Blender once, for its model: [set it up](../CONTRIBUTING.md#setting-up-blender) first. To see what there already is, look through the pieces window (Tab), or at the names in `public/assets/parts/`.

## 1. Add it to the catalog

Open the file in `src/core/catalog/` for its kind and add a line beside similar pieces:

| File | Pieces |
|---|---|
| `bricks.ts` | Bricks, plates and tiles |
| `slopes.ts`, `stairs.ts`, `round.ts` | What their names say |
| `special.ts` | Studs on the sides, arches |
| `panels.ts` | Windows, fences and thin walls |
| `aircraft.ts` | Wings, tails, skids, cages and cargo |
| `wheels.ts` | Wheels and axles |
| `racing.ts` | Car bodywork: hoods, arches, screens, bumpers and spoilers |
| `pit.ts` | Garage pieces and track furniture: shutters, walls, start lights, cones and barriers |
| `machines.ts` | Seats, engines, thrusters, balloons, hover pads, turntables and lamps |
| `marine.ts` | Floats, boat motors, rudders and what belongs on a deck |
| `barque.ts`, `barque-dress.ts` | The sun barge: its hull, and its ornaments |
| `ironclad.ts`, `ironclad-dress.ts` | The forged ship: its hull, and what stands on it |
| `windhover.ts`, `windhover-works.ts` | The kestrel aircraft: its hull, wings and tail, and what drives it |
| `sunwall.ts` | The pieces of the temple's wall of pairs |
| `landmarks.ts` | The big pieces of the islands' own buildings |
| `casting.ts` | The casting floor: the crucible, cast plates, beds of sand and their rail |
| `match.ts` | Pieces only a match puts out |

If two files fit, go by the shelf a player would look on. The pieces window shows the pieces in the order they are written, but for those made for one ship, aircraft or puzzle (`SETS`), which come at the end of each shelf. A new file goes in the list in `src/core/catalog.ts`.

    part('brick-1x2x5', 'Tall Brick 1×2×5', 'Bricks', 'box', 2, 1, 15, 'wall column')

In order: a permanent id, the name players see, its category, the recipe, width and depth in studs, height in plates (a brick is 3), and extra words to find it by. The width runs along the piece's own x and the depth along z, and its front is -z: a slope is low there. The entry always gives the width first, whatever the name says: Plate 2×4 is `4, 2, 1`, and Ramp 6×2 is `2, 6, 3`. Copy the order from a piece like yours.

Search words are shared with every other piece. `FIRST` in `tests/search-order.test.ts` says which piece leads for each common word: add a line there for the words that should find yours.

The category is the shelf of the pieces window that it stands on: `Bricks`, `Plates`, `Tiles`, `Slopes`, `Stairs`, `Round`, `Special`, `Panels`, `Wheels`, `Racing`, `Flying`, `Boats` or `Machines`.

Options go last, in an object:

| Option | Meaning |
|---|---|
| `density` | Kilograms for each cubic meter of its box, which is its width, depth and height. Without it 150, or 210 for a plate or a tile. Most pieces that are not solid give one: a window has 80 |
| `volume` | Cubic meters, when the piece is far from filling its box: a swept wing has `26 * STUD * STUD * PLATE`, for the 26 cells it covers of 32. Its weight comes from this and `density`, and so does how well it floats |
| `mass` | Kilograms, to say the weight outright. Otherwise `volume` times `density`, and never under 1.5 |
| `tint` | The color it starts in, by its name in `src/core/catalog/colors.ts`: `'Tan'` |
| `channel` | For a flat piece with a groove along its top: the two ways the groove is open to, in the piece's own x and z, such as `[[0, 1], [0, -1]]` for one that runs straight through. A wall of pairs whose tile has one joins its stones by the groove |
| `studs`, `tubes` | Which cells have studs on top or sockets below, as a function of the cell, counted from 0 along x and z: `tubes: (_, z) => z < 2`. `studs: none` for a smooth top |
| `shapes` | What it collides as. Otherwise its box. A list, whose shapes may not be hollow or bent inwards: an arch is three boxes. `box`, `cyl` and `prism` in `src/core/catalog/part.ts` make them, in studs across and plates up: `box(2, 1, 4, 6)` is 2 studs wide, 1 deep, from plate 4 to plate 6. `prism` draws an outline out along x. For any other solid, give its corners in meters as a `hull`, as `noseShape` in `slopes.ts` does. Cover everything that can be seen, or other pieces can be built through it, and keep out of every opening that something should fit into. Shapes are made 14 mm smaller on each side when the game looks for room, so they may touch |
| `extra` | More places to connect, such as a stud on a side: `side(x, y, z, direction, type)` in the same file makes one, a `'stud'` unless it says `'tube'`. It is in meters from the middle of the underside, so multiply: `side(x * STUD, 2 * PLATE, z * STUD, [0, 1, 0])` points up |
| `p` | Numbers for the recipe. Its function in `blender/` reads them as `d['p']`: `slope` wants `lip` and `top`. Copy them from a piece with the same recipe |
| `thrust`, `lift`, `hover`, `engine`, `wheel`, `seat`, `marine`, `light`... | Behavior. `PartDef` in `types.ts` explains each |

Pieces that work, such as seats, engines, wheels, balloons and joints, hold on by their studs alone and cannot be stuck to a bare side. `needsStuds` in `src/core/catalog.ts` decides which, from their behavior.

If an existing recipe fits, as `box` does here, you need no Python: go on to [step 3](#3-build-the-model), which every new piece needs. Until its model is built the game starts without it: loading takes about eight seconds longer, the piece cannot be seen, and the browser's console says `These did not load:` with its id and the command that builds it. `tests/models.test.ts` fails and names the command that builds it. **Never change the id after release**: saves use it.

**Leave `VERSION` in `src/net/messages.ts` and `tests/fixtures/version.json` as they are.** Whoever publishes the game raises the number with `npm run raise`, once for everything that is new, and the game cannot be published until that is done. If each pull request did it, all of them would change the same two lines and conflict with each other. Why there is a number: a page that was opened before the piece was released does not know it. Without a new number that page still joins a host who has the piece, and plays until the host puts one down. Then the guest has to leave in the middle of the game, because the two worlds would differ from there on. A world that already holds one cannot be joined at all: the guest is turned back while it loads, with the same notice. With it, both players are told that their versions differ, and to reload the page, before they start. `tests/new-piece.test.ts` shows what happens without it.

## 2. Model a new shape

Add a function to the file with similar shapes, one of those in `blender/` that begin with `parts_` (`parts_bricks.py`, `parts_vehicles.py`, `parts_marine.py` and so on), and list it in `RECIPES` in `blender/parts.py`, on a line of its own in alphabetical order:

    def cone(m, d, D):

The top of `blender/parts.py` imports some of those files whole, with `*`, and the others name by name. In a file of the second kind, such as `parts_casting.py`, add your function to its import line too.

`m` collects the shapes, `d` is the catalog entry, and `D` is true for the close-up model and false for the simple one drawn far away. Use the tools in `blender/kit.py`: `box`, `prism`, `lathe`, `cyl`, `tube`, `torus`, `rod`, `ball`. `blender/parts_shared.py` has what recipes share: `studs(m, d, stud_seg(d, D))` for the studs, `shell` for a plain hollow brick, `at(x, y, z)` and `rot(axis, degrees)` to place a shape with `matrix=`, and the gap `G`. The origin is the middle of the underside.

When none of the tools makes your shape, build it from its corners with Blender's `bmesh` and hand it over with `m.add(b)`: `nose` in `blender/parts_bricks.py` is a short example. `hollow=`, which opens a shape from below as the other pieces are, belongs to `box` and `prism` alone. `prism` draws a side view. For an outline seen from above, use `bmesh` too: `quarter` in `blender/parts_landmarks.py` does. To open such a shape from below, do as `prism` in `blender/kit.py` does with its `hollow`.

A recipe works in meters, and the catalog in studs and plates. So multiply: `d['w'] * STUD` is the width, `d['d'] * STUD` the depth and `d['h'] * PLATE` the height, and `d['p']` has the numbers of the option `p`. `m.box` takes x from and to, then y, then z. `m.prism` takes an outline of `(z, y)` points and draws it out along x, so a shape that should run along z needs a quarter turn: `matrix=rot('Y', 90)`.

Materials are `plastic` (takes the player's color), `dark`, `metal`, `chrome`, `rubber`, `soft`, `panel`, `glass` and `glow`. `src/render/parts/finishes.ts` has all of them, such as `iron`, `gold`, `enamel`, `russet` and `timber`. `cast` is metal in the player's color, rough where it lies low and ground bright on top, and `molten` is metal of that color that glows: `blender/parts_casting.py` shows how to give it its heat. Fire and cloth that move are described under [Fire and cloth](adding-a-landmark.md#fire-and-cloth). Keep the model inside its footprint, with the hairline gap `G`, or neighbors will flicker.

To look like the others, a plain piece has:

- **Near** (`D` true): edges beveled by `BEVEL` (9.5 mm) in 2 steps, and open from below, with walls 5.2 cm thick and a roof 5 cm thick (`hollow=height - 0.05`). `undersides` puts the tubes in. Leave out a tube that would show through an opening.
- **Far** (`D` false): a bevel of 12 mm in 1 step, not hollow, and fewer sides. Use every material of the near model in the far one too: what is missing there disappears from afar.
- **Smooth curves**: bevel only the real corners. `prism` bevels every edge that turns more than 20 degrees, unless you give it a larger `smooth_angle`, in radians.
- **Few triangles**: `plate-2x4` has 1,200 near and 188 far.

The shade in corners is worked out for you.

## 3. Build the model

    node blender/build.mjs parts:your-piece-id

This writes `public/assets/parts/your-piece-id.glb`, in about a second. Several ids go in one run with commas between them. Commit the file with your code, a few kilobytes for a plain piece: with `blender/made.json`, it is the only built file that `git status` should show. Build it again after every change to its entry or its recipe. GitHub has no Blender, so the build writes down in `blender/made.json` what the model was built from, and `node --test tests/made.test.ts` tells you when it is older than its source.

The file is compressed as it is written, so do not make or change one any other way: a model that is not packed like the rest stops the game at start. If Git reports a conflict in a `.glb`, run the line above again after merging instead of choosing a side.

## 4. Try it

Run `npm run dev`, press Tab and search for it. Place it, turn it, build on it, and drop it off a jack. Check:

- It snaps where you expect, and studs line up with its neighbors.
- It looks right from below and from far away.
- The search words people would try do find it.

To have it looked at for you, in a real browser:

    PIECE=your-piece-id npm run scenes -- piece

It types the piece's name into the pieces window, takes it, puts it on Green Isle's starting platform and takes three pictures: `shots/piece-your-piece-id-window.jpg`, and `-0.jpg` and `-1.jpg` from two opposite sides. That takes about 7 seconds. Look at them. None shows it from below: turn it over in the game for that. It fails, with a line that begins `WRONG`, when there is no such id, when its own name does not find it, or when it cannot be put down. A wheel, which wants an axle, is only stood there, and the line says so. Several ids go in one run with commas between them, and without `PIECE` it shows `brick-2x4`. The scene `finder` is no help here: it tries the window with three searches of its own, and never yours.

Then run the tests that try every piece, which take about 5 seconds:

    node --test tests/engine.test.ts tests/models.test.ts tests/search.test.ts tests/search-order.test.ts

They place every piece in all 48 orientations, and check that each has something to bump into and a model. If yours does something new, add a test to `tests/engine.test.ts`. [CONTRIBUTING.md](../CONTRIBUTING.md#before-you-open-a-pull-request) has the checks to run before a pull request, and [AGENTS.md](../AGENTS.md#writing-a-scene) says how to write a scene of your own.

In the pull request, add a picture of the piece.

## A new color

Add a line at the end of `COLORS` in `src/core/catalog/colors.ts`: its name, its color, and `tags` for other names to find it by, with commas between them (`'dark blue, navy'`). Nothing else is needed: the pieces window counts its swatches from the list. A new color goes at the end, and none is ever moved or taken out, because a save keeps each piece's color as its place in that list.

## New behavior

A new kind of machine needs code as well: a field on `PartDef` (`src/core/catalog/types.ts`), what it does in `src/core/vehicle/`, in the file for that job, and anything that moves or lights up in `src/render/parts/moving.ts`. Searching for `gravity` shows everything the antigravity cores needed.
