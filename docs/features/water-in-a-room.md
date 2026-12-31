# Water in a room

Under a roof (`src/core/calm.ts`) the sea is still, and `src/render/world/ocean.ts` draws it dark, with the room in it (`gleams.ts`):

- The walls, from the baked light of the `air` file, where the mirrored view meets them.
  How much sky that light has in it says where the way in is seen in the water.
- Up to 24 lights for each room, long toward the eye and broken by the ripples.
  They are read off the models once, from whatever is made of `glow`, `lamp`, `flame`, `lava`, `coals` or `ember`, so a lamp that is moved in a model moves in the water.
- The nearest ship with an ironclad's hull: her dark side, and up to 22 of her own lights.

An arch takes the sun off the water from a few meters outside the entrance, and what daylight comes in is lost over the first fourteen meters (`shaded` and `unlit` in `roofs.ts`), for the water and the foam on it alike.

A world where nothing has a roof has the same shader as before, and so has the open sea in one that has.
`IRONCLAD=pool` takes the pictures, and with `COST=1` it measures them.
