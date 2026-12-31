/** Everyone who comes at the walls. */
export type FoeId =
  'runt' | 'goblin' | 'archer' | 'bat' | 'sapper' | 'rider' | 'shaman' | 'brute' | 'ogre' | 'troll' | 'giant'
export interface Foe {
  id: FoeId
  name: string
  health: number
  speed: number
  /** Half its width, and how tall it stands, in meters. */
  radius: number
  tall: number
  /** Hits this strong stop it in its tracks. */
  poise: number
  /** Seconds it shows what it is about to do, and rests afterwards. */
  wind: number
  rest: number
  reach: number
  arc: number
  damage: number
  shove: number
  /** Too big to be thrown about, and its blows shake the ground. */
  big?: boolean
  /** Shoots from this far away. */
  range?: number
  /** The share of a hit from in front that gets past its shield, until something heavy breaks it. The berserker's work. */
  shield?: number
  /** The share of a hit that gets through its stone skin, until heavy blows crack it. Magic goes straight through. */
  stone?: number
  /** Meters up that it flies, where only shots reach it. The ranger's work. */
  fly?: number
  /** Everyone this near it is warded, which only the rogue's blades cut through. */
  ward?: number
  /** Coins every hero gets when it falls. */
  coins: number
  /** Meters at which a hero draws it off its way to the beacon. */
  sight: number
  /** Runs in and blows up. Shot on the way, it takes its friends with it. */
  bomb?: number
  /** Said the first time one comes. */
  hint?: string
  /** The same, where there is no gate for them to go for. */
  open?: string
}
/** What to say of a foe that nobody here has met yet. */
export const hintOf = (f: Foe, gate: boolean) => (gate ? f.hint : (f.open ?? f.hint))
export const FOES: Record<FoeId, Foe> = {
  runt: {
    id: 'runt',
    name: 'Runt',
    health: 15,
    speed: 6,
    radius: 0.24,
    tall: 0.85,
    poise: 1,
    wind: 0.35,
    rest: 0.8,
    reach: 1.4,
    arc: 1,
    damage: 5,
    shove: 0.5,
    coins: 0.5,
    sight: 6,
    hint: 'Runts come in swarms. The wizard’s spells clear them fastest',
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    health: 44,
    speed: 5.1,
    radius: 0.38,
    tall: 1.35,
    poise: 8,
    wind: 0.5,
    rest: 0.6,
    reach: 1.9,
    arc: 0.9,
    damage: 12,
    shove: 2,
    coins: 1,
    sight: 9,
  },
  archer: {
    id: 'archer',
    name: 'Goblin archer',
    health: 32,
    speed: 4.4,
    radius: 0.36,
    tall: 1.35,
    poise: 6,
    wind: 0.95,
    rest: 1.5,
    reach: 0,
    arc: 0,
    damage: 10,
    shove: 1.5,
    range: 17,
    coins: 2,
    sight: 21,
  },
  bat: {
    id: 'bat',
    name: 'Cave bat',
    health: 40,
    speed: 8.5,
    radius: 0.55,
    tall: 0.8,
    poise: 10,
    wind: 0.75,
    rest: 2.6,
    reach: 1.7,
    arc: 2,
    damage: 13,
    shove: 2,
    fly: 4.6,
    coins: 2,
    sight: 400,
    hint: 'Bats stay out of reach. The ranger’s arrows bring them down',
  },
  sapper: {
    id: 'sapper',
    name: 'Bomb carrier',
    health: 34,
    speed: 5.4,
    radius: 0.38,
    tall: 1.9,
    poise: 20,
    wind: 0.7,
    rest: 0,
    reach: 2.2,
    arc: 3.2,
    damage: 48,
    shove: 14,
    coins: 2,
    sight: 3,
    bomb: 340,
    hint: 'Bomb carriers go for the gate. Shoot them while they’re among their friends',
    open: 'Bomb carriers run at you and blow up. Shoot them while they’re among their friends',
  },
  rider: {
    id: 'rider',
    name: 'Wolf rider',
    health: 72,
    speed: 8.2,
    radius: 0.55,
    tall: 1.75,
    poise: 26,
    wind: 0.45,
    rest: 0.8,
    reach: 2.3,
    arc: 0.8,
    damage: 15,
    shove: 4,
    coins: 2,
    sight: 15,
    hint: 'Wolf riders are fast. Block, or trap them in a snare',
  },
  shaman: {
    id: 'shaman',
    name: 'Shaman',
    health: 85,
    speed: 3.6,
    radius: 0.4,
    tall: 1.6,
    poise: 14,
    wind: 1.1,
    rest: 2.4,
    reach: 0,
    arc: 0,
    damage: 15,
    shove: 3,
    range: 21,
    ward: 7.5,
    coins: 5,
    sight: 24,
    hint: 'A shaman wards everyone near it. Only the rogue’s blades cut through',
  },
  brute: {
    id: 'brute',
    name: 'Shield brute',
    health: 130,
    speed: 3.3,
    radius: 0.55,
    tall: 2,
    poise: 40,
    wind: 0.75,
    rest: 0.9,
    reach: 2.4,
    arc: 1,
    damage: 24,
    shove: 8,
    shield: 0.12,
    coins: 4,
    sight: 8,
    hint: 'Brutes hide behind shields. The berserker’s heavy blow breaks them',
  },
  ogre: {
    id: 'ogre',
    name: 'Ogre',
    health: 380,
    speed: 3.4,
    radius: 0.95,
    tall: 3.1,
    poise: 1e9,
    wind: 0.95,
    rest: 1.1,
    reach: 3.7,
    arc: 1.2,
    damage: 32,
    shove: 11,
    big: true,
    coins: 8,
    sight: 9,
  },
  troll: {
    id: 'troll',
    name: 'Crag troll',
    health: 620,
    speed: 2.8,
    radius: 1.15,
    tall: 3.9,
    poise: 1e9,
    wind: 1.05,
    rest: 1.3,
    reach: 4.6,
    arc: 1,
    damage: 42,
    shove: 13,
    big: true,
    stone: 0.35,
    coins: 12,
    sight: 9,
    hint: 'Trolls have stone skin. The berserker cracks it, and magic goes through it',
  },
  giant: {
    id: 'giant',
    name: 'Mountain giant',
    health: 2400,
    speed: 2.6,
    radius: 2.1,
    tall: 7.4,
    poise: 1e9,
    wind: 1.35,
    rest: 1.5,
    reach: 7.6,
    arc: 1,
    damage: 55,
    shove: 17,
    big: true,
    stone: 0.35,
    coins: 50,
    sight: 11,
    hint: 'A mountain giant! Crack its skin, then everybody at once',
  },
}
export const FOE_IDS = Object.keys(FOES) as FoeId[]
/**
 * Who comes in a wave, in the order they arrive: swarms of small ones all the way through, with the big ones among them.
 * `fliers` is how hard the wave is for those that fly, where that is not `n`.
 */
