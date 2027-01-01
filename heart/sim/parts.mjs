// A design is a connected graph of cubic attachment cells in a right-handed frame.
// The origin contains the player's one Heart. Minus Z is the snout.
export const kinds = ['heart', 'brick', 'leg', 'wing', 'eye', 'jaw']
export const expeditionKinds = [...kinds, 'ballast', 'seat', 'coil']
export const orders = ['Follow', 'Stay', 'Wander']
export const MAX = 128
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export function ease(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const xyz = (x, y, z) => ({ x, y, z })
export const len = (x, z) => Math.hypot(x, z)
// Turns are clockwise when looking down, in whole stud-grid quarter turns.
// Keep the zero case compact for the original motion labs.
export const point = (x, y, z, kind = 'brick', n = 0, r = 0) => ({ x, y, z, kind, n, ...(r ? { r } : {}) })
export const twist = b => -(b?.r || 0) * Math.PI * 0.5
export const forward = b =>
  [
    { x: 0, z: -1 },
    { x: 1, z: 0 },
    { x: 0, z: 1 },
    { x: -1, z: 0 },
  ][b.r || 0]
// One socket in stud space for the carried collider, its visual attachment
// and the balance model, including jaws mounted on a side or the tail.
export function gripOffset(b, radiusInStuds = 0) {
  const f = forward(b)
  // Keep the near rim between the jaws. The center of a large load has to
  // sit farther out than the empty bite point, including in the torque model.
  const arm = Math.max(0.85, 0.41 + radiusInStuds)
  return xyz(b.x + arm * f.x, b.y - 0.34, b.z + arm * f.z)
}
export function wingAxis(b) {
  const f = forward(b),
    s = Math.sign(b.x)
  return { x: -s * f.z, z: s * f.x }
}
// Box in stud space shared with the welded leading edge collider. Both
// dimensions matter when two spars cross away from their root cells.
export function spar(b) {
  const v = wingAxis(b),
    mid = 0.45 + b.n / 2
  return { x: b.x + mid * v.x, z: b.z + mid * v.z, rx: v.x ? b.n / 2 : 0.39, rz: v.z ? b.n / 2 : 0.39 }
}
function interlocked(wings) {
  const boxes = wings.map(spar)
  return wings.filter((w, i) =>
    boxes.some(
      (q, j) =>
        w.y === wings[j].y &&
        i !== j &&
        Math.abs(q.x - boxes[i].x) < q.rx + boxes[i].rx - 1e-6 &&
        Math.abs(q.z - boxes[i].z) < q.rz + boxes[i].rz - 1e-6,
    ),
  )
}
export function openFace(d, b, f = forward(b)) {
  return !d.cells.some(c => {
    if (b === c || c.y !== b.y) return false
    const x = c.x - b.x,
      z = c.z - b.z
    const along = x * f.x + z * f.z,
      across = x * f.z - z * f.x
    if (!across && along > 0) return true
    // A lens or mouth can also be behind a wing panel, between its root and tip.
    if (c.kind !== 'wing') return false
    const box = spar(c)
    return f.x
      ? Math.abs(box.z - b.z) <= box.rz && (box.x - b.x) * f.x + box.rx > 0.5
      : Math.abs(box.x - b.x) <= box.rx && (box.z - b.z) * f.z + box.rz > 0.5
  })
}
// Use the same exposed lens for steering, first-person view and inspection.
// An open rear lens is useful as a camera even when the way ahead is blind.
export function clearEyes(d) {
  const offAxis = b => Math.abs(wrap(twist(b)))
  return d.cells
    .filter(b => b.kind === 'eye' && openFace(d, b))
    .sort((a, b) => offAxis(a) - offAxis(b) || a.z - b.z || b.y - a.y || Math.abs(a.x) - Math.abs(b.x) || a.x - b.x)
}
// Separate the moving pads from the full render list. Shorter legs on the
// same beam can share the load as it rolls. A high mounting point cannot
// grow a longer piston, nor can an axle pass through a lower crosspiece.
function contactLegs(d, mounts, belly) {
  const depth = b => b.n - b.y
  const free = mounts.filter(
    b =>
      depth(b) - 0.5 + 0.38 >= belly &&
      !d.cells.some(c => c.x === b.x && c.z === b.z && c.y < b.y && b.y - c.y < b.n + 0.16),
  )
  const lowest = free.reduce(
    (a, b) => (!a || depth(b) > depth(a) || (depth(b) === depth(a) && b.y < a.y) ? b : a),
    null,
  )
  return free.filter(
    b => depth(lowest) - depth(b) < (b.y > lowest.y ? 0.46 + 0.066 * lowest.n + 0.13 : 1.02 + 0.16 * b.n),
  )
}
// A body can be rebuilt in a different order and still have the same geometry.
export const signature = d =>
  d.unit +
  '|' +
  d.cells
    .map(c => [c.x, c.y, c.z, c.kind, c.n, c.r || 0].join('/'))
    .sort()
    .join('|')
export const cell = b => [b.x, b.y, b.z].join(',')
export const idKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), v => v.toString(16).padStart(2, '0')).join('')
export const dirs = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
]
export const UNIT = [0.135, 0.28, 0.38]
export function layoutError(d) {
  if (!d || !UNIT.includes(d.unit) || !Array.isArray(d.cells) || !d.cells.length || d.cells.length > MAX)
    return 'Use between 1 and 128 pieces.'
  const map = new Map()
  for (const b of d.cells) {
    if (
      !b ||
      !expeditionKinds.includes(b.kind) ||
      (b.r !== undefined && (!Number.isInteger(b.r) || b.r < 0 || b.r > 3 || (b.kind === 'heart' && b.r !== 0))) ||
      ![b.x, b.y, b.z].every(n => Number.isInteger(n) && Math.abs(n) <= 12) ||
      !Number.isFinite(b.n) ||
      b.n < 0 ||
      b.n > 7
    )
      return 'Invalid cell or joint size.'
    if (map.has(cell(b))) return 'That stud is already occupied.'
    if ((b.kind === 'heart') !== (cell(b) === '0,0,0')) return 'Keep one Heart in the center.'
    if (b.kind === 'leg' && (b.n < 0.6 || b.n > 3.8)) return 'Legs can stretch from 0.6 to 3.8 studs.'
    if (b.kind === 'wing' && (b.x === 0 || b.n < 1)) return 'Put a wing on either side of the body.'
    map.set(cell(b), b)
  }
  if (map.get('0,0,0')?.kind !== 'heart') return 'Every body needs a Heart socket.'
  for (const b of d.cells) {
    if (b.kind === 'leg' && (!map.get([b.x, b.y + 1, b.z].join(',')) || map.has([b.x, b.y - 1, b.z].join(','))))
      return 'Hang legs under a free stud.'
    if (
      b.kind === 'wing' &&
      (!map.has([b.x - Math.sign(b.x), b.y, b.z].join(',')) || map.has([b.x + Math.sign(b.x), b.y, b.z].join(',')))
    )
      return 'Wings attach at the outside edge.'
  }
  const q = [map.get('0,0,0')]
  map.delete('0,0,0')
  for (const b of q)
    for (const v of dirs) {
      const k = [b.x + v[0], b.y + v[1], b.z + v[2]].join(',')
      if (map.has(k)) {
        q.push(map.get(k))
        map.delete(k)
      }
    }
  return map.size ? 'Keep every piece connected to the Heart.' : ''
}
export function validName(x, def = 'Pip') {
  return typeof x === 'string' && x.trim()
    ? x
        .replace(/[\p{Cc}<>]/gu, '')
        .trim()
        .slice(0, 24) || def
    : def
}
function base(kind) {
  const cells = [point(0, 0, 0, 'heart')],
    add = (...args) => cells.push(point(...args))
  const wing = kind === 'dragon' || kind === 'glider',
    weight = kind === 'heavy' || kind === 'tail'
  if (kind === 'mouse') {
    add(-1, 0, 0)
    add(1, 0, 0)
    add(0, 0, 1)
    add(0, 0, -1)
    add(-1, -1, 0, 'leg', 1.04)
    add(1, -1, 0, 'leg', 1.4)
    add(0, -1, 1, 'leg', 1.23)
    add(0, 1, -1, 'eye')
    add(0, 0, -2, 'jaw')
    return { unit: UNIT[0], cells }
  }
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || z) add(x, 0, z)
  for (const s of [-1, 1])
    for (const z of [-1, 1]) {
      if (kind === 'tripod' && s === 1 && z === 1) continue
      add(s, -1, z, 'leg', kind === 'tripod' && s === 1 ? 0.93 : 1.95)
    }
  add(0, 1, 0)
  add(0, 1, -1)
  add(0, 1, -2)
  if (weight) {
    for (let z = -2; z >= -4; z--)
      for (let x = -1; x <= 1; x++) for (let y = 0; y <= 1; y++) if (!(x === 0 && y === 1 && z === -2)) add(x, y, z)
    add(0, 1, -5, 'eye')
    add(0, 0, -5, 'jaw')
    if (kind === 'tail') {
      for (let z = 2; z <= 6; z++) {
        add(0, 0, z)
        if (z >= 4) {
          add(-1, 0, z)
          add(1, 0, z)
        }
      }
    }
  } else {
    add(0, 0, -2)
    add(0, 1, -3, 'eye')
    add(0, 0, -3, 'jaw')
    add(0, 0, 2)
    add(0, 0, 3)
  }
  if (wing) for (const s of [-1, 1]) add(s * 2, 0, 0, 'wing', kind === 'glider' ? 1.45 : 5.5)
  return { unit: UNIT[1], cells }
}
export const designs = {
  tripod: 'Tripod',
  dino: 'Dino',
  heavy: 'Heavy head',
  tail: 'With tail',
  mouse: 'Mouse',
  glider: 'Small wings',
  dragon: 'Dragon',
}
export const preset = k => base(Object.hasOwn(designs, k) ? k : 'dino')
export const blank = () => ({ unit: UNIT[1], cells: [point(0, 0, 0, 'heart')] })
export const copy = d => ({
  unit: d.unit,
  cells: d.cells.map(b => point(b.x, b.y, b.z, b.kind, b.n, b.r)),
})
export function profile(stored = {}) {
  const seed = Number.isSafeInteger(stored.seed) ? stored.seed >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0]
  return { seed, name: validName(stored.name), lastSeenAt: +stored.lastSeenAt || 0 }
}
export function voice(seed, mass) {
  const a = (seed % 149) / 149,
    b = ((seed >>> 9) % 151) / 151
  const key = clamp(666 * (0.77 + a * 0.35) * Math.pow(5 / Math.max(0.1, mass), 0.16), 185, 1090)
  const notes = [0, 2 + (seed % 5), 6 + ((seed >>> 6) % 5), 1 + ((seed >>> 12) % 4)]
  return { key, notes, times: [0, 0.082 + b * 0.051, 0.192 + b * 0.072, 0.352 + a * 0.065] }
}
// Geometry drives gait, balance and lift. No named-body handling here.
export const density = {
  brick: 1,
  eye: 0.74,
  heart: 1.25,
  leg: 0.72,
  wing: 0.55,
  jaw: 0.8,
  ballast: 6,
  seat: 1.2,
  coil: 1.3,
}
export function brickMass(b, u) {
  return (
    (density[b.kind] + (b.kind === 'wing' ? b.n * 0.15 : b.kind === 'leg' ? b.n * 0.09 : 0)) * Math.pow(u / 0.28, 3)
  )
}
export function anatomy(d) {
  const u = d.unit,
    mounts = d.cells.filter(b => b.kind === 'leg'),
    wings = d.cells.filter(b => b.kind === 'wing')
  const front = type => d.cells.filter(b => b.kind === type).sort((a, b) => a.z - b.z)[0]
  const all = d.cells.filter(b => b.kind !== 'leg'),
    xs = all.map(b => b.x),
    ys = all.map(b => b.y),
    zs = all.map(b => b.z)
  const legs = contactLegs(d, mounts, 0.5 - Math.min(...ys))
  const eyes = clearEyes(d)
  const mass = d.cells.reduce((s, b) => s + brickMass(b, u), 0)
  const weighted = k => d.cells.reduce((s, b) => s + brickMass(b, u) * b[k], 0) / mass
  const mean = k => legs.reduce((s, b) => s + k(b), 0) / Math.max(1, legs.length)
  const leg = mean(b => b.n),
    spread = Math.max(0, ...legs.map(b => b.n)) - Math.min(leg, ...legs.map(b => b.n))
  const dx = weighted('x') - mean(b => b.x),
    dz = weighted('z') - mean(b => b.z)
  const unbalanced = clamp(Math.hypot(dx, dz) / 1.65, 0, 1)
  const balance = clamp(1 - 0.68 * unbalanced - 0.28 * spread, 0.22, 1)
  const stance = Math.max((0.5 - Math.min(...ys)) * u + 0.02, mean(b => b.n - b.y - 0.5) * u)
  const jammed = interlocked(wings)
  const wingLift = sign => wings.filter(b => wingAxis(b).x === sign && !jammed.includes(b)).reduce((s, b) => s + b.n, 0)
  const lift = clamp(
    ((Math.min(wingLift(-1), wingLift(1)) * 2 + 0.1 * Math.abs(wingLift(-1) - wingLift(1))) * 3.6) /
      Math.max(1, mass / Math.pow(u / 0.28, 3)),
    0,
    1.85,
  )
  // Movement traits come from the actual build. A centered third leg (as
  // on the mouse) is a tripod by count, but it has no empty corner.
  const spare =
    legs.length === 3 &&
    !legs.some(l => l.x === 0) &&
    new Set(legs.map(l => (l.x > 0 ? 1 : 0) + (l.z > mean(b => b.z) ? 2 : 0))).size === 3
  const missing = spare ? -Math.sign(legs.reduce((s, l) => s + Math.sign(l.x), 0)) : 0
  const limp = missing * ease(0.42, 0.98, spread)
  const frontLoad = ease(0.65, 1.61, -dz)
  const regular =
    legs.length === 4 && !legs.some(l => l.x === 0) ? (1 - ease(0.18, 0.65, spread)) * (1 - 0.78 * frontLoad) : 0
  const maxWalk = legs.length
    ? u * 10.45 * clamp(leg / 1.55, 0.77, 1.16) * balance * clamp(0.57 + legs.length * 0.16, 0, 1)
    : 0
  const height = (Math.max(...ys) + 0.5) * u + stance
  const width = (Math.max(...xs) - Math.min(...xs) + 1) * u,
    length = (Math.max(...zs) - Math.min(...zs) + 1) * u
  return {
    u,
    legs: mounts,
    soles: legs,
    turnedFeet: legs.some(b => b.r),
    eyes,
    wings,
    jammed,
    leg,
    spread,
    dx,
    dz,
    balance,
    limp,
    frontLoad,
    regular,
    mass,
    cm: xyz(weighted('x'), weighted('y'), weighted('z')),
    stance,
    lift,
    maxWalk,
    height,
    width,
    length,
    size: Math.max(height, width, length),
    eye: eyes[0] ?? front('eye'),
    jaw: front('jaw'),
    seats: d.cells.filter(b => b.kind === 'seat'),
    coil: front('coil'),
    low: (Math.min(...ys) - 0.5) * u,
    tip: Math.min(...zs) * u - 0.5 * u,
  }
}
export function edit(d, op) {
  const next = copy(d),
    k = op.at.join(','),
    old = next.cells.find(b => cell(b) === k)
  if (op.kind === 'rotate') {
    if (!old || old.kind === 'heart') return 'The Heart stays fixed. Turn an attached part.'
    const r = ((old.r || 0) + (op.reverse ? 3 : 1)) % 4
    if (r) old.r = r
    else delete old.r
  } else if (op.kind === 'erase') {
    if (!old || old.kind === 'heart') return 'The Heart stays with you.'
    next.cells.splice(next.cells.indexOf(old), 1)
  } else {
    if (old) return 'That cell is taken.'
    next.cells.push(point(...op.at, op.kind, op.n || 0, op.r || 0))
  }
  return layoutError(next) || next
}
