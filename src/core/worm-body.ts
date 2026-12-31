/** Half the width of a worm in meters. The figure is 1.75 m tall. */
export const GIRTH = 6.5
/** Height of its middle above the sand while it plows along on top: about a fifth of it stays buried. */
export const RIDE = GIRTH * 0.6
/** Where you stand on its back, above the sand it lies on. */
export const BACK = RIDE + GIRTH * 1.025
/** Meters a second. */
export const CRUISE = 13
export const SEGMENTS = 28
/** Distance between the middles of neighboring segments. */
export const PITCH = 5.4
/** The same thickness all the way along, but for the last few segments. */
export const girthAt = (i: number) => (i < SEGMENTS - 3 ? 1 : 1 - (i - SEGMENTS + 4) * 0.04)
