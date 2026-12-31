# Garages

Green Isle has two bays with automatic shutters.
Amber Reach has an open workshop.
Walk straight to the garage from the starting spot and stop in the entrance with empty hands.
F builds a roadster and H builds a dune buggy.
F again puts you in the seat.
On the lift C changes the body color, F gets you out to build, and G lowers the car ready to drive.
P on foot saves the raised vehicle as one of your builds.

Press **P** at an empty entrance to open **My builds**, even if you haven’t saved anything yet.
Choose a vehicle to preview it on the lift, facing out.
The garage checks for space on the jack and clearance once the wheels touch the ground.
If there isn’t room to drive out, **Build outside** looks for a clear patch nearby.
Click or tap to place the preview.
As on open ground, moving away or turning your view releases the preview from its position, and the arrows nudge it along.

Drive in nose or tail first and brake with Space.
G centers the vehicle facing out and puts it on a jack.
The jack restores parts lost to crashes, even after clearing wreckage or saving and reloading.
It remembers what you built, so a piece you took off yourself stays off.
There must be room for the entire repaired build.
The garage waits for a stopped driver and never replaces a parked car.

The Racing shelf holds the body panels, garage pieces and track furniture.
Stand a Repair Bench on level ground facing an open space, with room for the jack eight studs in front.
Its service area turns with it.
Shutters work separately and only move while fixed down.
Their lamps go from red to amber to green as the panels retract.
A blocked doorway stays open.
`src/core/pit.ts` lays out the starter pieces, `src/core/garage.ts` runs the sensors and lift, and `src/core/garage-cars.ts` packs the starter designs as ordinary undoable builds.
In shared play the island owner checks each request.
