import type { Vector3 } from 'three'
import { workshopDoor } from '../../core/engineering/crew.ts'
import { consolePoint, consoleReach } from '../../core/engineering/freight.ts'
import { draftingTable, greet } from '../../core/engineering/layout.ts'
import { benches } from '../../core/engineering/sites.ts'
import type { Near } from '../../ui/engineering.ts'

/** What somebody who stands here can use: the crane console, the drafting table, the door or a bench. */
export const prompt = (where: Vector3, available: boolean): Near => {
  if (available && where.distanceToSquared(consolePoint) < consoleReach ** 2) return 'cranes'
  if (where.distanceToSquared(draftingTable) < 4.5 ** 2) return 'table'
  if (where.distanceToSquared(workshopDoor) < 5.7 ** 2) return 'home'
  return benches.find(j => where.distanceToSquared(greet(j)) < 7 ** 2) ?? null
}
