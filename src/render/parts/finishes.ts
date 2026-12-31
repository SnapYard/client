import * as THREE from 'three'
import { COLORS, type PartDef } from '../../core/catalog.ts'
import { inWind } from '../alive.ts'
import { flameMaterial } from '../fire.ts'
import type { Assets } from '../assets.ts'
import { plastic } from '../shaders.ts'
import { castingMaterials } from './casting.ts'
import { heartMaterial } from './hearts.ts'

export type MaterialSet = Record<string, THREE.Material> & {
  field: THREE.Material & { phase: THREE.Uniform<number> }
  molten: THREE.Material & { time: THREE.Uniform<number> }
}
/** One material per finish. `plastic` takes the part's color from each instance. */
export function partMaterials(a: Assets): MaterialSet {
  const make = (name: string, o: Partial<Parameters<typeof plastic>[0]> = {}) =>
    plastic({ name, detail: a.plastic, worn: true, ...o })
  const phase = new THREE.Uniform(0)
  const glow = make('glow', { color: 0xffffff, roughness: 0.3, shine: true }) as THREE.MeshPhysicalMaterial
  // The same light as in the islands' whole buildings: see `beacon` in world.ts.
  const lamp = make('lamp', { color: 0xffe9a8, roughness: 0.6 }) as THREE.MeshPhysicalMaterial
  lamp.emissive.set(0xffc860)
  lamp.emissiveIntensity = 3
  const ember = make('ember', { color: 0xe83c08, roughness: 0.7 }) as THREE.MeshPhysicalMaterial
  ember.emissive.set(0xff3200)
  ember.emissiveIntensity = 1.15
  const coals = make('coals', { color: 0xff9a30, roughness: 0.7 }) as THREE.MeshPhysicalMaterial
  coals.emissive.set(0xff7a12)
  coals.emissiveIntensity = 1.9
  /** Cloth in the finish of something else. It is never worn: its fourth channel says how far it may move, as alive.ts writes it. */
  const cloth = (name: string, m: THREE.Material) => inWind(Object.assign(m, { name, side: THREE.DoubleSide }), true),
    gold = (o = {}) => make('spring', { color: 0xffaa18, metalness: 0.4, roughness: 0.3, ...o }),
    pale = (o = {}) => make('panel', { color: 0xfff7e4, roughness: 0.3, wear: 0.3, ...o }),
    blue = (o = {}) => make('enamel', { color: 0x19456c, roughness: 0.132, metalness: 0.35, wear: 0.16, ...o }),
    hung = { worn: false }
  return {
    flame: flameMaterial(),
    cloth: cloth('cloth', make('plastic', hung)),
    'cloth-spring': cloth('cloth-spring', gold(hung)),
    'cloth-panel': cloth('cloth-panel', pale(hung)),
    'cloth-enamel': cloth('cloth-enamel', blue(hung)),
    flag: cloth('flag', make('plastic', hung)),
    'flag-spring': cloth('flag-spring', gold(hung)),
    'flag-panel': cloth('flag-panel', pale(hung)),
    'flag-enamel': cloth('flag-enamel', blue(hung)),
    'flag-russet': cloth('flag-russet', make('russet', { color: 0xa8481c, roughness: 0.7, ...hung })),
    'flag-soft': cloth('flag-soft', make('soft', { color: 0x24262a, roughness: 0.62, ...hung })),
    lamp,
    // What a forge makes: gunmetal, a fire seen through a grate, and oiled deck timber.
    iron: make('iron', { color: 0x4a4e55, metalness: 0.72, roughness: 0.4, wear: 1.5 }),
    ember,
    coals,
    timber: make('timber', { color: 0x7d5a3a, roughness: 0.6, wear: 1.3 }),
    enamel: blue(),
    // The back and the wings of a kestrel, on the Windhover.
    russet: make('russet', { color: 0x8f3f1b, roughness: 0.34, wear: 0.6 }),
    brake: make('brake', { color: 0xcb1a09 }),
    go: Object.assign(make('go', { color: 0x2ec75c }), {
      emissive: new THREE.Color(0x36f971),
      emissiveIntensity: 2.9,
    }),
    plastic: make('plastic'),
    clear: make('clear', { clear: true, color: 0xc5dfed }),
    glass: make('glass', { clear: true, color: 0x628fa4 }),
    metal: make('metal', { color: 0xb5bdc5, metalness: 0.89, roughness: 0.275, wear: 1.6 }),
    chrome: make('chrome', { color: 0xe8eaec, metalness: 1, roughness: 0.09, wear: 0.4 }),
    panel: pale(),
    dark: make('dark', { color: 0x1c222d, roughness: 0.34 }),
    soft: make('soft', { color: 0x24262a, roughness: 0.62 }),
    rubber: make('rubber', { color: 0x22242b, roughness: 0.6, wear: 0.7 }),
    spring: gold(),
    // Gilding. It is nearly all reflection: what stands around it is what it looks like.
    gold: make('gold', { color: 0xffb23c, metalness: 0.92, roughness: 0.24, wear: 0.6 }),
    glow,
    ...castingMaterials(a),
    heart: heartMaterial(),
    field: Object.assign(make('field', { roughness: 0.3, wear: 0.2, shine: true, phase }), { phase }),
  }
}
export const TINTS = COLORS.map(c => new THREE.Color(c.hex))
export const WHITE = new THREE.Color(0xffffff),
  TAIL = new THREE.Color(0xff1405).multiplyScalar(1.3),
  HEAD = new THREE.Color(0xfff0cf).multiplyScalar(2.6),
  MOTOR = new THREE.Color(0x35d0ff).multiplyScalar(1.6)
/** Whether what glows on a piece is a field, which the simulation lights and moves: antigravity cores and hover pads. */
export const hasField = (d: PartDef) => !!(d.gravity || d.hover)
/** A field, off and on. */
export const COLD = new THREE.Color(0x0c2530),
  FIELD = new THREE.Color(0x0098ff).multiplyScalar(2.2)

/** Whether a finish shows the color that the player gave the piece, or the light of it. */
export const isTinted = (name: string) =>
  ['plastic', 'clear', 'cloth', 'flag', 'cast', 'molten', 'forged', 'clay'].includes(name)

/** What a lit piece looks like in a picture. */
export const glowOf = (d: PartDef) => (hasField(d) ? FIELD : d.light === 'tail' ? TAIL : WHITE)
