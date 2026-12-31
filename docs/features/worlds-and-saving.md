# Worlds and saving

- **Worlds:** a player may have up to four worlds (`MOST` in `src/game/realm.ts`), each with every island, and picks one beside Start (`src/ui/worlds.ts`).
  In the code such a world is a realm, because `world` is an island's id there.
  The first is kept under `snapyard-3`, as before there were others, with the clothes, bar and settings that all of them share.
  Each other one has its islands under `snapyard-w-<id>` and its copies under names that begin so, and `snapyard-card-<id>` has the name of a world and when it was last played in.
  A tab keeps to the world that it opened.
  Deleting a world takes everything under its names; of the first only the islands and their copies go, and its key stays.
  The world that is open cannot be deleted, so there is always one.
  A tab whose world was deleted elsewhere saves nothing more of it and says so.
  `tests/worlds-store.test.ts` has the rules, and `tests/store-tabs.test.ts` plays them in any order with several tabs.
- **Kept forts:** the three forts of a player are under `snapyard-forts` and belong to no world ([Kept forts](kept-forts.md)).
- **Saving:** the island is saved by its host.
  A guest's own island is never touched; only their clothes, bar and settings are saved.
  Each save takes the other islands from the browser as they are at that moment, since another tab may have changed them.
  If another tab has saved this island too, and nobody has played here since this one opened or last saved it (`Game.idle`), the newer island stays.
  Where both tabs have been played in, each save carries a `stamp`: a tab that finds one it neither read nor wrote leaves the island alone and says once that reloading brings the newer one (`writePlace` in `src/game/store.ts`).
  A save also writes only those clothes, outfits and settings that this tab has changed (`Mine` in `src/game/mine.ts`).
  An island that cannot be read whole is first copied to `snapyard-lost-<island>` in the browser's storage (a second copy to the same name with `/2` after it, and so on: none takes the place of another), and pieces that this version does not know are left out, so that one bad piece never costs the rest.
  A key whose text cannot be read at all is copied to its own name with `-unread` after it before anything new is saved, and a saved build that this version cannot read stays in the list, unseen.
  **Swap the islands**, in the menu's settings, is there only while a copy of the island can be put up (`src/game/copies.ts`).
  It changes places with the island (`Yard.swap`, `swapLost`), so the same button puts both back.
  Each world has its own copies.
  Copies with `-unread` are for whoever helps a player by hand.
  `tests/saves-kept.test.ts` loads what the first public version saved, and every later version must pass it.
- **Before a visit:** whoever is let in can take an island apart, and what they leave is saved.
  So when the first of them comes, the host saves the island and copies it as it stands (`src/game/before.ts`), to `snapyard-before-<island>`, or a name that begins with the world's own.
  No save during the visit reaches the copy.
  The visit lasts until the world has been closed to others for half an hour (a match that its party plays counts as open), so that somebody who comes back after a reload does not have the wreck copied.
  A party that goes on to another island has that one copied too.
  Beside a world that has a copy, the window with the worlds offers to put it back: only the islands that others came to, all or nothing, and the copy is then used up.
  Without room for the copy (a million characters have to stay free beside it) the visit goes on, the host is told once, and a copy from an earlier visit stays: the button names the visit that it is from, and the next one with room replaces it.
  Matches and battles keep nothing, so nothing is copied there.
  `tests/worlds-before.test.ts` has the rules, and the scene `worldsBefore` plays it.
