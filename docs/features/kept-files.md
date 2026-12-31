# What the browser keeps

A file of `public/assets/` keeps its name from one build to the next, so a browser that has it cannot tell whether it has changed and has to ask every time: hundreds of questions on every visit.
So a build does not publish those files under their own names.
`keeping.ts`, a part of the Vite build, gives each a mark of its contents in its name and puts it in `kept/`: `parts/brick-2x4.glb` goes out as `kept/parts/brick-2x4.3f9a1c2b0d.glb`.
A changed file is then a new file, and one that has not changed need never be asked about again.
Publishing labels `kept/` to be kept for a month at a time (`labels` in `relay/aws/guard.ts`).

The game learns the names from the build (`__KEPT__`).
`asset()` in `src/asset.ts` gives a file's address, and `fetchKept` in `src/kept-store.ts` its bytes, which is what every loader asks for:

```ts
fetchKept('sounds/place.wav', bytes => ctx.decodeAudioData(bytes))
```

If the list is spoiled or lacks a file, `asset()` gives the plain address and says so once in the console.
A piece whose model does not come is left undrawn, and the rest of the game starts (`src/render/came.ts`).

While you work on the game there are no marks and `asset()` gives the plain address, so nothing changes with `npm run dev`.
Two kinds of file are named outright by a page or a style sheet and keep their plain names: `title.webp` and everything in `ui/` (`plain` in `src/kept.ts`).
`tests/kept.test.ts` fails if anything in `src/` builds an address in `public/assets/` by hand, because in the published game that file is not there.

The game keeps those files itself, in a store of its own: the browser's Cache Storage, used from the page, without a service worker (`src/kept-store.ts`).
`fetchKept(path, read, some)` is the one way in for bytes, and every loader goes through it: pieces, packs, the figure, the wardrobe, the sky, the two textures, the files of baked light and every recording that is decoded.
Only the songs do not, because an `<audio>` element plays them from their address while they are still coming.

- A file that is in the store is used without asking the network.
  One that is not is fetched with `cache: 'no-store'`, so that the browser's own cache keeps no second copy, and is put in once `read` could make something of it.
- When the store is opened, once at the start, it reads the names of what it has.
  Everything that this build does not name is deleted, and so is a store of an older name (the name is `snapyard-kept-1`: count up if what is in it ever changes its form).
  If the list of files is spoiled in any way, nothing is deleted.
  So it holds only current files that this player has asked for, and does not grow from one version to the next.
  When this was measured, a first visit to Green Isle left 293 files in it, 33 MB, of which 17.6 MB traveled.
- `main.ts` waits for `keptReady()` before it builds the terrain.
  After that a file that the store lacks is asked of the network in the same moment, and not when the terrain is done.
- Whatever the store does, the file comes.
  Where a page has no store, where it will not open (some private windows, a frame that is refused it) or does not answer (2 seconds to open, 8 for a file), the game goes without it: files are fetched the ordinary way and the browser's own cache keeps them for their month.
  With less than 200 MB of room nothing is put in, nor where a browser cannot say how much room it has: what the store already has is still used, and the rest is fetched the ordinary way.
  After a file that would not go in nothing more is put in, and the page notes the time in its `localStorage` (`snapyard-kept-full`): for a week of visits the store is only read, so that a browser that refuses files while it claims to have room does not fetch them at every visit with nobody keeping them.
  After that week the note is removed and the store is tried again.
  An entry that was cut short (its length is kept beside it) or that cannot be read is deleted and fetched once; baked light, which is decoded several files together, forgets all of them (`forgetKept`).
- A build publishes models (`.glb`) squeezed, as gzip makes them, where that makes a file at least a tenth smaller (`keeping.ts`; the types are `SQUEEZED` in `src/kept.ts`).
  They travel squeezed, at about half their size, and `fetchKept` unsqueezes them when they have come: with the browser's `DecompressionStream`, or with fflate where a browser has none.
  The store keeps them unsqueezed, so that only a first visit pays for it (kept squeezed, a second visit took 7% longer to its menu).
  A file that will not unsqueeze counts as one that cannot be read.
  A mark is still of the file as it lies in `public/assets`, so a name does not depend on the tool that squeezes; the names of a squeezed type differ from what they would be otherwise, so that a page from before, which cannot unsqueeze, never meets a squeezed file under a name that it knows.
- Only a type that every reader gets through `fetchKept` may be squeezed.
  A song, which an `<audio>` element plays from its address, would arrive squeezed.
- While somebody works on the game no file has a mark, and nothing is stored.

`tests/kept-store.test.ts` and `tests/kept-store-room.test.ts` have a store, a line and a memory of their own for all of this (`tests/kept-store-page.ts`), and the scenes `keptStore`, `keptStoreGone` and `keptStoreFails` play it in a real browser.
