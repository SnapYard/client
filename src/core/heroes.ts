import type { Look } from './look.ts'
import { tidy } from './look.ts'

export type HeroId = 'rogue' | 'berserker' | 'ranger' | 'wizard'
/** One swing: seconds until it lands and until the next may start, meters it reaches, half the angle it covers, and what it does. */
export interface Blow {
  wind: number
  end: number
  reach: number
  arc: number
  damage: number
  shove: number
  /** Breaks through shields and knocks small foes over. */ heavy?: boolean
  /** Seconds the blade stops in whatever it hits. */ bite?: number
  /** How fast they still walk during it, as a share. */ pace?: number
}
export type SkillId =
  | 'vanish'
  | 'grapple'
  | 'smoke'
  | 'taunt'
  | 'leap'
  | 'rage'
  | 'volley'
  | 'snare'
  | 'hawkeye'
  | 'wave'
  | 'dome'
  | 'meteor'
export interface Cast {
  reach: number
  wide: number
}
/** The skills that go where you aim: how far off that may be, and how far around it they work, in meters. */
export const CASTS: Partial<Record<SkillId, Cast>> = {
  grapple: { reach: 30, wide: 0 },
  smoke: { reach: 14, wide: 6.5 },
  leap: { reach: 11, wide: 4.6 },
  volley: { reach: 34, wide: 4.6 },
  snare: { reach: 14, wide: 4.4 },
  meteor: { reach: 36, wide: 6.8 },
}
export interface Skill {
  id: SkillId
  name: string
  /** For a small round button, when the name is too long for one. */ short?: string
  about: string
  /** Seconds before it can be used again. The third is charged by fighting instead. */ wait: number
  /** Where this hero can put it, if not the same as everybody else. */ cast?: Cast
  /** What the button says while it lasts. */ during?: string
}
/** How far a skill goes and how wide it is, or null if it is not aimed. */
export const castOf = (s: Skill): Cast | null => s.cast ?? CASTS[s.id] ?? null
export interface Hero {
  id: HeroId | 'raider'
  name: string
  about: string
  /** What the others cannot do nearly so well. */
  needed: string
  health: number
  /** How fast they are, and the share of every blow that gets through their armor. */
  pace: number
  skin: number
  left: string
  right: string
  /** A shield all around from one tap: how long it lasts, and seconds from one tap to the next. */
  shield?: { time: number; wait: number }
  blows: Blow[]
  /** An overhead blow from the air. Only players do it: bots never leap at anybody. */
  plunge?: Blow
  skills: [Skill, Skill, Skill]
  look: Look
}
/** The wizard's own shield: how long one tap lasts, and seconds from one tap to the next. */
export const SHIELD = { time: 3, wait: 8 }
const FACE = {
  gaze: 'bright',
  brows: 'soft',
  mouth: 'calm',
  marks: 'none',
  eyes: 'none',
  emblem: 'none',
  hair: 'none',
  beard: 'none',
  head: 'none',
}
/** The four who defend together. There is always exactly one of each. */
/** A look written as words: the item, then its colors. */
const dress = (l: Record<string, string>) =>
  tidy(Object.fromEntries(Object.entries(l).map(([slot, words]) => [slot, words.split(' ')])))
