# Models

Every model is made by a script in `blender/` and written by `export` in `blender/kit.py`.
That exports a plain GLB and hands it to `blender/pack.py`, which rewrites it in place: vertices in the order they are used, positions with a shared exponent, normals as two 8-bit angles, colors in 8 bits, and all of it compressed with meshopt.
The file says that it needs `EXT_meshopt_compression`, so tools that do not know it cannot open it.
`src/render/assets.ts` gives the loader the decoder that ships with Three.js.

When packing came in, the 186 models of that day went from 31.7 MB to 18.4 MB, and looked the same.

Pieces from different files are drawn together as one batched mesh, which needs every one of them to store its normals the same way.
That is why a model made outside the scripts, or left over from before packing, stops the game at start, and why `tests/models.test.ts` checks every `.glb` in `public/assets/`.
