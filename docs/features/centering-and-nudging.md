# Centering and nudging

Right click with a piece in hand moves it to the center of the face you point at, without turning it.
If the exact center falls between studs it takes the closest spot that connects.
Click places it.

Right click on a stair piece with another in hand places it at once as the next part of the staircase, turned to match.
If something already follows, it goes on the free end, so clicking the same piece again keeps building.
From a landing, a flight leaves by the edge nearest the pointer.

Arrows move the held ghost one stud (Option or Alt with up and down: one plate vertically), or with empty hands the placed piece under the crosshair.
A stud is one of the piece it holds on to, so on a deck that stands an eighth of a turn around the arrows go along that deck.
It stays chosen until you look away.
After a click the ghost follows the crosshair again, and the next arrow goes on from the piece just placed.
T steps the held piece through flat, standing on end and on its long edge, studs toward you; Shift and an arrow tips it any way.
`build.move()` refuses a nudge that would overlap, float, or drop whatever is attached.
The arrows and the right click are in `src/game/nudge.ts`, and `src/core/snap/stairs.ts` finds where a staircase goes on.

On foot with a piece or a saved build in hand, your own figure turns to faint glass while it stands in front of the ghost or of the spot under the crosshair, and comes back half a second after the way is clear.
The camera does not move for it, so the aim stays the same, and only you see it: the others see you whole.
`src/game/sight.ts` decides when, `src/render/cover.ts` works out what stands before what on the screen, and `src/render/veil.ts` draws it.

The row of keys along the bottom (`src/game/hints.ts`) is about the piece in hand or under the crosshair wherever the builder stands.
On a pier and in the water it keeps those keys, and `Voyage.prompts` only says what F and P do there.
On a berth F is **Launch boat** for whatever stands on the jack, with a seat or without (`inSlip` in `src/core/boatyard.ts`); anywhere else it is **Drop it off the jack**.
A launch is refused unless the build's pontoons and sections of hull float all that it weighs, by the figures on the shelf: `Not enough floats: they carry 900 of 1158 kg` (`overladen`, which the host decides for whoever asks).
The water holds up every other piece too, but each at its middle alone, which steadies nothing, so a bare deck with a motor is thrown over.
What has a balloon, a core or a hover pad is let go as it is.
With a piece in hand the row leaves out what Space does in the air and in the water, and the arrows and Option or Alt with up and down are one prompt, so that the row stays a single line at 1280 pixels wide.
