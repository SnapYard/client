# Taking buildings apart, and flying to build

The islands' own buildings come apart too.
A building is drawn and felt as one solid model until somebody removes a block from it (the `chip` act).
Then `src/core/build/opening.ts` puts real pieces in its place, from the plan in `src/core/blueprints.ts`, and takes that block off.
From then on they are ordinary pieces: they can be moved, colored, undone and saved, and what nothing holds up falls.
The save and every message to friends say which buildings are in pieces (`opened`), and resetting the island makes them whole again.
Shift X takes away the whole building at once, with any rubble from it (the `raze` act): each piece remembers which building it came `of`.
Z puts it back, unless something is in the way.

The green bushes are piles of bricks, too.
Wheels can climb a low edge and the bumper can catch on a tall step.
In build mode, point at a brick and press C to copy it, X to take it off, or Shift X to remove the bush.
You can also snap another piece straight onto a bush.
If breakage is on, a hard crash can knock bricks loose.

`src/core/terrain/bushes.ts` fits each pile to the studs on the hillside.
It uses the same brick plan for snapping and for the stepped collision shape that loads with nearby ground.
Untouched bushes stay in the scenery batch.
Only the first edit or a hard impact in free play turns that pile into separate parts.
Its tile identifies it in `opened`, so driving away and coming back, loading an island or joining a friend preserves the changes.

In building mode, over the starting platform, Space twice takes off.
Then hold Space to rise, or tap it to drop.
W flies where you look; small tilts stay level.
