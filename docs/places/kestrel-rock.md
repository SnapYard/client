# Kestrel Rock

A tall sea rock off Green Isle with a hangar in it, the Skyworks. `islands/destinations/kestrel-rock.json` describes it.

**Getting there.** It lies to the northeast of Green Isle, about 590 m from the middle of the island. By boat, buoys mark the straight way from Lighthouse Pier to Kestrel Quay, on the west side of the rock. The compass leads to Volcano Island first, which is nearer, and changes to Kestrel Quay once the boat is moving and you look that way. From the quay a path goes up to the terrace before the hall. From the steps on that path a railed walkway of planks (`blender/skyworks_gallery.py`) climbs the outside of the rock to a deck on stilts, from which one way goes on round to a lookout over the arch and the other up to a lookout under the lamp. By air, land on the runway, which runs south from the mouth of the hall.

**What there is to do.** Rigger Wren stands in the test bay, along the west wall of the hall, and asks for the great shutter at the far end to be raised. It has a lifting rail: hang balloons and lift stones from its tray on the rail, and pull the lever. The lift must be enough and not too much, with its middle over the weight. A test crate, where only the amount of lift counts, and a long plank, where the balance counts too, are there to practice on in any order. Neither has to be done. Raising the shutter earns the outfit Skyworks Rigger from Wren and opens the round bay behind it, where the Windhover stands on a turntable. **F** there puts you in the seat of this aircraft, and it is among **My builds** from then on. Her lift stays off under the roof: **W** takes her out to the runway, and **2** lifts her off there.

**How it is made.**

- `blender/skyworks.py` makes the models, with the files beside it whose names begin with `skyworks_`: `skyworks_plan.py` has the measurements of the hall, `skyworks_rock.py` those of the rock and `skyworks_light.py` its light. After a change to the models, [bake the light again](../adding-a-landmark.md#baked-light).
- The pieces of the Windhover are in `src/core/catalog/windhover.ts` and `windhover-works.ts`, and their models in the files of `blender/` whose names begin with `parts_windhover_`.
- `tests/skyworks.test.ts` walks up from the quay and takes the Windhover out, the files `tests/hoist-*.test.ts` play the three hoists, `tests/windhover.test.ts` flies the aircraft and `tests/skyworks-sound.test.ts` compares what Wren says with what is written. The scenes begin with `skyworks`, and `windhover` is the aircraft by itself.
- The floor of the hall and the runway are the land itself, on one level from the turntable to the runway's end. Keep it so: a joint between two solid blocks knocks an aircraft that slides out on its skids. The way out must stay clear, 20.5 m wide and 8 m high.
- The rail and the lever of each hoist are in the JSON file, and what they raise is a model or a block at a door. Move them together.
- `was` on the great shutter names a puzzle that stood here before. Leave it in: worlds that had solved that one have the shutter up.
