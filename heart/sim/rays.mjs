// Bearings in the frame of the current goal, from 120° left to 120°
// right. The training tool uses these exact same body-inflated sensors.
export const rayCount = 17,
  mid = 8,
  turns = 13,
  sector = Math.PI / 12
export const layers = [2 * rayCount + 4, 40, 24, turns]
const sin = Array.from({ length: rayCount }, (_, i) => Math.sin((i - mid) * sector))
const cos = Array.from({ length: rayCount }, (_, i) => Math.cos((i - mid) * sector))

// Slab test against an already expanded blocking box. Starting in the
// numerical margin is OK if we are moving back OUT on the nearest side.
export function distanceTo(box, x, z, dx, dz, max) {
  const a = box.x - x,
    b = box.z - z,
    l = a - box.u,
    r = a + box.u,
    n = b - box.v,
    f = b + box.v
  if (l < 0 && r > 0 && n < 0 && f > 0) {
    const horiz = box.u - Math.abs(a),
      vert = box.v - Math.abs(b)
    return (horiz < vert ? a * dx : b * dz) <= 0 ? max : 0
  }
  let start = 0,
    end = max
  if (Math.abs(dx) < 1e-8) {
    if (l > 0 || r < 0) return max
  } else {
    start = Math.max(start, (dx > 0 ? l : r) / dx)
    end = Math.min(end, (dx > 0 ? r : l) / dx)
    if (start >= end) return max
  }
  if (Math.abs(dz) < 1e-8) {
    if (n > 0 || f < 0) return max
  } else {
    start = Math.max(start, (dz > 0 ? n : f) / dz)
    end = Math.min(end, (dz > 0 ? f : n) / dz)
  }
  return start < end ? start : max
}
export function readFan(out, boxes, x, z, dx, dz, reach, goal, previous = 0, care = 0, brake = 0, tie = 0) {
  for (let i = 0; i < rayCount; i++) {
    const vx = dx * cos[i] - dz * sin[i],
      vz = dz * cos[i] + dx * sin[i]
    let now = reach,
      soon = reach
    for (const b of boxes) {
      const a = distanceTo(b, x, z, vx, vz, reach)
      now = Math.min(now, a)
      soon = Math.min(soon, b.vx || b.vz ? distanceTo(b, x - b.vx, z - b.vz, vx, vz, reach) : a)
    }
    // A clear boundary at the goal avoids reacting to things behind it.
    out[i] = Math.min(1, now / reach)
    out[i + rayCount] = (soon - now) / reach
  }
  out[34] = previous
  out[35] = Math.max(0.08, Math.min(1, goal / reach))
  out[36] = Math.max(0, Math.min(1, care + brake))
  out[37] = tie
  return out
}
export function activations() {
  return layers.map(n => new Float32Array(n))
}
// Per-layer layout is one bias followed by the incoming weights for
// each neuron. Hidden units use leaky ReLU, raw scores choose the turn.
export function infer(weights, values) {
  let k = 0
  for (let i = 1; i < layers.length; i++) {
    const x = values[i - 1],
      y = values[i]
    for (let j = 0; j < y.length; j++) {
      let v = weights[k++]
      for (let a = 0; a < x.length; a++) v += x[a] * weights[k++]
      y[j] = i === layers.length - 1 || v >= 0 ? v : v * 0.12
    }
  }
  return values[values.length - 1]
}
