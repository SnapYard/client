# Hooks for puzzles

- Bricks and bodywork are glued on where no studs meet.
  Working pieces (`needsStuds` in `src/core/catalog.ts`) hold by studs alone, and nothing sticks to wheels, propellers or balloons.
- Undo restores the exact connections a piece had.
  Taking a piece back also returns everything that fell when it went (`src/core/build/restore.ts`).
- From beside a car, its jack, wheels and edges stand for the top above them (`meant` in `src/core/snap.ts`).
- `build.rules.clips = false` allows only real stud connections; `rules.breakage` turns crash damage on or off.
- `build.listeners` reports place, stamp (a saved build), remove, break, release, lift, move and impact.
- `build.save()` / `load()` capture a whole level; `starter.ts` shows how to set one up in code.
