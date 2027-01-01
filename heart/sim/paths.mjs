// Field decisions are made from the Heart's outputs. No saved flags or
// lesson counts grant a route. Inspecting a plan never alters the network.
import { feel } from './personality.mjs'
import { clamp } from './parts.mjs'

export const observations = {
  drain: 5, // the gold beacon beyond moving teeth
  arch: 3, // setting out from the builder with a target in sight
  stairs: 9, // gold plate above the drop
  drive: 12, // gears still turning at a cliff
  signal: 9, // the drive has stopped and the gold signal is lit
  keeper: 24, // a second creature on the rim
  sky: 8,
  passage: 17, // the spark shines as the keeper waves at the taller entrance
  socket: 12,
  pair: 34,
}

export function plan(net, place, mask = observations[place]) {
  return readChoice(place, mask, feel(net, mask).values)
}
// The journal can replay the same calculation with just one tendency
// neutralized to check whether it actually explains the chosen route.
export function readChoice(place, mask, values) {
  const [nerve, interest, bond, social] = values
  const caution = 0.5 - nerve,
    investigate = interest - 0.5,
    company = bond - 0.5
  const study = investigate + 0.32 * caution
  const pause = caution + 0.24 * company - 0.12 * investigate
  let path, preference
  switch (place) {
    case 'arch':
      path = company + 0.47 * caution - 0.3 * investigate > 0.195 ? 'together' : 'alone'
      break
    case 'drain':
      path = study > 0.18 ? 'release' : pause > 0.16 ? 'patience' : 'weave'
      break
    case 'stairs':
      path = pause + 0.72 * investigate > 0.16 ? 'switchback' : 'scramble'
      break
    case 'drive':
      path = study > 0.19 ? 'brake' : 'clock'
      break
    case 'keeper':
      path = social - 0.5 + 0.18 * investigate + 0.15 * company > 0.185 ? 'duet' : 'solo'
      break
    case 'signal':
      path = pause < -0.13 ? 'sprint' : 'hesitate'
      break
    case 'sky':
      path = pause + 0.9 * investigate > 0.163 ? 'thermal' : 'direct'
      break
    case 'passage':
      // The signal at each entrance waxes and wanes. A small preference
      // changes sign as the keeper waves and the gold spark flashes.
      preference = investigate + (social - 0.5) * 0.96 - 0.14 * company + 0.13 * caution
      path = Math.abs(preference) < lureStrength ? 'compare' : preference > 0 ? 'vent' : 'duct'
      break
    case 'socket':
      path = pause + 0.81 * investigate > 0.16 ? 'spiral' : 'ascend'
      break
    case 'pair':
      path = company + 0.31 * caution - 0.16 * investigate < -0.17 ? 'lead' : 'match'
      break
    default:
      throw Error('Unknown observation')
  }
  return { mask, path, values, pause, preference }
}

// An impulsive start and hesitation are separate predictions. Training
// courage here can generalize to the moving gears, sometimes disastrously.
export function crossing(net, observe = plan) {
  const drive = observe(net, 'drive')
  const light = observe(net, 'signal')
  const keeper = observe(net, 'keeper')
  const route = keeper.path === 'duet' ? 'duet' : drive.path
  const rush = clamp((-drive.pause - 0.18) * 10.8, 0, 1)
  const delay = clamp(1.35 + 5.3 * light.pause, 0.03, 2.15)
  const pace = clamp(0.72 - 1.13 * light.pause, 0.46, 1)
  return { route, rush, delay, pace }
}

// Field geometry. The visible pads and updrafts share these coordinates.
export const lureStrength = 0.105
export const lure = t => Math.sin(t * Math.PI * 0.96)
export const guide = { x: 2.3, y: 9.6, z: -143.2 }
export const gleam = { x: -5, y: 10.98, z: -143.68 }
export const brakePad = { x: -1.93, y: 0, z: 5.85 }
export const lockDepth = (start, t) => (start == null ? 0 : clamp((t - start) / 0.9, 0, 1))
export const windLine = [
  { x: -5.42, z: -76, y: 8.9 },
  { x: -6.19, z: -88, y: 11.7 },
  { x: -4.64, z: -99, y: 13.3 },
]
export const rings = [
  { x: 4.24, z: -138.1, y: 12.74 },
  { x: 3.77, z: -145.6, y: 15.5 },
  { x: 7.53, z: -150.74, y: 18.1 },
]
export function risingAir(sources, p) {
  let lift = 0
  for (const source of sources) {
    const radius = sources === rings ? 2.42 : 5.5
    const dx = (p.x - source.x) / radius,
      dz = (p.z - source.z) / (radius * 1.48)
    const high = clamp((source.y + 1.8 - p.y) / 2, 0, 1)
    lift = Math.max(lift, high * (1 - dx * dx - dz * dz))
  }
  return lift
}
