# What the launch build saves

Everything that a player's browser keeps, as the game wrote it on 27 December 2026, the day before it opened to everybody.

**These files are never made again and never edited.** Every later build must load them with nothing lost: `tests/saves-kept.test.ts` checks that. If it fails, the build is wrong, not the files. When a later build saves something new, put its files in a new folder beside this one and check both.

They were written by the game's own code, run in Node: its islands were built with real pieces, saved builds were packed from them, jobs were done on their benches, and each island was saved as the game saves it.

- `snapyard-3.json`: Green Isle (a car off its jack with a wheel knocked off, a flyer with keys on several channels, a boat on the water, a tower, a hovering deck, one of the island's buildings opened, the casting floor solved), Amber Reach (a player in the seat of a dune buggy, the sun wall solved), Rivet Works (three jobs done, one begun), the slots, settings, outfits and what the figure wears. Siege Isles was visited as well: a match leaves nothing behind.
- `snapyard-builds.json`: My builds.
- `snapyard-times.json`: the best times.
- `others.json`: every other key with its text: what was found, the player's name, what they have learned.
