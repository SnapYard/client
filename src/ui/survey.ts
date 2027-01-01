import { coastChart } from './coast-chart.ts'
import { quay } from '../core/sanctuary.ts'
import { leadsOut, type Island } from '../core/island.ts'
import { BUILDINGS, type BuildingSpec } from '../core/scenery.ts'
import { GRID, Ground, HALF, ROAD_HALF, TILE, type Terrain } from '../core/terrain.ts'
import { destinationsOf } from '../core/destination.ts'
import type { Trail } from '../core/terrain.ts'
import { SIDE as VGRID, type Pier } from '../core/terrain/offshore.ts'
import { PLATE, STUD } from '../core/units.ts'
import { WATER_LEVEL } from '../core/water.ts'
import { COLORS } from '../core/heroes.ts'
import { paletteFor } from '../render/palette.ts'
import { el } from './dom.ts'

export const SIDE = 1152
export const forts: Record<string, string> = Object.fromEntries(
  COLORS.map(c => [`fort-${c.dye}`, `#${c.hex.toString(16).padStart(6, '0')}`]),
)

/** Match islands only use part of the world. Fit the whole field, including spawn points. */
export function chartOf(island: Island) {
  const out = [...(leadsOut(island) ? destinationsOf(island) : []), ...(island.sanctuary ? [island.sanctuary] : [])]
  if (out.length) {
    // The island and everywhere that can be reached from it, with sea or sand to spare.
    const xs = out.map(d => d.at[0]),
      zs = out.map(d => d.at[1])
    const x0 = Math.min(-HALF, ...xs.map(x => x - 128)),
      x1 = Math.max(HALF, ...xs.map(x => x + 128)),
      northEdge = Math.min(-HALF, ...zs.map(z => z - 132)),
      southEdge = Math.max(HALF, ...zs.map(z => z + 132))
    const edge = Math.max(x1 - x0 + 14, southEdge - northEdge + 32)
    const west = (x1 + x0 - edge) / 2,
      north = (southEdge + northEdge - edge) / 2,
      scale = SIDE / edge
    return { west, north, scale, x: (v: number) => (v - west) * scale, z: (v: number) => (v - north) * scale }
  }
  const battle = island.battle,
    match = island.match
  const field = battle?.field
  const points = field
    ? [
        [field[0], field[1]],
        [field[2], field[3]],
      ]
    : (match?.plots ?? battle?.gates ?? [])
  const xs = points.map(p => p[0]),
    zs = points.map(p => p[1])
  const x0 = points.length ? Math.min(...xs) : -HALF,
    z0 = points.length ? Math.min(...zs) : -HALF
  const x1 = points.length ? Math.max(...xs) : HALF,
    z1 = points.length ? Math.max(...zs) : HALF
  const pad = match ? match.half * STUD + 16 : field ? 13 : 21
  const half = Math.min(HALF, Math.max(x1 - x0, z1 - z0) / 2 + pad)
  const start = (a: number, b: number) => Math.max(-HALF, Math.min(HALF - 2 * half, (a + b) / 2 - half))
  const west = start(x0, x1),
    north = start(z0, z1),
    scale = SIDE / (2 * half)
  return { west, north, scale, x: (v: number) => (v - west) * scale, z: (v: number) => (v - north) * scale }
}
export type Chart = ReturnType<typeof chartOf>

/** Relief, water and beaches are sampled once, in the same coordinates as the live markers. */
function relief(t: Terrain, frame: Chart) {
  const palette = paletteFor(t.island),
    { level, ground } = t
  const first = Math.floor((frame.west + HALF) / TILE),
    top = Math.floor((frame.north + HALF) / TILE)
  const span = SIDE / (frame.scale * TILE)
  const n = t.offshore.length ? Math.ceil(span) + 1 : Math.min(GRID, Math.ceil(span) + 1)
  const canvas = el('canvas', { width: n, height: n }),
    g = canvas.getContext('2d')!,
    image = g.createImageData(n, n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = first + i,
        z = top + j,
        home = x >= 0 && z >= 0 && x < GRID && z < GRID,
        wx = (x + 0.5) * TILE - HALF,
        wz = (z + 0.5) * TILE - HALF,
        land = home ? null : t.landAt(wx, wz),
        k = home ? z * GRID + x : (land?.index(wx, wz) ?? -1),
        o = (j * n + i) * 4
      const data = land?.level ?? level,
        row = home ? GRID : VGRID
      const wild = !home && !land && t.isWild(wx, wz),
        h = k >= 0 ? data[k] * PLATE : wild ? t.heightAt(wx, wz) : -8,
        deep = WATER_LEVEL - h,
        kind = home ? ground[k] : wild ? Ground.Sand : Ground.Rock
      const edge = k > row && k + row < data.length && k % row > 0 && k % row < row - 1
      const rise = edge
        ? (data[k + 1] + data[k + row] - data[k - 1] - data[k - row]) * PLATE
        : t.sand
          ? t.heightAt(wx + TILE, wz) +
            t.heightAt(wx, wz + TILE) -
            t.heightAt(wx - TILE, wz) -
            t.heightAt(wx, wz - TILE)
          : 0
      const grain = ((x * 71 + z * 37 + ((x * z) % 109)) % 31) / 31 - 0.5
      const light = Math.min(1.28, Math.max(0.59, 1 + rise * 0.17 + grain * 0.046))
      let r, gc, b
      if (deep > 0 && kind !== Ground.Road) {
        const d = Math.min(1, deep / 6),
          foam = Math.max(0, 1 - deep / 0.55)
        const surf = Math.max(0, 1 - Math.abs(deep - 1.1) * 7) * 24
        r = 48 - 29 * d + 105 * foam + surf
        gc = 193 - 91 * d + 41 * foam + surf
        b = 204 - 44 * d + 44 * foam + surf
      } else {
        const rgb = land ? land.palette[land.color[k]] : palette[kind][0]
        const below = edge ? data[k - row - 1] * PLATE : wild ? t.heightAt(wx - TILE, wz - TILE) : h,
          contour = Math.floor(h / 3) > Math.floor(below / 3) ? 0.92 : 1
        r = ((rgb >> 16) & 255) * light * contour
        gc = ((rgb >> 8) & 255) * light * contour
        b = (rgb & 255) * light * contour
      }
      image.data[o] = r
      image.data[o + 1] = gc
      image.data[o + 2] = b
      image.data[o + 3] = 255
    }
  g.putImageData(image, 0, 0)
  return { canvas, span, ox: (frame.west + HALF) / TILE - first, oz: (frame.north + HALF) / TILE - top }
}
type Pen = CanvasRenderingContext2D

