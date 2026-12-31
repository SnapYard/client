# The figure

Everybody in Snapyard is the same toy person: the player, friends, bots, heroes, football players, the people who live at a destination. It is modeled by a script, dressed from one wardrobe and posed by code. Read this page before you model a person, something to wear, or anything else that is shaped like a figure.

- **To add something to wear**, read this page, then [Add something to wear](adding-an-outfit.md).
- **To add a person**, a crew, a crowd or a statue, go to [A new character](#a-new-character). Most need no model at all.
- **To change how it moves on foot**, read [How it walks](#how-it-walks).
- **Always** keep to [the outline](#the-outline-is-ours).

## The outline is ours

**The figure's outline belongs to Snapyard, and must stay its own.** People know a toy person by its outline, at a glance and from far away, before they see a color or a face. A figure that has the outline of somebody else's toy is taken for that toy, and the shape of a toy can belong to a company just as its name can. So a pull request that drifts away from our outline is sent back, however good the rest is.

Ours, from the top down: a head like a keystone on a raised collar, a chest cut in flats that is wide at the shoulders, a narrow waist, a six-sided pelvis with a belt and buckle, long legs with knee pads, tall boxed boots that flare at the top, and round steel snaps at the joints.

This holds for the bare figure, for the figure with anything on it, for people in the background and for statues.

| Part | Ours | Never |
|---|---|---|
| Head | A smooth keystone: broad at the brow, narrow at the jaw, square seen from above, with square ears | A plain cylinder or barrel, as wide at the jaw as at the brow. A stud, knob or peg on top |
| Neck | None to be seen. The jaw sits in a raised collar | A thin cylinder between the head and the body |
| Chest | Cut in flats, wide at the shoulders and narrow at the waist | A trapezoid that is wider at the waist than at the shoulders. A plain box |
| Hips | A small six-sided pelvis under a belt with a buckle, narrower than the shoulders | A flat block as wide as the body, with the legs hung under it |
| Legs | Long, tapered and apart, with a pad on each knee | Two square blocks side by side, rounded at the hip, with flat fronts |
| Feet | Tall boots that flare at the top, with a thick sole and a square toe | Flat square feet that are only the end of the leg |
| Arms | Cut in flats, with a round steel snap at the shoulder and a wide forearm | Smooth bent tubes that hang from sloping sides |
| Hands | Work gloves with a palm, four separate fingers and a thumb: open when empty, closed around a handle | A clip in the shape of a C, open or shut. A mitt without fingers, a ring or a hook |

Clothes can bring a wrong outline back. Watch for a helmet that makes the head a plain cylinder, a hat with a peg in the middle of its top, armor that is widest at the waist, a skirt that turns the legs into one block, and anything over a hand that turns it into a C or hides that it has fingers.

It must not come to look like any other well-known toy, or like a character from a game, a film or a book, either. Changing the colors of one does not make it ours.

**Check your own work.** Make [the picture below](#look-at-it), which has the standard figure and yours side by side in black. Look at it small, for one second:

1. Are the two plainly the same kind of toy? The brow, the collar, the narrow waist, the gap between the legs and the flared boots should show wherever nothing covers them on purpose.
2. Does yours have anything from the column **Never**?
3. Does it remind you of a toy or a character that you could name? Then change the shape. Do not argue with the first look: it is the one that counts.

Put the picture in your pull request.

## Part by part

`blender/figure.py` draws each part in a function of its own, from the shapes in `blender/figure_shapes.py`: `facet` for a solid cut in flats, `skin` for a smooth one, `digit` for a finger and `snap` for the steel snap at a joint. The hands are in a file of their own, `blender/figure_hands.py`.

| Pieces in `figure.glb` | Function | What it is |
|---|---|---|
| `head` | `head` | Smooth all around, with two crisp flats under the jaw that lie in the collar. The face is not modeled: the game prints it on |
| `ears` | `ears` | Six-sided, with a round boss. A piece of their own, because the game leaves them out under a hat with a `cover` of 2 or more |
| `torso` | `torso` | The chest, with a broad flat front, cut corners and flat sides, and the collar, which opens upward to take the jaw. The shirt is printed on its front |
| `neck` | `neck` | A short stump in the collar, so that a head tipped far back shows skin and not the inside of the shirt. Hidden the rest of the time, and left out of the wardrobe's pictures of shirts |
| `hips` | `hips` | The pelvis, and the belt with its six-sided buckle |
| `legL`, `legR` | `leg`, `boot` | A thigh, a knee pad, the snap at the hip, and the boot: sole, toe cap, laces and a rim around its open top |
| `armL`, `armR` | `limb` | A shoulder with its snap, a sleeve that widens to a cuff, and a little bare wrist |
| `handL~open`, `handR~open` | `opened` in `figure_hands.py` | An empty hand: a slightly cupped palm, four fingers together with a soft curl, the thumb apart, and a wide cuff |
| `handL~closed`, `handR~closed` | `closed` in `figure_hands.py` | The same glove around a handle, with the thumb laid over the fingers. The game shows one of the two: [Two shapes of hand](#two-shapes-of-hand) |

The model has no knees, ankles or elbows of its own. Legs and arms are modeled straight, and the game parts them at those joints when it puts the figure together: [Where the limbs bend](#where-the-limbs-bend). Apart from that every piece is stiff, and the figure moves by turning whole pieces at their joints.

### Where the numbers are

Meters, standing on the ground at 0, with y up and -Z forward. `L` is the figure's left, at -X. **Do not copy a measurement into another file.** Ask the file that has it:

| What | In Blender | In the game |
|---|---|---|
| Where each piece turns | `PIVOT` in `blender/figure_body.py` | `BONES` in `src/render/body.ts` |
| Shoulders, how far the arms lean out, the grip, the wrist | `SHOULDER`, `SPLAY`, `REACH`, `WRIST` | `BODY.shoulder`, `splay`, `reach`, `wrist` |
| The hips and the thighs | `HIP`, `THIGH`, `HIPS`, `PELVIS` | `BODY.hip` |
| The head: chin, jaw and crown, its size, how square it is, how broad the brow is | `CHIN`, `JAW`, `CROWN`, `HEAD`, `SQUARE`, `BROW` | `BODY.crown`, `head`, `square`, `brow` |
| The chest at each height, and how much of it is flat | `WIDTH`, `DEPTH`, `FLAT`, `SIDE` | `BODY.width`, `depth`, `flat`, `side` |
| The bar of a glider | `BAR` | `BODY.bar` |
| How far out the surface is at a place | `around` and `rounding` for the head, `front` for the chest | `onFace`, `onChest` |
| A frame on the arm, and in the closed hand | `arm(s)`, `grip(s)`, with `s` -1 for the left and 1 for the right | |
| The middle of the open palm, and how much its fingers curl | `PALM`, `CURL` | `BODY.palm`, and `palmAt` for the place |
| The knees, the ankles, the elbows, and the edges of the sole that a boot rolls over | | `BODY.knee`, `ankle`, `elbow`, `toe`, `heelEdge` |
| The size of the boots, the collar, the cuffs and the rest | Only in the function that draws it, in `blender/figure.py` | |

`tests/body.test.ts` compares the two files wherever both have the number, and checks on the built models that the face, the shirt and some of the armor lie on the body. Clothes are cut on another body, [the tailor's dummy](adding-an-outfit.md#where-things-are), whose measurements are in `blender/fitting.py`.

### Joints

| Piece | Turns at | Hangs from |
|---|---|---|
| `hips`, `legL`, `legR` | The hips | The figure |
| `torso` | The waist | The figure |
| `head` | The collar | The figure |
| `armL`, `armR` | The shoulder | The figure |
| `handL`, `handR` | The wrist, for both shapes of the hand | Its arm |
| `wingL`, `wingR`, `key` | The back. The figure has nothing there: they are for what it wears | The chest |
| `glider` | The bar over the head, for a glider | The figure |

**Which way they turn.** The figure faces -Z, so a positive `rotation.x` turns the front of a piece up. **A head with a positive `rotation.x` looks up,** everywhere, football included: `tests/football-heads.test.ts` checks it there. An arm or a leg with a positive one swings forward.

### Where the limbs bend

The game adds these joints, `JOINTS` in `src/render/body.ts`. Nothing is modeled on them, and Blender knows nothing of them.

| Joint | Turns at | Hangs from | What goes with it |
|---|---|---|---|
| `kneeL`, `kneeR` | The knee, half as far as the shin | Its leg | The knee pad |
| `shinL`, `shinR` | The knee | Its leg | The leg below it |
| `shaftL`, `shaftR` | The ankle, a fifth as far as the boot | Its shin | The upper part of a boot |
| `bootL`, `bootR` | The ankle | Its shin | The foot |
| `foreL`, `foreR` | The elbow | Its arm | The forearm. The hand stays on the arm, and `bendArm` and `elbows` bring it along |

`limbs` in `src/render/figure/joints.ts` shares out the model as it is dressed. A loose piece goes whole with the part of the limb that its middle is on. A piece of the body that runs through a knee or an ankle, such as a trouser leg, is cut there and gets a round hinge inside. The sleeve is modeled in two halves, and gets a round elbow in its own color, just big enough that both of them end inside it at any bend: `KNOB`. Its size follows `limb` in `blender/figure.py`, and `tests/figure-elbow.test.ts` says when an end comes out of it.

**With nothing bent it all looks as it was modeled.** So a pose that knows nothing of these joints is right as it is: seats, gliders, mounts and emotes turn whole limbs. Before each frame's pose the walk and the swim straighten whatever they have bent.

**So a joint needs no work in Blender.** Never model a bent limb, or a leg in two halves with a gap. `tests/figure-gait.test.ts` and `tests/figure-stairs.test.ts` check the joints on the built model.

### Materials

A material of the model is a zone that the game paints: `worn` in `src/render/dress.ts` says how.

| Zone | On | Its color |
|---|---|---|
| `skin` | Head, ears, wrists | The skin |
| `shirt`, `sleeve`, `sleeve-cuff` | The chest and collar, the arms, their cuffs | The shirt. Some shirts bare the arms, or give the cuffs their second color |
| `hand`, `hand-seam` | The gloves, and the band around their cuffs | The gloves, or the skin with bare hands |
| `trousers`, `cuffs` | The pelvis and legs, the knee pads | The pants, and their second color |
| `boots`, `boot-edge`, `boot-welt` | The boots and the belt, with their darker and lighter parts | The boots |
| `dark`, `steel` | The soles and gaps, the snaps and the buckle | Always the same |

## What the game takes for granted

- **Its height.** The physics knows the figure as a capsule, in `src/core/character/shape.ts`, and nothing of the model. Keep the model as tall as it is, or the two no longer agree.
- **The grip.** Whatever has a handle runs along one line through the closed hand: `grip(s)`, along x. The handles of tools, the rim of a steering wheel and the bar of a glider all lie on it. The comment on `closed` in `blender/figure_hands.py` says how thick a handle may be before it comes out through the fingers. The palm of the open hand faces -z in the same frame.
- **The seat.** Seated, the hips stay a fixed height above the seat and the legs turn forward: `SAT` and `drive` in `src/render/figure/riding.ts`. Whatever sticks out behind or under the hips goes into the seat. `stow` puts away what is worn on the back.
- **The face and the shirt.** They are flat drawings laid on the head and the chest by `onFace` and `onChest`. `FACE` and `SHIRT` in `src/render/dress.ts` say how high they lie and how large they are. A hat with a `cover` of 4 hides the face, and any `chest` but the harness hides the shirt.
- **The back.** A cape hangs from `BODY.nape`, and is kept behind `BODY.back`. Armor and shirts must end in front of that.

### Two shapes of hand

Both hands come in two shapes on the same joint, and each hand shows one of them at a time. **A hand is closed around whatever has a handle, and open otherwise:** empty, in an emote, swimming, and with something large such as a ball. The rule is in `src/render/figure/hands.ts` and nowhere else. Never show or hide a hand yourself.

| What the hand does | What you do |
|---|---|
| It holds something from the wardrobe: a tool, a weapon, a shield | Nothing. While a thing from the slot `held`, or the riding `gear`, shows on that hand or that arm, the hand is closed |
| A pose holds on to something else: a wheel, a bar, a rope, a bowstring | Call `grasp(hand, k)` with the bone, such as `b.handL`, **on every frame that it holds on**. `k` is how settled the pose is, from 0 to 1, and the hand closes above 0.3. On the first frame without the call it is open again. `drive` and `hang` in `src/render/figure/riding.ts` do it, and so may a pose in `over` |
| It carries something large, or lies flat on something | Do not call `grasp`. The hand stays open. `palmAt(side, off)` is the middle of the palm in the frame of the hand's bone, `off` meters clear of it: put the middle of a ball there, with its radius as `off` |
| It waves, claps or points | Turn it about its forearm with `palmTurn(side, turn)`, and leave it open. `PALM` has the turns with names: `in` to the thigh, as an empty hand hangs; `carry` with what is held across the arm; `back` for a palm that faces behind while the arm hangs, down while it is held out and ahead while it is up; `over` for a bar overhead that is held from above, as a glider's is. Somebody who points does it with the open hand, palm down: `PALM.back` |

`side` is -1 for the left and 1 for the right. For a picture that never moves, `worn(assets, look)` gives each hand in the shape that suits what it holds. `Figure` asks for both and changes them itself. `tests/figure-hands.test.ts` checks the rule on the built models.

Leave the body's proportions alone. Every item, pose, print and glider is fitted to them, and they are the outline that the project has chosen. To fix a fault in the model itself, change `figure_body.py` and `body.ts` together, then run `node --test tests/made.test.ts`: it names every file of models to build again.

## How it walks

Nobody draws a walk. The game works it out in every frame from where the figure is, how it is turned and what is under its boots. So everybody has the same walk: the player, friends, fighters, keepers, the crew of Rivet Works and the football players. Read this before you change how it looks. To put somebody new on it, go to [Put a character on the walk](#put-a-character-on-the-walk).

The files are in `src/render/figure/`:

| File | What it decides |
|---|---|
| `stride.ts` | Where both boots are, when one leaves the ground, and where it lands |
| `kinematics.ts` | How fast the figure goes, turns and climbs, worked out from where it is in each frame |
| `swing.ts` | The way of a boot through the air, over whatever lies in between |
| `footing.ts` | Whether a boot may stand or land at a place |
| `pace.ts` | How quick and how long the steps are at each speed, on stairs, and backward or sideways |
| `boot.ts` | How a boot comes to stand on a slope or an edge |
| `steps.ts` | Stairs, curbs and ledges: which tread is next, and the way over its edge |
| `ground.ts` | How high the ground is under a boot, by rays through the physics |
| `hills.ts` | How high the hips ride over the boots on rough land, and so how far the knees bend there |
| `lanes.ts` | How far to either side of its hip a boot may be, and how far the hips move over to it |
| `foot.ts` | Where the soles of the posed legs are, keeping each in its lane, and rolling one over its toe or heel |
| `rise.ts` | How high the way over the treads is, for hips that go by it |
| `rest.ts` | How somebody who stands on rough land finds a place for both boots |
| `walk.ts` | The hips over those boots, and what a cast lends |
| `upper.ts` | How the chest and the head go along with the hips |
| `arms.ts` | How the arms swing from that chest |
| `limb.ts` | Bending a leg between its hip and its boot, and an arm at its elbow |
| `elbows.ts` | Elbows for arms that something else has posed |
| `even.ts` | Hips that go on evenly when the figure's place jumps |
| `skirt.ts`, `strips.ts`, `weave.ts` | Robes, kilts and aprons around the legs |

### Where a boot goes

1. **A boot on the ground stays where it is.** It does not slide while it carries weight. When what it stands on moves or turns, the boot goes along.
2. **The other one swings to where the hips will be when it lands,** a little ahead of them. `pace` gives the time for that from the speed. At a walk there is always a boot on the ground, and for a moment both. At a run there are moments with neither.
3. **Before it leaves, it looks along its way.** If the ground there is not all one level, `steps.ts` picks a tread. Otherwise `land` in `boot.ts` finds the ground as the boot comes down, and tips the sole to a slope.
4. **A boot that is left too far behind lets go at once,** and catches up.
5. **Whoever stops** brings the boots back under the hips, one after the other, and then keeps still.

Backward and sideways the steps are shorter, and the legs turn part of the way toward where the figure goes. Slowly to a side, one boot steps up to the other and they never cross. Against a wall the figure stands: the legs go by where it means to go. In a jump the legs are drawn up, and reach for the ground before it comes.

### The rest of the body

The hips settle until both legs reach their boots. They go over to the boot that carries, are highest over it at a walk, and are thrown up between two steps at a run. The heel of the boot behind comes up before the hips give way. A knee takes up whatever length is left over, and `bendLeg` can only bend it forward.

The chest leans into a run and turns against the hips. The arms swing from the chest with bent elbows, each ahead while the leg on its side is behind. A hand that carries something swings less or not at all. The head takes little of this, so that the eyes stay on what they look at.

Sitting, [swimming](#how-it-swims), gliding, riding and [emotes](features/emotes.md) are not the walk. All but swimming pose straight limbs. The walk fades out as they begin and in again after them.

### On stairs

Two things happen, in two places:

- **The solid body climbs.** `src/core/character/body.ts` decides how high a step may be and how fast it is climbed, for everybody alike. That is the game's own rule, and [Stairs](features/stairs.md) describes it.
- **The figure is drawn climbing.** `steps.ts` only looks at what is there. It changes nothing about where the figure gets to.

On a built staircase the supporting boot is the starting point for finding the next tread.
The heel comes up first, then the boot goes over the edge, and the whole sole comes down.
The supporting boot stays until the other lands.
The knees bend on stairs and on level ground.

### In their lanes

Each boot keeps to a lane under its own hip, on the level and on rough land, so no leg goes off to a side or crosses the other one.
`lanes.ts` has the limits. In a bend the hips turn, and a boot on the ground is soon out of its lane or points too far aside: then it steps.
So steps get shorter in a tight bend, and somebody who whirls around makes a quick step or two.
Somebody who goes sideways slowly has a wider lane and steps up beside the other boot.
Somebody who runs into a wall at an angle slides along it aslant, which carries a boot on the ground off to a side. There are no lanes then.
A cast that lends its legs, such as the players of Blitz Bay, has no lanes.

### On rough land

Over rolling tiles, rocks and bushes the boots step and stay planted, by the same `stride.ts` and `steps.ts` as everywhere else.
There is more to do for them there:

- **The sole lies on the land like a stiff board.** `seat` in `boot.ts` finds the highest places under it, before and behind the ankle, and tips it within what an ankle gives. It also finds the edge that the boot can roll over, where a toe or a heel hangs out.
- **The hips ride between the two boots.** `hills.ts` keeps them as high as the leg with the least room lets them, with a soft bend in the knee that carries. `SOFT` is that bend in degrees. A leg that is nearly straight still bends by about 14, so less than that makes no difference.
- **A boot that the hips cannot reach goes.** It lets go when the body has got too far from it, and it waits a moment above a place that the leg does not get down to yet. It never slides, and the leg never stretches.
- **A boot in the air stays above the land** and within reach of its leg, with its heel no higher than its knee. Its place there never jumps: it goes over an obstacle and comes down off it no faster than a leg swings.
- **Somebody at rest stands on two places that both legs reach.** By the edge of a rock one boot may find none beside the other. Then the other one makes room, and the hips move over both.

The open dunes of Amber Reach are rough land too: `terrain.dunes` has their colliders.

What begins it is a boot that stands, or is to land, at another height than the body, or treads or a slope after a while on the land.
A fall, a landing or the foot of a built stair does not begin it, and built stairs are never rough land.
It ends at once when somebody jumps, falls, sits down or is taken up by anything else: `treading` in `walk.ts` says so, and `leave` in `hills.ts` lets go of all of it. `figure-leaves` walks through every way out. Add a new one there.

The knees bend as they do on level ground, and more on a steep bank.
At a run down a steep bank the figure leaps from one place to the next.
Jumping has its own pose.

### Other players

Nothing about the walk is sent. Each computer works out the steps of everybody it draws from where they are, so two players may see the same friend on different feet.

Those places arrive unevenly. `even.ts` keeps the hips going at an even speed and lets them be up to 0.13 m from the place that was sent. The boots stay planted meanwhile. Somebody who is suddenly somewhere else altogether stands there and begins again.

### Footsteps

`src/render/gait.ts` says in `plant` that a boot has come down in this frame. On foot that is a real footfall of `stride.ts`, so the sound is never beside the step. A shuffle on the spot makes none. `src/game/show.ts` plays it, for the player's own figure only. The running feet on the field of Blitz Bay are a sound of their own, on a timer, in `src/audio/stadium.ts`.

### Capes

A cape is cloth that hangs from the shoulders. Its weight pulls it down, the air holds it back, and the legs push it out. On foot it also goes along with whoever wears it, as `foot` in `Body` says: this is what keeps a start, a half turn or a landing from cracking it like a whip and turning it up over the back. On a glider, in a seat, riding a creature and in the water it has only the air. Somebody who lands on the back of one is on foot there. On foot it lies outside the boots and outside whatever hangs from the waist.

### Numbers you may change

Change one at a time, run the tests beside it, and then [look at it in the game](#see-it-walk).

| What | Where | Tests that hold it |
|---|---|---|
| How quick and how long the steps are | `pace`, `climb` and `sidle` in `pace.ts` | `stride`, `figure-gait`, `football-legs` |
| How far apart the boots are | `APART` and `BESIDE` in `lanes.ts`, `WIDER`, and `HIDDEN` under a robe, in `stride.ts` | `stride`, `skirt` |
| How far to a side a boot may be, and point | `OUTWARD`, `INWARD`, `ASKEW` and `TWISTED` in `lanes.ts` | `figure-lanes`, `stride` |
| How high a boot is lifted | `lift` in `stride.ts` | `figure-gait` |
| How far the heel is thrown up | `kick` in `place`, in `walk.ts` | `figure-gait` |
| How deep the hips go | `LOW`, `LOWEST`, `DEEP` and `DEEPER` in `walk.ts` | `lent-gait`, `figure-stairs`, `football-legs` |
| Bob, sway and lean | `flow` in `walk.ts`, and `upper.ts` | `lent-gait` for the height of the hips. Look at the rest |
| How far the arms swing and bend | `swingArm` in `arms.ts` | `lent-gait`, and `figure-wear` for wings |
| How a boot goes over an edge | `TIP`, `PULL`, `DROP` and `liftOver` in `steps.ts` | `figure-stairs` |
| How soft the knees are on rough land, and how fast the hips go up and down | `SOFT`, `RISES` and `FALLS` in `hills.ts` | `figure-hills`, `figure-stairs` |
| How evenly somebody far away goes on | `NEAR` and `SOFT` in `even.ts` | `figure-stairs`, `stride` |
| How a cape follows somebody on foot | `ALONG`, `COVER`, `LANDED`, `OVER`, `NOTICE` and `LIFT` in `src/render/cape.ts` | `figure-cape`, `figure-landing` |

Leave these alone, unless you change what they come from:

- `TOE` and `HEEL` in `steps.ts` and `SOLE` and `AHEAD` in `boot.ts` are the size of the boot as it is modeled.
- `knee`, `ankle`, `elbow`, `toe` and `heelEdge` in `BODY` are where the model bends and rolls. Blender has no such numbers and `tests/body.test.ts` does not compare them: whoever changes the legs, the boots or the arms of the model has to look at these too.
- `RISE`, `TALL` and `DEPTH` in `src/core/character/body.ts` decide where players can get to. `tests/high-steps.test.ts` holds them, and `tests/figure-walks.test.ts` holds a few set walks to the millimeter.

The tests run by file, such as `node --test tests/figure-stairs.test.ts`. `tests/on-foot.ts` has `walker`, which puts the real model on ground of any shape without the game, and `sole`, which says where a boot is drawn. Use both for a test of your own.

### What it costs

- **Shapes.** Parting the limbs turns the 41 pieces of the first outfit into 53, and its 31,500 triangles into 37,000, most of them in the hinges. It is done once for each model. The pieces share their draw calls as before, one for each finish.
- **Rays.** Each figure on foot casts one ray a frame while it stands. On level ground it is about 8 on average at a walk and 17 at a full run, and up to some 150 in the frame in which a boot looks ahead. With a `floor` there are none.
- **Cloth.** A robe, a kilt or an apron is laid again only when the legs have moved. From 16 m away it is laid for every second picture, and from 32 m for every third.

### What it cannot do

[Improving the walk](improving-the-walk.md) has what still looks wrong, with numbers, and the course that measures it.

- **Only the figure's own legs, boots and sleeves come apart at a joint.** What is worn goes whole with one side of it: [Limbs that bend](adding-an-outfit.md#limbs-that-bend).
- Each boot looks up and down by 0.5 m for a place to land. On tiled ground, small rocks and intact bushes the search extends to 0.78 m. Beyond that the boot stays level with the feet.
- Boots do not see other figures, and may stand on each other.
- A corner of a boot can dip into the edge of a step for a moment. `tests/figure-stairs.test.ts` allows 5.5 cm for up to four frames over a whole flight.
- Up and down steps a brick high the knees bend deeply, and the hips come down to little more than 0.2 m over the lower boot.
- Football players who go backward slide a little: `tests/football-legs.test.ts` allows it.
- With `lent`, what moves underfoot does not take the boots along: [below](#put-a-character-on-the-walk).
- `Bystander` crowds and the foes of a battle have no part in any of this.

### See it walk

Tests see boots in the ground and jumps. They do not see whether it looks right. Run `npm run dev`, start Green Isle and look from the side and from behind: at a walk, at a run with **Shift**, backward, sideways, turning about, jumping, and stopping from a run. Build a flight from the **Stairs** pieces and one from bricks, go up and down both, and stop halfway. `npm run scenes -- stairs` walks up a flight and takes a picture. Look at a friend too: choose **Friends**, **Open my island**, and open the link in a second window.

## How it swims

`src/core/character/water.ts` moves a swimmer and says how deep they float. `src/render/swim.ts` only draws it, for everybody alike: friends, fighters and your own figure.

**The hands are told from the water, not from the shoulder.** `crawl` in `src/render/swim/stroke.ts` says where a palm is at each moment of its cycle: how far out, how high over the surface and how far ahead of the shoulders. `reachFor` in `src/render/swim/limbs.ts` then bends the arm to it, with the elbow toward a side that `crawl` names too. So a hand goes in where the water is, whatever the waves and the roll of the body do, and the splash and its sound come from that moment (`dip`).

- **The pull.** The hand goes back as fast as the body goes ahead, so in the water it stands still. `rate` says how many strokes there are at a speed, and `pullFor` how much of a stroke the pull then takes. The rest is a slide ahead under water and the way back over it, with a high elbow.
- **The body** lies close to level and hangs from the shoulders, which float at the surface. It rolls about its own length, down on the side of the arm that pulls.
- **The legs** kick six times for each cycle of the arms, from the hips, with soft knees and pointed toes. In a long robe they kick less.
- **The head** stays level while the body rolls, and turns to a side for air at every third stroke.
- **A bend.** The body leans into it and comes around after the head, and the hands reach toward it.
- **In one place** they are upright: the hands go out and in just under the surface and the legs pedal. `power` goes from that, at 0, to the crawl, at 1. Going backward or to a side is treading water too.
- **In the shallows** (`SHALLOW` to `AFLOAT`) they come up and the legs look for the ground. On foot in water up to the waist, `wade` lifts the arms onto it over the walk's own, unless they carry something.
- **A fall** takes them under to the chin for a moment, with the arms thrown up. Only that is a plunge, with its spray and sound. Whoever wades in makes a ring.

`tests/figure-swim.test.ts` holds all of this. Tests do not see whether it looks right: swim off a beach and look from behind, slowly, with **Shift**, around a bend and at rest. Try it in a cape and in a long robe.

## Build it

    node blender/build.mjs figure

That writes `public/assets/figure.glb` in a few seconds. It is only needed after a change to the figure itself. [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up-blender) says how to set up Blender. Then run `node --test tests/body.test.ts tests/figure-hands.test.ts`.

## Look at it

This script draws clothes on the figure from the recipes as they are now, so nothing has to be built first. Save it as `blender/zz_look.py`, and never commit it:

    """Pictures of clothes on the figure: shots/figure.png. For looking only: never commit this file."""
    import importlib, math, os, sys
    HERE = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, HERE)
    import bpy, kit, figure, wardrobe
    from mathutils import Matrix

    args = sys.argv[sys.argv.index('--') + 1:]
    kind, *items = [a for a in args if a not in ('no-ears', 'closed')]
    TALL = 2.4  # of a row, in meters
    COLORS = dict(skin=0xf2b27a, shirt=0xf07008, sleeve=0xf07008, hand=0x565b60, trousers=0x0b57ae, cuffs=0x1c3f78, boots=0x5e3218,
                  main=0xc8283c, trim=0xffd23c, dark=0x1b1c1f, gold=0xf0b23c)

    kit.reset()
    figure.build()
    body = [ob for ob in kit.DONE if ob.name != 'ears' or 'no-ears' not in args]
    for script in wardrobe.SCRIPTS.get(kind, (f'wardrobe_{kind}',)): importlib.import_module(script)
    wardrobe.ITEMS[:] = [i for i in wardrobe.ITEMS if i[0] in items]  # the others would only take time
    wardrobe.build(kind)

    scene = bpy.context.scene
    for name, m in kit.MATS.items():
        shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = (*kit.srgb(COLORS.get(name, 0x9aa2aa)), 1)
    black = bpy.data.materials.new('black')
    black.use_nodes = True
    black.node_tree.nodes.clear()
    glow, out = (black.node_tree.nodes.new(n) for n in ('ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
    glow.inputs['Color'].default_value = (0, 0, 0, 1)
    black.node_tree.links.new(glow.outputs[0], out.inputs['Surface'])


    def hands(obs, full):
        """Leaves one shape of each hand: closed on the sides in `full`, 'L' and 'R', and open on the others."""
        return [ob for ob in obs if '~' not in ob.name or '@' in ob.name or ob.name.endswith('closed') == (ob.name[4] in full)]


    def show(obs, column, row, turn, flat=False):
        place = Matrix.Translation((-1.3 * column, 0, -TALL * row)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
        for ob in obs:
            copy = ob.copy()
            copy.matrix_world = place @ ob.matrix_world
            if flat:
                copy.data = ob.data.copy()
                for i in range(len(copy.data.materials)): copy.data.materials[i] = black
            scene.collection.objects.link(copy)


    for row, item in enumerate(items):
        worn = [ob for ob in kit.DONE if ob.name.split('@')[0] == item]
        full = 'LR' if 'closed' in args else [ob.name[-1] for ob in worn if item.startswith('held/')]
        dressed = hands(body, full) + worn
        show(hands(body, ''), 0, row, 0, True)  # the standard figure, to compare with
        show(dressed, 1, row, 0, True)
        for i, turn in enumerate((0, 35, 90, 180)): show(dressed, 2 + i, row, turn)

    world = scene.world = bpy.data.worlds.new('white')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 2, (math.radians(-50), 0, math.radians(-30))
    camera = scene.camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.data.type, camera.data.ortho_scale = 'ORTHO', max(7.8, TALL * len(items))
    camera.location, camera.rotation_euler = (-3.25, 20, TALL / 2 - .25 - TALL / 2 * (len(items) - 1)), (math.radians(90), 0, math.radians(180))
    for ob in (sun, camera): scene.collection.objects.link(ob)
    scene.render.engine, scene.cycles.samples = 'CYCLES', 32
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = 2340, round(300 * TALL) * len(items)
    scene.render.filepath = os.path.join(HERE, '..', 'shots', 'figure.png')
    bpy.ops.render.render(write_still=True)

Give it a kind of clothes and one or more items of that kind, by the names in their `@item`. Add `no-ears` for a hat whose `cover` is 2 or more, as the game leaves the ears out then. The hands are open, and closed around what is `held`. For something on the arms or the hands, look a second time with `closed`, which closes both:

    blender -b --factory-startup --python-exit-code 1 -P blender/zz_look.py -- helmets head/knight no-ears

Write the full path in place of `blender` [where it is not found by itself](../CONTRIBUTING.md#setting-up-blender). It takes some ten seconds and writes `shots/figure.png`, with a row for each item: the standard figure in black, the dressed one in black, then the dressed one from the front, three-quarters, the side and behind. The colors are only there to tell the parts apart, and the face is missing, because the game prints it. A hat, hair or anything on the face takes some seconds more, because [what nobody sees is left out](adding-an-outfit.md#what-nobody-sees) first. The picture shows faces from behind as well, which the game does not: one that points inward looks right here and is a hole in the game. Each row shows up to 2.1 m above the ground. What is held lies across the hand, as it is modeled, and a long one reaches into the next picture: the game turns the hand and raises the arm.

Open the picture and look at every view. Then see it in the game too, moving and in its real colors: [Try it](adding-an-outfit.md#4-try-it).

## A new character

**A person is this figure in clothes from the wardrobe. Never model another toy person.** A body of its own would miss every pose, emote and outfit, and it is how a wrong outline gets in. To make somebody look like nobody else, choose their clothes, colors, hair and face, and if something is missing, [add it to the wardrobe](adding-an-outfit.md): then players can wear it too.

| Who | Where |
|---|---|
| Somebody who lives at a destination: a keeper, a captain, a priestess | [`people`](adding-a-destination.md#people) in the destination's file, with a `look`. No code and no model |
| A hero of the battles | `look` in `src/core/heroes.ts` |
| A crew, a bot or anybody else that code moves | `new Figure(assets, scene)` from `src/render/figure.ts`, then `wear(lookOf({ … }))`. `Islander` in `src/render/keeper.ts` is the shortest example, and `src/render/engineering/crew.ts` has people who drive. Then [put them on the walk](#put-a-character-on-the-walk) |
| A team with a uniform that is not in the wardrobe | The same figures, with a kit modeled by `piece` from `blender/fitting.py`. It takes a `fit`, as clothes do. `blender/gridiron.py` has the football kit |
| Many at once | One `skeleton()` and the pieces that `worn` gives for each look, drawn together: `batchKits` in `src/render/football/bench.ts` |
| A crowd too large for that, or a small crew that is only seen from afar or through a window | `Bystander` from `blender/bystanders.py`: [Crowds and small crews](#crowds-and-small-crews) |
| A statue or a carving of a person | The figure's own parts, in stone: [below](#a-statue) |

`size` in a destination's file, or the scale of `root`, makes somebody a little taller or shorter: 0.8 to 1.3. Never stretch one part or one direction.

**Creatures and monsters keep shapes of their own.** Goblins, giants, worms and birds are not people and do not wear the wardrobe. Give a new one a body that nobody would take for the figure, nor for a toy person of any other make: the column **Never** holds for it too.

### Put a character on the walk

**A `Figure` walks by itself.** Give `Figure.update` a `Person` whose `pos` and `prev` move and whose `grounded` is true, and it has legs, arms and stairs. Nothing else is needed for somebody who only goes about.

**Somebody who also does something with their hands or body has a pose in `over`,** which is called in every frame and has the whole figure to itself. Say in `lent` what it leaves to the walk. This is the keeper of a destination, shortened from `src/render/keeper.ts`:

    private readonly lent = { legs: 1, arms: 1 }

    const f = (this.figure = new Figure(assets, stage.scene))
    f.wear(lookOf(who.spec.look))
    f.over = (b, body) => this.gesture(b, body)
    f.lent = this.lent

    private gesture(b: Record<string, Group>, body: Object3D) {
      // The walk has a bob and a sway of its own.
      body.position.y = Math.min(0, body.position.y)
      body.rotation.z = 0
      this.lent.arms = 1 - Math.max(k, s)
      b.armR.rotation.x += (2.78 - b.armR.rotation.x) * k
      …
      elbows(b, [0.12 * s, 0.09 * k])
    }

`k` is how far they wave and `s` how much they speak, from 0 to 1. While they do neither, the walk has their arms.

| In `lent` | What it says |
|---|---|
| `legs` | How much of the legs the walk has, from 0 to 1. Say 0 while your pose has them: in a seat, a fall, a roll, a leap |
| `arms` | The same for both arms, or `[left, right]` for each. Somebody with a tool in one hand can lend the other |
| `floor` | How high the ground is, in meters, for a cast on a level floor. The walk then casts no rays and takes the place as even. Leave it out where there are steps or slopes |
| `aloft` | True while they are off the ground and the walk may draw the leap. A pose of your own for a leap lends no legs instead |

What to know:

- **Say 1 or 0 as you please.** The walk takes a fifth of a second to come or go. Keep one object and change it, as the examples do.
- **Move them, and the legs follow.** The steps come from where the figure is in each frame, not from `vel`. A place that moves by jumps gives a walk that stumbles.
- **Take the bob out,** as the example does: without it they bob twice.
- **The rest stays yours.** Lent legs hang from the hips where your pose has them, and lent arms from its chest. The walk does not turn or lean that chest.
- **`elbows(b, [left, right])` bends arms that you have posed,** after everything else that moves them. The numbers say how much nearer each hand comes, as a share of the arm: 0.05 to 0.12 looks at ease. What the hand holds stays on its line and does not turn. Once a pose has used it, call it on every frame, or `straighten(b)` from `limb.ts` where the arms are to be straight, as on a wheel.
- **On something that moves,** such as a deck, lent legs take the deck's way for their own and walk on the spot. A `Figure` without `over` is carried along, if what it stands on is a moving body in the physics. A pose has to lend no legs there.
- `size` is no matter. Steps are measured in the lengths of each body.

| Example | What it lends |
|---|---|
| `Islander` in `src/render/keeper.ts` | Legs always, arms unless they wave or speak. No `floor`, because they walk on land |
| `Actor` in `src/render/engineering/crew.ts` | Legs and arms on a `floor`, no arms with a tool in hand, and nothing at a wheel |
| `Stance` in `src/render/stance.ts` | A fighter's legs, unless they fall, roll or leap, with `aloft`. Never the arms, which hold weapons |

`tests/lent-gait.test.ts` holds what is promised here. It is the place for a test of anything new in it.

**Own a `Walk` only when a `Figure` cannot do it.** Football has two such cases, both on a level field:

- **Players** have legs of other lengths and widths than the body, and poses that bend the knees as well, such as a crouch. Each has a `Legs`, in `src/render/football/legs.ts`, which keeps a `Walk` and skeleton groups of its own, calls `walk.lend` with a `floor`, and gives the legs their size after it.
- **Officials** are drawn several at once from one skeleton. `src/render/football/officials.ts` has a `Walk` for each one that runs, and calls `lend` as each is posed. Their pieces come apart at the joints because `batchKits` is told so with `bends`. Without that a limb drawn in one batch stays straight, however its joints are bent.

One `Walk` belongs to one person: it remembers where their boots are.

### Somebody at a wheel

A `Figure` whose `Person` has a `seat` sits and steers by itself. Where your own code poses the driver, as `src/render/engineering/crew.ts` does, use what the player's figure uses, both from `src/render/figure/riding.ts`:

- `SAT` is where the figure is from the seat. For somebody of another size, `crew.ts` shows how to keep the hips at the same height.
- `drive(arm, hand, side, k, steer)`, for each arm and on every frame, lays the hand on the rim of the wheel at nine or three o'clock, goes around with it and closes the hand. Never hold the arms out by numbers of your own: the hands then float beside the wheel. It wants straight arms: if the same person bends their elbows elsewhere, call `straighten` first, and lend no legs and no arms.

### Crowds and small crews

`Bystander` in `blender/bystanders.py` is the figure with few triangles, measured by `figure_body.py`. It draws one part at a time on your mesh: `head`, `torso`, `thigh`, `boot` and `arm`, which ends in a hand, open or with `closed=True`. `skull` lays hair and hats around the head and `strip` a band on the chest. It has three distances, each a plainer copy of the one before:

| Level | For | What is left |
|---|---|---|
| `NEAR` | Somebody close by | Fingers, snaps, knee pads and soles |
| `MIDDLE` | Some way off | A simple hand with a thumb. `crisp=True` gives somebody who stands alone more sides, each flat |
| `FAR` | About 20 pixels tall | A body, a head and arms with three sides |

`wear` gives each part its color by name, and `paint` puts one on your mesh and returns the material. The shortest example is the stadium's staff in `blender/stadium.py`. `blender/works_crew.py` has people with their hands on levers, whose arms `aim` points, and `blender/supporters.py` seats a crowd at all three distances. `tests/supporters.test.ts` holds what one of that crowd may cost, 3,430, 408 and 90 triangles, and checks brow, waist and shoulders at each distance.

With so few sides the outline is easily lost. So:

- **Nothing stands in the middle of the top of a head.** A pompom flops to one side and a knot of hair sits at the back. From afar, anything there is a stud.
- **Space the corners of a head with eight sides unevenly,** as `CORNERS` does: evenly spaced they make a round head, and the keystone is gone. `skull` does it for you, unless you ask for another number of sides.
- Far away a hand may be one simple shape, but never a C.
- Look at each distance in black beside the figure, at the size that it is seen.

### A statue

A [landmark](adding-a-landmark.md) can use the functions of `blender/figure.py`. They draw a standing figure with its feet at 0, 1.5 m tall. This makes them all one stone, closes the right hand and raises that arm a little:

    from kit import *
    import figure
    from figure_body import PIVOT
    from parts import at, rot
    from harbor import paint

    I = Matrix.Identity(4)

    class Stone(Mesh):
        """The figure cut from one stone. `turn` is laid over every part that is drawn next."""
        turn = I

        def add(self, part, mat='plastic', matrix=None, smooth=True):
            super().add(part, 'plastic', self.turn @ (matrix or I), smooth)

    def statue(m):
        paint(m, 0x8d8478)
        for part in (figure.hips, figure.torso, figure.head, figure.ears): part(m)
        for s, side in ((-1, 'L'), (1, 'R')):
            figure.leg(m, s)
            joint = at(*PIVOT[f'arm{side}'])
            m.turn = joint @ rot('X', 40 if s > 0 else 0) @ joint.inverted()
            figure.limb(m, s)
            figure.HANDS['closed' if s > 0 else 'open'](m, s)
            m.turn = I

    m = Stone()
    statue(m)
    m.finish('statue@0', tinted=True, samples=22, reach=.96, ground=True)

It has some 23,500 triangles, so make the far model much simpler: `Bystander` has [the same parts with few](#crowds-and-small-crews). In a landmark with [baked light](adding-a-landmark.md#baked-light), write `ornament` in place of `'plastic'`, and `ao=False`.
