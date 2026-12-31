# Improving the walk

How a figure walks is drawn by the files in `src/render/figure/`: [How it walks](the-figure.md#how-it-walks) says how they work together. The walk was looked at and approved as it is now. This page has the tool that measures it, what is still wrong with it, and which way we would go. Anybody is welcome to take one of these up.

## The rule

**Nothing may get worse than the walk that was approved.** On level ground and on built stairs that means the same picture, to 0.000 mm, at 30, 60 and 120 frames a second, jumps included. On rough land a change may move a boot, but no number in the table may get clearly worse for it.

An improvement on level ground is possible too. It needs somebody to look at it and say so first, in the pull request.

## Measure it

    node tests/walk-course.ts --save=before.json
    node tests/walk-course.ts --against=before.json

Run the first line before your change and the second after it. Each takes 5 minutes or more, so no test does this. `--only=rocks` takes one kind of land and `--only="level, jump"` one row. Do not commit the file: it is large.

The figure goes over level ground, up and down built stairs, along a built wall, over grass, a bank, a hillside, a bush, rocks and dunes: straight, around corners, with stops, with a jump, and aslant with its chest held. Each run has a world of its own, because one that others have walked in gives other results. If a brick of the stairs or the wall can not be placed, it stops.

### How to read it

Each cell has three numbers, for 30, 60 and 120 frames a second. Each is the worst or the share of a walk, a jog and a run.

| Column | What it says |
|---|---|
| quick, % | Steps that began when the boot had stood for less than half of its usual time. Many of them look like a stumble. |
| given up, of 100 | How often a boot in the air gave up its landing because the leg did not get down to it, for every 100 steps. One boot can do so several times, so this can be more than 100. |
| over edge, % | Landings with a part of the sole over an edge. |
| boot off, % | How often a boot that should be on the ground has its whole sole more than 3 cm above it. |
| off by, cm | The most that it was above it. |
| in ground, cm | The deepest that a sole went into the ground. |
| boot, m/s | The fastest that a boot went, against the body. |
| hips, cm | The most that the hips went up or down in one frame, against the body. |
| as rough, % | How much of the time the ground was taken for rough land. |
| moved, mm | The most that any bone moved against your recording. |

- **Compare, do not judge one table alone.** Level ground has a few boots "off" as well: a heel that rolls, and the moment of a landing.
- **Look at `moved` first.** On level ground, stairs and the wall it has to be 0.000.
- **A large `moved` on rough land is not a fault.** One step that begins a frame later moves a boot by half a meter. Look at the other columns then, and at the game.
- **Numbers do not see everything.** [See it walk](the-figure.md#see-it-walk) as well, at full speed and slowly.

The course does not swim, sit, fight or play football. The football players, the heroes in a battle and the officials borrow only the legs: that is `lend` in `walk.ts`, and `tests/lent-gait.test.ts` and `tests/football-legs.test.ts` are the tests that run it.

## Known leftovers

The counts are from the walk as it ships. "At 30, 60 and 120" always means frames a second. **A player has two speeds on foot, 4.3 m/s and 7.4 m/s with Shift, here a jog and a run.** A walk, at 1.4 m/s, is for heroes who strike or guard.

To repeat one, run the row that is named with it. Where a place is given, it is x and z in meters.

### On level ground and grass

**Hasty little steps at sharp corners.** `level, corners` and `grass, corners`. At a walk 13 to 18 of 100 steps are quick ones on level ground and 12 to 21 on grass, and with a key held 10 to 17 on both. Somebody who turns back and forth on the spot takes more: 30 of 100 on grass and 38 on a bank. Turning a planted boot on the spot nearly ended these, but an apron then moved by up to 27.5 mm on stairs. It belongs to `stride.ts` and `lanes.ts`.

**Uneven steps in a circle on grass.** 12 to 17 of 100 at a walk, about 30 at a jog and 36 to 42 at a run, where level ground has 0 to 12. For a good part of them the planner for stairs has taken the little steps of the grass for a stair. Not tried yet: to let it plan only for built stairs and for steps of two plates or more. It belongs to `steps.ts` and `stride.ts`.

**One knee stays bent on gentle grass.** Somebody who stops there may have one boot a little behind, with that knee bent. Nobody has worked on it. It belongs to `rest.ts` and `walk.ts`.

**Level ground is taken for rough land at 120.** `level, jump`. After a jump that lasts for up to 1.2 seconds, and the hips come down in another way: up to 10 cm in one frame, where 60 has 5. In a film at half speed next to 60 we could not see it. The same happens after somebody is put down from a little above, in 60 of 120 tries at 120 and in none at 30 or 60. It belongs to `look` in `hills.ts`. A rule that knew a landing from being put down was right in all of our jumps, but it was one more special case.

### Along things

**A wall on grass, at an angle.** `wall on grass`. The boots are held side by side for a wall, and on grass that ends too early. In 108 runs, 82 steps came too close and 76 times the same boot stepped twice. A longer hold made that 52 and 63, but it was worse at a walk at 120. It belongs to `lanes.ts` and `walk.ts`.

**Aslant with the chest held ahead**, as in a battle. `level, aslant`. The walk takes it for sliding along a wall, and a boot can come 14 to 21 cm too far in toward the other. A fix for it changed the way over rocks by up to 55 cm. It belongs to `walk.ts` and `lanes.ts`.

### Stairs, rocks and banks

**Down a stair, a boot may miss its tread.** `stairs down`. At 30 and 60 about 7 of 100 landings have a part of the sole over the edge. Whoever stops on the way down can have a sole up to 22 cm in the stair for a moment. It belongs to `steps.ts` and `stride.ts`.

**Coming down tall rocks.** `rocks down`. A step there is 42 cm. For every 100 steps 25 to 29 landings are given up when going straight and 55 to 74 aslant, and the hips drop by up to 30 cm in one frame. Waiting longer for the ground, and faster hips, both gave up fewer landings, but changed ordinary runs. It belongs to `hills.ts`, and to `waits` in `stride.ts`.

**A boot over nothing after a jog up tall rocks and a stop,** for up to 0.4 seconds: it has found no place and waits for its turn. `rocks down, corners` has one that is 86 cm up. It belongs to `rest.ts`.

**Standing on the edge of a rock.** Of 120 places, a boot had more than 40 % of its sole over the edge in 13, 9 and 5 at 30, 60 and 120. Whoever stands at 45 degrees to an edge nearly always has one like that. At (-175.00, 10.88) both soles are 11 cm up, because the body itself hangs on a corner. It belongs to `rest.ts` and `foot.ts`.

**The first moment of a jump from rough ground.** At a jog on grass the hips go up by 13 to 21 cm in one frame, where a jump on level ground has 5 to 14. It belongs to `leave` in `hills.ts`.

**The hips drop quickly down a bank** as a boot lands, by up to 10 m/s for one frame. That is how the walk settles anywhere. It belongs to `walk.ts`.

### Sand

**Down a slope of sand, landings are given up.** `sand down` and `steep sand down`. For every 100 steps, 81, 121 and 100 on a slope of 30 degrees at 30, 60 and 120, and 74, 138 and 230 on a steeper one. Along a steep face it is worse still, about 4 to 5 a second. The hips do not come down as fast as the sand does, so the boots glide more than they step. Hips that go down with the slope nearly ended it at a jog, but were worse at a run on rocks. It belongs to `hills.ts`.

**The steepest sand that can be walked on**, around (-848, -718), 54 degrees. `steepest sand`. The body rides about 0.34 m above the sand there, and the search for the ground does not always get down to it. Going along it, the hips jump by more than 15 cm in one frame in 40 of 48 runs with a key held. Going up, the boots stand 14 to 20 cm off the sand, and now and then a planted boot is 80 cm up. An aim that keeps its height, and lower hips, each cured one thing and spoiled another. It belongs to `footing.ts`, and to `land` in `boot.ts`.

**Stopping and standing there is restless.** This is the one that a player sees best. After a stop the legs go on for about 1.7 seconds, and a planted boot was more than 3 cm off the sand in 44 of 48 tries. The body itself slides down slowly, about 2.5 m in 5 seconds, so the boots have to follow. The boots belong to `rest.ts` and `stride.ts`, but the sliding is in `src/core`.

## The view on the way down

Hills are flat steps of 14, 28 and 42 cm, and the solid body drops down each of them within a few hundredths of a second. The view does not copy that. It comes down softly after the figure: `Sinking` in `src/game/view/sinking.ts`, for whoever is on foot only. Three numbers say how, and they were chosen by eye:

| Number | Value | What it does |
|---|---|---|
| `NEAR` | 0.25 m | Up to here the view may lag behind at its own pace |
| `HURRY` | 15 per second | How much harder it is pulled for whatever is beyond that |
| `MOST` | 0.45 m | It never lags behind by more |

At a run at 60 the eye now moves by at most 7 cm in one frame down a hillside, where it was 19. `tests/sinking-view.test.ts` holds it.

**Left over:** walking off a tower of 16 bricks the view still jumps once, by 56 to 79 cm. The tower's own wall comes between the figure and the camera then, and the camera moves in front of it. It did so before as well.

## Which way we would go

**None of this is approved.** Each of these changes how the walk looks somewhere, so each needs the eye of the project's owner. The files were taken apart with nothing moved, to make room for it.

1. **One order for every frame:** say what kind of land it is, then how the body moves, then which boots go and land, then the hips, then the legs and the chest. Today `rough` comes from the last frame, and `pose` can still let go of a boot. The mistake after a landing at 120 is of that kind.
2. **A boot is in one state:** planted, swinging, on a tread, held or in the air, each with only the numbers that it needs. Today that is several flags, and some of their combinations mean nothing.
3. **One place that works out how high the hips are,** for level ground, stairs and rough land. The first two keep their formulas as they are, where a change for rough land can not touch them.

## What looks alike and is not

Two pairs in these files look as if they could be one. They are apart on purpose, because each of them gives another picture:

- **`pose` and `lend` in `walk.ts`.** The walk's own hips turn with the stride and settle for as much of the figure as the walk has. For a cast they turn only as the cast turns them, and settle fully before the lent part is taken. Only the end is shared, in `hang`.
- **Rolling a boot until its leg reaches.** `rollToReach` in `foot.ts` has the loop. How many times, how far a heel comes up and what counts as reaching are not the same on level ground and on rough land, so those stay in `settle` and in `ride`.
