/** Everything printed on the figure. What each thing looks like is in prints/, one file for each kind. */
import type { SlotId } from '../core/look.ts'
import { EMBLEM } from './prints/emblems.ts'
import { BROWS, GAZE, MARKS, MOUTH } from './prints/faces.ts'
import { SHIRTS } from './prints/shirts.ts'

export { drawCape } from './prints/capes.ts'
export { drawEmblem } from './prints/emblems.ts'
export { canBlink, drawFace } from './prints/faces.ts'
export { drawShirt, shirtOf } from './prints/shirts.ts'
export { css, sheet } from './prints/tools.ts'

/** Every printed choice there is, to check the wardrobe's list against. */
export const PRINTED: Partial<Record<SlotId, string[]>> = {
  gaze: Object.keys(GAZE),
  brows: Object.keys(BROWS),
  mouth: Object.keys(MOUTH),
  marks: Object.keys(MARKS),
  emblem: Object.keys(EMBLEM),
  shirt: Object.keys(SHIRTS),
}
