import * as T from 'three'
import { keeperPose } from '../sim/span.mjs'
import { help, helperPose } from '../sim/friend-gate.mjs'
import { lure } from '../sim/paths.mjs'
import { clamp, ease, xyz } from '../sim/parts.mjs'
import { rotation, TAU, angMix } from '../sim/math.mjs'

const navy = 0x142e40,
  ink = 0x102737,
  teal = 0x039a99,
  cap = 0x16bec2,
  metal = 0xb56a29,
  gold = 0xffbb39
const peach = 0xfe7145,
  red = 0xe84232,
  shell = 0xfff1ce,
  bright = 0x78ffed
const sides = [-1, 1]

// The lantern uses a depth-tested halo and a small pool on the stone.
// Both share a soft falloff across rooms. No screen pass or shadow light.
function falloff() {
  const edge = 80,
    pixels = new Uint8Array(edge * edge * 4)
  for (let y = 0; y < edge; y++)
    for (let x = 0; x < edge; x++) {
      const d = Math.hypot(((x + 0.5) * 2) / edge - 1, ((y + 0.5) * 2) / edge - 1)
      const u = Math.max(0, 1 - d)
      const a = u * u * (0.8 + 0.2 * u)
      pixels.set([255, 255, 255, Math.round(255 * a)], 4 * (y * edge + x))
    }
  const field = new T.DataTexture(pixels, edge, edge)
  field.magFilter = field.minFilter = T.LinearFilter
  field.needsUpdate = true
  return field
}
const map = falloff()
const amber = new T.SpriteMaterial({
  map,
  color: 0xffad39,
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  opacity: 0.88,
})
const cast = new T.MeshBasicMaterial({
  map,
  color: 0xffc25b,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  opacity: 0.35,
})
const plane = new T.PlaneGeometry(1, 1)

