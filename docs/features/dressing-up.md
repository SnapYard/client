# Dressing up

Press O while building or choose **Wardrobe** in the menu.
The figure stands upright even if you paused mid-stride.
Drag the figure to turn it or tap an arrow for a quarter turn.
On a phone held upright, the figure appears above the clothes.
The gold check marks what you’re wearing.
Choose **Save this outfit** to keep a look, or **Undo** to step back through changes.
To add an item, list it in `src/core/look/`, and model it in `blender/` or draw it in `src/render/prints/`; a test checks that the two match.
[Add something to wear](../adding-an-outfit.md) goes through it step by step.
[The figure](../the-figure.md) describes the body that wears it.

## When clothes are fetched

The start of a game waits only for the clothes that are worn right then: the player's own, and those of the heroes in a battle or the staff of Rivet Works.
For somebody new to Green Isle that is 4 of the 16 files in `public/assets/wardrobe/`, 1.6 of 4.3 MB.
Blitz Bay waits for all of them, because the kits of its officials are not listed where this can be asked.
Gear that every figure carries, such as a worm rider's winches, always counts as worn, and so does the glider that a look has.

Nobody lists which file an item is in.
When the game is built, or `npm run dev` starts, `wardrobe.ts` reads the names of the models out of the files themselves, and `src/render/closet.ts` asks the code that dresses a figure which models a look needs.

- The other files come once the game has started, one at a time: first what those who live at the island's destinations wear, then what most ready-made outfits have something from.
- What somebody needs sooner is fetched at once.
- A friend whose clothes are still to come is not drawn until all of them are here, and one who changes goes on in the old clothes until then.
  Somebody who lives at a destination is not there either until their clothes and the outfit they give are.
  Dressing them takes a moment, so it waits until somebody is within 200 meters or the menu shows.
- Everybody's clothes are made over several pictures before anybody has them on, so the game does not stop when a friend joins.
  The shaders of other figures are compiled at the start, on somebody who is never shown.
- The wardrobe shows everything, so it opens when everything is here, and a message says that it is loading.
- A file that does not come is asked for four times, and again every 20 seconds until it does.

Code that dresses a figure in a new look has to ask `assets.clothes.has(look)` first, or wait for `assets.clothes.ready([look])`.
`tests/closet.test.ts` checks all of this.
