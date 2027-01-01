import { clamp, xyz, wrap, mix } from './parts.mjs'
export const TAU = Math.PI * 2
export function rotate(q, p) {
  const a = 2 * (q.y * p.z - q.z * p.y),
    b = 2 * (q.z * p.x - q.x * p.z),
    c = 2 * (q.x * p.y - q.y * p.x)
  return xyz(p.x + q.w * a + q.y * c - q.z * b, p.y + q.w * b + q.z * a - q.x * c, p.z + q.w * c + q.x * b - q.y * a)
}
export function at(p, q, x, y, z) {
  const v = rotate(q, { x, y, z })
  v.x += p.x
  v.y += p.y
  v.z += p.z
  return v
}
export function dir(x, z, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return { x: c * x + s * z, z: -s * x + c * z }
}
export function rotation(yaw = 0, pitch = 0, roll = 0) {
  const s = Math.sin(yaw / 2),
    c = Math.cos(yaw / 2),
    u = Math.sin(pitch / 2),
    v = Math.cos(pitch / 2),
    e = Math.sin(roll / 2),
    f = Math.cos(roll / 2)
  return {
    x: u * c * f + v * s * e,
    y: v * s * f - u * c * e,
    z: v * c * e - u * s * f,
    w: v * c * f + u * s * e,
  }
}
export function angles(q) {
  const { x, y, z, w } = q
  return {
    yaw: Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)),
    pitch: Math.asin(clamp(2 * (w * x - y * z), -1, 1)),
    roll: Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)),
  }
}
export function angMix(a, b, t) {
  return a + wrap(b - a) * t
}
export function mixQuat(a, b, t) {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1
  const x = mix(a.x, b.x * s, t),
    y = mix(a.y, b.y * s, t),
    z = mix(a.z, b.z * s, t),
    w = mix(a.w, b.w * s, t)
  const r = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  return { x: x * r, y: y * r, z: z * r, w: w * r }
}
export function mixVec(a, b, t) {
  return xyz(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t))
}
// Critically damped spring, closed form for variable rendering delta.
export function spring(s, goal, k, delta) {
  const d = s.x - goal,
    h = s.v + k * d,
    e = Math.exp(-k * delta)
  s.x = goal + (d + h * delta) * e
  s.v = (s.v - k * h * delta) * e
  return s.x
}
