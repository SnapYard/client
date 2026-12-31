import { Box3, Vector3, type Frustum } from 'three'
import { hall } from '../../core/engineering/sites.ts'

const floor = new Box3(
  new Vector3(hall.x - 5.8, hall.y + 0.33, hall.z - 6.89),
  new Vector3(hall.x + 5.8, hall.y + 5.92, hall.z + 9.3),
)
const opening = new Box3(
  new Vector3(hall.x - 8.65, hall.y - 0.48, hall.z + 9.62),
  new Vector3(hall.x + 8.65, hall.y + 6.76, hall.z + 10.55),
)

/** The solid sides and rear fill the lens. As soon as any part of the portico
 * enters either corner, draw the entire island again. Sky and smoke stay live. */
export function insideHall(eye: Vector3, view: Frustum) {
  return floor.containsPoint(eye) && !view.intersectsBox(opening)
}
