import type { FoeId } from '../../core/horde.ts'

export type Three = [number, number, number]
/** Where each kind's pieces turn: hips and legs from the ground, the rest from the hips. blender/foes.py draws them about these. */
export type Piece =
  | 'body'
  | 'head'
  | 'armL'
  | 'armR'
  | 'legL'
  | 'legR'
  | 'muzzle'
  | 'tail'
  | 'tipL'
  | 'tipR'
  | 'hindL'
  | 'hindR'
  | 'plateL'
  | 'plateR'
export interface Rig {
  hips: number
  head: Three
  arm: Three
  leg: Three
  stride: number
  bits: number[]
  size: number
  /** How much bigger than it was modeled. */ scale: number
  /** Whose piece to borrow. */ use: Partial<Record<Piece, string>>
}
const GOB = {
    hips: 0.5,
    head: [0, 0.44, -0.04] as Three,
    arm: [0.27, 0.36, 0] as Three,
    leg: [0.11, 0.48, 0] as Three,
    stride: 3.6,
    size: 0.17,
    scale: 1,
  },
  BRUTE = {
    hips: 0.76,
    head: [0, 0.76, -0.04] as Three,
    arm: [0.45, 0.6, 0] as Three,
    leg: [0.17, 0.74, 0] as Three,
    stride: 2.4,
    size: 0.24,
    scale: 1,
  },
  TROLL = {
    hips: 1.3,
    head: [0, 1.5, -0.42] as Three,
    arm: [0.98, 1.18, 0] as Three,
    leg: [0.4, 1.25, 0] as Three,
    stride: 1.25,
    size: 0.42,
    scale: 1,
  }
const own = (id: string, legs = id): Rig['use'] => ({
  body: `${id}-body`,
  head: `${id}-head`,
  armL: `${id}-armL`,
  armR: `${id}-armR`,
  legL: `${legs}-leg`,
  legR: `${legs}-leg`,
})
export const RIGS: Record<FoeId, Rig> = {
  goblin: { ...GOB, bits: [0x6fa03a, 0x7a5a2e, 0x6fa03a, 0x6b4423], use: own('goblin') },
  runt: {
    ...GOB,
    scale: 0.62,
    size: 0.14,
    stride: 4.05,
    bits: [0xbdd83c, 0xc45725],
    use: own('runt', 'goblin'),
  },
  archer: { ...GOB, bits: [0x6fa03a, 0xa3201a, 0xa3201a, 0x6b4423], use: own('archer', 'goblin') },
  shaman: { ...GOB, scale: 1.08, bits: [0x5a3a7a, 0x7e57a6, 0xeadfc4, 0x6fa03a], use: own('shaman', 'goblin') },
  sapper: {
    ...GOB,
    bits: [0x6fa03a, 0x2b2f36, 0xa3201a, 0x2b2f36],
    use: { ...own('sapper', 'goblin'), armL: 'sapper-arm', armR: 'sapper-arm' },
  },
  rider: {
    ...GOB,
    hips: 0.66,
    head: [0, 0.78, 0.02],
    arm: [0.25, 0.7, 0.04],
    leg: [0.15, 0.62, -0.28],
    stride: 1.87,
    bits: [0x4c6076, 0x91adba, 0x77b743, 0xbf2336],
    use: {
      body: 'rider-body',
      head: 'rider-head',
      armL: 'goblin-armL',
      armR: 'rider-armR',
      legL: 'rider-leg',
      legR: 'rider-leg',
      muzzle: 'wolf-head',
      tail: 'wolf-tail',
      hindL: 'rider-leg',
      hindR: 'rider-leg',
    },
  },
  bat: {
    ...GOB,
    hips: 0.35,
    head: [0, 0.08, -0.36],
    arm: [0.16, 0.1, 0],
    stride: 0,
    bits: [0x40285c, 0x9f315d],
    use: { body: 'bat-body', head: 'bat-head', armL: 'bat-armL', armR: 'bat-armR', tipL: 'bat-tipL', tipR: 'bat-tipR' },
  },
  brute: { ...BRUTE, bits: [0x4f6b34, 0x6a7076, 0x6b4526, 0x8a4b28], use: own('brute') },
  ogre: {
    ...BRUTE,
    scale: 1.55,
    size: 0.33,
    stride: 1.6,
    arm: [0.5, 0.62, 0],
    bits: [0xb98a5e, 0xb98a5e, 0x6b4423, 0x6a7076],
    use: own('ogre', 'brute'),
  },
  troll: {
    ...TROLL,
    bits: [0x435963, 0x758a98, 0x4eced1, 0x4d7b2b],
    use: { ...own('troll'), plateL: 'troll-plateL', plateR: 'troll-plateR' },
  },
  giant: {
    ...TROLL,
    scale: 1.95,
    size: 0.7,
    stride: 0.72,
    bits: [0x37344b, 0x584c60, 0xff6019, 0xaf702e],
    use: { ...own('giant'), plateL: 'giant-plateL', plateR: 'giant-plateR' },
  },
}
export const PIECES: Piece[] = [
  'body',
  'head',
  'armL',
  'armR',
  'legL',
  'legR',
  'muzzle',
  'tail',
  'tipL',
  'tipR',
  'hindL',
  'hindR',
  'plateL',
  'plateR',
]
/** Room for each kind, where it is not many. */
export const SEVERAL: Partial<Record<FoeId, number>> = {
  bat: 24,
  sapper: 16,
  rider: 24,
  shaman: 8,
  brute: 20,
  ogre: 10,
  troll: 8,
  giant: 3,
}
