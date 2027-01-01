// All of these beats are relative to a host event, not to frame count.
// Keep the same inflection on a little scout and a heavy dragon. The
// eyelid and tail can still speak on bodies with no articulated neck.
import { ease, clamp } from '../sim/parts.mjs'

const out = (x, a, b, c, d) => ease(a, b, x) * (1 - ease(c, d, x))
export function acting(sample) {
  const { mood, age: t = 0, held, nap = 0 } = sample
  if (!mood || (mood === 'calm' && !nap)) return
  const v = (sample.acting = {
    pitch: 0,
    tilt: 0,
    sweep: 0,
    lid: 0,
    wide: 0,
    chin: 0,
    glance: 0,
    wag: 0,
    arc: 0,
    lift: 0,
    flush: 0,
  })
  const envelope = out(t, 0, 0.16, 1.57, 2.45),
    pulse = Math.sin(t * 13.5)
  const bob = out(t, 0.02, 0.19, 0.27, 0.48)
  switch (mood) {
    case 'dancing': {
      const beat = t * 2,
        k = ease(0.19, 0.43, t),
        dip = Math.cos(beat * Math.PI * 2)
      const swing = Math.sin(beat * Math.PI),
        accent = beat % 8
      v.pitch = (0.11 - 0.18 * dip) * k
      v.sweep = 0.27 * swing * k
      v.tilt = (0.31 * Math.cos(beat * Math.PI) + 0.21 * out(accent, 5.6, 6, 6.7, 7)) * k
      v.chin = 0.46 * (1 - dip) * k
      v.lid = v.arc = out(accent, 2.82, 3.01, 3.57, 3.78)
      v.wag = 0.38 * k
      v.lift = 0.14 + 0.085 * dip
      break
    }
    case 'welcome':
    case 'excited': {
      const k = out(t, 0.02, 0.21, 1.15, 2.33)
      v.pitch = 0.26 * bob + 0.11 * k + 0.06 * k * pulse
      v.tilt = 0.19 * Math.sin(t * 6.7) * k
      v.chin = (0.42 + 0.31 * pulse) * k
      v.wag = 0.51 * k
      v.wide = 0.112 * k
      v.lift = 0.14 * k
      v.lid = out(t, 0.38, 0.45, 0.52, 0.59)
      break
    }
    case 'confused':
    case 'curious': {
      const doubt = mood === 'confused'
      const tilt = out(t, 0.06, 0.36, 0.78, 1.19) - 0.69 * out(t, 1.12, 1.39, 1.69, 2.22)
      v.tilt = (doubt ? 0.475 : 0.34) * tilt
      v.sweep = 0.29 * tilt
      v.glance = -0.1 * tilt
      v.wide = 0.093 * envelope
      v.pitch = envelope * (doubt ? 0.035 : 0.12) + 0.08 * tilt
      v.chin = 0.16 * envelope
      v.lid = out(t, 0.88, 0.95, 0.99, 1.08)
      v.wag = (doubt ? 0.036 : 0.138) * envelope
      break
    }
    case 'proud': {
      const k = out(t, 0.01, 0.25, 1.42, 2.24)
      v.pitch = k * 0.23 + 0.052 * Math.sin(t * 10.2) * envelope
      v.lift = k * 0.206
      v.wag = 0.36 * envelope
      v.lid = out(t, 0.31, 0.46, 0.66, 0.83)
      v.arc = v.lid
      v.wide = 0.063 * envelope
      break
    }
    case 'shy':
    case 'sheepish': {
      const peek = out(t, 0.89, 1.32, 1.82, 2.5)
      v.pitch = -0.25 * envelope + 0.12 * peek
      v.sweep = 0.23 * envelope - 0.37 * peek
      v.tilt = -0.18 * envelope
      v.glance = 0.126 * peek
      v.lid = out(t, 0, 0.14, 0.38, 0.69) + 0.42 * out(t, 0.74, 0.8, 0.84, 0.94)
      v.flush = 0.86 * envelope
      v.lift = -0.21 * envelope
      break
    }
    case 'affection': {
      const k = out(t, 0.05, 0.24, 1.46, 2.38)
      v.pitch = 0.14 * k + 0.1 * k * Math.sin(t * 9.27)
      v.tilt = 0.22 * k * Math.cos(t * 5.68)
      v.sweep = 0.15 * k * Math.sin(t * 7.2)
      v.lid = v.arc = out(t, 0.12, 0.27, 1.24, 1.47)
      v.flush = 0.92 * k
      v.chin = (0.32 + 0.142 * pulse) * k
      v.wag = 0.52 * k
      v.lift = 0.085 * k
      break
    }
    case 'surprised':
      v.wide = 0.128 * envelope
      v.pitch = 0.34 * bob + 0.082 * envelope
      v.chin = 0.66 * bob
      v.tilt = 0.19 * envelope
      break
    case 'sleepy': {
      const sleep = ease(0, 0.82, nap)
      const breath = Math.sin(2.16 * nap)
      v.lid = Math.max(sleep, 0.75 * out(t, 0.14, 0.37, 0.82, 1.12))
      v.pitch = (-0.22 + 0.026 * breath) * sleep + 0.18 * bob
      v.chin = 0.59 * out(t, 0.02, 0.46, 0.62, 0.9)
      v.tilt = -0.19 * sleep
      v.lift = -0.27 * sleep
      v.sweep = -0.12 * sleep
      break
    }
  }
  // When something is in the bite, respect the physical jaw constraint.
  if (held) {
    v.pitch *= 0.11
    v.tilt *= 0.22
    v.sweep *= 0.08
    v.chin = 0
  }
  v.lid = clamp(v.lid, 0, 1)
  sample.jaw = Math.max(sample.jaw, v.chin)
  sample.alert = Math.max(sample.alert || 0, v.wide * 5)
}