export const HEROES: Hero[] = [
  {
    id: 'rogue',
    name: 'Rogue',
    about: 'Quick, sly and deadly from behind',
    needed: 'Cuts through shamans’ wards',
    health: 160,
    pace: 1.12,
    skin: 0.75,
    left: 'Daggers, double damage from behind',
    right: 'Parry',
    // Everybody's blows are slow enough to follow, and do more for it. The rogue's are still the quickest.
    blows: [
      { wind: 0.2, end: 0.46, reach: 2.5, arc: 1, damage: 26, shove: 1.5, bite: 0.05, pace: 0.7 },
      { wind: 0.2, end: 0.46, reach: 2.5, arc: 1, damage: 26, shove: 1.5, bite: 0.05, pace: 0.7 },
      { wind: 0.3, end: 0.7, reach: 2.8, arc: 1.1, damage: 46, shove: 4, bite: 0.08, pace: 0.65 },
    ],
    skills: [
      {
        id: 'vanish',
        name: 'Vanish',
        about: 'Enemies lose you for 6 seconds. Your next hit does triple',
        wait: 13,
        during: 'Triple hit',
      },
      { id: 'grapple', name: 'Grapple', about: 'Fly at an enemy and stab them, or to where you aim', wait: 7 },
      {
        id: 'smoke',
        name: 'Smoke bomb',
        short: 'Smoke',
        about: 'Enemies inside can’t find you and take double damage',
        wait: 0,
      },
    ],
    look: dress({
      ...FACE,
      skin: 'plain peach',
      head: 'hood forest brown',
      hair: 'curls chestnut',
      gaze: 'shifty',
      emblem: 'leaf gold',
      mouth: 'smirk',
      marks: 'freckles',
      shirt: 'tunic forest tan',
      trousers: 'plain brown tan',
      boots: 'plain brown',
      gloves: 'gloves brown',
      arms: 'bracers brown tan',
      back: 'short forest gold',
      held: 'longknives white forest',
    }),
  },
  {
    id: 'berserker',
    name: 'Berserker',
    about: 'Holds the line and never backs down',
    needed: 'Breaks shields and cracks stone skin',
    health: 210,
    pace: 0.94,
    skin: 0.8,
    left: 'Great axe, hits everyone in front',
    right: 'Block',
    blows: [
      { wind: 0.34, end: 0.76, reach: 3.3, arc: 1.5, damage: 42, shove: 5, bite: 0.07, pace: 0.6 },
      { wind: 0.34, end: 0.76, reach: 3.3, arc: 1.5, damage: 42, shove: 5, bite: 0.07, pace: 0.6 },
      { wind: 0.5, end: 1.06, reach: 3.5, arc: 1.1, damage: 76, shove: 9, heavy: true, bite: 0.12 },
    ],
    skills: [
      {
        id: 'taunt',
        name: 'War cry',
        about: 'Enemies nearby come for you, and you shrug off half',
        wait: 13,
        during: 'Half harm',
      },
      {
        id: 'leap',
        name: 'Leap slam',
        short: 'Slam',
        about: 'Jump to where you aim and flatten what is there',
        wait: 9,
      },
      { id: 'rage', name: 'Rage', about: 'Swing faster, heal a little and never stagger', wait: 0, during: 'Rage' },
    ],
    look: dress({
      ...FACE,
      skin: 'plain porcelain',
      head: 'viking steel gold',
      beard: 'plaits ginger',
      hair: 'braids ginger gold',
      brows: 'bushy ginger',
      marks: 'warpaint maroon',
      gaze: 'fierce',
      mouth: 'gritted',
      shirt: 'tunic maroon brown',
      trousers: 'plain dark-gray brown',
      boots: 'plain brown',
      gloves: 'gloves brown',
      chest: 'plate steel gold',
      shoulders: 'fur brown tan',
      arms: 'gauntlets steel gold',
      legs: 'kilt brown maroon',
      held: 'titanaxe maroon gold',
    }),
  },
  {
    id: 'ranger',
    name: 'Ranger',
    about: 'Strikes from afar, and handy up close',
    needed: 'Brings down bats and archers',
    health: 145,
    pace: 1.03,
    skin: 0.95,
    left: 'Bow, hold to draw',
    right: 'Sword',
    blows: [
      { wind: 0.28, end: 0.64, reach: 2.9, arc: 1.15, damage: 36, shove: 4, bite: 0.06, pace: 0.65 },
      { wind: 0.28, end: 0.66, reach: 2.9, arc: 1.15, damage: 38, shove: 5, bite: 0.06, pace: 0.65 },
    ],
    skills: [
      { id: 'volley', name: 'Volley', about: 'Arrows rain down where you aim', wait: 11 },
      { id: 'snare', name: 'Snare', about: 'A trap that holds everyone who steps in', wait: 12 },
      {
        id: 'hawkeye',
        name: 'Hawk-eye',
        about: 'Every arrow is quick, strong and goes straight through',
        wait: 0,
        during: 'Hawk-eye',
      },
    ],
    look: dress({
      ...FACE,
      skin: 'plain honey',
      hair: 'long dark-brown',
      beard: 'full dark-brown',
      brows: 'thin dark-brown',
      gaze: 'iris green',
      head: 'none',
      shirt: 'jacket forest tan',
      trousers: 'plain dark-gray black',
      boots: 'plain black',
      gloves: 'gloves brown',
      chest: 'harness brown steel',
      shoulders: 'mantle brown forest',
      arms: 'bracers brown tan',
      legs: 'greaves dark-gray steel',
      back: 'quiver brown red',
      held: 'hunter brown gold',
    }),
  },
  {
    id: 'wizard',
    name: 'Wizard',
    about: 'Shields friends and sweeps away crowds',
    needed: 'Clears swarms, burns through stone',
    health: 110,
    pace: 0.98,
    skin: 1.05,
    left: 'Staff bolts, hold to keep firing',
    right: 'Magic shield, one tap, 3 seconds',
    shield: SHIELD,
    blows: [],
    skills: [
      { id: 'wave', name: 'Shockwave', short: 'Shock', about: 'Hurls everyone near you away', wait: 9 },
      { id: 'dome', name: 'Shield dome', short: 'Dome', about: 'Stops arrows and heals friends inside', wait: 18 },
      { id: 'meteor', name: 'Meteor', about: 'Exactly what it sounds like', wait: 0 },
    ],
    look: dress({
      ...FACE,
      skin: 'plain porcelain',
      head: 'wizard teal gold',
      hair: 'long snow',
      beard: 'long snow',
      brows: 'bushy snow',
      gaze: 'iris sky',
      marks: 'wrinkles',
      shirt: 'robe teal gold',
      trousers: 'plain teal teal',
      gloves: 'bare',
      legs: 'robe teal gold',
      back: 'stars teal gold',
      held: 'staff ice-glow gold',
    }),
  },
]
/** The four players of capture the flag, by the color of their fort. */
export const COLORS = [
  { name: 'Blue', dye: 'blue', dark: 'navy', hex: 0x2f86ea },
  { name: 'Red', dye: 'red', dark: 'maroon', hex: 0xe8382a },
  { name: 'Green', dye: 'green', dark: 'forest', hex: 0x35b552 },
  { name: 'Yellow', dye: 'yellow', dark: 'brown', hex: 0xf9c11c },
] as const
/** What everybody plays in capture the flag. The four forts share the same kit, with their own colors and crests. */
export const RAIDERS: Hero[] = COLORS.map(({ name, dye, dark }, i) => ({
  id: 'raider',
  name,
  about: 'Everyone has the same sword, shield and skills',
  needed: '',
  health: 160,
  pace: 1.04,
  skin: 1,
  left: 'Sword',
  right: 'Shield, one tap',
  shield: { time: 1.5, wait: 6 },
  // Slow enough to see coming and to answer, with a sword to match.
  blows: [
    { wind: 0.34, end: 0.78, reach: 3, arc: 1.15, damage: 16, shove: 3, bite: 0.08, pace: 0.72 },
    { wind: 0.34, end: 0.78, reach: 3, arc: 1.15, damage: 16, shove: 3, bite: 0.08, pace: 0.72 },
    { wind: 0.5, end: 1.1, reach: 3.2, arc: 1, damage: 28, shove: 9, bite: 0.13, pace: 0.6 },
  ],
  // Hits hardest, but only what is right in front, and leaves you open for longest.
  plunge: { wind: 0.42, end: 1.35, reach: 3.1, arc: 0.55, damage: 40, shove: 8, bite: 0.16, pace: 0.8 },
  skills: [
    { id: 'grapple', name: 'Grapple', about: 'Fly to wherever you are aiming', wait: 8 },
    {
      id: 'snare',
      name: 'Snare',
      about: 'A trap that holds whoever steps in',
      wait: 12,
      cast: { reach: 12, wide: 2.6 },
    },
    { id: 'wave', name: 'Shockwave', short: 'Shock', about: 'Hurls everyone near you away', wait: 0 },
  ],
  look: dress({
    ...FACE,
    skin: 'plain peach',
    gaze: 'fierce',
    mouth: 'gritted',
    brows: 'angry',
    head: `spartan steel ${dye}`,
    emblem: `${['lion', 'dragon', 'leaf', 'sun'][i]} ${i === 3 ? 'brown' : 'gold'}`,
    shirt: `tunic ${dye} gold`,
    trousers: `plain ${dark} ${dye}`,
    boots: 'plain brown',
    gloves: 'gloves brown',
    chest: 'plate steel gold',
    shoulders: `round ${dye} gold`,
    arms: 'bracers brown gold',
    legs: `kilt ${dye} ${dark}`,
    back: `knightcape ${dye} gold`,
    held: `broad white ${dye}`,
  }),
}))
/** Everything that a hero can be told of as using: the skills of them all, and the shield of those who have one. */
export const USES: ReadonlySet<string> = new Set(
  [...HEROES, ...RAIDERS].flatMap(h => [...h.skills.map(s => s.id), ...(h.shield ? ['shield'] : [])]),
)
/** Which blow the one from the air counts as, after the three on foot. */
export const PLUNGE = 3
export const blowOf = (h: Hero, n: number): Blow => (n === PLUNGE && h.plunge) || h.blows[n] || h.blows[0]
export const heroOf = (id: HeroId) => HEROES.find(h => h.id === id)!
/** What the ranger's bow does, from barely drawn to fully drawn, and how long drawing takes. */
export const BOW = { time: 0.85, least: 12, most: 50, slow: 24, fast: 52 }
/** Rage gives back a share of the harm done, but only so much a second however many are hit. */
export const RAGE = { share: 0.1, most: 6 }
/** The stab at the end of a rogue's grapple. */
export const STAB = { reach: 2.7, damage: 40 }
export const BOLT = { damage: 17, every: 0.4, speed: 30, splash: 1.5 }
