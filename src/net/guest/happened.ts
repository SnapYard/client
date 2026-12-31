import { Quaternion, Vector3 } from 'three'
import type { Part, Pose, Told } from '../../core/build.ts'
import { isColor } from '../../core/catalog.ts'
import { numbers } from '../checked.ts'
import type { Happening } from '../messages.ts'
import { pullTold } from '../telling.ts'

/** The event a happening stands for, or null if it makes no sense here. */
export function told(h: Happening, part: (id: number) => Part | undefined): Told | null {
  if (!h || typeof h !== 'object') return null
  const by = h.by,
    pos = numbers(h.pos, 3) ? new Vector3().fromArray(h.pos) : null
  const list = <T>(a: T[] | undefined): T[] => (Array.isArray(a) ? a : [])
  if (h.type === 'stamp')
    return {
      type: 'stamp',
      by,
      parts: list(h.ids)
        .map(id => part(id))
        .filter(p => !!p),
    }
  if (h.type === 'release')
    return {
      type: 'release',
      by,
      parts: [],
      free: !!h.free,
      jacks: list(h.jacks)
        .slice(0, 300)
        .filter(j => j && numbers(j.pos, 3) && numbers(j.quat, 4) && isColor(j.color))
        .map(j => ({
          pos: new Vector3().fromArray(j.pos),
          quat: new Quaternion().fromArray(j.quat),
          color: j.color,
        })),
    }
  if (h.type === 'lift' || h.type === 'move')
    return {
      type: h.type,
      by,
      from: new Map(
        list(h.from)
          .filter(r => numbers(r, 8))
          .map((r): [number, Pose] => [
            r[0],
            { pos: new Vector3().fromArray(r, 1), quat: new Quaternion().fromArray(r, 4) },
          ]),
      ),
    }
  if (h.type === 'impact') return pos && { type: 'impact', by, pos, impulse: numbers([h.force], 1) ? h.force! : 0 }
  if (h.type === 'raze' || h.type === 'home') return pos && { type: h.type, by, pos }
  if (h.type === 'pull') return pullTold(h)
  const p = h.id === undefined ? undefined : part(h.id)
  return p && pos && (h.type === 'place' || h.type === 'remove' || h.type === 'break' || h.type === 'pop')
    ? { type: h.type, by, part: p, pos }
    : null
}
