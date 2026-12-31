# Baked light

The Sunstone Temple, the Cinder Forge, the Skyworks on Kestrel Rock and Rivet Works use Blender’s Cycles to bake the sky, the sun’s bounces, the fires and the glowing stones or lamps into their surfaces.
Direct sun is not in it.
The game draws that live, as everywhere, so that moving things cast shadows.
How to give another landmark such light is in [Add a landmark](../adding-a-landmark.md#baked-light).

There are three kinds, all in `.light` files that `blender/lightfile.py` describes and `src/render/baked/light-file.ts` reads:

- **On big faces**: a picture that the near and far models share.
  The material `stone` in `src/render/baked.ts` multiplies it by the color of the stone, in place of the light of the sky.
  It also says where the sun can reach at all, so that none comes through a crack between two stones.
- **At the points of ornament**: a small picture with a dot for each point that a carving, a molding or an inlay has.
  The model's points say which dot is theirs, and the material `stone` reads it once for each point and not for each dot on the screen.
  A bake can therefore be done again without touching the model.
  Faces of `rock` are lit the same way and have the surface of stone as well (`src/render/rock.ts`).
- **In the air**: a grid of cells about a meter wide.
  Each holds the light from six sides and how much sky it sees.
  Everything else takes its light from there while it is inside the block: the figure, doors, braziers, pieces that players build, and the ground.
  `src/render/baked/shader.ts` has the few lines that do it.
  It fades out over the last two meters at the sides and the top.

Each also keeps how much of the light is the fires', and that part rises and falls by a few parts in a hundred, slowly, and not everywhere at once: `breath` in the shader.

Reflections of the sky are dimmed by how much sky can be seen, and take the color of the air indoors.

Ornament that repeats is in the model's file only once.
`spread` in `src/render/copies.ts` puts the copies back when the file is loaded, and gives each its own run of light points, so nothing is lost and drawing is the same.

`BakedAir` in `src/render/baked.ts` uses the air of the nearest landmark only, and switches it off beyond 190 meters.
On islands with no such landmark, none of this is in the shaders at all.

The eye gets used to the dark: `see` in `src/render/stage.ts` raises the exposure over about a second, by how much sky the camera's place in the air can see, and makes the live shading of creases weaker, for the baked light has it already.
In the open nothing changes.

`src/render/world/shafts.ts` draws sunlight in the dusty air under openings in a roof.

Rivet Works uses the same lighting files for a building on the main island.
`blender/dump-yard.ts` reads the ground under the hall and the sun from its sky.
The hall geometry lives in `blender/foundry.py` and the light positions in `blender/foundry_light.py`.
The pack’s optional `dust` controls the strength of visible shafts through the roof.
Rebuild the other structures and moving parts with `node blender/build.mjs works`.
When the hall, its materials or its location change, run `node blender/build.mjs light:foundry` and commit the model with its four matching light files.
