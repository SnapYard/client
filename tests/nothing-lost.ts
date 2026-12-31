// What the promise to players comes down to, for the tests of saved games: every piece of a save is in another one, as it was.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import type { SaveData } from '../src/core/build.ts'

/** Where each of the player's own pieces is in the world, by its number. Those of a puzzle are the game's own. */
export function stands(save: SaveData) {
  return new Map(
    save.parts
      .filter(p => !p.kept)
      .map(p => {
        const { t, r } = save.groups[p.groups[0]],
          at = new Vector3(...p.pos).applyQuaternion({ x: r[0], y: r[1], z: r[2], w: r[3] } as never)
        return [p.id, { ...p, groups: p.groups.length, at: at.add(new Vector3(...t)) }]
      }),
  )
}
/** The joins between pieces of the player's own. */
const joins = (save: SaveData, own: ReadonlyMap<number, unknown>) =>
  save.edges
    .filter(([a, , b]) => own.has(a) && own.has(b))
    .map(e => (e[0] < e[2] || (e[0] === e[2] && e[1] < e[3]) ? e : [e[2], e[3], e[0], e[1], e[4], e[5]]).join())
    .sort()
/** Nothing of the first is missing from the second, or is anywhere else, or looks or works any other way. */
export function nothingLost(before: SaveData, after: SaveData) {
  const old = stands(before),
    now = stands(after)
  for (const [id, { at, pos, quat, ...piece }] of old) {
    const p = now.get(id)
    assert.ok(p, `${piece.def} ${id} is there`)
    const { at: here, pos: _p, quat: turned, ...same } = p
    assert.deepEqual(same, piece)
    assert.ok(here.distanceTo(at) < 1e-3, `${piece.def} ${id} stands where it stood`)
    assert.ok(
      Math.abs(quat.reduce((n, v, i) => n + v * turned[i], 0)) > 0.99999,
      `${piece.def} ${id} is turned as it was`,
    )
    assert.ok(pos)
  }
  const joined = new Set(joins(after, now))
  assert.deepEqual(
    joins(before, old).filter(j => !joined.has(j)),
    [],
    'every join holds',
  )
  for (const what of ['solved', 'opened'] as const)
    for (const one of before[what] ?? [])
      assert.ok((after[what] as unknown[] | undefined)?.includes(one), `${what}: ${one}`)
  assert.deepEqual(after.repairs, before.repairs, 'what a crash took is remembered')
}
