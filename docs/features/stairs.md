# Stairs

The Stairs pieces rise two plates a stud, which the figure can walk up.
Each flight ends in a studded ledge level with its top step; the next flight or a landing clips onto that.
Spiral stairs stack on their own hub, each turned 45 degrees from the last.
They are defined together in `src/core/catalog/stairs.ts`; after changing one, build its model again: `node blender/build.mjs parts:stairs-4x2`.

On the tiled ground of the island and its destinations the character can climb banks of up to five plates per step, provided there is room overhead.
Small rocks and intact bushes have steps that match their visible bricks. The same limit applies to each step.
On fixed builds the limit is one brick.
On walls that came with the land, puzzle pieces, jacks and anything that moves, two plates are still the most.
The body follows the edge of each riser, finishing the current step when the controls are released.
The faster you go at a steep flight, the more of that speed the climb takes.
On built stairs the figure looks ahead from the supporting boot and lifts the other over the next edge, even when the rise is only one plate.
A shallow flight takes less toe lift than a steep one.
On uneven land, including rocks and bushes, each boot steps to a place ahead and stays planted there, with the knees a little bent.
The hips ride between the two boots, as high as both legs reach.
`src/core/character/body.ts` moves the body, and `src/render/figure/steps.ts` places the boots; [How it walks](../the-figure.md#on-stairs) says how the two go together.
`tests/high-steps.test.ts` checks the height limits and `tests/skyworks.test.ts` checks the banks on Kestrel Rock.
`tests/bushes.test.ts` checks the rocks and bushes on Green Isle at a walk and a run.
`tests/figure-stairs.test.ts` checks the boots, knees and hips on the way up.
`tests/figure-hills.test.ts` checks that no planted boot slides, floats or sinks on uneven land.
