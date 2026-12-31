import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { FOES, wave, type FoeId } from '../horde.ts'
import { LEVELS } from '../levels.ts'
import { facing, groundAt } from './space.ts'

// The horde: who comes in each wave, when, and when a wave is over.

/** Foes on the field at once, which is as many as an ordinary computer draws and moves with ease. */
const MOST = 80

/** At a castle, where defenses grow, each wave is hardier than the last. */
const toughness = (b: Battle) =>
  b.sites.length && b.phase === 'wave' ? 1 + [0.04, 0.14, 0.24][LEVELS.indexOf(b.level)] * (b.stage - 1) : 1

/** Gets the next wave ready to come. */
export function callWave(b: Battle) {
  b.round++
  const n = b.stage,
    last = b.spec.waves,
    // The first giant halfway through a long battle, one in every wave after it, and more in the last.
    giants = b.round === last ? Math.max(1, Math.round(n / 8)) : last > 5 && b.round >= Math.ceil(last / 2) ? 1 : 0
  const k = (b.sites.length ? [0.9, 1.5, 1.9] : [0.6, 0.9, 1.05])[LEVELS.indexOf(b.level)]
  b.coming = wave(n, k, giants, b.steady)
  b.spawnIn = 0
  b.fresh = true
  b.struck = b.fell = b.time
  b.least = Infinity
  b.ladders.forEach((l, i) => {
    l.on = n > 1 && i <= n / 2
  })
}

/** Brings in one foe. */
export function spawn(b: Battle, id: FoeId, at?: Vector3) {
  const foe = FOES[id],
    g = b.spec.gates[Math.floor(Math.random() * b.spec.gates.length)],
    p = at?.clone() ?? new Vector3(g[0] + (Math.random() - 0.5) * 7, 0, g[1] + (Math.random() - 0.5) * 7)
  if (!at) p.y = b.sim.terrain.heightAt(p.x, p.z)
  const f = b.fighter(1, p)
  f.foe = foe
  f.health = f.max = foe.health * toughness(b)
  f.radius = foe.radius
  f.tall = foe.tall
  f.floor = p.y
  f.yaw = facing(p, b.heroes[0].pos)
  f.since = -Math.random()
  f.mind = Math.random() * 0.4
  if (id === 'runt' || id === 'goblin' || id === 'brute') {
    const up = b.ladders.map((l, i) => (l.on ? i : -1)).filter(i => i >= 0)
    if (up.length && Math.random() < 0.4) f.ladder = up[Math.floor(Math.random() * up.length)]
  }
  b.foes.push(f)
  if (foe.fly) {
    f.air = true
    p.y += foe.fly
    f.pos.copy(p)
    f.prev.copy(p)
  }
  if (!b.met.has(id)) {
    b.met.add(id)
    b.news.push({ type: 'fresh', who: f })
  }
  return f
}

/** The next moment of a wave: more of them come, and it ends when none are left or every hero is down. */
export function stepWave(b: Battle, dt: number) {
  const { heroes, foes } = b
  if (b.coming.length && (b.spawnIn -= dt) < 0 && foes.length < MOST && (!b.entrances || b.entrances.ready)) {
    // Down the valley they come as one great mass, and the rest behind them.
    const first = !!b.beacon && b.fresh,
      n = Math.min(b.coming.length, MOST - foes.length, first ? 16 + Math.round(b.stage * 3) : 5 + Math.round(b.stage))
    b.fresh = false
    for (let i = 0; i < n; i++) {
      const id = b.coming.shift()!,
        at = b.entrances?.arrival(id, i)
      if (at) at.y = b.sim.terrain.heightAt(at.x, at.z)
      const f = spawn(b, id, at)
      if (!first) continue
      // Anywhere across the valley but inside a rock.
      const { x, z } = f.pos
      for (let k = 0; k < 6; k++) {
        f.pos.set(b.spec.gates[0][0] + (Math.random() - 0.5) * 34, 0, z + Math.random() * 12)
        f.pos.y = b.sim.terrain.heightAt(f.pos.x, f.pos.z)
        const y = groundAt(b, f.pos)
        if (y !== null && y < f.pos.y + 0.4) break
        f.pos.set(x, b.sim.terrain.heightAt(x, z), z)
      }
      f.floor = f.pos.y
      f.pos.y += f.foe!.fly ?? 0
      f.prev.copy(f.pos)
    }
    b.entrances?.advance()
    b.spawnIn = 3
  }
  // A last few that nobody can find lose heart, and so does a horde that nobody gets the better of, so a wave always ends.
  const left = b.coming.length ? Infinity : foes.reduce((n, f) => n + f.health, 0)
  if (b.coming.length || left < b.least * 0.98) {
    b.least = left
    b.fell = b.time
  }
  if (!b.coming.length && ((b.enemies < 7 && b.time - b.struck > 30) || b.time - b.fell > (b.beacon ? 150 : 60))) {
    for (const f of foes.splice(0)) {
      f.health = 0
      b.news.push({ type: 'fall', who: f })
    }
  }
  if (heroes.every(h => h.down)) b.go('lost')
  else if (!b.enemies) b.go(b.round >= b.spec.waves ? 'won' : 'rest', b.spec.rest)
}
