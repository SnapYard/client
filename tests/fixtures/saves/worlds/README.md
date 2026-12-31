# What a browser held before the American spelling

Everything that a player's browser keeps, as the game wrote it on December 28, 2026, before its code and files went over to American spelling.

**These files are never made again and never edited.** Every later build must load them with nothing lost: `tests/saves-worlds.test.ts` checks that. If it fails, the build is wrong, not the files.

They were written by the game's own code, run in Node on top of what is in [launch](../launch/README.md).

- `browser.json`: every key with its text. Two worlds; Green Isle with nearly every kind of piece, in every color; Amber Reach with a copy from before a visit, and two copies that could not be read; Rivet Works with jobs done; 12 outfits, some in gray dyes; My builds, some with names that look like data; the slots, settings, best times, the player's name, what was found and what was learned.
- `colors.json`: what the color of each number and the dye of each name looked like then, so that a gray cannot turn into another one.
