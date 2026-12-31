# Add something to wear

The player's figure wears one item from each slot: a hat, a shirt, a cape, something in the hand. An item is a line in `src/core/look/` and something to see: a drawing made in code, or a model made by a Blender script. The wardrobe window, its pictures, **Surprise me**, saving and what friends see all work from that line.

**Everything here is worn by one body, which is Snapyard's own.** Before you model anything, read [The figure](the-figure.md): what the body looks like, and [the outline](the-figure.md#the-outline-is-ours) that nothing worn may spoil.

| To make | Blender |
|---|---|
| An emblem, a shirt, a cape, eyes, eyebrows, a mouth or marks on the face | No, they are drawn in `src/render/prints/` |
| A ready-made outfit, or a reward, from items there are | No |
| A hat, hair, a beard, glasses, armor, wings, a pack, a glider or something to hold | Yes |
| Raised details on a shirt | Yes, but a shirt is complete without them |

## 1. Choose the slot

| Slots | Listed in `src/core/look/` | Drawn or modeled in |
|---|---|---|
| `head`, `hair`, `beard` | `head.ts` | `blender/wardrobe_helmets.py`, `wardrobe_masks.py`, `wardrobe_hats.py`, `wardrobe_hair.py`, `wardrobe_faces.py` |
| `gaze` (eyes), `brows`, `mouth`, `marks` | `face.ts` | `src/render/prints/faces.ts` |
| `eyes` (glasses, goggles, patches) | `face.ts` | `blender/wardrobe_faces.py` |
| `shirt` | `clothes.ts` | `src/render/prints/shirts.ts`, and raised details in `blender/wardrobe_tailor.py` |
| `emblem` | `clothes.ts` | `src/render/prints/emblems.ts` |
| `chest`, `shoulders`, `arms`, `legs` | `armor.ts` | `blender/wardrobe_body.py`, `wardrobe_limbs.py` |
| `back`: capes | `carried.ts` | `src/render/prints/capes.ts` and `src/render/cape.ts` |
| `back`: wings, packs and the rest | `carried.ts` | `blender/wardrobe_back.py` |
| `glider` | `carried.ts` | `blender/gliders.py`, `glider_canopy.py` |
| `held` | `carried.ts` | `blender/wardrobe_held.py` |

`skin`, `trousers`, `boots` and `gloves` only change color. A second kind of pants, or a new slot, needs changes to the code that dresses the figure: [change the engine](changing-the-engine.md) says how.

## 2. List it

Add a line beside similar items, in the file for its slot. The window shows them in the order they are written.

    it('beanie', 'Pom-Pom Hat', 'teal', 'white', { cover: 1 }),

In order: a permanent id, the name players see, and the two colors it comes in, main and second. Leave out the second color if it has only one. The colors are the ids in `src/core/look/dyes.ts`: `DYES` for most things, `HAIRS` for the main color of hair, beards and eyebrows. Some lists, such as the emblems, are shorter rows of `[id, name, color]`: copy the row above.

Options go last, in an object. This one line is the only place that says what kind of thing an item is. The numbers for drawing it, `CUT` for a cape and `CARRY` for what is held, stay with the drawing code, and so does how a glider flies, in `GLIDERS`:

