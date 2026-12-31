// How strong the light of the world is. The game draws with these numbers, and blender/dump-place.ts gives the same ones
// to the bake, so that baked light and live light agree.
/** Direct sunlight, and the tint it has over the color that an island's file gives it. */
export const SUN = 5.25,
  SUN_TINT = 0xfff0df
/** How much of the painted sky falls on things. */
export const SKY = 0.76
