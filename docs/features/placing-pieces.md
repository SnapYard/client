# Where a piece goes

The held piece goes on the studs closest to the crosshair, or flush against what you point at (`src/core/snap.ts`).
A few places stand for another, because a build on its jack is as high as your eyes (`src/core/snap/meant.ts`): its jack, its wheels and, for a seat or an engine, its edge mean the top above them.
All of a bare jack means the middle of its top, so the first piece lies centered on it; one an odd number of studs wide goes half a stud toward the crosshair.
An axle pointed at the edge of a piece goes underneath it, and so does one pointed at the top of what a jack holds up: at that spot, turned as you hold it.
Where there is no room beneath, it stays on top.
A pontoon belongs under a boat, where nobody on a pier can point, so one pointed at the top or a side of what a jack holds up means the underside beneath that spot (`src/core/snap/beneath.ts`): the lowest tubes there, whatever stands on them, and all of the pontoon under the piece it hangs from, turned as you hold it.
Where there is no room it is shown there in red and says why.
One that is tipped on end or upside down is not sent beneath, a section of a ship's hull never is, and pointing at the underside itself is as it was.

Until you turn it yourself, an axle lies across the chassis, and a seat, a boat fitting, a thruster or a wing faces the way the build does, square to the piece it goes on, which may itself stand an eighth of a turn round (`src/core/facing.ts`).

Where nothing can be built the piece is still shown, in red, with the reason: on open water, a pier, a landmark, a tree, a building that stands whole or the side of a bush (`src/core/snap/refusal.ts`).
Such a ghost cannot be placed or nudged.