function drawTrees(g: Pen, t: Terrain, f: Chart) {
  const scale = Math.min(9, f.scale)
  for (const s of t.scenery) {
    const x = f.x(s.x),
      y = f.z(s.z)
    if (x < -28 || x > SIDE + 28 || y < -28 || y > SIDE + 28) continue
    const tree = s.kind === 'pine' || s.kind === 'oak' || s.kind === 'birch' || s.kind === 'palm'
    if (!tree && s.kind !== 'cactus' && s.kind !== 'crag' && s.kind !== 'boulder') continue
    const r = scale * (tree ? 1.6 : 0.99)
    g.fillStyle = '#08263449'
    g.beginPath()
    g.ellipse(x + 0.52 * r, y + 0.62 * r, 1.28 * r, r, 0.79, 0, Math.PI * 2)
    g.fill()
    const leaf =
      s.kind === 'pine'
        ? '#207049'
        : tree
          ? '#499e48'
          : s.kind === 'cactus'
            ? '#428859'
            : s.kind === 'crag'
              ? '#a3543b'
              : '#848688'
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = layer === 0 ? '#11382eaa' : layer === 1 ? leaf : '#fffa9c47'
      g.beginPath()
      g.arc(x - r * 0.18 * layer, y - r * 0.22 * layer, r * (1 - layer * 0.27), 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** Trace the actual walls, bridge decks and steps, including the orientation of each fort. */
function buildings(g: Pen, t: Terrain, f: Chart) {
  for (const b of t.buildings) {
    const x = f.x(b.x),
      z = f.z(b.z),
      spec: BuildingSpec = BUILDINGS[b.kind]
    const color =
      forts[b.kind] ?? (b.kind === 'lighthouse' ? '#fa5d45' : spec.file === 'desert' ? '#ffe1ab' : '#edf0ef')
    g.save()
    g.translate(x, z)
    g.rotate(-b.turn * Math.PI * 0.5)
    g.scale(f.scale, f.scale)
    g.lineJoin = 'round'
    const line = Math.min(0.46, 1.6 / f.scale)
    const blocks = spec.blocks ?? []
    for (const [u, y, v, dx, dy, dz] of blocks) {
      const roof = y + dy
      g.fillStyle = '#071c3975'
      g.fillRect(u - dx + 0.35, v - dz + 0.6, 2 * dx, 2 * dz)
      g.fillStyle = color
      g.fillRect(u - dx, v - dz, 2 * dx, 2 * dz)
      g.fillStyle = 'rgba(32,55,88,' + Math.max(0.03, 0.37 - roof * 0.034) + ')'
      g.fillRect(u - dx, v - dz, 2 * dx, 2 * dz)
      g.strokeStyle = '#20395888'
      g.lineWidth = line
      g.strokeRect(u - dx, v - dz, 2 * dx, 2 * dz)
    }
    if (spec.drums?.length || !blocks.length) {
      const r = Math.max(...(spec.drums?.map(d => d[2]) ?? []), 2)
      g.fillStyle = color
      g.strokeStyle = '#203958'
      g.lineWidth = 2 * line
      g.beginPath()
      g.arc(0, 0, r, 0, 2 * Math.PI)
      g.fill()
      g.stroke()
    }
    g.restore()
  }
}

/** A dashed sailing course, with distinct ends even at the smallest chart size. */
function passage(g: Pen, piers: Pier[], routes: [Pier, Pier][], f: Chart) {
  g.save()
  g.beginPath()
  for (const [a, b] of routes) {
    g.moveTo(f.x(a.x), f.z(a.z))
    g.lineTo(f.x(b.x), f.z(b.z))
  }
  g.lineCap = 'round'
  g.lineWidth = 14
  g.strokeStyle = '#04294366'
  g.stroke()
  g.lineWidth = 5
  g.strokeStyle = '#ffdf65'
  g.setLineDash([10, 15])
  g.stroke()
  g.setLineDash([])
  for (const p of piers) {
    const x = f.x(p.x),
      z = f.z(p.z)
    g.fillStyle = '#09243e'
    g.strokeStyle = '#ffdc43'
    g.lineWidth = 5
    g.beginPath()
    g.arc(x, z, 18, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.strokeStyle = '#fff'
    g.lineWidth = 3.5
    g.beginPath()
    g.moveTo(x, z - 8)
    g.lineTo(x, z + 9)
    g.moveTo(x - 5, z - 4)
    g.lineTo(x + 5, z - 4)
    g.moveTo(x - 10, z + 3)
    g.quadraticCurveTo(x, z + 14, x + 10, z + 3)
    g.stroke()
  }
  g.restore()
}

/** The straight way over the sand to each landing, and where the worm lies there. */
function trek(g: Pen, trails: Trail[], f: Chart) {
  g.save()
  g.beginPath()
  for (const { from, to } of trails) {
    g.moveTo(f.x(from.x), f.z(from.z))
    g.lineTo(f.x(to.x), f.z(to.z))
  }
  g.lineCap = 'round'
  g.lineWidth = 15
  g.strokeStyle = '#4a1f0e99'
  g.stroke()
  g.lineWidth = 6
  g.strokeStyle = '#fff3c9'
  g.setLineDash([10, 15])
  g.stroke()
  g.setLineDash([])
  for (const { to } of trails) {
    const x = f.x(to.x),
      z = f.z(to.z)
    g.fillStyle = '#4a1f0e'
    g.strokeStyle = '#fff3c9'
    g.lineWidth = 5
    g.beginPath()
    g.arc(x, z, 18, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    // A worm, in and out of the sand.
    g.strokeStyle = '#ffb072'
    g.lineWidth = 6
    g.beginPath()
    g.arc(x - 5, z + 3, 5, Math.PI, 0)
    g.arc(x + 5, z + 3, 5, Math.PI, 0, true)
    g.stroke()
  }
  g.restore()
}

export function survey(t: Terrain, f: Chart) {
  const chart = el('canvas', { width: SIDE, height: SIDE }),
    g = chart.getContext('2d')!
  const { canvas, span, ox, oz } = relief(t, f)
  g.imageSmoothingQuality = 'high'
  g.drawImage(canvas, ox, oz, span, span, 0, 0, SIDE, SIDE)
  // A faint grid ties the shore and the open water to the scale bar.
  const interval = mapStep(f) * f.scale
  g.lineWidth = 1
  g.strokeStyle = '#e8ffff23'
  g.beginPath()
  for (let d = SIDE / 2; d < SIDE; d += interval) {
    for (const p of [d, SIDE - d]) {
      g.moveTo(p, 0)
      g.lineTo(p, SIDE)
      g.moveTo(0, p)
      g.lineTo(SIDE, p)
    }
  }
  g.stroke()
  drawTrees(g, t, f)
  if (t.road.length) {
    g.beginPath()
    for (const p of t.road) g.lineTo(f.x(p.x), f.z(p.z))
    g.closePath()
    g.lineJoin = 'round'
    g.lineWidth = (ROAD_HALF * 2 + 0.7) * f.scale
    g.strokeStyle = '#d1dde1'
    g.stroke()
    g.lineWidth = ROAD_HALF * 2 * f.scale
    g.strokeStyle = '#434c59'
    g.stroke()
    g.lineWidth = 0.79 * f.scale
    g.setLineDash([f.scale * 4, f.scale * 4])
    g.strokeStyle = '#fff4b6'
    g.stroke()
    g.setLineDash([])
  }
  for (const y of t.yards) {
    g.strokeStyle = '#ecffff'
    g.lineWidth = 3
    g.strokeRect(f.x(y.x - y.half), f.z(y.z - y.half), y.half * 2 * f.scale, y.half * 2 * f.scale)
  }
  buildings(g, t, f)
  if (t.piers.length) {
    const s = t.island.sanctuary,
      h = t.piers.find(p => !p.land)
    if (s && h) {
      const p: Pier = { ...quay(s), name: s.name, out: -1, land: null }
      coastChart(g, f, s)
      passage(g, [...t.piers, p], [...t.routes, [h, p]], f)
    } else passage(g, t.piers, t.routes, f)
  }
  if (t.trails.length) trek(g, t.trails, f)
  return chart
}

export const mapStep = (frame: Chart) => [100, 50, 25, 20, 10, 5, 2, 1].find(m => m * frame.scale <= SIDE * 0.2) ?? 1
