import { type Quaternion, Vector3 } from 'three'
import type { Act, Done } from './act.ts'
import type { Part } from './build.ts'
import { joined, stands, tangled } from './build/joins.ts'
import { erect } from './build/restore.ts'
import { spotOf } from './build/shapes.ts'
import { fine, gathered } from './build/stamps.ts'
import { def } from './catalog.ts'
import { isBuild, Plan, tidyKit, type KitBuild } from './kit.ts'
import type { Match, Place } from './match.ts'
import { price } from './price.ts'
import { FROG } from './siege.ts'
import type { Sim } from './sim.ts'

// Forts that a player keeps from one siege to another. One is a saved build like any other, but for two things: it is measured from
// the middle of the plot, as if that faced north, and it has its golden frog in it instead of a jack.

/** How many forts a player can keep. */
export const PLACES = 3
export interface KeptFort extends KitBuild {
  /** When it was kept. */
  at: number
}

const isFrog = (p: { def: string }) => p.def === FROG
/** Whether something read back from storage, or sent by a guest, is a fort. Whether it may be put up is for `bringFort` to say. */
export const isFort = (k: unknown): k is KitBuild =>
  isBuild(k, d => !d.game || d.id === FROG) && k.parts.filter(isFrog).length === 1
export const isKeptFort = (k: unknown): k is KeptFort => isFort(k) && Number.isFinite((k as KeptFort).at)
/** What a player reads about a fort: how many pieces it has beside the frog, and what they cost. */
export const fortFacts = (k: KitBuild) => ({
  pieces: k.parts.length - 1,
  coins: k.parts.reduce((n, p) => n + price(def(p.def)), 0),
})

/** Quarter turns from north to the way a plot faces. */
const turnsOf = (p: Place) => Math.round(p.facing / (Math.PI / 2)) & 3
/** All that somebody has standing on their plot, the frog with it. */
const standingOn = (m: Match, p: Place) => m.pieces(p).filter(x => x.links[0].group.fixed)
/** Whether there is anything on a plot but the frog. */
export const isBuiltOn = (m: Match, p: Place) => m.pieces(p).some(x => !x.def.game)

/** Somebody's fort as it stands, to be kept, or why it cannot be. */
export function packFort(m: Match, p: Place): { fort: KitBuild } | { why: string } {
  const all = standingOn(m, p)
  if (!all.some(x => !x.def.game)) return { why: 'Build something first' }
  if (all.filter(x => x.def.id === FROG).length !== 1) return { why: 'Put your frog back first' }
  const kit = gathered(all, p.at),
    { parts } = new Plan(kit, 4 - turnsOf(p)),
    row = (v: Vector3 | Quaternion) => v.toArray().map(fine)
  return {
    fort: {
      parts: kit.parts.map((k, i) => ({
        ...k,
        pos: row(parts[i].pos) as typeof k.pos,
        quat: row(parts[i].quat) as typeof k.quat,
      })),
      edges: kit.edges,
    },
  }
}

/**
 * What to ask for to have a kept fort on a plot. Of what holds it together only the glue is sent, as the rest is seen from where
 * the pieces are.
 */
export const askFor = (fort: KitBuild, p: Place): Extract<Act, { do: 'stamp' }> => ({
  do: 'stamp',
  kit: { parts: fort.parts, edges: fort.edges.filter(e => e[5] === 'clip') },
  turns: turnsOf(p),
  at: p.at.toArray(),
})

/**
 * Puts a fort on somebody's plot in place of all they have there, if they could have built it by hand. It is safe to give anything.
 * Nothing changes unless all of it may stand. What they did before cannot be taken back afterwards, as when they move their frog.
 */
export function bringFort(sim: Sim, who: number, a: Pick<Extract<Act, { do: 'stamp' }>, 'kit' | 'turns' | 'at'>): Done {
  const { build } = sim,
    m = sim.match!,
    p = m.of(who)
  if (!p || !isFort(a.kit) || !Number.isInteger(a.turns)) return { why: 'That fort can’t be used here' }
  const { coins } = fortFacts(a.kit)
  if (!a.kit.parts.every(x => m.rules.sells(def(x.def))))
    return { why: 'That fort has a piece that isn’t for sale here' }
  if (coins > m.spec.money) return { why: `That fort costs ${coins} and you have ${m.spec.money}` }
  const plan = new Plan(tidyKit(a.kit), a.turns & 3),
    middle = new Vector3(...a.at),
    spots = plan.parts.map(x => spotOf(def(x.def), { pos: x.pos.clone().add(middle), quat: x.quat }))
  for (const s of spots) {
    const why = m.fits(p, s.d.id, s.pos, s.quat.toArray() as [number, number, number, number])
    if (why) return { why }
  }
  const was = [...build.parts.values()].filter(x => x.by === who),
    going = new Set<Part>(was),
    ours = (c: { handle: number }) => going.has(build.byCollider.get(c.handle)?.part as Part),
    makesWay = (c: Parameters<typeof sim.isPerson>[0]) => ours(c) || sim.isPerson(c)
  if (tangled(build, spots)) return { why: 'Pieces of that fort run through each other' }
  if (spots.some(s => build.overlaps(s.d, s, makesWay))) return { why: 'Something is in the way' }
  const holds = joined(build, spots, plan.kit.edges, n => plan.parts[n].ground > 0, makesWay)
  if (!stands(holds)) return { why: 'Part of that fort has nothing to hold on to' }

  build.sweep(was)
  build.forget(new Set(was.map(x => x.id)))
  const made = erect(build, {
    parts: spots.map((s, n) => ({
      record: { id: 0, def: s.d.id, color: plan.parts[n].color, pos: s.pos, quat: s.quat },
      ground: holds.ground[n],
    })),
    edges: holds.edges,
  })
  build.emit({ type: 'stamp', parts: made })
  m.moved(
    who,
    made.find(x => x.def.id === FROG)!,
  )
  return { why: '', parts: made }
}
