# Riding to the Sunstone Temple

Past the edge of Amber Reach the open sand runs on, to about a kilometer from the middle of the island.
You can walk, drive, fly and ride a worm over it, but not build on it, and it has no studs.
The temple stands 300 m to the south.
Ride a worm out over it.
The compass gives the way and the distance, and the map (**M**) shows the worm trail.
Beside the rock shelf the hint for **Space** says **Jump to the landing**: hold **A** or **D**, whichever is toward the shelf, as you press it.
The worm comes back up beside the shelf and waits there for the ride home.
Lying still it is only in the way, but one that moves throws whoever it touches.
A run and a jump from the edge of the shelf lands on its back.
[Dry worlds](../adding-a-destination.md#dry-worlds) says how such a place is made.

`src/render/world/sand.ts` draws the sand.
All of it is always there coarsely in one mesh.
Within 380 m of the camera finer chunks take the place of coarse ones, five a frame at most, and within 170 m they are exactly the triangles of `src/core/terrain/sand.ts` that wheels and feet stand on.
Each chunk has an edge that hangs down, which hides the cracks between different sizes.
Shading comes from the full detail everywhere, so it does not change as chunks do.
`src/game/trek.ts` works the compass out there.
Nothing that belongs to a sea is made on a dry world.
