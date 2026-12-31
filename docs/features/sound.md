# Sound

The buttons in the top right, or K, N and L, turn sound on and off, skip to the next song and fill the screen.
Green Isle has five short pieces for nylon guitar, flute, harp, strings, felt piano and electric piano.
Still Water sets a soft flute over guitar chords, and Sea Glass gives the third tune to the harp.
After each, the wind, water and sounds of building have 20 to 40 seconds to themselves.
With `sound.shore` on, `src/audio/tides.ts` plays only a breeze through grass inland.
The distant swell fades in as you come within 50 meters of the water, and small waves join in over the last 18 meters.
A gull calls at irregular intervals near the beach. The three loops take 27, 26 and 28 seconds, so they shift against each other.
Once the recording loads, it replaces the idle wind and surf.
The rush of air at speed, the boat and the effects of going indoors still follow the player.
Press N or tap the music note at the top right to skip the wait.
The wait pauses along with the music when you mute it, leave for the menu or switch tabs.
Amber Reach has five songs, wind over the dunes, and water and crickets by the oasis.
Settings has a separate switch for music.

The engine, tires and booster sounds fade out when the last wheel leaves the ground.
Wind still follows the speed of the vehicle.
The engine fades back in on touchdown.

The physics reports a knock for every facet that a boulder rolls over, and again and again for a weight that only lies there.
`src/game/knocks.ts` decides which are heard: a boulder's landing and what it strikes in full, a real bounce at half, and nothing of rolling or rest.
A friend's computer decides the same from what it is told.

A footstep sounds as a boot of your own figure comes down, on level ground and on stairs alike: [Footsteps](../the-figure.md#footsteps).
The steps of other players make no sound.

Near Hoopworm Lookout, the drum calls up a low, directional rumble as the worm climbs through the sand.
The crust cracks when the tip of the mouth breaks through.
Away from the lookout, a worm coming up on its own stays as quiet as before.
On a worm, whoever rides it hears the winches pay out, each harpoon go into the hide and the weight of the worm rolling through the sand.
The left and right hits are 90 milliseconds apart.
Short knocks, rushing sand and the snap of the lines still play in copies without the optional recordings.
The rumble follows the speed of the worm, stays under the wind and is gone within half a second of the end of the ride.
Nobody else hears either.
Both are in `src/audio/ride.ts`: the names of the recordings, how loud they are and when they play.

There are two sorts of recordings, and `__RECORDED__` names those that this copy of the game has (`recorded` in `keeping.ts`).
The maintainers' own are in `public/assets/sounds/`, which Git ignores because their terms do not let them be given away.
Those that contributors brought are in `public/assets/open-sounds/`, in the repository, and play in every copy.
`islands/sounds/open.json` says who made each, under what license and how it is played.
`src/audio/open.ts` reads it, and adds each to the rooms, the doors, the voices or the songs under its name, so a destination or an island names it as it names any other.
`tests/open-sounds.test.ts` holds the record to the files and to `CREDITS.md`, and sets the limits.
[Add a recording](../adding-a-recording.md) says how to bring one.
