# What it sounds like inside

The hall of the [Sunstone Temple](riding-to-the-sunstone-temple.md) can just be made out from 26 m in front of the entrance.
As you go in, the wind sinks to a breath and the island's music fades, and bronze, low horns and voices open over the first steps.
That is heard once a visit: again only after two minutes at least 40 m from the entrance, or once you have been 160 m away.
After that the hall is nearly silent.
There is the air of a big room, without any note in it, and each fire crackles from where it stands.
Now and then, one to three minutes apart and never evenly, one thing is heard far off: a bronze bowl, sand trickling, a breath of wind, a stone settling.
No note is held in the hall itself, because one that never ends is a hum, however soft.
The vault has a short, brighter moment of its own, and while its treasure is there, glass is touched somewhere in it every eight to twenty seconds.
No note goes on there either.
Footsteps, Sahra, the door, the chime and the clicks of placing pieces ring in the hall; the game's buttons do not.
**Sound** turns all of it off.
**Music** does not, because none of it is a song.

The wall of pairs is an instrument.
Each pair has a note of its own, the longest path the lowest.
As a pair is joined, its note swells in with the light and is struck, like a bronze bowl, just as the light arrives.
The note rings for some five seconds and is gone, and the wall is silent until something else happens.
Break the path and the note sighs away.
All the notes are overtones of one deep D (twice it, then 3, 4, 5, 6, 9 and 12 times), so any of them together are in tune, and the last one completes the chord.
When the wall is whole, all of them gather and open into that chord with voices and horns as the light bursts, and the door is heard beneath.

- `src/core/terrain/rooms.ts` says which room a place is in and how far in, from the `rooms` in the destination's file.
- `src/audio/room-levels.ts` has every level as plain numbers from there, and the rule for coming in.
  `src/audio/rooms.ts` lists the recordings of each kind of room and plays them.
  `Seldom` in `room-levels.ts` says when something far off is heard.
  It waits for speech, the door and the wall, and for a while when you come back into the room.
- `Calling` in `src/audio/voices.ts` says when Sahra, Odell or Wren calls back whoever has solved their puzzle: once, ten seconds after, when the bloom is over, or a second after its door has come to rest where that is later.
  What a hoist raises has no bloom, so there it is a second after it has come to rest.
  Nobody calls over the moment of a ship in her dock.
- `src/audio/wall.ts` plays the wall of pairs.
  It takes its times from `pairs/timing.ts`, as the light does, and keeps to them through a pause.
  `audio/temple_wall.py` makes the notes.
- `audio/measure.mjs` measures recordings for whoever cannot listen: `--cuts forge` gives the level, the peak, the rise and the bands of every cut, and says of whatever goes on whether a note is held in it.
  `audio/sheet.mjs` draws them.

The Cinder Forge is iron, fire, steam and sea.
Coming in is one great bell, struck softly, with the furnace breathing in under it and trombones on a bare fifth.
The hall itself has only air.
The fall of lava, the fires and the water in the channel are heard from where they are, which the destination's file says (`sources`), and now and then there is a hammer far off, a chain, a valve or hot iron ticking.
The sluice gate takes 7 seconds.
Behind it the dock has a moment of its own for the ship, drips, and ropes that creak.
The moment and the ropes are marked as `treasure` in `src/audio/rooms.ts`, so they are gone once you have taken her.
Inside, the surf and the falls of the island are shut out.

A craft with sections of an ironclad's hull has an engine of steam in place of a motor (`src/audio/steam.ts`): single breaths, slow at rest and quicker as her screws turn, and a heavy sea at the bow.
Whoever takes one from her berth hears her horn once.
`audio/forge_ship.py` makes sixteen breaths, no two alike, and `Breathing` deals them out one at a time, unevenly, as fast as the screws ask for.
So there is no loop to notice, and her steam does not go up in pitch with her speed.

- `src/audio/echo.ts` works out the echo in code.
  It is made within 70 m of an entrance and let go again further off, so anywhere else it costs nothing.
