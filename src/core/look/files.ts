/**
 * The files of models in public/assets/wardrobe, one for each kind of thing to wear: Git cannot merge a model, so two people who
 * add a hat and a sword change different files. Each is built from blender/wardrobe_<kind>.py, and `gliders` from gliders.py
 * and glider_canopy.py. A new script needs a line here. The start waits only for the files that somebody who is there has something
 * from, and the others come after it: the build reads what is in each, so a new hat needs nothing more (src/render/closet.ts).
 */
export const CLOTHES = [
  'back',
  'body',
  'crests',
  'faces',
  'forge',
  'gliders',
  'hair',
  'hats',
  'held',
  'helmets',
  'limbs',
  'masks',
  'outfits',
  'pilot',
  'tailor',
  'works',
]