| Option | Meaning |
|---|---|
| `cover` | For `head`: how much it hides. 0 nothing, 1 the top of the hair, 2 the ears as well, 3 also the rest of the hair, the beard and glasses, 4 the face too |
| `stow` | Put away while sitting, so that it does not go through the seat. For packs, long robes and the like. What is in the hand is always put away |
| `prize` | Only for those who have earned it. See [Make it a reward](#make-it-a-reward) |
| `about` | A few words on what it is like, shown beside its colors. The gliders have one |
| `dyes` | How many of its colors the player can change: 0, 1 or 2. Otherwise it follows from the colors you gave |
| `light` | The color of its own light, as `0xffc04a`, for a model with `glow` in it. Otherwise it is icy blue |
| `tall: true` | For `hair`: too tall for a space helmet, so short hair is worn under that |
| `still: true` | For `gaze`: eyes that are already shut, so they never blink |
| `keeps: true` | For `gaze` and `mouth`: part of a mask or a machine, so an emote does not change it |
| `under: true` | For `marks`: drawn under the eyes and not over them |
| `cape: true` | For `back`: a cape. See [A cape](#a-cape) |
| `wide: true` | For `back`: wings, so that the wardrobe stands far enough back |
| `pleated: true` | For `glider`: no two halves to fold, so it closes up |
| `furled: true` | For `glider`: a dome on ribs, which closes like an umbrella |
| `robe: true` | For `legs`: long cloth down to the boots, so the steps are short. It does not make it cloth: [Cloth around the legs](#cloth-around-the-legs) |
| `shield: true` | For `held`: a shield on the left arm, which holds it up |
| `both: true` | For `held`: something in the left hand, alone or as well |
| `pole: true` | For `held`: a long pole, which stands upright in the pictures |

In the lists that are shorter rows, for hair, eyes, mouths and marks, the object is the last thing in the row: `['happy', 'Laughing', { still: true }],`.

**Never rename or remove an id after release**, of an item, a color or a slot. A player's look is saved as `[item, main color, second color]` for each slot. An id the game does not know is replaced by the first item of its slot, `none` for most, and is lost as soon as the player changes that look. The same happens on the screen of a friend whose game is older than your item. The names that players see can change.

## 3a. Draw it

This is a whole new emblem. First its row in `src/core/look/clothes.ts`, beside a similar emblem. The end of the list is where everybody else adds theirs, and Git cannot merge two rows on one spot:

    ['peak', 'Mountain', 'sky'],

Then its drawing in `EMBLEM`, in `src/render/prints/emblems.ts`, under the same id:

    peak: (g, c) => {
      fill(g, c, 'M-58 44L-14 -46L10 2L24 -20L58 44Z')
      fill(g, mix(c, '#ffffff', 0.7), 'M-14 -46L2 -14L-8 -20L-16 -8L-28 -18Z')
    },

`g` is the canvas and `c` the color the player chose. The text is an SVG path: `M` moves the pen, `L` draws a line, `Z` closes the shape. The middle is 0, 0, `y` grows downwards, and an emblem is about 100 across. Anything past 64 from the middle is cut off. `mix(c, '#ffffff', 0.7)` is the chosen color, most of the way to white: make lighter and darker parts like that, and they follow the player's color.

That is all of it. Run `node --test tests/look.test.ts`, then find it under **Clothes** in the wardrobe. To see it worn, put on the **Plain** shirt: the overalls that everybody starts in have no emblem, and most armor covers it.

`src/render/prints/tools.ts` has the tools: `fill`, `line`, `oval`, `ring`, `star`, `at` to move and scale, and `both` to draw at both eyes, mirrored. On the figure a unit is a little more than a millimeter on the face and about 0.7 mm on the shirt: `scale` of `FACE` and `SHIRT` in `src/render/dress.ts`.

| Kind | Add to | What it is given, and what to know |
|---|---|---|
| Emblem | `EMBLEM` in `emblems.ts` | The canvas and the color. The wardrobe shows it on dark blue. To cut a hole, use `destination-out` as `skull` does. The Broadsword and Shield has a raised badge for five emblems, and a star for the rest |
| Shirt | `SHIRTS` in `shirts.ts` | `draw` gets the canvas and both colors. The front is about 460 wide at the waist, 350 at the collar and 430 tall, with 0, 0 near the middle, and the collar is at the top, near -215. Past some 170 to either side a drawing can run around the cut corner of the chest, so keep what matters nearer the middle. The main color is already there. `emblem` is `[x, y, size]`, `cuff: 'b'` gives the cuffs the second color, `sleeve: 'skin'` bares the arms |
| Eyes | `GAZE` in `faces.ts` | The canvas, the color, which side (-1 or 1) and the color of the skin, for eyelids. It is drawn once for each eye. Eyes that are already shut must not blink: give them `{ still: true }` in the list |
| Eyebrows | `BROWS` | The canvas, the color and the side |
| Mouth | `MOUTH` | The canvas and the color. 0, 0 is the middle of the mouth |
| Marks | `MARKS` | The canvas and the color. 0, 0 is the middle of the face, with the eyes at -68 and 68 across and 25 up. Marks lie over the eyes, unless you give them `{ under: true }` in the list |

While an emote plays, the face changes to suit it and then comes back. A mouth or eyes that belong to a mask or a machine should stay: give it `{ keeps: true }` in the list.

### A cape

A cape is cloth that the game moves, with a drawing on it. It needs three things:

1. A line in the `back` slot in `src/core/look/carried.ts`, with `{ cape: true }`.
2. Its cut in `CUT`, in `src/render/cape.ts`: half its width at the shoulders, half its width at the hem, and its length, in meters. Without it, the game fails with an error when it draws the cape, in the wardrobe too.
3. Its drawing in `src/render/prints/capes.ts`, on a square from 0, 0 to 1000, 1000 with the shoulders at the top. `hem` gives the outline and cuts away what is outside it. `drawCape` adds the pattern: write an `if (id === 'your-cape')` beside the others. Without one it is plain cloth with the player's emblem. `big` and `y` are the size and height of the emblem, and `big = 0` leaves it out.

The lining takes the second color, and so do the clasps at the shoulders. They are there already.

## 3b. Model it

This needs Blender, set up as in [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up-blender). You write Python and never open Blender itself. Start with the comment at the top of `blender/wardrobe_shapes.py`, then read an item like yours.

This is a whole cap. Its line in `src/core/look/head.ts`:

    it('watchcap', 'Watch Cap', 'navy', 'light-gray', { cover: 1 }),

And its recipe in `blender/wardrobe_hats.py`:

    @item('head/watchcap', 'head')
    @lean
    def _(m, _b):
        cap(m, .205, 1.47, 1.49, .15)
        m.zone = 'trim'
        arc(m, [(.212, 1.43), (.222, 1.46), (.212, 1.5)], -180, 180, .016, 44)

`@item` puts it in the wardrobe under `slot/id`, the same two words as in the list, and names what it hangs from. `cap` is a bowl: its radius, the height of its rim, the height where it begins to curve in, and how much higher the top is. `arc` bends an outline around the head, here all the way, for the rolled edge. `@lean` leaves out [what nobody sees](#what-nobody-sees).

Put the recipe in the script for its slot, from the table in [step 1](#1-choose-the-slot). Each `blender/wardrobe_<kind>.py` makes one file of models, `public/assets/wardrobe/<kind>.glb`. If you make a new script, `wardrobe_<kind>.py`, add its kind to `CLOTHES` in `src/core/look/files.ts`: the build and the game go by that list. The game finds out by itself which file an item is in, and [fetches the file when somebody wears something from it](features/dressing-up.md#when-clothes-are-fetched). What several scripts use belongs in `wardrobe_shared.py`: a script that took it from another kind's script would have to be built again whenever that one changes.

### The tools

The shapes that recipes are made of are in a few files. Look there before you write your own. A script for one kind of clothes imports one of the last four, and no more: they have different tools of the same names, such as `shell`, `strap` and `stiff`.

| File in `blender/` | For | What it has |
|---|---|---|
| `wardrobe_shapes.py` | Everything | `item` and `sides`, plates, arcs, bowls and sweeps, and `blade`, `hilt` and `grasp` for what is held |
| `fitting.py` | Everything | How an item gets from the dummy to the figure: [`fit`](#where-things-are). A recipe seldom calls it |
| `head_shapes.py` | Hats, helmets and masks | `shell` with an opening for the face, `bowl`, `band`, `strap`, `peak`, `fin`. `careful`, `stiff` and `on_top` keep badges and lamps in shape, and `lean` and `ajar` leave out what nobody sees |
| `hair_shapes.py` | Hair, beards and eyewear, with `fit='own'` | `on` and `beside` for a place on the skin, `shell`, `lock`, `comb`, `plait` and `coil` for hair, `strap` and `rim` for glasses, `pressed` for what must go inside a helmet, and its own `lean` |
| `wardrobe_chest.py` | Armor, shirts and packs on the chest, with `fit='own'` | `Chest`, which has a `shell`, a `band`, a `strap`, a `brace` over the shoulders and a `spot` for a badge, all along the flats of the chest. `girdle` goes over the belt, `lame` is a plate of a skirt |
| `wardrobe_seat.py` | The sets, whose hats, armor and skirts are in one script: `wardrobe_outfits.py`, `wardrobe_forge.py`, `wardrobe_pilot.py` | `vest`, `base`, `bell` for a shoulder, `lid` to close what is hollow, `skirt`, `hoop`, `coil` for a roll of cloth, and `seat` and `stiff` for what keeps its shape on a body that bends the rest |

Crowds and small crews have a file of their own, `bystanders.py`: [Crowds and small crews](the-figure.md#crowds-and-small-crews).

### Where things are

Clothes are cut on a tailor's dummy: a stand of simple solids, on which a hat is a lathe and a breastplate is a box. It is only for measuring: it is never built, nobody ever sees it, and it is not what a figure looks like. Model the item where it sits on the standing dummy, in meters: forward is -Z, up is +Y, and +X is its own right. The ground is 0.

| Part | Where |
|---|---|
| Head | From 1.2 to 1.535 high, 0.19 from the middle to the side. The eyes are at 1.385 |
| Chest | From 0.7 to 1.17 high. From the middle to the side it is 0.255 at the bottom and 0.2 at the top, and to the front 0.135 and 0.115 |
| Shoulders | 1.09 high and 0.3 to each side. `dummy_arm(s)` is a frame there that leans with the arm, with `s` -1 for the left and 1 for the right |
| Legs | They turn at 0.55, 0.13 to each side |

[The figure](the-figure.md#part-by-part) itself has another shape: a head that is broad at the brow, a raised collar in place of a neck, a chest cut in flats, longer legs and taller boots. The build carries every point of your item from the dummy to the same place on the figure, so what stood 2 cm off the dummy's temple stands 2 cm off the figure's. `blender/fitting.py` does it, and has the dummy's measurements. An item says how with `fit`, as in `@item('back/rocket', 'torso', fit='firm')`:

| `fit` | What happens | Without a `fit`, for |
|---|---|---|
| `'soft'` | Point by point, so that it takes the figure's shape | Everything that is worn |
| `'firm'` | Moved in one piece, so that it keeps its own shape | `held`, `crest` and `back` |
| `'own'` | Nothing: you model it on the figure itself, with `arm`, `grip` and the measurements from `blender/figure_body.py` | `glider` and `gear` |

Which to choose:

- **`'soft'`** for what lies on the body and is simple to draw on the dummy: hats, helmets and masks. It changes proportions. On the chest, heights shrink by about a quarter, so a round badge comes out as an oval: draw it taller, or use `'own'`. On the legs, the lowest 10 cm of the dummy become the whole tall boot. It also divides long edges, so a large flat plate gets more triangles.
- **`'firm'`** for what would look wrong bent: a blade, a shield, a pack, wings. It moves the item and does not make it fit. The figure's head is wider than the dummy's, so a firm hat sinks in at the sides: on the head use it only for what stands clear of it.
- **`'own'`** when neither comes out well, and for what must close around the figure or follow its flats exactly. Hair, beards, eyewear and nearly all armor, shirts and packs are made so, with `hair_shapes.py` and `wardrobe_chest.py`. **Take `arm` and `grip` from `figure_body.py` then.** What has `dummy` in its name in `wardrobe_shapes.py` and `wardrobe_shared.py` is a place on the dummy, and not on the figure:

      from figure_body import WIDTH, DEPTH, arm, grip, around, between, front

What hangs from a hand, a wing or the key is always moved in one piece, even with `'soft'`. A `fit` holds for the whole item, on every part that it names. Begin without one, look at the item on the figure, and change the `fit` before you change the recipe.

**Under a cape.** A cape is kept 0.2 behind the figure's middle, `BODY.back`. The back of armor and shirts must end before that, or it comes through: 0.185 on the figure is a good limit, about 0.16 on the dummy. `node --test tests/figure-wear.test.ts` says `reaches behind 0.2` when armor does not. Then lay its back flatter, with straps and badges close to it, and build it again. Do not move the cape. The test reads the files of armor that it names: if yours is in another, add that. The Life Jacket is the one exception among chest pieces: its foam is thicker than a cape allows. The funnels stand behind a cape on purpose.

### What nobody sees

The game draws only the front of a face, and every player fetches every model. So hats, helmets, masks, hair, beards and eyewear leave out what the head hides, and the inside of a shell. `@lean`, below the `@item` line, does it when the model is built: `head_shapes.py` has one for what is worn over the head, `hair_shapes.py` another for what grows or is strapped on it. `@ajar`, in `head_shapes.py`, is `lean` with a wider margin, for a helmet with gaps that let one look in.

- **Such an item is only right on a head.** Alone it has holes. Check it worn, never by itself: from every side, from above, and with the head tipped far back. Hair is also worn under hats.
- A face that points inward is not drawn at all. `lean` in `head_shapes.py` turns closed parts the right way first. Elsewhere, look in the game: the script below shows such faces all the same.
- **It takes time to build.** It looks at every face from many sides. Hair and faces take about 52 seconds together, and hats, helmets and masks over a minute each. The other kinds take seconds. While you work, use the script below, which makes only the items you name.

### Look at it on the figure

A recipe that is right on the dummy can still be wrong on the figure. The script in [Look at it](the-figure.md#look-at-it) draws your item on the figure from the front, three-quarters, the side and behind, and in black beside the bare figure, without building anything. Use it after every change. This is what goes wrong most on this body:

| Where | What to look for |
|---|---|
| A closed helmet, a mask or a hood | The head is widest at the brow and narrow at the jaw. The rim must go past the brow and the ears without showing skin, and still close under the jaw. Follow the keystone: a helmet that goes straight down makes the head a plain cylinder, which is [not our outline](the-figure.md#the-outline-is-ours) |
| Glasses, beards and hair | The face is flatter than the dummy's round one, with corners at the temples. Lenses must not sink in at the middle or stand off at the sides. A beard must meet the narrow jaw and clear the collar |
| Anything at the neck | There is no neck. The collar stands up around the jaw, and flares. A scarf, ruff or mantle goes around the outside of it and must leave the head free to turn |
| Bracers and gauntlets | The sleeve widens to a cuff, and the glove has a wide cuff of its own just under it. Cover both, or end above them. Turn the hand too: the wrist moves and the arm piece does not. All of it goes with the forearm, so nothing may reach up past the elbow |
| Anything over the hand | The hand has [two shapes](the-figure.md#two-shapes-of-hand), open and closed, and the game changes between them under the same armor. So put plates on the cuff and the back of the hand only. A plate over the fingers, the thumb or the palm is wrong in one of the two. Look at both: run the script again with `closed` |
| Greaves, wraps and long skirts | The boots are tall, flare at the top and stand further out than the thighs. A greave goes over the boot or ends above its rim. The knee has a pad that sticks out in front. A piece for one leg must stay on its own side of the middle, or it is folded back at x = 0. The knee and the ankle bend: [Limbs that bend](#limbs-that-bend) |
| Breastplates and packs | The front of the chest is flat, its corners are cut, and it narrows to the waist. Look for gaps at the corners, and for the edge of a plate that stands off at the waist. Armor must not be widest at the waist |
| Shoulders | A round steel snap stands out at the side of each shoulder. Cover it, or leave it free |
| In the hand | What is `held` always meets the closed hand, which closes by itself. The handle runs along the grip, through the middle of the fingers, and must not come out through them |
| Left and right | Both sides must match, unless they differ on purpose |

### Colors

`m.zone` says which of the player's colors the next shapes take: `main`, where every recipe starts, or `trim`, the second. To give one shape a fixed material instead, name it: `m.torus(.02, .011, 14, 8, 'gold', ...)`. There are `dark`, `white`, `red`, `leather`, `wood`, `straw`, `reed`, `cane`, `steel`, `iron`, `gold`, `lens` (dark and shiny), `glass`, `glow` and `amber` (both give light). They are in `FIXED` in `src/render/dress.ts`. These are not the finishes that pieces have, and a name that is not there comes out white.

`glow` is icy blue. For another color, give the item a `light` on its line, as the Furnace Plate has. When a player picks a metal or a glowing color, `main` and `trim` turn to metal or light by themselves.

### How it moves

An item is stuck to the parts you name in `@item` and moves with them. On a leg or an arm the game shares it out further, [at the knee, the ankle and the elbow](#limbs-that-bend). You model it on a straight limb all the same. The recipe runs once for each part, and its second argument says which one it is for:

    @item('shoulders/round', 'armL', 'armR')
    @sides
    def _(m, s):

`@sides` turns the name into -1 for a left part and 1 for a right one, so that one recipe makes both.

| Name | Moves with |
|---|---|
| `head` | The head, when the player looks around. Hats, hair, beards and glasses |
| `torso` | The chest |
| `hips`, `legL`, `legR` | The hips and each leg. A stiff skirt of armor needs a piece for each leg, or the legs come through it |
| `armL`, `armR` | Each whole arm. Shoulders, forearms, and a shield on the left |
| `handL`, `handR` | What is in the hand, which the wrist can turn |
| `wingL`, `wingR` | They beat by themselves, faster in the air |
| `key` | It turns by itself, faster at a run |
| `glider` | Over the head, unfolding |

### Limbs that bend

The figure [bends its knees, ankles and elbows](the-figure.md#where-the-limbs-bend) as it walks. The game takes your item apart for that by itself, in `src/render/figure/joints.ts`. **It never cuts what is worn.** Each loose piece, which is all that hangs together at its corners in one material, goes whole with one part of the limb, and stays stiff.

On a leg, the middle of the piece decides, halfway between its lowest and highest point, on the finished figure:

| The middle is | It goes with |
|---|---|
| Above 0.436 | The thigh |
| From 0.364 to 0.436 | The knee, which turns half as far as the shin |
| From 0.31 to 0.364 | The shin |
| From 0.152 to 0.31 | The upper part of the boot, which gives only a little at the ankle |
| Below 0.152 | The foot |

Two slots do not go by height. What `chest` has on a leg stays on the thigh, however long it is. What is in `arms`, or `held` on an arm, goes with the forearm, and `shoulders` with the upper arm. The elbow is at 0.82.

| You make | So |
|---|---|
| Greaves, boots | Make the shaft, the plate over the foot and the knee cop separate pieces, each on its own side of a joint. One plate from the knee to the toe stays with the shaft and the foot comes out of it. `legs/greaves` is the example |
| Knee pads | Keep the middle of each piece, straps too, near the knee. A strap whose middle is higher goes with the thigh |
| Wraps | Make many short rings that overlap, each a piece of its own. `legs/wraps` has a rounded lining that turns with the knee, keeping it covered when the rings part. See `arms/wraps` for the arm |
| Tassets on `chest` | They swing with the thigh. End them above the knee, or they stand out from it when it bends |
| Bracers, gauntlets | Begin below the elbow. What reaches far above it swings out behind the arm when the elbow bends. Close the end at the elbow with a `lid`, or one looks into it past the bent arm |
| Shoulders, mantles | End above the elbow, and leave room for the forearm to come up in front of them. Close them underneath, in their own color: a raised arm shows it. A `bell` is closed already, and a `lid` closes the rest |
| Cuffs and gloves | The hand goes along when the elbow bends, and turns about the forearm by itself. Let the cuff on `handL` and `handR` go under or over the edge of the plate on the arm, as `arms/gauntlets` does, so that no gap opens |
| Capes | Nothing to do. The legs push the cloth back by themselves |

Where two pieces meet at a joint, let them overlap by some centimeters. An edge that only touches opens as soon as the joint bends.

The shade between your pieces is worked out on the straight limb, so what lies under another piece is black in the model. Around the knee and the elbow, and under what is on the shoulders, the game lightens such places by itself, for what slides out from under a band to look like cloth and not like a hole.

### Cloth around the legs

A robe, a kilt and an apron hang as cloth: they are drawn out around the legs in every frame, and hang down from there. `src/render/figure/skirt.ts` does it, for the items in `HANGS` in `src/render/dress.ts`:

| In `HANGS` | For | How it moves |
|---|---|---|
| `'whole'` | A robe, an apron | One cloth around both legs. A raised knee lifts the hem |
| `'strips'` | A kilt | Each strap swings by itself, forward or back as legs do, and bends over the knee. What is fixed to a strap goes with it. Model each strap as a loose piece from the waist down |

**A new long skirt needs a line there.** Without it, a skirt on `hips` stands still and the legs come through it, and one on `legL` and `legR` comes apart at the knees. It must be in the slot `legs` or `chest`, on `hips`, `legL` or `legR`. You model it as it hangs from somebody who stands, and not finely: the game divides long edges by itself.

- Model it clear of both legs. The figure keeps 2 cm between cloth and leg.
- One that comes down to the boots needs `robe: true` as well, for short steps, and `stow: true` if it would go through a seat.
- An apron over a robe is let out until it goes around it, and so are tassets of armor: over the Long Robe they hang as cloth too.
- Only the figure's own legs push it out. Nothing bulky fits underneath.

Some slots ask for more:

- **Hair** has two models. `hair/short` is the whole of it, and `hair/short~low` is what still shows under a hat. Both are drawn when the head is bare, so `~low` must sit within the other. Hair that stands out where a brim would be can have a third, `~under`, which is worn under a hat and never without one: the ponytail is tied low there. Give tall hair `{ tall: true }`, so that a space helmet flattens it. Under a closed helmet there is room for short hair only: [Hair under a closed helmet](#hair-under-a-closed-helmet).
- **In the hand**: put it in `blender/wardrobe_held.py` and build it on `DUMMY_RIGHT`, from `wardrobe_shared.py`, whose `y` runs out of the front of the closed hand. Where the hand holds it, put a `hilt` or a `grasp` from `wardrobe_shapes.py`, which is as thick as the hollow of the hand. Then give it a number in `CARRY` in `src/render/carry.ts`, which is how high the arm holds it: 0.55 to 0.8 for a blade or a tool, 1.42 for a long pole. Without one the arm hangs down and the hand does not turn. On its line in the list, say `both: true` if there is something in the left hand, `shield: true` if there is a shield on the left arm, and `pole: true` if it is a pole.
- **Wings** need `{ wide: true }`.
- **A glider** needs a line in `GLIDERS` in `src/core/glider.ts`: how fast it goes, how fast it sinks and how fast it turns. Without one it flies like the Delta Wing. After a landing it folds in two along its middle, at the height of `WING` in `blender/gliders.py`: model the two halves so that no face runs across the middle. One without halves, such as the Parasol, needs `pleated: true` and closes up instead. A dome on ribs, such as the Reed Canopy, needs `furled: true` and closes like an umbrella: give its rim the height of `WING`, and put its middle over the figure. The wing turns about the bar as its nose goes up and down (`TRIM` in `src/render/figure/wing.ts`), so its struts must pass outside of every hat: use `frame`, which spreads them, and `tests/figure-wear.test.ts` checks it.
- **Raised details on a shirt** are an item called `shirt/id` on `torso`. Armor hides them together with the drawing.

### Hair under a closed helmet

A closed helmet is one with a `cover` of 2, which hides the ears and shows the face, or the Horned Helm (`viking`). Hair that is wide or long would come through it, so `hairUnder` in `src/render/dress.ts` has the figure wear short hair there: for the ids in `BIG`, and under the space helmet also for hair that is `tall`. Everywhere else the hair stays as it was chosen.

- **New hair:** look at it under each of these helmets, from behind too. If it comes through, press its `~low` flat with `pressed` in `hair_shapes.py`, or add its id to `BIG`.
- **A new helmet with a `cover` of 2:** `tests/figure-wear.test.ts` fails with `a new closed helmet` until you have decided. Look at each kind of hair under it. Make room for what `BIG` leaves, the bob and long hair among it, then add the helmet's id to `closed` in that test. A helmet with another `cover` that also closes around the hair is named in `hairUnder`, as `viking` is.

### How heavy it may be

There is no simple version for far away, as pieces have: one model serves near, far and in the pictures, and every player fetches all of them at the start. So keep it light. Half of what is worn on the head has under 9,000 triangles, and half of the things to hold under 4,000. Stay below the heaviest: 13,300 for a hat with `@lean`, the space helmet, and 7,800 for hair, the afro. Two older helmets without `@lean` have almost 18,000: do not take them as a measure. The files of hats, helmets and masks are 1.74 MB together, `hair.glb` is 835 KB and `faces.glb` 335 KB.

### Build the models

    node blender/build.mjs wardrobe:hats

This writes `public/assets/wardrobe/hats.glb`, with everything from `blender/wardrobe_hats.py`. Name the kind you changed, or several with commas between them:

| Your recipe is in | Build | It writes, in `public/assets/wardrobe/` |
|---|---|---|
| `wardrobe_hats.py`, `wardrobe_held.py` or any other `wardrobe_<kind>.py` | `wardrobe:<kind>` | `<kind>.glb` |
| `gliders.py` or `glider_canopy.py` | `wardrobe:gliders` | `gliders.glb` |
| One of [the tools](#the-tools) or `wardrobe_shared.py`, which others use | What `node --test tests/made.test.ts` says | A file for each kind that uses what you changed |

`node blender/build.mjs wardrobe` builds every kind, in about five minutes, most of it [for what is worn on the head](#what-nobody-sees). Commit the file with your code, and `blender/made.json` too, where the build writes down what it was made from. The build compresses it. Never add or change a `.glb` any other way: the game cannot start with one that is not packed like the rest.

Two people who add a hat and a sword change different files, and Git merges both. Two who both change `wardrobe_hats.py` change the same `hats.glb`, and Git cannot merge that. When a merge or rebase stops at it, do not choose a side: finish merging the Python and the lists, build that kind again and commit what comes out. A conflict in `blender/made.json` goes the same way. Do so too when somebody else's change to the same kind was merged before yours.

## A whole outfit

An outfit is a name and a note of what to wear, `item main second` for each slot. Leave out the colors to have the item's own, and leave out a slot to have it bare or plain. Everyday outfits are in `src/core/look/outfits.ts` and those for the dunes in `desert-outfits.ts`:

    [
      'Mountaineer',
      {
        ...FACE,
        skin: 'plain honey',
        head: 'beanie red white',
        hair: 'short',
        shirt: 'hoodie forest white',
        back: 'backpack',
      },
    ],

Keep **Builder** first: it is what everybody starts in. The name must be new. Do not use an item that is a `prize`.

The outfits that are in the game now laugh and cheer in voices of their own, from recordings. Yours has none, so it sounds and moves as the Builder does, by itself. Leave `CHUCKLES` in `src/render/chuckles.ts` alone: it has the moments of each recorded laugh. The game knows an outfit by its items and not by its colors, so yours must differ from the others in more than color. `node --test tests/emotes.test.ts` checks that.

`...FACE` is an ordinary face. Without it there is no mouth and no eyebrows.

An item or a color that does not exist is replaced by a plain one in the game. `tests/look.test.ts` names it, and lists the choices for an item.

## Make it a reward

A reward is an outfit that a destination gives: thanks from somebody who lives there, or something to find. The destination's file names it, in the `reward` of a person's `quest` or the `outfit` of a find. This is Captain Finn's, shortened:

    "reward": {
      "name": "Harbor Pilot",
      "look": { "skin": "plain honey", "head": "skipper", "chest": "lifejacket" }
    }

The `look` is written like the note above, with the face written out: `gaze`, `brows` and `mouth`. `npm run check` reports a wrong item or color here too. See [people](adding-a-destination.md#people) and [finds](adding-a-destination.md#finds) in that guide.

A reward can be made of items that everybody has. To keep one for those who earned it, give the item `{ prize: true }` in `src/core/look/`. Then:

- The wardrobe offers it, in any colors, only to somebody who has earned an outfit that has it on.
- **Surprise me** never picks it, and no ready-made outfit may have it.
- At least one destination must give it, or `tests/look.test.ts` fails with `nobody gives`.

The browser remembers what was earned by the ids of the destination and of the person or find, such as `volcano-island/odell/reward`. Those ids are permanent too. The outfit itself is read from the file, so a change to its `look` reaches those who have already earned it.

To see a reward without doing the quest, open the browser's console on your own copy, run this with the ids of yours, and reload:

    localStorage.setItem('snapyard-found-volcano-island/odell/reward', 'yes')

A find is remembered without the last word: `snapyard-found-volcano-island/crown`. `tests/destinations.test.ts` has a list of what Volcano Island gives. If you add to it, add to the list.

## 4. Try it

The wardrobe takes every picture itself, from the drawing or the model, in the colors it would be put on with. An item is shown alone, hats and faces on the player's own head, and an outfit on the whole figure. `VIEWS` in `src/render/portraits.ts` says from where, for each slot. You have no picture to make.

Run `npm run dev`, start an island and press **O**. Check:

- Its picture is clear among the others, and its name fits under it.
- Each color the window offers changes something. Try a pale one, a dark one, a metal and a glowing one.
- From the front, the side and behind: drag the figure to turn it. Nothing floats off the body or sinks into it.
- A hat over long, tall and no hair. Armor with a cape. A chest piece with each kind of shoulders.
- Sitting in the car, swimming and dancing (press **.**). Nothing should go through the legs or the seat.
- Walking, running with **Shift**, going backward and sideways, jumping, and stopping. Look from the side at the knees, the ankles and the elbows: no gap opens, no plate stands out from a bent limb, and no boot or knee comes through cloth.
- Up and down a flight of **Stairs** pieces and one of whole bricks, and stopped halfway. The knees bend the most there. Look at greaves, tassets, long cloth and the hem of a cape.

Then the tests:

| Run | When |
|---|---|
| `node --test tests/look.test.ts` | Always. It checks that each item has a drawing or a model and what else its slot asks for, that its colors exist, and that every prize can be earned |
| `node --test tests/models.test.ts` | After building the models |
| `node --test tests/figure-wear.test.ts` | For a helmet, hair, armor, wings, a glider or a pack with flames, after building it |
| `node --test tests/skirt.test.ts` | For cloth around the legs. It looks at the Long Robe, the kilt and the apron by name: add yours beside them, and its file to the list at the top if it is not there |
| `node --test tests/figure-hang.test.ts` | For the same cloth at a walk, a run, in a jump and on stairs, with a cape over it. Add yours to `WEARS` |
| `node --test tests/glider-fold.test.ts` | For a glider |
| `node --test tests/emotes.test.ts` | For a ready-made outfit |
| `node --test tests/destinations.test.ts` | For a reward |
| `npm run scenes -- wardrobe` | Always. It opens each tab but **Glider** and takes pictures of the shelves: `shots/wardrobe-head.jpg` and so on |
| `npm run scenes -- outfits` | For an everyday outfit. It puts on each in turn. `suits` does so for the desert ones |

Then run `npm run check`, which has all the tests.

## Mistakes that are easy to make

`node --test tests/look.test.ts` catches these, and says what to add and where:

| Mistake | It says |
|---|---|
| The id in the list and the one in the drawing or the recipe differ, or the models are not built | `is not drawn`, `has no model` or `is modeled but not offered` |
| A cape without a line in `CUT` | `has no cut` |
| A cape without `cape: true` | `has a cut and is no cape`, or `has no model` |
| Something on the left arm without `shield: true`, or in the left hand without `both: true` | `add shield: true` or `add both: true` |
| Something held as high as a pole in `CARRY` without `pole: true` | `add pole: true` |
| Wings without `wide: true` | `add wide: true` |
| One of those four on an item that has no such thing | `remove`, and which |
| An option that belongs to another slot, such as `wide` on a hat | `which the game asks only of` |
| A `light` on an item with no `glow` in its model | `nothing in its model is made of glow` |
| Something in the right hand without a line in `CARRY` | `hangs from a lowered arm` |
| A glider without a line in `GLIDERS` | `flies like the Delta Wing` |
| An item or a color that does not exist, in a ready-made outfit | `should be one of` or `there is no color called` |
| A material name from the pieces, such as `chrome`, once the models are built | `comes out white` |
| A prize that no destination gives | `nobody gives` |

`node --test tests/glider-fold.test.ts` catches a glider whose wing cannot be taken apart along the middle and that says neither `pleated: true` nor `furled: true` (`has no two halves to fold`).

`node --test tests/emotes.test.ts` catches a ready-made outfit with the same items as another (`has the same items`), and a line in `CHUCKLES` without a recording (`has laugh timings and no recording`).

`node --test tests/figure-wear.test.ts` catches a new closed helmet that nobody has [looked at with hair](#hair-under-a-closed-helmet) (`a new closed helmet`), armor that comes through a cape (`reaches behind`), and wings that a running arm would hit.

`node --test tests/made.test.ts` catches a file of clothes that was not built again after a change to a recipe, and says what to run.

No test notices these:

- A long robe that needs `robe`, or a skirt that needs a line in `HANGS`. Look at it at a run, on stairs and in a dance.
- A piece on a limb that goes with the wrong side of a joint, or a gap that opens at a bent knee or elbow. Look at it from the side at a run and on stairs.
- Hair that needs `tall`, shut eyes that need `still`, a mask's eyes or mouth that need `keeps`, or marks that need `under`. Look at them under a closed helmet, for a few seconds until the figure blinks, in an emote, and over the eyes.
- A long pole with a low number in `CARRY`, and so without `pole`. Look at it in the hand and in the picture.
- A glider like an umbrella or a box that needs `pleated` and can be taken apart all the same, as the Parasol can, or one with two halves that says `pleated`. Look at it after a landing.
- A second item of a kind that the code still knows by one id: the shirt that shows under `chest/harness`, and the jets of `back/jetpack` and `back/rocket`. Yours has none of these unless you change that code.
- Two colors in the list for an item that has no `trim`: the player is offered a color that does nothing.
- An emblem looked for on the overalls, or under armor.
- A hat or armor that spoils [the outline of the figure](the-figure.md#the-outline-is-ours). Look at it in black beside the bare figure.
- A name or a design from a film, a toy brand or another game. It has to be your own.
