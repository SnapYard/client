# Kept forts

During building time in Siege Isles, press P, or tap **Forts** on a phone, for three places that keep a fort from one match to another.

- **Keep here** keeps everything on your plot, with your frog where it stands: Shift and 1, 2 or 3.
  Into a place that is taken it says **Replace**, and asks first.
- **Bring back** puts a kept fort on your plot at once, in place of what stands there: 1, 2 or 3.
  It asks first if something of yours stands there.
  You can build on from there, but Undo doesn't bring back what it replaced.

A fort is measured from the middle of its plot as if that faced north, so it fits any of the four and always faces the others.

## The rules it keeps

`src/core/kept-fort.ts` packs a fort and puts it up, by the rules for building by hand: `Match.fits` for the plot, the height and what is for sale, and the same money.
On top of that, no piece may run through another or through what is already there, and all of it has to hold on to the ground.
`src/core/build/joins.ts` counts the studs between the pieces itself and never believes what a fort says about them.
Everything is looked at before anything is taken down, so a refused fort changes nothing and stays kept.

## Where they are

The browser keeps them under `snapyard-forts`, apart from the islands, the worlds and the My builds shelf (`readForts` and `writeFort` in `src/game/store.ts`).
Nothing goes to a server.
A fort that this version can't read stays in its place until the player replaces it.

## With others

A guest asks the host with the same `stamp` act that puts down a saved build elsewhere.
In a match its build has a frog instead of a jack, and of the joins only the glued ones.
A host with an older version answers that you can't do that during a match.
Everybody sees the fort appear, and only its owner hears it, once.

`src/game/forts.ts` joins all this to the game and `src/ui/forts.ts` is the window.
`tests/siege-kept.test.ts` and `tests/siege-kept-window.test.ts` have the rules, and the scenes `siege-kept` and `phone-siege-kept` play it.
