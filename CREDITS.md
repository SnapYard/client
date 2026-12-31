# Credits

Where everything in Snapyard that is not code came from. If you add something, add it here.

## Made for Snapyard

- **Models, textures, skies and pictures** in `public/assets/`: made by the scripts in `blender/` and photographed in the game.
- **Pictures on the front page** in `docs/pictures/`: frames of Snapyard captured in the game, and three buttons drawn for the page.
- **Island previews** in `src/ui/previews/`: views of Snapyard's own islands and models captured in the game, also used on the contributor page.
- **The game's short sounds**, all but those named below: worked out in code by `src/audio.ts` and `src/audio/effects.ts`.

## Made with AI

The two-stud red brick in `public/favicon.ico` was rendered with OpenAI ImageGen from Snapyard’s original flat brick icon.

The following music and sounds were generated with [ElevenLabs](https://elevenlabs.io), from prompts written for Snapyard. The prompts are in the scripts named here.

| What | Made with | Script |
|---|---|---|
| Amber Dawn, Long Shadows, Riding the Hoop, Blue Hour, Chant of the Sands | Eleven Music | `audio/desert.py` |
| Hold the Wall, The Last Beacon | Eleven Music | `audio/battle.py` |
| Sunlit Yard, Still Water, Sea Glass, Morning Mist, Low Tide | Eleven Music | `audio/green.py` |
| Green Isle’s sheltered shore, grass, distant waves and gull | Sound effects | `audio/green.py`, mixed by `audio/master.py` |
| The dunes and the oasis | Sound effects | `audio/desert.py` |
| The harpoons and the rumble of riding a worm | Sound effects | `audio/record_ride.py` |
| The clicks of placing a piece | Sound effects | `audio/place.py` |
| Everything heard in Training Ground and in the fights at Beacon Keep but the music | Sound effects | `audio/arena.py` |
| Marine engines, wakes, swimming, whale, surf, waterfall, crater and beacons | Sound effects | `audio/record_tides.py` |
| Captain Finn's five lines | Eleven v3, George | `audio/record_tides.py` |
| The stone door and the chime of the Sunstone Temple | Sound effects | `audio/record_temple.py` |
| The hall and the vault of the Sunstone Temple: coming in, the air, the fires, the glass in the vault, and what is heard far off | Sound effects | `audio/record_temple.py`, laid together by `audio/temple_rooms.py` and `audio/temple_far.py` |
| The wall of pairs in the Sunstone Temple: light on its way, the seven notes, the whole wall | Sound effects | `audio/record_temple.py`, tuned and laid together by `audio/temple_wall.py` |
| Priestess Sahra's seven lines | Eleven v3, Lily | `audio/record_temple.py` |
| The hall, the casting floor, the sluice gate and the dock of the Cinder Forge, and the horn and engine of a steamship | Sound effects | `audio/record_forge.py`, tuned and laid together by `audio/forge_rooms.py`, `audio/forge_floor.py` and `audio/forge_ship.py` |
| Forgemaster Odell's seven lines | Eleven v3, Chuck Miller | `audio/record_forge.py` |
| The hall of the Skyworks on Kestrel Rock, its great shutter, its hoists and the dome | Sound effects | `audio/record_skyworks.py`, laid together by `audio/skyworks_rooms.py` and `audio/skyworks.py` |
| Rigger Wren's seven lines | Eleven v3, Jessica | `audio/record_skyworks.py` |
| Character emotes: the dance music | Eleven Music | `audio/record_emotes.py` |
| Character emotes: the voices and the sounds of moving | Sound effects | `audio/record_emotes.py` |
| Going back to the start of an island | Sound effects | `audio/record_homeward.py`, cut by `audio/homeward.py` |
| Rivet Works clock, hearth, tools, lift and test effects | Sound effects | `audio/record_works.py` |
| A bridge at Rivet Works giving way: the break, the fall, the pieces in the water and the truck | Sound effects | `audio/record_bridge.py` |
| Blitz Bay crowd, field and replay cues | Sound effects | `audio/record_stadium.py` |

**These recordings of the maintainers are not in this repository, and no license here covers them**, because the terms that they were made under do not let the files be given away. They are part of Snapyard, wherever we publish it, and of our own videos about it. Nobody else may reuse them. The same goes for the recordings of Four Forts below, which were made with OpenAI Sound under OpenAI's terms. ElevenLabs' [music terms](https://elevenlabs.io/music-terms) and [sound effects terms](https://elevenlabs.io/sound-effects-terms) apply to those in the table. Maintainers fetch them with `npm run audio`, which fills `public/assets/sounds/` and `audio/takes/`; git ignores both.

**Green Isle** plays Sunlit Yard, Still Water, Sea Glass, Morning Mist and Low Tide, 13 dB below the standard music level.
Run `python3 -B audio/master.py first-light still-water sea-glass morning-mist low-tide sunny-shore` with the following ElevenLabs takes to make just this set.

- In `audio/takes/green/`, put `sunlit-wood.mp3`, `sheltered-cove.mp3`, `still-water.mp3`, `sea-glass.mp3`, `sunlit-air.mp3` and `low-tide.mp3`.
  Still Water pairs the original flute and strings with the guitar from Sheltered Cove. Check their tuning and phrasing together if either is recorded again.
  The original `lamps-at-dusk.mp3` and its game recording are saved for Volcano Island, outside the Green Isle playlist.
- In `audio/takes/`, put `sunny-shore.mp3`, `meadow-grass.mp3`, `grass-rustle.mp3`, `sea-swell.mp3` and `distant-gull.mp3`.
  The meadow, distant swell and close water loop separately. The gull has its own short recording and only calls by the shore.

**Training Ground and Beacon Keep**: `node audio/arena.mjs` cuts the takes in `audio/takes/arena/` into `arena.mp3`, its wind and its sea in `public/assets/sounds/`, and writes `src/audio/arena-cuts.ts`. Without the recordings the game makes plainer sounds.

**Volcano Island** uses two optional recordings, `tides.mp3` and `captain-finn.mp3`. With the original MP3 takes in `audio/takes/tides/`, run `python3 -B audio/tides.py` to rebuild both files and their cue times. The quest works with the on-screen dialogue alone.

**The Sunstone Temple** uses six optional recordings: `temple.mp3` for its door and chime, `priestess-sahra.mp3`, `stone-hall.mp3` and `stone-vault.mp3` for its rooms, and `sun-wall.mp3` and `sun-wall-whole.mp3` for its wall of pairs. With the original MP3 takes in `audio/takes/temple/`, run `python3 -B audio/temple.py` to rebuild them and their cue times. The low tones under the moment of coming in, the pure tones within the seven notes and their sighs, and the echo in the game, are worked out in code. Without the recordings the quest works with the on-screen dialogue alone, the door, the rooms and the wall are silent but for the echo, and the game plays a plain chord for the solved puzzle.

**The Cinder Forge** uses eight more: `forge-hall.mp3` and `forge-dock.mp3` for its rooms, `forge-floor.mp3` and `forge-floor-whole.mp3` for the casting floor, `forge-gate.mp3`, `forge-steam.mp3` and `forge-engine.mp3` for its ship and `forgemaster-odell.mp3`. With the original MP3 takes in `audio/takes/forge/`, run `python3 -B audio/forge.py` to rebuild them and their cue times. The low tones under its great moments and the pure tones within the nine notes are worked out in code. Without the recordings the quest works with the on-screen dialogue alone, the forge is silent but for the echo, its ship has the motor of any boat, and the game plays plain chords for the floor and the ship.

**Rivet Works** has 16 optional ElevenLabs sound effects. Run `python3 -B audio/works.py` with the local MP3 takes in `audio/takes/works/` to rebuild `public/assets/sounds/rivet-works.mp3` and `src/audio/works-cuts.ts`. The shipyard crowd and marine sounds use the stadium and tides recordings. Restart Vite after adding a sound file.

**Blitz Bay** uses 34 original ElevenLabs takes for 35 cues. The punt combines the cleat impact in `punt-laces.mp3` with the resonance in `punt-boom.mp3`. With the MP3 files in `audio/takes/football/`, run `node audio/stadium.mjs` to edit them locally into `public/assets/sounds/football-stadium.mp3`. This step uses FFmpeg. The source recordings and the finished file stay outside this repository. When the recordings are absent, `src/audio/stadium.ts` supplies a quieter synthesized crowd.

**Four Forts** uses optional original foley made with OpenAI Sound for Snapyard. `node audio/forts.mjs` cuts the four WAV takes in `audio/takes/forts/` into `public/assets/sounds/forts.wav`. These files stay outside the repository. The game uses filtered noise for the effects when the recording is unavailable.

**Character emotes** use an original ElevenLabs instrumental and ElevenLabs sound effects. Each character has separate recordings for Laugh, Cheer and Shrug. The game also uses cloth, armor, mechanical and bone sounds. With the original MP3s in `audio/takes/emotes/elevenlabs/`, run `node audio/emotes.mjs` to edit the dance loop and character files locally. The takes and finished audio stay outside this repository.

Coding agents helped to write the code and the modeling scripts.

## Recordings from contributors

These are in this repository, in `public/assets/open-sounds/`, each under the license beside it. [Add a recording](docs/adding-a-recording.md) says how to bring one, and `islands/sounds/open.json` has the same facts for the game.

| File | By | License | Where it came from |
|---|---|---|---|

## From others

- **Fonts**: Lilita One and Barlow Semi Condensed, under the SIL Open Font License.
- **Libraries**: listed in `package.json`, each under its own license. Two more come inside three.js, both under the MIT License: the decoder of [meshoptimizer](https://github.com/zeux/meshoptimizer), copyright (C) 2016-2026 Arseny Kapoulkine, and [fflate](https://github.com/101arrowz/fflate), copyright (c) 2026 Arjun Barrett.

The built site carries the terms of every package and font in it in `licenses.txt`, which `licenses.ts` writes. A new package or font is added by itself, and so is a library from the `libs` folder of three.js. One that a package carries anywhere else has to be added to `licenses.ts` by hand.