export function wave(n: number, strength: number, giants: number, fliers = n): FoeId[] {
  const some = (v: number) => Math.max(1, Math.round(v * strength)),
    from = (first: number, v: number) => (n < first ? 0 : some(v))
  const count: Record<FoeId, number> = {
    runt: some(7 + n * 5),
    goblin: some(5 + n * 3),
    archer: from(2, n * 1.4),
    bat: from(3, fliers),
    sapper: from(3, n / 2),
    rider: from(4, n - 2),
    brute: from(3, n - 1),
    shaman: from(4, (n - 1) / 3),
    ogre: n < 2 ? 0 : Math.ceil(n / 2.5),
    troll: n < 4 ? 0 : Math.floor((n - 1) / 3),
    giant: giants,
  }
  // Everybody spread evenly over the wave, but the biggest wait until the others are busy.
  const late: Partial<Record<FoeId, number>> = { ogre: 0.25, troll: 0.4, giant: 0.55, shaman: 0.2 },
    out: { id: FoeId; when: number }[] = []
  for (const id of FOE_IDS)
    for (let i = 0; i < count[id]; i++) {
      const w = late[id] ?? 0
      out.push({
        id,
        when: w + (1 - w) * (id === 'runt' ? (Math.floor(i / 6) * 6) / count.runt : (i + 0.5) / count[id]),
      })
    }
  return out.sort((a, b) => a.when - b.when).map(o => o.id)
}
