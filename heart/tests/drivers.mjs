// All trials use the public steering vectors and buttons. No teleport / scripted outcomes.
export function pathDriver() {
  const points = [
    [-0.78, 3.38],
    [-0.84, 1.48],
    [0.84, 0.92],
    [0.84, -0.93],
    [-0.84, -1.48],
    [-0.84, -3.24],
    [0, -4.15],
  ]
  const waypoints = [...points, ...[...points].slice(0, -1).reverse(), [0, 4.45]]
  let i = 0
  return function drive(m, key, act) {
    const p = m.pet.p,
      back = i >= points.length
    const yaw = back ? Math.PI : 0
    const [x, z] = waypoints[Math.min(i, waypoints.length - 1)]
    const dx = x - p.x,
      dz = z - p.z,
      r = Math.hypot(dx, dz)
    if (r < 0.095) {
      if (i === points.length - 1 && key.holder === null) act('jaw')
      else if (i === waypoints.length - 1 && key.holder !== null) act('jaw')
      else if (i < waypoints.length - 1) i++
    }
    const f = (back ? -1 : 1) / Math.max(0.145, r)
    return { x: dx * f, z: dz * f, yaw }
  }
}
export function flyer() {
  const poles = [
    [-1.35, 4, 0],
    [2.1, 6.35, -10],
    [-1.5, 4.75, -20],
  ]
  return function drive(m) {
    const p = m.pet.p
    const [x, y] = poles.find(([, , z]) => p.z > z - 1.5) || poles[2]
    const dx = x - p.x,
      dy = y - p.y
    const thrust = Math.abs(dx) > 0.3 || Math.abs(dy) > 0.5 ? 0.43 : 0.73
    return {
      x: Math.min(0.79, Math.max(-0.79, dx * 0.44)),
      z: -thrust,
      up: dy > 0.14,
      down: dy < -0.51,
      yaw: 0,
    }
  }
}
