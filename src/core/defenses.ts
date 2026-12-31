/** What heroes can buy between waves. Each stands on a marked spot and can be made better twice. */
export type DefenseKind = 'ballista' | 'cauldron' | 'stakes' | 'font' | 'gate' | 'beacon'
export interface Defense {
  kind: DefenseKind
  name: string
  about: string
  /** Coins for the first level; each after costs twice the last. For the gate and the beacon, coins for mending all of it. */ cost: number
  levels: number
  reach: number
  every: number
  power: number
}
export const DEFENSES: Record<DefenseKind, Defense> = {
  ballista: {
    kind: 'ballista',
    name: 'Ballista',
    about: 'Shoots by itself, straight through whoever is in the way',
    cost: 110,
    levels: 3,
    reach: 52,
    every: 3,
    power: 62,
  },
  cauldron: {
    kind: 'cauldron',
    name: 'Fire cauldron',
    about: 'Pours fire on a crowd below',
    cost: 130,
    levels: 3,
    reach: 5.5,
    every: 11,
    power: 52,
  },
  stakes: {
    kind: 'stakes',
    name: 'Stakes',
    about: 'Slows and hurts whoever climbs through',
    cost: 60,
    levels: 3,
    reach: 2.9,
    every: 0.5,
    power: 6,
  },
  font: {
    kind: 'font',
    name: 'Healing font',
    about: 'Heals heroes who stand near it',
    cost: 90,
    levels: 3,
    reach: 5,
    every: 0,
    power: 6,
  },
  gate: { kind: 'gate', name: 'Gate', about: 'Mends the gate', cost: 120, levels: 0, reach: 0, every: 0, power: 0 },
  beacon: {
    kind: 'beacon',
    name: 'Beacon',
    about: 'Mends the beacon',
    cost: 160,
    levels: 0,
    reach: 0,
    every: 0,
    power: 0,
  },
}
export const DEFENSE_KINDS = Object.keys(DEFENSES) as DefenseKind[]
export const costOf = (kind: DefenseKind, level: number) => Math.round((DEFENSES[kind].cost * 2 ** level) / 5) * 5
