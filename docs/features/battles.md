# Battles

An island with a `battle` in its file is for fighting: Training Ground is an open arena, Beacon Keep a castle to hold.
`src/core/battle.ts` runs it.
There is always one of each hero, and bots (`ally.ts`) play those that nobody has chosen.
Each hero can do something the others can hardly do:

| Hero | Needed for |
|---|---|
| Rogue | cutting a shaman's ward, which stops four fifths of everyone else's damage |
| Berserker | breaking shields for good, and cracking the stone skin of trolls and giants |
| Ranger | bats, which other shots only half hurt, and archers |
| Wizard | swarms of the small, and magic that stone skin does not stop |

In **Training Ground**, the camera first shows your party facing the crown gate.
Moving or aiming takes control right away.
Watch the torches at the four gates.
The next entrance lights up, then its iron bars rise before a group comes through.
Gates take turns between groups and the first entrance changes each wave.
The bars wait for the last person or foe to clear the opening.
Walls, bars and practice targets have collision shapes.
Foes and bots go straight for whoever they are after while the way is clear, and otherwise find a way around the walls and props on a map of the ground (`nav.ts`).
The host runs the gates in `src/core/battle/entrances.ts` and shares their positions and warning lights with guests.

`horde.ts` lists the foes and `wave` says who comes when: many small ones, and fewer big ones that wait until everybody is busy.
A mountain giant comes in the last wave, and in a battle of more than five waves one comes in every wave from the middle on.
No more than 80 are on the field at once; the rest wait.
A hit puts a foe off its next blow only if it is hard enough to stop it (`poise`), which nothing is for ogres, trolls and giants.
At a castle the first of each wave arrive as one mass, and each wave is hardier than the last, by an amount that depends on the level.

The foe models in `blender/foes.py` have a close and a distant version of each moving part.
`src/render/foes/rigs.ts` names the joints and `motion.ts` poses them from the current action.
A brute loses its shield when it breaks, and the two halves of a stone breastplate part while the skin is cracked.
The archer and ranger draw their strings back to the hand.
These poses follow the fight, leaving hit timing and reach to the simulation.
Heroes are [the figure](../the-figure.md), and `src/render/stance.ts` poses them.
It leaves their legs to [the walk that everybody shares](../the-figure.md#put-a-character-on-the-walk), except in a fall, a roll, a leap or on the grapple.
Its own arms bend at the elbow through `elbows`, which keeps a weapon on its line, and are straight as a blow lands.
Run `npm run scenes -- cast fittings` to inspect the figures, weapons, outfits and capes.

Right click is held to block with the rogue and the berserker, and swings the ranger's sword.
For the wizard one tap puts up a magic shield (`SHIELD` in `heroes.ts`): 3 seconds, all around, for the wizard only, and ready again 8 seconds after the tap.

The first wave is already a real fight and each one after it is a good deal bigger: `first` and `climb` in the island's file say by how much.
Foes go for the gate, then the beacon, and turn on heroes who come near.
Some climb ladders, bats fly over, and a bomb carrier hurts the gate badly, or its friends if you shoot it first.
If the beacon goes out, the battle is lost.
Heroes pass through their own gate; foes cannot.
A hero with no health left lies down until a friend helps, or until the wave is over.
Every hero has their own coins, from foes and from each wave survived, and between waves spends them on the map of the castle, or at the marked sites.

## Capture the flag

On Four Forts it is everyone for themselves over one flag.
`src/core/contest.ts` has the rules and `rival.ts` plays the bots; the fighting is the same `battle.ts`, where each player is a side of their own.
The flag stands in the middle.
Whoever touches it has it, runs a fifth slower and cannot use the grapple or the shield, and scores by reaching their own fort.
A new flag comes 5 seconds later.
A runner who falls drops it for anyone; after 12 seconds, or in the water, it goes back to the middle.
The fallen are back at their fort in 4 seconds, and nobody can help them up.
On a phone the marker of the flag then keeps clear of you and of the words that say so (`src/ui/flag.ts`).
The most flags after 5 minutes wins.
If the best are tied, play goes on until one player leads, and after 120 more seconds it ends as a draw.

In Training Ground and at Beacon Keep every weapon, blow, skill, fall and signal has its own recording.
`src/audio/arena.ts` lists them with how loud each is, and `src/game/news.ts` says when each is heard.
`npm run scenes -- arenaSound castleSound` checks that nothing there is made any other way.

In Four Forts, impacts and abilities fade with distance and pan with the camera.
Flag events reach the whole arena.
Footsteps follow the animated stride, with a lighter sound on the second foot.
A longer stride at full speed keeps the running sounds clear of the sword strikes.
`src/audio/forts.ts` gives local hits priority over simultaneous sounds from other players.
The optional effects in `forts.wav` load on the first interaction.
See `CREDITS.md` for the source and `npm run scenes -- fortSound` for a check with or without recordings.

Everybody plays the same fighter (`RAIDERS` in `heroes.ts`), bots included: same health, blows and skills, and only their colors and crests differ.
Their blows are slow enough to see coming: `wind` is the time until one lands, and `bite` how long the blade stops in what it hits.
A click during a swing brings the next one.
Attacking in mid-air is an overhead blow (`plunge`) that hits hardest and leaves you open for longest.
It is the one thing bots never do.
The level changes how quickly bots think and how often they see a blow coming, never how hard they hit.

Everyone finds the way with `nav.ts`: a grid over the battlefield that knows walls, steps and stairs, and one map of distances for each goal that all the foes share.
That is why a horde costs little: with 80 foes a physics step stays under 1.5 ms on a laptop.
Foes are not physics bodies; they are kept apart and on the ground by sums.
`src/render/foes.ts` draws them all as instances, and those further off with a quarter of the triangles.

Friends can take the bots' places at any time, also in the middle of a game.
