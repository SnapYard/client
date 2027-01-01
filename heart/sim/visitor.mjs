// Only a drawing crosses the water. Neural weights, saves, goals and any
// authority to move the pet belong to the keeper, never the visiting tab.
import { UNIT, expeditionKinds, point, xyz, MAX, mix } from './parts.mjs'
import { angMix, mixQuat, mixVec } from './math.mjs'
import { limits, kit } from './trials.mjs'
import { feelings } from './yard-life.mjs'
// A graduated builder can mix Mini and Long legs on the same body.
const tray = kit(5).limits
const legCount = tray.mini + tray.stride
const joints = [
  'turn',
  'lean',
  'air',
  'speed',
  'effort',
  'gait',
  'flap',
  'fold',
  'flare',
  'wingPower',
  'look',
  'jaw',
  'age',
  'nap',
  'touch',
]
const encode = v => Math.round((v ?? 0) * 1000)
const xyzmm = (out, v) => out.push(encode(v.x), encode(v.y), encode(v.z))
const rotation = (out, q) => out.push(encode(q.x), encode(q.y), encode(q.z), encode(q.w))
export function packPet(h, rev, full) {
  if (h.stowed) return [0]
  const s = h.sample(),
    l = h.life,
    g = l.fetch
  const wheel = g.body && !g.external && g.valid()
  const body = h.self.design
  const flags = (full ? 16 : 0) | (h.saddle.active ? 1 : 0) | (wheel ? 2 : 0) | (g.held ? 4 : 0) | (s.onFloor ? 8 : 0)
  const m = [rev, flags, feelings.indexOf(l.mood), l.event, l.vocal, encode(h.cheer), s.feet.length]
  xyzmm(m, s.p)
  rotation(m, s.q)
  for (const key of joints) m.push(encode(s[key]))
  for (const f of s.feet) {
    if (!f) {
      m.push(0, 0, 0, 0, 0, -1)
      continue
    }
    xyzmm(m, f)
    m.push(encode(f.yaw), encode(f.pitch), Math.max(0, encode(f.lift)))
  }
  if (wheel) {
    xyzmm(m, g.position)
    rotation(m, g.body.rotation())
  }
  if (full) {
    m.push(h.identity.seed >>> 0, +!!h.identity.inStep, UNIT.indexOf(body.unit), body.cells.length)
    for (const b of body.cells) m.push(b.x, b.y, b.z, expeditionKinds.indexOf(b.kind), encode(b.n), b.r || 0)
  }
  return m
}

export function unpackPet(m) {
  if (
    !Array.isArray(m) ||
    m.length < 14 + joints.length ||
    m.length > 900 ||
    !m.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 0xffffffff)
  )
    return
  const [rev, flags, mood, event, vocal, heart, num] = m
  if (
    rev <= 0 ||
    num < 1 ||
    num > legCount ||
    !feelings[mood] ||
    flags < 0 ||
    flags > 31 ||
    heart < 0 ||
    heart > 1400 ||
    vocal > event
  )
    return
  let i = 7
  const v = () => m[i++] / 1000,
    pos = () => xyz(v(), v(), v())
  const valid = p => [p.x, p.y, p.z].every(x => Math.abs(x) < 4100)
  const read = () => {
    const p = pos(),
      q = { ...pos(), w: v() }
    const len = Math.hypot(q.x, q.y, q.z, q.w)
    if (!valid(p) || !(len > 0.97 && len < 1.03)) return
    for (const k of ['x', 'y', 'z', 'w']) q[k] /= len
    return { p, q }
  }
  const s = read()
  if (!s) return
  s.mood = feelings[mood]
  s.held = !!(flags & 4)
  s.onFloor = !!(flags & 8)
  s.feet = []
  for (const key of joints) {
    const x = v()
    if (
      !Number.isFinite(x) ||
      Math.abs(x) > (key === 'age' || key === 'nap' ? 4.3e6 : key === 'speed' || key === 'air' ? 350 : 25)
    )
      return
    s[key] = x
  }
  for (let n = 0; n < num; n++) {
    const f = { ...pos(), yaw: v(), pitch: v(), lift: v() }
    if (!valid(f) || !(Math.abs(f.pitch) < 10 && Math.abs(f.yaw) < 64 && f.lift <= 5)) return
    s.feet.push(f.lift < 0 ? null : f)
  }
  if (flags & 2) {
    s.wheel = read()
    if (!s.wheel) return
  }
  const data = { rev, pet: s, heart: heart / 1000, event, vocal, rider: !!(flags & 1) }
  if (!(flags & 16)) return i === m.length ? data : undefined
  const seed = m[i++],
    inStep = m[i++],
    unit = UNIT[m[i++]],
    n = m[i++]
  if (!unit || seed < 0 || inStep < 0 || inStep > 1 || n < 1 || n > MAX || i + 6 * n !== m.length) return
  const design = { unit, cells: [] }
  while (i < m.length) design.cells.push(point(m[i++], m[i++], m[i++], expeditionKinds[m[i++]] ?? '?', v(), m[i++]))
  if (limits(design, 5) || design.cells.filter(b => b.kind === 'leg').length !== num) return
  data.info = { design, who: { seed }, id: 0, inStep: !!inStep }
  return data
}

export function between(a, b, k) {
  if (!a || !b || a.rev !== b.rev || a === b || k === 0) return a
  if (k === 1) return b
  const s = a.pet,
    t = b.pet
  if (Math.hypot(s.p.x - t.p.x, s.p.z - t.p.z, s.p.y - t.p.y) > 1.8 || s.feet.length !== t.feet.length) return a
  const q = { ...s, p: mixVec(s.p, t.p, k), q: mixQuat(s.q, t.q, k) }
  for (const name of joints) {
    const x = s[name],
      y = t[name]
    if (name === 'gait' || name === 'flap') q[name] = mix(x, y < x - 0.5 ? y + 1 : y, k) % 1
    else if (name === 'touch') q[name] = x * y > 0 ? mix(x, y, k) : x
    else if (name === 'age' && s.mood === 'dancing') q[name] = mix(x, y, k)
    else if (name !== 'age' || a.event === b.event) q[name] = mix(x, y, k)
  }
  q.feet = s.feet.map((u, i) => {
    const w = t.feet[i]
    if (!u || !w) return u
    return {
      ...mixVec(u, w, k),
      yaw: angMix(u.yaw, w.yaw, k),
      pitch: mix(u.pitch, w.pitch, k),
      lift: mix(u.lift, w.lift, k),
    }
  })
  if (s.wheel && t.wheel && Math.hypot(s.wheel.p.x - t.wheel.p.x, s.wheel.p.z - t.wheel.p.z) < 1.36)
    q.wheel = { p: mixVec(s.wheel.p, t.wheel.p, k), q: mixQuat(s.wheel.q, t.wheel.q, k) }
  return { ...a, pet: q, heart: b.heart > a.heart ? a.heart : mix(a.heart, b.heart, k) }
}
