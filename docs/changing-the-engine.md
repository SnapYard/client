# Change the engine

A new creature, a new way to move, a new kind of machine or match, a fix in the physics: anything that a data file or a piece cannot say is a change to the engine. Such changes are as welcome as new islands. Build it and send the pull request, large or small: nobody has to be asked first, and one that can be played is the best way to talk about it. [CONTRIBUTING.md](../CONTRIBUTING.md) says what makes a large one easy to accept.

The example all through this guide is a creature to stand on: a sea turtle that swims around an island and carries whoever climbs on its back. It is not in the game. The giant eagle is, and is built the same way: `src/core/eagle.ts` is the file to read first.

## Where things go

| What | Where | May import |
|---|---|---|
| What happens: movement, rules, physics | `src/core/` | `src/core` alone. No page, no drawing, no browser. It runs in Node, which is how it is tested |
| What players tell each other | `src/net/` | `src/net`, `src/core` |
| What it looks like | `src/render/` | `src/render`, `src/core`, `src/asset.ts`, `src/kept-store.ts` |
| Windows, the map, styles | `src/ui/` | Not `src/game`, which hands it what it needs |
| Keys, hints, camera, and joining it all | `src/game/` | All of the above |

[AGENTS.md](../AGENTS.md#where-things-are) says what each file is for. `npm run lint` refuses an import that goes the wrong way, and a loop of imports. If two files need each other, move what both need to a file of its own, or import only its type.

**The engine never asks which island it is on.** What an island has is a field in its file.

### A new field in an island's file

Every place that it goes, in order:

1. `src/core/island/spec.ts`: the `Island` interface.
2. `src/core/island/form.ts`: the shape `ISLAND` that checks it, with a `?` after its name, since the other islands do not have it.
   `place` there is a coordinate on the island, at most 268 m from the middle.
   What lies further out, such as the way of a ship far out at sea, needs a `num(from, to)` of its own.
3. `src/core/island/sense.ts`: `checkIsland`, for what a shape cannot say, such as that it needs a sea.
   An island for one game keeps some fields out: `games` there says which.
4. `src/core/island/models.ts`: `ownModels`, if it brings a file of models. Without this the models are never fetched.
5. `src/core/sim.ts`, if it does something: made once in the constructor, and called each step as [the table below](#one-world-several-computers) says. Then its lines in `tests/both-sides.test.ts`.
6. `src/game/drawn.ts`, if it is drawn by a class of its own: [Drawing it](#drawing-it).
7. [Add an island](adding-an-island.md), which describes every field.
8. A test of it.

It needs no message of its own: whoever joins is sent the host's whole island file, and checks it with `checkIsland`. An older page refuses such a file, so say that in the pull request and leave `VERSION` alone: [Sending something new](#sending-something-new).

## How the game layer is put together

`src/game/` joins everything. `Game` in `src/game/game.ts` makes one of each and hands itself to them: what draws (the stage, the world, the figure), and a class for each job, such as `Driver`, `Builder` or `Together`. It has the frame, which calls them in order.

**No class takes the whole game.** Each says at its top which part it needs, and gets no more:

```ts
import type { Game } from './game.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'clock' | 'sim' | 'toolbox'>> & Pick<Game, 'yaw'>

export class Kite {
  private readonly game: Needs
  constructor(game: Needs) {
    this.game = game
  }
}
```

`Readonly` is for what it only reads. What it sets, here `yaw`, stands apart, so that anybody can see who changes what. These are types only: the built game is the same with or without them. A test gives the class a small object with those few things in it, and needs no `Game`.

### Adding a feature

1. A file of its own in `src/game/`, with its `Needs`.
2. A field in `Game`: `readonly kite = new Kite(this)`. Such a field is made before `sim`, `stage` and `figure` are there, so its constructor may keep the game and not read it. One that reads them at once is made in the constructor of `Game`, after what it reads.
3. A call in `frame`, or in `Show.frame` if it is only seen or heard.
4. If a part of yours needs the game too, export its `Needs` and add them to your own, as `src/game/touch.ts` does. Then what you hand on can be read as well.

What not to do:

- Do not take `Game` itself, or reach it through `page.game`. `tests/standards.test.ts` refuses both.
- Do not add to a list of needs in passing. A long one says that a class does too much: the longest are in `show.ts`, `input.ts` and `builder.ts`, and they are where splitting would help most.
- Do not move a line in the constructor of `Game` without a reason. The order decides what lies over what on the page, who hears of a piece first, and what enters the scene when. `tests/drawing-order.test.ts` holds the part of it that is drawn.

### A new kind of island

What is only drawn, as eagles and worms are, is one entry in `src/game/drawn.ts`, and `game.ts` stays as it is: [Drawing it](#drawing-it). A mode with rules of its own, like football or the workshop, still has named places in `Game`:

- The stadium has a frame and a first frame of its own, in `frame` and `bootFrame`, and is asked in `pause` and `choosing`.
- The workshop is asked in `setBuilding`, `showMap`, `escape`, `start`, `pause`, `choosing` and `frame`.
- Battles, matches and races are drawn by `BattleRenderer`, `SiegeRenderer` and `CourseRenderer`. `Game` makes them, and `news.ts`, `matching.ts` and `runs.ts` update them.
- What each mode keeps is decided in `save` in `src/game/saving.ts`.

### Two knots that are still there

Either would be a good thing to take on, a few files at a time.

- **The direction of view is set from many places.** `yaw`, `pitch`, `zoom` and `fly` are fields of `Game` that more than twenty files write. In each, the `Pick<Game, ...>` that stands outside `Readonly` names what it writes, so the list of writers can be read off.
- **`src/game/page.ts` is the larger obstacle to testing this layer.** It holds the page, the sound and the network as things made once, as the file loads, and waits there for the party to arrive, so whatever imports it gets all of that. Tests put a stand-in in its place: `tests/prompts.ts` shows how. Begin with what one class imports from it, and hand that in instead.

## One world, several computers

Read this before you write a line, even if you only play alone: every island can be shared.

- **The host has the only real world.** `Sim.step` in `src/core/sim.ts` runs there. A guest runs `Sim.copy` instead, where nothing moves by itself but the guest's own figure. What is only in `step` works alone and stands still for every guest.
- **Everybody's own figure is moved on their own computer,** by the same code for host and guest. That code is `Sim.figures`, which both `step` and `copy` call.
- **A guest changes the world only by asking,** with an `Act` (`src/core/act.ts`), which the host checks as if a stranger had sent it. Call `together.do` from `src/game/`, never the simulation itself.

Where to call something new that has to move on both sides:

| What it is | Where |
|---|---|
| It moves figures, or carries them, as the worms and the eagles do | Once, in `Sim.figures`. Both sides then have it. A guest passes in the `Mirror`: use it to put the thing where the host says, in place of letting it decide for itself |
| Anything else that both sides work out, such as something that follows from the time | In `step` **and** in `copy`. Their order differs in a few places, and a comment there says where |
| Only the host works it out | In `step` alone. Then a guest has to be sent the outcome: see [below](#sending-something-new) |

`tests/both-sides.test.ts` tells you if you forgot. It takes one step as a host and one as a guest on every island, and writes down each call that the step makes on a part of `Sim`. It fails with the name of any call that a host makes and a guest does not, unless `HOST_ALONE` in that file says how a guest gets to see the outcome. It also holds the order of the calls, so a new one needs its line in the lists `HOST` and `GUEST` there, and in `NEEDS` if only some islands have the thing. It sees methods of what `Sim` keeps in a field, on the islands in `islands/`. It does **not** see a bare function, nor something that no island has yet, and it cannot tell whether the thing is in the same place for everybody: that is for [your own test](#testing-it), with a host and guests.

Choose how your new thing gets to be the same for everyone:

1. **It follows from the time.** If where it is can be worked out from `sim.time` and the island's file alone, nothing needs to be sent: a guest's `sim.time` follows the host's, about a tenth of a second behind. The cranes of Rivet Works do this (`src/core/engineering/fixtures.ts`).
2. **The host says where it is.** Needed as soon as anything a player does, or anything that went before, changes it. The eagle does this.

What makes two computers disagree, when each works something out for itself: `Math.random`, the clock of the computer (`Date.now`, `performance.now`), the frame rate, where this computer's own player or camera is, and adding up small steps from a different beginning, since a guest may join an hour later. Use `sim.time`, the fixed `STEP`, and numbers from the island's file. Chance is fine in what only the host works out, if the outcome is sent.

## Changing the physics

The constants are in `src/core/units.ts`. `Sim` makes one Rapier world and steps it 120 times a second. Rapier moves loose builds. The rest applies its own forces before each step:

| What | Where in `src/core/` |
|---|---|
| Springs and tires | `vehicle/suspension.ts`, `vehicle/wheels.ts` |
| Lift and hovering | `vehicle/balloons.ts`, `vehicle/hover.ts` |
| Water | `water.ts` |
| The weight of a person on what they stand on | `character/footing.ts` for our own figure, `other.ts` for everybody else's |
| A figure's own fall, which is not Rapier's | `character.ts`: 1.7 times gravity on the way up and 2.2 on the way down |
| How high a step somebody on foot climbs, and how fast | `character/body.ts`. `tests/high-steps.test.ts` and `tests/figure-walks.test.ts` hold it |
| The foes of a battle | `battle/foe-moves.ts`, with a `FALL` of their own |
| The test rigs of Rivet Works | `engineering/test-rig.ts` and `air.ts`, each with a Rapier world of its own |
| The ball and the players of Blitz Bay | `football/`, with numbers of their own and no Rapier |

A constant is imported wherever it is used, also where something is only worked out beforehand or drawn, such as the flight of a catapult's boulder. So before you change one, run `grep -rn GRAVITY src`, or its own name, and decide for each.

- The weight of a person on what they stand on is worked out once, as the file loads, in `character/footing.ts` and again in `other.ts`. Both are easy to miss.
- The flight of a boulder is worked out again outside Rapier in three files: `src/core/siege.ts` (the way that is shown, and how bots aim), `src/game/sling.ts` (aiming with a finger) and `src/render/siege.ts` (the dots).
- What the shelf says that a piece lifts, carries or pushes comes from the same constants, in `src/core/rating.ts`.
- Gravity is one constant for every island. For an island with a pull of its own it would first have to become a value of the world, and each of those places would have to ask for it.

## Sending something new

`src/net/messages.ts` says what is sent. `src/net/host.ts` shares a world and `src/net/guest.ts` follows one. Each has a folder beside it, with a file for each job: `hears.ts` is what that side can be told, `moving.ts` is where everything is, and `start.ts` is the whole world, for somebody who has just come. Nothing that arrives is trusted: whoever reads it checks it first.

| To add | Do |
|---|---|
| Something a player does to the world | A kind of `Act` in `src/core/act.ts`. A function in one of the files in `src/core/act/`, which is given the world, who asks and a few helpers (`Asked` in `asked.ts`) and returns why not, or nothing once it is done. Its line in the table `DOES` in `act.ts`. A test in `tests/act-kinds.test.ts`. Nothing in `src/net` changes, unless it can add many pieces at once: then say what it costs in `costOf`, and how many it adds in `tooMany`, both in `src/net/budget.ts`. In a match and a battle it is refused until their `refuses` lets it through |
| Something that happens once, to be seen or heard | A kind of `Happening` in `src/net/messages.ts`. `happening` in `src/net/telling.ts` makes it from what the simulation tells, and `told` in `src/net/guest/happened.ts` turns it back and checks it |
| A field of an island's file | Nothing here. The host sends the whole file: [the places it goes](#a-new-field-in-an-islands-file) |
| Something a piece remembers | `PartState`, and `signOf` in `src/net/changes.ts`: [Playing together](features/playing-together.md) |
| Something that moves all the time | A place **at the end** of `NowWire`, sent 30 times a second as whole numbers. A class in `src/net/host/moving.ts` fills it in, with its line at the end of the list in `Moving.tell`. A method in `src/net/guest/moving.ts` checks it and keeps it in a `Track`, and a method of `Mirror` (`src/core/sim.ts`) moves the copy smoothly between two reports. When a world is sent afresh the tracks are emptied: add yours to `clear` there |
| What a player's figure is doing | A field of `Stance` in `src/core/other.ts`, set in `stanceOf` and acted on in `Other.step`. Then in `src/net/messages.ts` the next free bit in the list `BIT`, its numbers in `packStance`, the same in `unpackStance`, and a check in `isStance`. An example of it in `tests/stance.test.ts`. The type check asks for the bit and the example, and that test fails when what is packed is not unpacked. Nothing notices a missing check in `isStance` |
| Something a newcomer must know | A field of `start` in `Down`. `src/net/host/start.ts` fills it in and `src/net/guest/start.ts` takes it in. A test in `tests/host-door.test.ts` |
| Another report from the host | Its shape in `Down`. A method in `src/net/host/tells.ts`, and its line in `Host.tick`, which says in what order they go. A function in the table of `src/net/guest/hears.ts`. Tests in `tests/host-tells.test.ts` and `tests/guest-hears.test.ts` |
| Another kind of message from a guest | Its shape in `Up`. A function in `src/net/host/hears.ts`, in one of its two tables: what can be said while loading, and what only by somebody who is in. A test in `tests/host-hears.test.ts` |

**A check turns away nonsense, never something that play can bring about.** A guest who cannot read a change leaves the world. If a limit can be reached by somebody who flies far, builds much or plays all night, raise it, or keep the host from getting there, as `src/core/edge.ts` does for whatever flies away: `EDGE` there says where the world ends, and an island that reaches further out raises it. `tests/honest-host.test.ts` plays recklessly on every island and fails with the first message that a guest would refuse: give your kind of message its check there, and your feature a turn in the play.

The type check fails if a kind of message has no function on the side that hears it, or a kind of `Act` none that does it or no test. `tests/messages.test.ts` lists what is in each kind: add yours, and say so in the pull request, as below.

**A figure on something that moves is measured from that thing,** not from the world: which one it is, and how far right of and behind its middle. Otherwise everybody else sees the rider trail behind it or float beside it, because figure and mount arrive at different moments.

**Say in the pull request when an older page would misunderstand a newer one** or the other way around: a new place in `NowWire`, a new bit or field in a stance, a new kind of `Act`, a new piece, color, emote or foe, and a new field in an island's file. An older page refuses what it does not know: an island with a strange field does not open, and a page that hears of a strange piece leaves that world, because it could not follow it any further (`tests/new-piece.test.ts`). Players whose `VERSION` in `src/net/messages.ts` differs are told to reload. Drawing, sound, windows and what only the host works out change nothing for an older page.

**Do not raise `VERSION` yourself**, and leave `tests/fixtures/version.json` alone. Players only ever meet published games, so the number goes up once for each publish, and whoever publishes does it ([how](../relay/aws/README.md#before-you-publish)). If each pull request raised it, they would all conflict, or two would take the same number and nobody would notice. A new piece, color, emote, foe or field of an island is found by itself, and the game cannot be published until the number is raised. **Everything else is known only from your pull request**: messages, stances and acts, and what is inside a field of an island. No test can tell, because tests play both sides from the same code. `tests/messages.test.ts` fails when a message has something new in it, but it cannot see what an older page makes of that. So answer the question in the pull request, yes or no, and why.

## Something to stand on or ride

`Character` (`src/core/character.ts`) has a field for each thing that carries a figure: `seat`, `perch` for a worm and `roost` for an eagle. While one is set, `update` leaves the figure alone and your code moves it. For the turtle, say `shell`, holding which turtle, where on it, and `riding`, which is true while they steer it.

**Begin with the list `MOUNTS`** in `src/core/person.ts`: add `'shell'`. Two questions there are asked about every creature in the list: `carried(c)`, whether one has somebody on its back, and `reins(c)`, whether they steer it. The game asks them in 25 places, and with that one word all of these are right for the turtle: on its back nobody takes off, opens a glider, plays an emote, changes clothes, talks to people or uses the garage; they are not solid to others, they lean as it leans, and the camera comes round behind whoever steers. Ask them yourself wherever you mean any creature, and look at the field only where you mean yours.

**The type check then finds** everything that makes a figure up: the fields of `Character` and of `Other` (`src/core/other.ts`), and `shell: null` for the people in `src/core/people.ts` and `src/render/engineering/crew.ts`. It also asks for the bit and the example of [the new field in `Stance`](#sending-something-new).

**It does not find** these:

- `hop`, `teleport` and `sit` in `character.ts`, which clear the others: clear yours there too, or nobody gets off.
- `stanceOf` and `Other.step` in `other.ts`, which tell the other players and show it to them.
- `isStance` in `src/net/messages.ts`, which refuses nonsense.
- `use` in `src/game/driver.ts`, where F takes the reins and lets go, and the hints for it in `src/game/hints.ts`.
- What is there for one creature alone. `grep -rnE '\.(perch|roost)\b' src/game src/render src/core/course.ts` shows it, in about 27 lines: how a rider sits (`figure.ts`), how the camera tilts and widens (`view.ts`), words and buttons on a phone (`touch.ts`, `touch/afoot.ts`), the wind in their ears (`show.ts`), where the compass points (`trek.ts`, `voyage.ts`, `voyage/passage.ts`, `harbor.ts`), and the rides of a timed course (`course.ts`). The turtle works without them. Read each once and decide whether it wants something of its own.
- `step` in `src/core/worms.ts` asks only whether somebody is on a worm. On an island that has worms too, a worm would treat whoever is on your creature as if they were on foot.

The hints beside the keys come from `src/game/hints.ts`, but at sea, on a pier and in the water `prompts` in `src/game/voyage.ts` answers first.

### Another creature of a kind that exists

A second creature that flies as the eagle does is a far smaller change than a new one, and a good first change to the engine. Everything about being carried is there already: landing on it, walking on its back, the reins, and what other players are told. Both messages name an eagle by its place in the island's list, so they need nothing new.

1. An entry of `eagles` in an island's file has only a `path`. Give it an optional field that says which kind it is, such as `kind`: [the places a field goes](#a-new-field-in-an-islands-file). `form.ts` allows two entries on one island.
2. The measurements at the top of `src/core/eagle.ts` hold for every eagle: how high its back is, where the rider sits, how far one can walk, how far out a wing can be landed on, how fast it flies. Put them in a table with a row for each kind, and ask the row of the eagle in question. How much room its wings need above the land is a number inside `floor`, and in `step` as `room`.
3. `EagleRenderer` draws every entry of the list as an eagle. Let it leave out the other kind, and draw that with [a class of its own](#drawing-it) and [a file of models of its own](#a-file-of-models-of-its-own).
4. The seat is posed for an eagle by `jockey` in `src/render/figure/riding.ts`.
5. The word "eagle" is on the screen in `src/game/hints.ts`, `src/game/show.ts` and `src/ui/map.ts`.
6. `tests/eagle.test.ts` for the new kind too: land on it, stay on, ride it and get off. Then the usual [host and guests](#testing-it).

### Something large that moves

A [landmark](adding-a-landmark.md) stands still, and a boat is built from pieces and obeys physics. A ship that sails a course by itself, or a train, is neither. It is a field in the island's file, a class in `src/core/` that says where it is, and a class in `src/render/` that draws it. What is worked out for landmarks and boats does not come with it:

- **Whether it is solid.** The eagle has no solid body. For one that bumps into things, the cranes and cabins of Rivet Works are the example: `src/core/engineering/fixtures.ts` gives them colliders and moves those on every computer from the same clock.
- **Standing on it.** A figure on it is carried as on [a creature](#something-to-stand-on-or-ride), and measured from it.
- **People aboard who are no players.** They are [the figure](the-figure.md#a-new-character), like everybody. `Islander` in `src/render/keeper.ts` draws one, for somebody who lives at a destination and walks on firm ground. `Figure.stand` puts a figure where its `Person` is. For a crew on a moving deck, that place has to be worked out from the deck for each picture. Their legs come from [the walk that everybody shares](the-figure.md#put-a-character-on-the-walk), which says there what a moving deck does to it.
- **Its wake.** `src/render/world/wake.ts` looks for boats among the machines (`sim.vehicles`), and draws no track behind anything else until `Wake.update` is told of it.
- **Its sails.** `inWind` in `src/render/alive.ts` has `rides` for cloth on something that moves. `blownShadow` has not: it moves the shadow as if the cloth stood still.
- **What it throws.** `sim.build.toss` throws a real piece into the world, which falls, hits and lies there as any loose piece does. A catapult's boulder is one (`fire` in `src/core/siege.ts`). Call it on the host alone: guests see the piece as they see every other.

## Adding a key

**A new key is one line in the table `KEYS` in `src/game/input/keys.ts`**: the key's code, and a function that is given the game and what is held with the key.

    KeyI: game => game.builder.yourMethod(),

A key goes by its place on a US keyboard. Taken elsewhere, so not free: **K**, **N** and **L** in `src/main.ts`, **.** for the emotes, and **1** to **9** in `Input.press` (`src/game/input.ts`). What to know:

- `Input.press` runs before the table. Football takes every key, and Rivet Works, matches and battles take most of them, in `src/game/football.ts`, `src/game/workshop/keys.ts`, `src/game/matching.ts` and `src/game/fighting.ts`. A key for one of those goes there.
- With Ctrl or Cmd a key stays the browser's, except undo. While a key is held down it counts once, except **Q**, **E** and, without Shift, the arrows. `Input.keyboard` decides that, and which keys the browser may not act on too.
- What goes on for as long as a key is down, such as walking, is in `Input.wishes` and not in the table.
- Tell the players: the menu's page of keys is `src/ui/controls.ts`, and a phone needs a button, in `src/game/touch/`.
- `tests/keys.test.ts` has what each key does. Add yours.

## Drawing it

A renderer is a class in `src/render/` that is given the `Sim`, reads it and never changes it. `src/render/eagle.ts` is one with models, and `src/render/course.ts` one that is partly drawn in code.

- Give it an entry in `src/game/drawn.ts`, beside `eagles`, and its name in the list `KINDS` there. The entry makes it, only on islands that have the thing, and says three things of it. `Game` and `Show` do the rest.
- `materials`: without them it has neither the sun's shadows nor the reflections of the sky.
- `first`, if it can be seen early: draws it once behind the opening screen, so that its shaders are ready before the player moves.
- `update`: draws it in every frame.
- The simulation takes 120 steps a second and the screen draws when it likes. Keep where a thing was one step ago (`pos0`, `quat0`) and draw it between the two with `sim.alpha`, or it trembles.
- Simple shapes can be made in code, from the geometries of Three.js and `plastic` in `src/render/shaders.ts`, with `bakedColor: true` and a `color` for each vertex. Anything finer is a Blender script: [Add a landmark](adding-a-landmark.md) shows how one is made.
- What stands on it must agree with what is drawn: export the measurements from `src/core/` and draw from them.
- **Eagles, worms and foes are left out of the picture when the camera cannot see them,** by the camera that `update` is given, which is the player's own (`stage.camera`). To draw the world from another camera, for a film or a picture in a picture, give `update` that one, or what the player does not see will be missing from it.
- **It can burn.** A part of its model made of the material `flame` is turned into a fire as the file loads. Draw that part with `flameMaterial()` from `src/render/fire.ts` and `renderOrder = FIRE_ORDER`, and move the mesh as any other: the fire goes with it. Without a model, `burn` there makes the same shape from boxes. All fires share one clock, which `WorldRenderer.update` sets for each picture, so there is nothing to step. [Fire and cloth](features/fire-and-cloth.md) says how it works.
- Metal, glow and hide can be painted into one mesh: [Gold, glow and hide](adding-a-landmark.md#gold-glow-and-hide). For that the material needs `castFinish: true` beside `bakedColor`. The eagle's has it not.

### A file of models of its own

A pack of landmarks is found by its name. Any other `.glb`, like `eagle.glb`, is named in four files:

1. `blender/build.mjs`: the list `OWN`, and the line at the top that says what there is.
2. `blender/build_assets.py`: a function that builds and exports it, its name in the list `ARGS` that is built when none is named, and its line in `OWN`.
3. `src/core/scenery.ts`: the type `ModelFile`.
4. `src/core/island/models.ts`: `ownModels`, which says what islands load it.

Or make it a [pack](adding-a-landmark.md#a-pack) with nothing in `sites` (`"sites": {}`): then only the last of the four needs a line. A pack must have at least one model whose name ends in `@1`, for far away.

The renderer finds the models by name in `assets.scenery` either way.

Look at the model before the rest is written. No tool here shows one outside the game, and a viewer that does not know the compression cannot open the `.glb`: [Models](features/models.md). Inside Blender, `finish` in `blender/kit.py` keeps each finished model in the list `DONE` and out of the scene, so a script of your own has to link those to the scene before it renders them, as `export` there does before it writes them. Do not commit that script.

## Adding a sound made in code

A short sound that is made in code needs no recording and nothing to download. It is **a function in `src/audio/effects.ts`** that is given the `Sound` and says what to start: `hit` for a rush of air or a knock, `tone` for a note that slides.

    /** A small bird. */
    export function chirp(sound: Maker, v = 1) {
      if (!sound.may('chirp', 60)) return
      sound.tone(1800, 2600, 0.08, 0.05 * v)
      sound.tone(2400, 2000, 0.1, 0.04 * v, 'sine', 0.1)
    }

- `hit` and `tone` in `src/audio.ts` say what their numbers are. `may` lets one of a kind through every so many milliseconds: use it for what can happen many times in one moment.
- Give the class `Sound` in `src/audio.ts` a method of the same name that calls it, as the others have. The game calls that: `sound.chirp()`, with `sound` from `src/game/page.ts`.
- To try it, run `npm run dev` and give it a key for as long as you need, `KeyI: () => sound.chirp(),` in `src/game/input/keys.ts`. Listen to it beside the sounds there are: it should be no louder, and never go on without an end.
- `tests/effects.test.ts` has what each of them starts, and fails until yours is there: add a line with a call and an empty list, run `node --test tests/effects.test.ts`, and copy in what it says was started. If yours asks `may`, its name goes in the list of those heard once in a moment, in the same file.

## Adding a recorded sound

A new engine or a new creature can have a recording that you bring. [Add a recording](adding-a-recording.md) says what may be sent, how to write the file and how to enter it: here `kite-wing`, with `"for": "engine"`. Code of yours then plays it as the game plays its own. `src/audio/homeward.ts` is the shortest example, with two short sounds, and `src/audio/ride.ts` has one that goes on and on:

    import { openFile } from './open.ts'
    import { Recordings } from './recordings.ts'

    const WING = openFile('kite-wing')

- `load(WING)` on a `Recordings` fetches it, once it may be needed. `get(WING)` gives it when it is there, and `play` begins it. For one that repeats, the part must lie clear of both ends of the file.
- `get` gives nothing until it has come, and nothing for good if it never does. The game must go on without it, with a sound made in code or none.
- Put the levels in the same file, under names, each at most 1. End what goes on when the player leaves, when the sound is switched off and when the game is paused.
- `tests/ride-sound.test.ts` is a test to copy: it listens to what is started, without a browser.

## Testing it

- `tests/your-thing.test.ts` runs the simulation in Node: `new Sim(RAPIER, new Terrain('island'))`, then `sim.step()` as often as you like. `tests/eagle.test.ts` is one to copy. Test what a player would notice: it stays on its way, you get on, you stay on, you get off.
- **Test it with a host and guests**, in the same file: `world(2)` in `tests/worlds.ts` makes one of each and another guest, with late messages between them. It takes the id of an island in `islands/`, or an island itself, and each guest builds the one that the host sent. So a new field can be tested before a file there has it: `world(2, { ...ISLANDS[0], name: 'Elsewhere' })`. See that the thing is in the same place for all, that a third player sees the rider where the rider stands, and that `isStance` refuses nonsense.
- `tests/fuzz.ts` has a list of what may never be nowhere (`NaN`). Add yours.
- Write [a scene](../AGENTS.md#writing-a-scene) if it can be seen, and open its pictures. Press the real keys in it: that finds what the tests of the simulation cannot, such as a hint that never shows.
- If one island has the thing, or it is about playing together or fighting, list the test file and the scene in that group in `tests/groups.mjs`: the island's own, `online` or `battle`. If the word for it is not in that group's `paths` yet, add it, so that `npm run groups -- changed` finds the group from your file names. Anything else needs no line there: what nobody lists is the engine's.

While you work, run your own file and those of what you touched, one at a time: `both-sides` for anything called from `Sim`, `eagle`, `ride` and `landing` for what carries a figure, `high-steps` and `figure-walks` for how it gets about on foot, `figure-gait`, `figure-stairs`, `stride` and `lent-gait` for [how that is drawn](the-figure.md#how-it-walks), `stance`, `together`, `connection` and `wire-fuzz` for messages, `islands` for the island files, `hints` for the hints, and `engine`, `suspension`, `vehicle`, `lift`, `hover-lift`, `rating` and `lap` for physics, with `siege` for what flies in a match. Each takes less than a minute. Before the pull request, `npm run check` runs everything.

## Limits that the checks hold

- A file has at most 600 lines and a function 140. When one that you need is close to its limit, put the work in your own file and leave only the call there. Never raise a limit.
- No `any`, no unused names, no enums or constructor parameter properties, and `.ts` at the end of every import.
- `tests/saves-kept.test.ts` loads what the first players saved. A new field in a save is optional.
- A released id is never renamed, and the ground of a released island never moves. A save holds the island's id and not its settings, so nothing else that decides whether a build there still stands, drives or flies may change either.

## The example, step by step

1. `src/core/turtle.ts`: `Turtle` with `step` (host), `follow` (guest) and `state` (what is sent). `Turtles` steps them all and carries our own figure. About 200 lines.
2. `spec.ts`, `form.ts` and `sense.ts` in `src/core/island/`: the field `turtles`, its shape, and that it needs a sea. `islands/island.json`: its path.
3. `src/core/person.ts`: its word in `MOUNTS`. `character.ts` and `other.ts`: a field for standing on it, and the places that [the type check does not find](#something-to-stand-on-or-ride). `src/core/sim.ts`: made once, called in `figures`, with a method in `Mirror` for where the host says it is. Its lines in `tests/both-sides.test.ts`.
4. Now `tests/turtle.test.ts`, before anything is drawn.
5. `src/net/messages.ts`, `host/moving.ts`, `guest/moving.ts`: its place in `NowWire`, its bit in `BIT`. `VERSION` stays as it is. Then the test with a host and two guests.
6. `src/render/turtle.ts`, and its entry in `src/game/drawn.ts`. Then its lines in `tests/drawing-order.test.ts`.
7. The hints, and the map (`src/ui/map.ts`, `map-marks.ts` and `style/map.css`).
8. The scene, and its pictures.
9. A new file `turtles.md` in `docs/features/`: what it does and which file does it, a line for each sentence, and a line for it in the list in `docs/how-it-works.md`.

## In the pull request

If content needs the change, send the change first and the content after it. Beside [the usual checks](../CONTRIBUTING.md#before-you-open-a-pull-request), say:

- what a player can now do, with a picture;
- who works it out: the host, each computer from the time, or each player for their own figure;
- whether an older page would misunderstand it, and why or why not. If it would, whoever publishes raises `VERSION`;
- what you did to see it with two players. Choose **Friends**, **Open my island**, and open the link in a second window;
- what it costs, if it runs or draws all the time: how many meshes, and how many numbers a message.

A reviewer checks by hand what no check can see: that the answer about older pages is right, that a line added to `HOST_ALONE` in `tests/both-sides.test.ts` is true, that nothing from the wire is used unchecked, that nothing asks which island it is on, and that it looks and feels right with two players.
