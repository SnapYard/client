# Add a landmark

A new landmark, thing to find or door for a [destination](adding-a-destination.md) needs a model, and models are made with Blender: [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up-blender) says which version. A destination made of the landmarks there are needs none of this.

A statue or a carving of a person is made from our own figure: [A statue](the-figure.md#a-statue).

A landmark stands still. For something large that moves, such as a ship under way, [Change the engine](changing-the-engine.md#something-large-that-moves) is the guide, and such a change is welcome.

## A pack

Those that belong together make a pack: one `.glb` in `public/assets/`, built by a script in `blender/`, and one JSON file of the same name in `islands/models/` that says what is in it:

    {
      "pack": "shrine",
      "sites": { "spire": { "draw": [60, 400], "size": 6, "blocks": [[0, 4, 0, 0.9, 4, 0.9]] } },
      "finds": ["idol"],
      "doors": { "shrineDoor": { "size": [3.5, 5, 0.5], "sinks": 4.9 } }
    }

| Field | Meaning |
|---|---|
| `pack` | The name of the `.glb` |
| `sites` | Landmarks, by the name a destination's `sites` use. In the `.glb` each is `spire@0`, and `spire@1` for far away |
| `draw` | Meters within which it is drawn in full, and beyond which it is not drawn |
| `size` | Half its largest size, in meters |
| `blocks` | What is solid: boxes in the model's own frame, each its middle `x, y, z` and half its size each way, in meters. For a ramp or a slanting rail two more numbers may follow: how far it is turned, in degrees counterclockwise from above, and how far its +x end is tilted up |
| `smoke` | Optional, in a site: the mouths of its chimneys, up to 12, each `x, y, z` in the model's own frame and half how wide it is, in meters. They smoke all the time, the widest the most and the highest, but not while the camera is in the site's `within` or `box`, nor from beyond the first number of `draw`. If a script writes the file, put the list in the script: the forge's is in `data()` in `blender/forge_plan.py` |
| `beacons` | Optional, in a site: lamps that people steer by, up to 4, each `x, y, z` in the model's own frame and its radius from 0.2 to 5, in meters. Each has a soft, steady, warm glow that the haze does not hide and that never looks smaller than a thirtieth of its distance each way, so a lighthouse is found from a kilometer off. Rock before it hides it. Within 50 meters there is only the lamp that you modeled. Use it for one lamp at a destination |
| `finds` | Things to pick up. In the `.glb` each is one model by that name |
| `doors` | [Doors](adding-a-destination.md#doors) that sink into the ground: `size` is width, height and thickness, and `sinks` how far, in meters. In the `.glb` each is one model by that name, with its origin at the middle of its foot |
| `rigs` | Optional: sets of models that a [hoist](adding-a-destination.md#a-hoist) can be made with, by the name that its `style` gives. `lever`, `arm`, `hand`, `rider`, `catch`, `finger`, `buffer`, `spring` and `link` are names of models, each of one material: the stand of the lever with a dial on it, the lever, the dial's hand, the rider of the balance, a stop's plate, its finger, the bracket over that, the spring between the two, and one link of a chain. `pivot` and `dial` are where the lever and the hand turn, in the stand's own frame. `enough` and `sweep` are degrees either side of the dial's middle: as far as its green goes, and as far as the hand goes. `rule` is how high the balance is over the rail's top and how far out from its back edge, `home` where the rider waits along the rail, `long` how far apart links are laid, and `tall` how high a stop's spring is when nothing presses it |
| `light` | Light worked out beforehand, for one landmark among its `sites`. Leave it out and the pack is lit like everything else. See [Baked light](#baked-light) |

To put a new pack in the game:

1. Write `blender/<pack>.py` with a `build()` that makes every model. [An example](#an-example) below is a whole one, with what each part is for. `blender/voyage.py` is the simplest in the game. `temple.py` and `forge.py` are large.
2. Write `islands/models/<pack>.json`, or have the script write it, as `temple.py` and `forge.py` do. The game and the Blender build find a pack by these two files. `pack` in it must be the name of the file, in lower-case letters, numbers and dashes.
3. Run `node blender/build.mjs <pack>`. It writes `public/assets/<pack>.glb`, compressed, and beside it `public/assets/<pack>-far.glb`, which holds only the `@1` models. A small pack takes a second or two. Commit both, and `blender/made.json`, with the script.
4. Run `npm run places`. If something in the JSON file is wrong, it says what and where, in under a second. `node --test tests/models.test.ts tests/far.test.ts` then checks that every name has a model and that the two files belong together.

Names must differ from those in every other pack. Only islands whose destinations use a pack load it, and they start with the `-far` file alone: the pack and its light are fetched after the start, as somebody is on the way there. So give every landmark an `@1` model that is good enough to be looked at for a few seconds from close by, and keep it small: it is what every visitor to the island downloads, whether they go to your destination or not. Doors and things to find are drawn once the pack is here. [How it works](features/loading-destinations.md) has the rest.

A new plant for `scatter` still goes in `blender/voyage.py` beside the others, in `SITES` in `src/core/models.ts`, and in `WILD` in `src/core/terrain/sites.ts`. Tests check that every name has a model.

## An example

This is all of `blender/shrine.py`, for the file above: a landmark, a thing to find and a door.

    """A stone spire, the idol to find beside it and the door of its vault."""
    from kit import *
    from parts import at, rot
    from harbor import paint

    STONE, DARK, GOLD = 0x8d8478, 0x4c4740, 0xffaf19

    def spire(m, D):
        paint(m, DARK)
        m.box(-1.2, 1.2, -.3, .4, -1.2, 1.2, bevel=.05)  # the foot goes 30 cm into the ground
        paint(m, STONE)
        m.box(-.9, .9, .4, 6.4, -.9, .9, bevel=.04)
        m.cyl(1.4, 6.4, 8, 4, r1=.06, bevel=.02, matrix=rot('Y', 45))  # four sides make it a pyramid
        if D:  # the gold bands are on the near model only
            paint(m, GOLD)
            for y in (2, 4): m.box(-.94, .94, y, y + .2, -.94, .94, bevel=.02)

    def idol(m):
        paint(m, GOLD)
        m.cyl(.2, 0, .1, 12)
        m.ball(.17, matrix=at(0, .27, 0), seg=12, rings=6)

    def door(m):
        paint(m, DARK)
        m.box(-1.75, 1.75, 0, 5, -.25, .25, bevel=.03)

    def build():
        for lod in (0, 1):
            m = Mesh()
            spire(m, lod == 0)
            m.finish(f'spire@{lod}', tinted=True, samples=22 if lod == 0 else 9, reach=.96, ground=True)
        for name, make in (('idol', idol), ('shrineDoor', door)):
            m = Mesh()
            make(m)
            m.finish(name, tinted=True, samples=20, reach=.3)

What it shows:

- **Shapes.** `Mesh()` collects shapes, in meters, with y upwards. `m.box` takes x from and to, then y, then z. `m.cyl` takes a radius, y from and to and the number of sides, with `r1` for another radius at the top. `m.ball` takes a radius. `matrix=at(x, y, z)` moves a shape and `matrix=rot('Y', 45)` turns it. `blender/kit.py` has the rest: `prism`, `lathe`, `tube`, `torus` and `rod`.
- **The other side.** A `matrix` that mirrors, such as `Matrix.Scale(-1, 4, (1, 0, 0))`, turns a shape inside out: its faces then point inward, and the game does not draw them from outside. `Mesh.add` does not put that right. Use a turn in place of a mirror where the shape allows it, or make your mesh a `Mesh` with an `add` that reverses the faces first, as `Zoned` in `blender/figure_shapes.py` does.
- **Boards on a hull.** `patch` in `blender/parts_barque.py` lays a board on a curved side, but only from y = 0 up: lower points are lifted to 0, because a piece ends there. A hull that goes on under the water needs a version without that.
- **Color.** `paint(m, 0x8d8478)` colors every shape that comes after it, until the next `paint`.
- **`finish`** makes one model of what was collected, by the name that the JSON file has for it. It also works out the shade in corners and under ledges, and paints it in:
  - `tinted=True` keeps your colors, with the shade in them. Without it only the shade is kept, for a model that takes its color in the game as a piece does.
  - `samples` is how many ways each point looks for something that shades it. More is smoother and slower: 22 near and 9 far are enough, and 20 for something small.
  - `reach` is how far it looks, in meters: about a meter for a landmark, and 30 cm for something to hold.
  - `ground=True` shades the foot as the ground would. Leave it out for what hangs in the air, floats or moves.
  - `ao=False` paints no shade at all. Only a model with [baked light](#baked-light) wants that.
- **Near and far.** A landmark is made twice: `spire@0` to be seen from close by, and `spire@1` from far off. `D` is true for the near one, so leave small things out when it is false. Things to find and doors are made once, with no `@`.
- **The origin.** A landmark's 0, 0, 0 is put on the ground at its place in the destination's `sites`, so y is 0 at the ground. Let its foot go a little below 0, 30 cm here, so that no gap shows where the ground is not quite level. No deeper: `ground=True` takes the ground to lie at the model's lowest point. A thing to find turns about its own upright axis, with its origin some 0.9 m above the `at` that the destination gives it, so put the origin under its middle. A door's origin is the middle of its foot.
- **`build()` only makes the models.** It writes no file. `blender/build_assets.py` calls it, then exports whatever was finished and writes the `-far` file.

Give your pack and its models names of your own. `shrine` and `spire` are taken: `tests/places.test.ts` makes a pack of that name to try the checker with, and fails when the game has another.

## Baked light

A landmark that you can walk into looks flat without light of its own: the game's sky lights a cellar as brightly as a roof. A pack can have the light of one landmark worked out beforehand. It then holds only where that landmark stands, among the things that stand around it, so the landmark may be used once, at one destination, and not scaled.

    "light": {
      "at": "far-rock",
      "of": [{ "site": "spire", "map": ["shrine-map", "shrine-map-half"], "points": "shrine-points" }],
      "air": "shrine-air",
      "beams": [[-1, 1, 8, -1, 1, 9]]
    }

| Field | Meaning |
|---|---|
| `at` | The `id` of the destination where it stands |
| `of` | The models the landmark is made of: one, or several such as a shell and the rooms in it. All stand in the same place, turned the same way, and light each other. The air is measured from the first |
| `of.site` | Which of the pack's `sites` it is |
| `of.map` | The files of light on its big faces, without `.light`: full size, and half size for phones and low quality |
| `of.points` | The file of light at the points of its ornament |
| `air` | The file of light in the air around it, which lights the player, pieces, doors and props |
| `beams` | Optional. Openings in its roof that the sun comes through, where dust shows it: x from and to, height, z from and to in the model's own frame, and how far the light goes on, in meters |

To make the files:

1. Write `blender/<pack>_light.py`: its rooms, its solid walls, what burns, and how strong each kind of light is. [One room](#one-room) below has a whole one. `blender/foundry_light.py` is the shortest in the game, at 23 lines, and `temple_light.py` and `forge_light.py` are larger. The top of `blender/bake.py` lists every name, and what a model needs for its light to come out clean.
2. Make big plain faces of the material `plastic` and carving, inlays and moldings of `ornament`. Big faces take their light from a picture, which holds a sharp shadow in the middle of a wall. Ornament takes it from its points, so there can be hundreds of thousands of triangles of it. A big face that is called `ornament` is put in the picture all the same, and a tiny thing that is called `plastic` is not.
3. In the pack's script, call `unwrap([near, far], 2048, by_rooms(ROOMS))` from `blender/lightmap.py` for each model, before `export`. It lays out the picture, finest inside the rooms, and prints how fine that came out: 16 dots to a meter indoors is good. If it is less, make more of it `ornament`, or make two models of it.
4. Color the model with the plain colors of its stones. Do not darken corners or paint shadows, or they will be there twice. `finish` paints shade unless it is told not to, so finish these models with `ao=False`: `m.finish('cell@0', tinted=True, ao=False)`. Whatever is made of `glow` gives light by itself.
5. Run `node blender/build.mjs light:<pack>`. It builds the models and bakes them where the destination has them, with the ground and everything that stands there. `FINE=0.06 node blender/build.mjs light:<pack>` is a rough try in a few minutes. The real thing takes from half an hour to several hours, more for a large building with many rooms. Commit only the real one. It uses four processors, or as many as `THREADS` says. Leave it at four for the one you commit: Blender's sculpting gives slightly other points with another number, and then building the pack alone would not give the same file. `DEVICE=METAL` before it traces the rays on a Mac's graphics card, which is far quicker: on an M4 Pro the temple's real bake took under five minutes that way, where four processors take about thirty. `DEVICE` takes Blender's other kinds of card as well (`OPTIX`, `CUDA`, `HIP`, `ONEAPI`), and says which kinds the computer has if it is given one that it lacks. The game sees the new models and their light only when all of it is done.
6. To change only how strong each kind of light is, edit `MIX` and run `node blender/build.mjs mix:<pack>`, which takes seconds. It works from the last bake on your own computer, which is not in the repository, so bake once first. If the pack's `.glb` is not the one that was baked, it says so and changes nothing: run `light:<pack>` again. If a bake got as far as `baked in` and then failed, on a mistake in `MIX` for example, correct that and run `mix:<pack>`: it finishes the job, and puts the models from that bake in place too. When the light is right, run `node blender/build.mjs <pack>` once: the models come out as they were, and `blender/made.json` learns that they belong to the script as it is now.

Bake again after changing the model, or after moving or adding anything that stands at the destination. The tests notice a changed model or a turned landmark, but not a moved lamp.

### One room

The smallest landmark with light of its own is one room with a doorway. Here it is a `cell` in the pack `shrine`: 6 m by 8 m inside and 4 m high, with walls 30 cm thick and a lamp under its roof. All of `blender/shrine_light.py`, in the model's own meters:

    """One room: daylight through the doorway, and a lamp under the roof."""
    ROOMS = [(-3, 3, 0, 4, -4, 4)]
    SAMPLES = {'sky': 192, 'sun': 192, 'fire': 96, 'stone': 96}
    MIX = {'sky': (1, 1, 1), 'sun': (1, 1, 1), 'fire': (1, 1, 1), 'stone': (1, 1, 1)}
    LOW, HIGH, CELLS = (-5, 0, -9), (5, 6, 6), (1, 1, 1)
    FLAMES = {}
    LAMPS = [((0, 3.4, .5), .2, (1, .65, .32), 45)]
    STRONGER = []
    LEAVE_OUT = ()
    WALLS = [(-3.3, 3.3, -.3, 4.3, -4.3, 4.3)]
    OPENINGS = [(-3, 3, 0, 4, -4, 4), (-1, 1, 0, 2.6, -4.3, -4)]

And in `blender/shrine.py`, with `lit()` as the last line of `build()`:

    def cell(m, D):
        paint(m, STONE)
        m.box(-3.3, 3.3, -.3, 0, -4.3, 4.3)  # the floor
        m.box(-3.3, 3.3, 4, 4.3, -4.3, 4.3)  # the roof
        for x in (-3.3, 3): m.box(x, x + .3, 0, 4, -4.3, 4.3)  # the long walls
        m.box(-3, 3, 0, 4, 4, 4.3)  # the back wall
        for x in (-3, 1): m.box(x, x + 2, 0, 4, -4.3, -4)  # the front wall, on each side of the doorway
        m.box(-1, 1, 2.6, 4, -4.3, -4)  # and over it

    def lit():
        from lightmap import by_rooms, unwrap
        from shrine_light import ROOMS
        both = []
        for lod in (0, 1):
            m = Mesh()
            cell(m, lod == 0)
            both.append(m.finish(f'cell@{lod}', tinted=True, ao=False))
        unwrap(both, 2048, by_rooms(ROOMS))

In the JSON file `cell` is one more of the `sites`, and the `light` names it: `"site": "cell"`.

How to choose the numbers:

- **`ROOMS`** is each room as a box of its inside: x from and to, then y, then z.
- **`LOW`, `HIGH` and `CELLS`** are the block of air whose light is kept: its lowest corner, its highest, and the size of a cell, in meters. The player, pieces, doors and things to find take their light from this air. Let it hold every room, and go on for a few meters past the walls, the roof and each doorway: it fades into the ordinary light over its last 2 m at the sides and the top. Here it ends about 2 m past the walls and the roof and 5 m out from the doorway. Start it at the floor. Cells of 1 m are what every pack in the game has. Smaller ones mean more of them to bake and to download.
- **`MIX`** is how strong each of the four kinds of light is, as red, green and blue: `sky` for the sky's, `sun` for sunlight thrown on from where it falls (the game draws the sun's own light itself), `fire` for the lamps', and `stone` for the light of whatever is made of `glow`. Begin with 1 for all, which is the light as it was measured, and look. Then turn them by eye: more than 1 makes a kind stronger, and unequal numbers color it. The foundry's sky is `(.9, 1.04, 1.35)`, a little blue, and its fire `(.96, .84, .73)`, warm. A change to `MIX` needs no new bake (step 6).
- **A lamp** in `LAMPS` is where it is, how big it is, its color and its strength in watts. A bigger lamp throws softer shadows. The watts are found by trying. Those in the game give a start: a lantern or a hanging lamp has 30 to 75, a brazier or a hearth 110 to 180, and the great fires of the forge up to 280. The 45 here is a first guess, from the lamps on the foundry's columns.
- **`FLAMES`** gives a lamp to every landmark of one kind that stands at the destination: `'brazier': (2.05, .15, (1, .56, .22), 110)` is how high its flame is above its foot, then its size, color and watts.
- **`WALLS`** is what is solid, and `OPENINGS` are boxes cut out of it. Here the whole block of the cell is solid, and the room and its doorway are cut out. The bake fills what is left, so that no light creeps in through a join where two boxes of the model only touch. Make walls and roofs at least 20 cm thick.
- **`SAMPLES`** as they are here are the foundry's. `STRONGER` and `LEAVE_OUT` stay empty until you need them.

To see it, bake roughly, with `FINE=0.06 node blender/build.mjs light:shrine`. Then walk in with `npm run dev`, or run `DESTINATION=your-id npm run scenes -- destination`: if the destination has the room in its [`rooms`](adding-a-destination.md#rooms), the figure stands in it, there is a picture of it in `shots/`, named `your-id-room-…`, and the list says how much light it found there, or that it is as good as black. `npm run scenes -- templeLight` shows only the temple.

## A shell and its rooms

Rooms with fine detail are best made as a model of their own, at the same place as the shell around them. Two optional fields in `sites` then say when each is drawn in full:

| Field | Meaning |
|---|---|
| `box` | For the rooms: their bounds, as x, y and z from and to in the model's own frame. `draw` is counted from there and not from the model's middle |
| `within` | For the shell. While the camera is in `box`, the shell is drawn as from far off, unless one of `seen` is in view: the boxes around the doorway, the windows and the holes in the roof through which it shows from inside. Its shadow stays that of the full model |

## Rock

A model that has baked light can have the surface of weathered stone: sand, flakes, seams and pits that show from 2 m and are gone at 30 m. Make those faces of the material `rock`, by that name and no other:

    slot = m.slot('rock')

Everything else about `rock` is as for `ornament`. It takes its light from its points, at any size, so a face of it should be no longer than some 4 m. Its colors are the model's own, tinted in beds from pale to rust by how high they are in the model; what is green on it stays so. The heights of the beds are `BEDS` in `src/render/rock.ts` and are set for Kestrel Rock, so any other rock gets the same beds at the same heights. The grain comes from one picture for all rock, `public/assets/stone.webp`, which `blender/textures.py` paints, and lies in the model's own meters with the beds level. In the shade `rock` loses most of the blue of the sky's light, for buff stone would look green in it. Near by it also keeps the haze gray instead of blue, up to some 300 m. At low quality, on phones and on tablets the grain is left out and the color is the same. Without baked light `rock` is drawn like any other face.

What is made of another material does not change. `tests/rock.test.ts` holds the names.

## Gold, glow and hide

To make a part of a site model shine like metal, give its points a color whose fourth channel (alpha) is .38. The game then draws it with almost nothing but reflections: dark where it faces the dark, bright toward a fire or the sky. Pieces use the finish `gold` instead.

The same channel has two more finishes, so one mesh can have them all:

| Fourth channel | What it is |
|---|---|
| under .15 | It glows, in its own color |
| .31 to .45 | Metal |
| .64 to .77 | Hide: duller than the rest |
| 1, as `paint` leaves it | The plain surface |

Between two of these they run into each other, so stay well inside one. In a script, set the color with its fourth number: `m.tint = (*srgb(0xffaf19), .38)`. `finish` keeps it with `tinted=True`, and puts 1 in its place without. What glows this way gives no light in a bake: that takes the material `glow`. `castFinish` in `src/render/shaders.ts` is where it is drawn.

**None of this works on cloth.** As a model loads, the game writes into that channel of `cloth` and `flag` how far each point may move, over whatever was there. `lava` uses the channel for its own purpose too.

## Things that repeat

A flower or stud that stands in many places is written to the file once, with a list of its places, and the game copies it back when it loads. This happens by itself to `ornament` in a model that has baked light. Two things count as the same when they have the same faces, sizes and colors and differ only in where they stand and in quarter turns about the upright axis. To keep the download small:

- Use few sizes, and place copies with quarter turns. A mirrored or stretched copy counts as another thing.
- Take a hidden face out of all the copies or of none.

## Fire and cloth

These materials move by themselves wherever the game draws them. The first four work in landmarks and in pieces, `lava` only in landmarks. The graphics card does the work, so they cost nothing where there are none.

| Material | What it does |
|---|---|
| `flame` | Burns. What you model is not drawn: it says where a fire stands, how wide it is and how tall, and the game puts real fire there, a little wider and up to half as tall again at its highest licks. One plain cone is enough, with its foot on what burns. Shapes that come within 6 cm of each other are one fire. Put coals with some `glow` between them under it, and leave room above it. A small flame, under some 10 cm, burns as quietly as a candle. Its light on the walls comes from `FLAMES` in the pack's bake |
| `flame-deep` | The same, for a fire down in a pipe that burns out of its mouth, such as a funnel. The air glows only around the part above the mouth, so that nothing shines through the pipe |
| `cloth` | Hangs from its top edge and sways a little, at most 25 cm at the foot |
| `flag` | The same for cloth that flies from a pole. It is held at the end nearest the rest of the model, and waves run outwards from there, up to some 45 cm at the tip. All the flags of one model must fly the same way. The game takes the middle of all that is not cloth in the model for the pole, and holds each flag at the end nearer to that. So with two masts far apart, a flag may be held by its loose end: make a model for each mast |
| `lava` | Runs and glows, and gives light in a bake. The color of its points says how: red is how far down the stream a point lies (40 m from 0 to 1), green how hot it is, blue how far across (16 m from 0 to 1, the middle at a half), and the fourth channel how fast it runs, 1 for a fall and 0 for what only glows |

Sheets that touch are taken as one, so a border goes with its banner. In one model use either `cloth` or `flag`. Whatever is fixed to cloth must be cloth too, or it stays behind. A piece takes its color from its finish, so in pieces `cloth` has the color the player chose, and `cloth-spring`, `cloth-panel` and `cloth-enamel` are cloth in those finishes, as are `flag-spring` and so on.