/** Somebody the keeper does not know stands before the shut gate. */
export const turnedAway = s => s.friendAsked == null && s.players.some(p => p.mind?.path === 'vent')
export function keeper(parent, vault = false, yard = null) {
  const halo = new T.Sprite(amber)
  const pool = new T.Mesh(plane, cast)
  pool.rotation.x = -Math.PI / 2
  parent.add(halo, pool)
  let gaze = -0.63,
    last
  return (g, l, s) => {
    const t = s.t,
      state = vault ? null : s.span
    halo.visible = pool.visible = yard ? true : vault ? !s.charged && !s.waking : s.stage === 2
    if (!halo.visible) return
    const p = yard || (vault ? helperPose(s.friendAsked, t) : keeperPose(state, t))
    // In the vault, the seconds since a friend asked for help.
    const asked = vault && s.friendAsked != null ? t - s.friendAsked : -1
    // Time the greeting from the actual call, so a second viewer sees the
    // same double wave even on a late join. A helper can answer instead.
    let called = Infinity
    if (yard) called = s.garden?.hello == null ? Infinity : t - s.garden.hello
    else if (asked >= 0) called = asked
    else if (vault) {
      for (const who of s.players) if (who.mind?.watching) called = Math.min(called, who.mind.watchingFor ?? 0)
    } else if (state?.call != null || state?.invited != null) called = Math.max(0, t - (state.call ?? state.invited))
    const crossing = state?.call != null ? t - state.call : -1
    const scuttle = (from, to, now) => ease(from, from + 0.23, now) * (1 - ease(to - 0.35, to, now))
    const stride =
      asked >= 0
        ? scuttle(help.leave, help.arrive, asked) + scuttle(help.aside, help.clear, asked)
        : scuttle(0, 1.67, crossing)
    const beat = Math.max(crossing, asked) * TAU * 2.35
    // The jump that lands on the plate.
    const jump = Math.sin(Math.PI * clamp((asked - help.arrive + 0.12) / (help.grip - help.arrive + 0.12), 0, 1))
    const bow = ease(0.04, 0.22, called) * (1 - ease(0.22, 0.48, called))
    const greet = ease(0, 0.17, called) * (1 - ease(1.18, 1.62, called))
    const working = ease(help.grip, help.grip + 0.2, asked) * (1 - ease(help.open, help.aside, asked))
    const cheer = asked > help.clear && s.key?.holder != null ? 1 : working
    const invite = vault ? (turnedAway(s) ? 0 : ease(-0.12, 0.93, lure(t))) : ease(0.28, 0.93, Math.sin(t * 2.1))
    const arm = Math.max(invite * (crossing < 0 ? 1 : 0.24), greet, cheer)
    const wave = Number.isFinite(called) && called < 1.62 ? Math.sin(called * TAU * 2.1) : Math.sin(t * 8.45)
    const bounce = 0.023 * Math.sin(t * 3.62) + stride * Math.abs(Math.sin(beat)) * 0.075 + 0.076 * bow + 0.34 * jump
    // Crabs travel sideways. Keep the face toward the caller instead of
    // turning the back of the head into the greeting.
    if (yard) {
      let nearest = 6,
        angle = -0.63
      for (const who of s.players) {
        const { x, z } = who.pet.p,
          r = Math.hypot(x - p.x, z - p.z)
        if (r < nearest && (s.locks || who.mind.yard?.path === 'pal')) {
          nearest = r
          angle = Math.atan2(x - p.x, z - p.z)
        }
      }
      const dt = t - (last ?? t)
      gaze = angMix(gaze, angle, dt < 0 ? 1 : 1 - Math.exp(-Math.min(dt, 0.25) * 3.2))
      last = t
    }
    const yaw = yard ? gaze : vault ? -0.46 : -0.63 - 0.34 * stride - 0.48 * ease(1.12, 1.88, crossing)
    const c = Math.cos(yaw),
      sn = Math.sin(yaw)
    const coord = (x, y, z) => xyz(p.x + x * c + z * sn, p.y + y + bounce, p.z + z * c - x * sn)
    const q = rotation(yaw)
    const box = (b, x, y, z, w, h, d, color, roll = 0) => {
      const v = coord(x, y, z)
      b.add(v.x, v.y, v.z, w, h, d, color, roll ? rotation(yaw, 0, roll) : q)
    }
    const part = (...args) => box(g, ...args)
    const lit = (...args) => box(l, ...args)
    // Lacquered shell, brass rim, pale chin and the red heart from the bell.
    part(0, 0.5, -0.03, 1.18, 0.53, 0.79, navy)
    part(0, 0.61, -0.012, 1.26, 0.346, 0.803, teal)
    part(0, 0.745, -0.036, 1.3, 0.115, 0.84, gold)
    part(0, 0.834, -0.064, 1.1, 0.141, 0.7, cap)
    part(0, 0.337, 0.09, 0.94, 0.167, 0.6, shell)
    part(0, 0.509, 0.403, 0.268, 0.24, 0.092, navy, Math.PI / 4)
    lit(0, 0.51, 0.463, 0.169, 0.174, 0.04, 0xff5250, Math.PI / 4)
    const blink = greet < 0.15 && t % 3.68 > 3.54
    for (const side of sides) {
      part(side * 0.54, 0.554, 0.379, 0.11, 0.177, 0.084, metal)
      lit(side * 0.412, 0.588, 0.407, 0.154, 0.048, 0.032, bright)
      lit(side * 0.066, 0.578, 0.47, 0.113, 0.112, 0.042, 0xff5250, Math.PI / 4)
      const up = 1.128 + side * 0.034 * arm + 0.04 * bow
      part(side * 0.265, 0.914, 0.152, 0.184, 0.334, 0.218, navy)
      part(side * 0.269, up, 0.171, 0.474, 0.486, 0.432, ink)
      part(side * 0.269, up, 0.218, 0.453, 0.457, 0.391, shell)
      part(side * 0.254, up - 0.012, 0.417, 0.335, 0.343, 0.065, ink)
      const x = side * 0.248 - 0.037
      if (greet > 0.07 && bow > 0.1) {
        for (const k of sides) lit(x + k * 0.047, up, 0.457, 0.144, 0.051, 0.03, bright, -0.65 * k)
      } else {
        lit(x, up - 0.013, 0.457, 0.146, blink ? 0.028 : 0.214, 0.042, bright)
        if (!blink) lit(x - 0.04, up + 0.05, 0.481, 0.062, 0.072, 0.03, 0xffffff)
      }
      part(side * 0.26, up + 0.247, 0.148, 0.247, 0.059, 0.258, gold)
      for (let j = -1; j <= 1; j++) {
        const stroke = beat + j * 1.54 + (side < 0 ? Math.PI : 0)
        const k = stride * Math.sin(stroke)
        const x = side * (0.728 - 0.068 * Math.abs(j)) + k * 0.126
        const z = j * 0.299 - 0.015 + stride * 0.094 * Math.sin(stroke + 1)
        const h = 0.073 + stride * Math.max(0, Math.cos(stroke)) * 0.151 - bounce
        g.bar(coord(side * 0.427, 0.324, j * 0.214), coord(x, 0.268, z), 0.151, 0.168, teal)
        g.bar(coord(x, 0.3, z), coord(x + 0.055 * side, h, z), 0.145, 0.14, navy)
        part(x + 0.056 * side, h, z, 0.212, 0.138, 0.204, ink)
      }
    }
    // A two-link swing with a wrist and opening pincers. Sweep the
    // raised claw past the eye line, with a small follow-through at the tips.
    const wrist = -0.34 + arm * (0.34 + wave * 0.64)
    const elbow = coord(-0.839, 0.488 + 0.344 * arm, 0.22)
    const hx = -0.858 - 0.474 * Math.cos(0.39 + arm * (0.855 + wave * 0.49))
    const hy = 0.488 + 0.344 * arm + 0.474 * Math.sin(0.39 + arm * (0.855 + wave * 0.49))
    g.bar(coord(-0.539, 0.556, 0.124), elbow, 0.194, 0.177, metal)
    g.bar(elbow, coord(hx, hy, 0.254), 0.165, 0.179, peach)
    part(-0.839, 0.488 + 0.344 * arm, 0.235, 0.218, 0.208, 0.202, gold)
    part(hx, hy, 0.263, 0.442, 0.319, 0.337, red, wrist)
    for (const k of sides) {
      const spread = 0.129 + 0.051 * arm * (1 + wave)
      const dx = k * spread
      part(
        hx + dx * Math.cos(wrist) - 0.21 * Math.sin(wrist),
        hy + dx * Math.sin(wrist) + 0.21 * Math.cos(wrist),
        0.269,
        0.169,
        0.293,
        0.257,
        peach,
        wrist - k * (0.26 + 0.24 * wave * arm),
      )
    }
    // The lantern is held upright through the scuttle. The staff moves
    // with the pincer and travels clear of the keeper's feet.
    const x = 1.03,
      h = 1.452 + 0.078 * arm + 0.038 * stride * Math.sin(beat - 0.52),
      z = 0.144
    g.bar(coord(0.526, 0.499, 0.131), coord(x, 0.636, 0.16), 0.21, 0.189, metal)
    part(x, h * 0.468, z, 0.11, h * 0.825, 0.11, navy)
    part(x, h * 0.083, z, 0.155, 0.18, 0.166, gold)
    part(x, 0.623, z, 0.304, 0.284, 0.318, red)
    part(x, 0.677, z + 0.163, 0.347, 0.139, 0.103, peach)
    part(x, h - 0.341, z, 0.243, 0.183, 0.24, teal)
    part(x, h - 0.259, z, 0.54, 0.103, 0.511, navy)
    part(x, h - 0.209, z, 0.47, 0.065, 0.481, gold)
    lit(x, h, z, 0.39, 0.403, 0.382, 0xffd04c)
    lit(x, h, z, 0.273, 0.35, 0.402, 0xfffcac)
    lit(x, h, z, 0.409, 0.357, 0.26, 0xfff3ab)
    for (const i of sides) for (const k of sides) part(x + i * 0.19, h, z + k * 0.186, 0.045, 0.452, 0.048, metal)
    part(x, h + 0.23, z, 0.521, 0.084, 0.526, gold)
    part(x, h + 0.307, z, 0.413, 0.113, 0.42, teal)
    part(x, h + 0.381, z, 0.23, 0.076, 0.222, navy)
    lit(x, h + 0.469, z, 0.119, 0.123, 0.11, 0xffdc72, 0.785)
    halo.position.copy(coord(x, h, z))
    halo.scale.setScalar(1.88 + 0.33 * arm + 0.102 * Math.sin(4 * t))
    pool.position.copy(coord(x, 0.03 - bounce, z))
    pool.scale.setScalar(2.01 + 0.33 * arm)
    for (let j = 0; j < 5; j++) {
      const u = (0.58 * t + 0.217 * j) % 1
      const r = 0.26 + 0.061 * j
      const m = 0.057 * Math.sin(u * Math.PI)
      lit(
        x + Math.cos(t * 1.83 + 3 * j) * r,
        h - 0.17 + 0.94 * u,
        z + Math.sin(t * 1.83 + 3 * j) * r,
        m,
        m,
        m,
        0xffe695,
        0.785,
      )
    }
  }
}
