# What a destination loads, and when

An island does not wait for the places that one sails or rides to from it.
A destination's landmarks come in a pack, and beside each pack `blender/far.py` writes a second file, `<pack>-far.glb`, with only what its landmarks look like from far away: every model called `<name>@1`, copied byte for byte.
The island starts with that file.
Where things are solid comes from the pack's JSON file, which is part of the game itself, so a destination can be landed on and walked through from the first moment.

The pack itself and its baked light come after the start, and never for the main menu alone: somebody there may yet choose another island, so nothing of a destination is fetched until they go in.
`src/game/arrivals.ts` then fetches them in the background, one pack at a time and the nearest first: the nearest wherever it is, the others once somebody is within 900 meters.
It leaves the first 5 seconds in the world alone, when the game has most to do and nobody can be anywhere yet.
Two kinds of player do not wait for that.
One is on the way: within 900 meters, and 40 meters nearer than where they went in.
The other is there: within 300 meters, which is about as far as a destination is drawn in detail, or right in front of something of it.
For them the pack is fetched at once, and for whoever is there even while the main menu shows: they left the game at the place, and are in it the moment they press Start.
Going back to the main menu stops nothing that is on its way, and asks for nothing new.
When a pack is here, `WorldRenderer.landed` makes its landmarks, doors and things to find anew with the detailed models and the light, and the stage adopts the new materials before the next picture.
Nothing stops and there is no loading screen.
Somebody who gets there before the pack does sees the place as from afar, with a small note that it is loading, until it comes.
A pack that does not come is asked for again after 20 seconds.
If only its light fails, the models are shown without it, and the light alone is asked for until it comes: after 20 seconds, then after 40, 80 and so on, up to 5 minutes.
When anything else comes meanwhile, the pause starts at 20 seconds again.
Then the landmarks that it is for are made anew with it.
Light that fails at the start of the game is asked for again in the same way, at the main menu too, since it is the island's own; light that a destination is owed waits there like its models, unless somebody is at the place.

A pack that an island uses for its own landmarks, such as the works hall on Rivet Works, is all there at the start.
`laterOf` in `src/core/island/models.ts` says which packs come later.
For Green Isle these are the Cinder Forge and the Skyworks: some 15 MB of models and 8 MB of light that are out of the start, with 1.2 MB in their place.
The recorded sounds of a destination's rooms were already fetched only as somebody comes near.
