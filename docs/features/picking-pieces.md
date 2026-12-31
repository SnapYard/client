# Picking pieces

Press **Tab** or tap **Pieces** while building.
Choose a category or type a name, color or size.
Try `red 2x4`, then choose a different swatch to change the color and keep the size.
The gold border marks the current result.
Use the arrow keys to move through the results, with a name typed or without: left and right by one, up and down by a row.
Then press **Enter**, or just tap a piece.
Choose **My builds** for complete models in their saved colors.

A name is looked for among all the pieces, whichever category is open: **All** is lit while it is typed, and the category is back when the box is empty.
A color alone keeps the category, and choosing a category of pieces empties the box.
**My builds** has a search of its own, for saved builds by name.

The window opens with the piece in hand as the chosen one, however it came to hand: from the window, from a slot or copied with **C**.
It is the first of the pieces, and a shelf that does not have it gives way to **All**.
A swatch recolors the piece in hand, so the chosen piece and the piece a color goes to are the same one until you choose another, and **Enter** gives it back in that color.
The mouse shows whatever piece it is over, and **Take it** gives that one.
When the mouse reaches the colors, having crossed pieces on its way, the chosen piece is chosen again.

A piece that comes to hand, from the window or with **C**, goes to the slot that already has it in that color, which becomes the slot in hand.
Otherwise it goes into the first slot that has nothing in it, and only when every slot is full does it take the place of the piece in hand, or of slot 1 with empty hands.
A new bar is full, and a slot is only ever empty when a saved build that was in it has been deleted in another tab, so in practice a new piece replaces the one in hand (`Toolbox.hold` in `src/game/toolbox.ts`).

The search (`src/core/search.ts`) takes each typed word at its word.
It matches a whole word of a piece or the beginning of one, never the middle: `core` finds the antigravity cores and nothing that is merely ceremonial.
Plurals and endings count as the same word (`wheels`, `steering`), an apostrophe or a hyphen may be left out (`ships boat`, `offroad`), the end of a compound name is that word too (a Headlight is a `light`), and British words find the same pieces: `tyre` as well as `tire`, `bonnet` as well as `hood`, `windscreen` as well as `windshield`.
A slip of the fingers is forgiven only in a word that no piece knows.
A size finds its footprint either way around.

Best first: a word that says what the piece is (the last word of its name) counts for most, then another word of its name, then its search words (`tags` in the catalog), then the name of its shelf.
A piece that works on a machine gets a little more, and a piece made for one ship, aircraft or puzzle (`SETS` in `src/core/catalog.ts`) a good deal less, so `rudder` leads with the Steering Rudder for any boat and `wing` with the plain swept wings.
Ties keep the order of the shelf.
With nothing typed, a shelf has the pieces for building anything first and those of a set after them, each in the order of the catalog, and so has **All**.
Every piece is the first answer to its own full name.
`tests/search-order.test.ts` pins all of that, with the first answer to more than a hundred things a builder types.

A color is found by its name or by the other names in its `tags` (`gray`, `dark blue`, `silver`); a one-word search word that pieces also know, such as `glass`, stays with the pieces.
A color typed in one search stays chosen for the next.

Under the chosen piece the window gives its size, what it does and its mass.
What it does is one figure from `src/core/rating.ts`, in kilograms wherever it is a force, so that it can be weighed against the mass of a build: a balloon, core or lift stone `lifts` so many kg (it holds a build of that mass still in the air), a hover pad `carries` so many at its full height, a pontoon or a section of hull `floats` so many, and a thruster, propeller or boat motor `pushes` so many (a build of that mass on its tail hangs still; lying flat it gains 9.81 m/s each second).
Each counts the piece's own mass among what it holds.
Engines give their power in kW and the motor turntable its turns per minute.
The figures come from the piece's entry and the constants the physics uses (`GRAVITY`, `WATER_DENSITY`, `BUOYANCY`, `AHEAD`, `TURN`), and `tests/rating.test.ts` checks each against the simulation.
