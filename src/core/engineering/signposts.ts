import type { Terrain } from '../terrain.ts'
import { contracts } from './contracts.ts'
import type { Plan } from './layout.ts'
import { type Job, type KitJob, point } from './sites.ts'
import { trails } from './walks.ts'

// The same enamel casting takes a rotating pointer at a junction and a flag at the bench.
const title = (job: Job) => 'Title' + job[0].toUpperCase() + job.slice(1)
const badge = 2.66
const relief = 0.312

export function nameplate(p: Plan, job: Job) {
  p.add(title(job), 0, 3.94, 1.88)
  p.add('TitleFlag', badge, 3.94, 1.88 + relief)
}

// Use the next leg of the paved path. A bearing straight to the workshop can send
// the player up a cliff, across the tank or under the track.
function leg(j: KitJob, n: number) {
  const [x, z] = trails[j][n],
    [a, b] = trails[j][n + 1]
  return Math.atan2(x - a, z - b)
}

type Row = [job: Job, heading: number]
export function signposts(p: Plan, t: Terrain, doorstep: { x: number; z: number }) {
  function guide([x, z, height]: [number, number, number?], facing: number, ...rows: Row[]) {
    const ground = t.heightAt(x, z)
    const y = height ?? ground
    if (y > ground) {
      // The outside of the canyon switchback falls away below the trail.
      const foot = ground - 0.7
      p.add('GuidePier', x, foot, z, 0, [0, 0.5, 0, 0.95, 1, 0.95], 120).size[1] = y - foot
    }
    p.add('GuidePost' + rows.length, x, y, z, facing, [0, 1, 0, 0.62, 2, 0.62], 120)
    for (const [i, [job, heading]] of rows.entries()) {
      const h = y + 2.65 + (rows.length - i - 1) * 1.349
      for (const yaw of [facing, facing + Math.PI]) {
        const panel = p.add(title(job), x, h, z, yaw, yaw === facing ? [0, 0, 0, 6.58, 1.29, 0.52] : undefined, 120)
        const a = point(panel.at, badge, 0, relief)
        // Viewed head on, up means away. Reproject for the reader on the reverse face.
        p.add('GuideArrow', a.x, a.y, a.z, yaw, undefined, 120).roll = heading - yaw
      }
    }
  }

  // From the clock square. First Delivery is opposite the west junction.
  const west = leg('jump', 0),
    canyon = leg('jump', 1),
    north = leg('climb', 0)
  const [x, z] = trails.jump[1]
  guide([-20.35, 3.3], west, ['delivery', Math.atan2(x - doorstep.x, z - doorstep.z)], ['climb', north], ['egg', north])
  guide([-20.35, 12.55], west, ['jump', canyon], ['bridge', canyon])
  guide([20.35, 12.55], leg('derby', 0), ['derby', leg('derby', 1)], ['lift', leg('derby', 1)])
  guide([-4, 23.4], leg('flood', 0), ['rescue', leg('flood', 0)], ['flood', leg('flood', 0)])

  // Pairs share one approach, then split for their respective benches.
  guide([-51.35, 73.5, t.heightAt(-56, 69.6)], leg('jump', 5), ['jump', leg('jump', 6)], ['bridge', leg('bridge', 0)])
  guide([-77.5, -40.4], leg('climb', 3), ['climb', leg('climb', 4)], ['egg', leg('egg', 0)])
  guide([66.7, -15], leg('derby', 2), ['derby', leg('derby', 3)], ['lift', leg('lift', 0)])
  guide([0, 47.8], leg('flood', 0), ['rescue', leg('rescue', 0)], ['flood', leg('flood', 1)])

  // Watch for the turns that leave a road or go around the back of a landmark.
  guide([-32, 43.5], leg('jump', 2), ['jump', leg('jump', 3)], ['bridge', leg('jump', 3)])
  guide([-21.4, -22.3], north, ['climb', leg('climb', 1)], ['egg', leg('climb', 1)])
  guide([-103.7, -32.9], leg('egg', 0), ['egg', leg('egg', 1)])
  guide([-85, 40.7], leg('bridge', 3), ['bridge', leg('bridge', 4)])
  guide([106, 7.1], leg('lift', 1), ['lift', leg('lift', 2)])
  guide([54, 56], leg('rescue', 1), ['rescue', leg('rescue', 2)])
  guide([-22.4, 111.1], leg('flood', 2), ['flood', leg('flood', 3)])

  // Small inlays on level sections pick the path up again after each crossing or bend.
  function mark(job: KitJob, n: number, ...meters: number[]) {
    const [x, z] = trails[job][n],
      heading = leg(job, n)
    for (const d of meters) {
      const a = x - Math.sin(heading) * d,
        b = z - Math.cos(heading) * d
      const inlay = p.add('GuideTrail' + contracts[job].giver, a, t.heightAt(a, b), b, heading, undefined, 58)
      // Each step on the canyon path has a single tile of tread.
      if ((job === 'jump' && n === 6) || (job === 'bridge' && n === 1)) inlay.size[2] = 0.68
    }
  }
  mark('jump', 1, 4, 5.3)
  mark('jump', 2, 3)
  mark('jump', 3, 4)
  mark('jump', 6, 1.85, 3.25)
  mark('jump', 7, 3.5)
  mark('bridge', 0, 2)
  mark('bridge', 1, 2.35, 3.75)
  mark('bridge', 3, 3, 4.3)
  mark('bridge', 5, 3)
  mark('climb', 0, 3, 4.3)
  mark('climb', 1, 3.5)
  mark('climb', 2, 3.5)
  mark('climb', 4, 4)
  mark('egg', 0, 24)
  mark('egg', 1, 4)
  mark('derby', 1, 5, 6.5)
  mark('derby', 2, 5)
  mark('derby', 3, 4, 5.3)
  mark('lift', 0, 4, 5.3)
  mark('lift', 1, 4)
  mark('lift', 3, 3)
  mark('flood', 0, 9, 10.3)
  mark('flood', 1, 4, 5.3)
  mark('flood', 2, 3, 29)
  mark('flood', 3, 4)
  mark('flood', 5, 2)
  mark('rescue', 0, 3, 4.3)
  mark('rescue', 1, 3, 19)
  mark('rescue', 2, 4, 23.5)
  mark('rescue', 3, 24)
}
