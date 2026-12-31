# Add a recording

You can bring your own sounds: a room or a door for a destination, a song for an island, the engine of a new machine. A recording goes in with a pull request like anything else, and everybody's copy of the game plays it.

The maintainers' own recordings are not in the repository, because they were made with a paid tool whose terms do not let the files be given away. That is the whole reason, and it does not hold for a recording that may be shared.

## What you can bring

- **Something you recorded or played yourself.** By sending it you put it under [CC BY-SA 4.0](../LICENSE-ASSETS), like models and pictures. It stays yours.
- **Something that is public domain, CC0, CC BY 4.0 or CC BY-SA 4.0.** It keeps its license, and you say where it came from. Nothing marked non-commercial or no-derivatives.
- **Something made with an AI tool, when that tool's terms let you give the file away under an open license.** Read the terms of the plan you are on, and say which tool it was. Many do not allow it.

Not from a tool or a library whose terms forbid giving the files away, however little it cost. Nothing taken from a game, a film, a song or a sample pack that does not allow it. No voice of a real person but your own, and nothing that imitates a real person's voice.

If you cannot make the sound, [ask for it](adding-a-destination.md#ask-for-a-sound) instead.

## What makes a good one

- **Gentle.** People build for hours with it. Nothing sudden, nothing shrill, and no note that is held for as long as somebody is there: that is a hum after a minute.
- **The game makes sense without it.** People play with the sound off, so a recording is never the only way to learn something.
- **It repeats without a seam**, if it goes on and on. Fade the last two seconds into the first (`loop` in `audio/master.py` is how we do it), and let the file go on for half a second at both ends of the part that repeats.

## The file

| | A sound | A song |
|---|---|---|
| Format | MP3 at 44.1 or 48 kHz | AAC in an `.m4a` |
| Size | 1 MB at most | 3 MB at most |
| Length | 60 seconds at most | 4 minutes at most |
| Loudness | -26 LUFS or quieter, true peak -3 dBTP or lower | -19 LUFS or quieter, and about -33 for an island where people build |

A sound shorter than a second has no loudness that can be measured: keep its true peak at -9 dBTP or lower. All of them together may have 30 MB, because everybody who copies the repository downloads every one that was ever in it. Every browser plays these two formats, Safari on a phone included.

[ffmpeg](https://ffmpeg.org/download.html) writes the file. These commands also leave out what the program or the phone wrote into the original, which can include the place where it was recorded. For a sound:

    ffmpeg -i mine.wav -map 0:a:0 -map_metadata -1 -af "loudnorm=I=-26:TP=-3,aresample=44100" -c:a libmp3lame -b:a 128k -fflags +bitexact -flags:a +bitexact -id3v2_version 0 public/assets/open-sounds/mill-wheel.mp3

For one shorter than three seconds put `volume=-6dB` in place of `loudnorm=I=-26:TP=-3`, with the number that brings its peak down far enough. For a song:

    ffmpeg -i mine.wav -map 0:a:0 -map_metadata -1 -af "loudnorm=I=-19:TP=-3,aresample=44100" -c:a aac -b:a 128k -movflags +faststart -fflags +bitexact -flags:a +bitexact public/assets/open-sounds/night-mill.m4a

Make the folder `public/assets/open-sounds/` if yours is the first. Then measure what came out. This prints the loudness (LUFS) and the true peak (dBTP), and with `--loops` whether something hums and how well the end joins the start:

    node audio/measure.mjs --loops public/assets/open-sounds/mill-wheel.mp3

## The record

Add an entry to the list in `islands/sounds/open.json`, by the name of the file without its ending:

    [{
      "name": "mill-wheel", "for": "source",
      "by": "Ada Example", "license": "CC-BY-SA-4.0", "from": "Recorded by me at an old water mill",
      "loop": [0.5, 8]
    }]

| Field | Meaning |
|---|---|
| `name` | Lower-case words joined by hyphens, that no other recording has. The file has the same name |
| `for` | What it is for: see below |
| `by` | Who made it, as they want to be named |
| `license` | `CC-BY-SA-4.0` for your own. Otherwise what it came under: `CC-BY-4.0`, `CC-BY-SA-4.0`, `CC0-1.0` or `public domain` |
| `from` | Where it came from: that you recorded it, and of what, or the address of the page where you found it |
| `tool` | The tool that made it, if one did |
| `gain` | Optional, for a `source`, a `room` or a `door`: how loud it is played, from 0.05 to 1, which it is without this |

A part of a recording is `[start, length]`, in seconds.

| `for` | Its own fields | Who names it |
|---|---|---|
| `source` | `loop`, the part that repeats, and optional `meters`, how far off it is half as loud, 1 to 10 | A destination, as the `kind` of one of a [room's](adding-a-destination.md#rooms) `sources`. At most 20 letters |
| `room` | `loop`, its air. Optional `enter`, the moment of coming in, and `now`, up to 12 parts that are heard now and then | A destination, as the `sound` of a room |
| `door` | `cue`, the part that is played, and `seconds`, how much of it the door is on its way | A destination, as the `sound` of a [door](adding-a-destination.md#doors) |
| `voice` | `lines`, a part for each of `offer`, `taken`, `helping`, `stuck`, `call`, `ready` and `done` that you recorded: `{ "offer": [0, 3.2] }`. In your own voice, and in the very words of the file | A destination, as somebody's `voice` |
| `song` | `title`, which the player sees | An island, among its `songs` |
| `engine` | None | Code: [adding a recorded sound](changing-the-engine.md#adding-a-recorded-sound) |

Then add a line to the table under **Recordings from contributors** in [CREDITS.md](../CREDITS.md), with the file's name, who made it, its license and where it came from.

## Try it

Stop `npm run dev` and start it again, because it looks for recordings when it starts. Go there and listen, beside the sounds that are around it. `node --test tests/open-sounds.test.ts` checks the record, the file and the credits in a few seconds, and says what to change. It cannot listen, nor tell whether you had the right to send it: a maintainer listens before it is merged. Say in the pull request where it is heard and what the measurement said.
