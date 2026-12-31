# Character emotes

On foot, press **.** (period) or tap the smiley beside the map.
The wheel shows the outfit or hero you’re actually wearing.
Pick a move by clicking, tapping, or pressing **1–8** clockwise from Wave.
Arrow keys and Enter work too.
With a mouse you can also hold **.**, point at a move and release.
Hover for a short preview.
Escape closes the wheel without changing your move.

Aim at a player before choosing a move.
Your figure turns toward the visible player closest to the crosshair, within 8 degrees and 18 meters.
If two players line up, the nearer one wins.
Walls block the gesture and bots, invisible heroes and downed heroes are skipped.
The direction is set when the move starts, so you can look around without turning mid-dance.
With nobody in your sights you stay as you stand, so you never turn your back on the others; playing alone, you turn to face the camera.
**Point** always follows your aim, including up and down, so you can show a friend a piece of your build.

Wave, Cheer, Clap, Bow, Laugh, Shrug and Point finish on their own.
Dance loops on the island beat, so players who start at different times can dance together.
To finish early, walk or use **Stop** in the middle of the wheel.
Jumping, building, riding and fighting take priority.
The wheel never pauses a match.

**Music** controls the dance track.
The 16-second routine follows the bass and drum fills.
Watch the hands come together on the claps, then look for the one-foot turn and jump.
Each dancer hears one loop in time with the island, even when joining a friend halfway through.
The island song fades back when you stop.
**Emote FX** controls the other seven moves, including quieter gestures from up to two nearby friends.
**Sound** mutes everything.
Browsing the wheel is silent apart from its button clicks.

Try **Laugh** as the Pirate, Robot and Pumpkin King.
Each outfit has its own laugh, cheer and shrug.
The two Wizard outfits share a voice.
Changing colors keeps the voice, and custom outfits use the closest costume.
In a battle you hear the hero.
Friends hear your character's sounds from their own device.

The recordings are optional.
If you have them, put the `emote-*.mp3` files in `public/assets/sounds/` before starting Vite.
The wheel loads the current character's file and the dance track when their respective sound settings are on.
`emote-effects.mp3` is the Builder's file and doubles as a fallback.
Every move still animates without sound.
The original takes can be edited locally with `node audio/emotes.mjs`.
See [the credits](../../CREDITS.md) for their location.

`node tests/play.mjs emoteMusic http://localhost:5188/` checks the music and effects in a muted browser.
The `emoteFriends` scene checks two players, `emoteAim` checks the direction of their gestures on both screens, and `emoteCast` checks the presets, heroes and team outfits.

`src/core/emotes.ts` keeps a temporary performance per player.
The host shares the move, direction and island start time on changes and on joining.
`src/render/emotes.ts` poses the joints and changes the face without changing the wardrobe, collision shape or saved game.
It turns whole legs and arms: knees and elbows stay straight, and [the walk](../the-figure.md#how-it-walks) stops while a move plays.
The same rig makes the pictures in `src/ui/emotes.ts`.
`src/render/dance.ts` follows the island clock.
When replacing a recording, check the accents in that file and the syllable times in `src/render/chuckles.ts`.
