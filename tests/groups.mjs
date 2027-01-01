// Which regression tests belong to which part of the game, so that a change to one island is checked by that island's tests alone.
// A test file in this folder or a scene that no group lists is the engine's: a new one needs no line here. List it only if it is about one
// island, playing together (`online`) or fighting (`battle`), and in one group only: tests/groups.test.ts says so when it is in two.
// One name to a line, in alphabetical order: then two people who each add a test seldom touch the same line.
//   npm run groups                     the groups, and how much is in each
//   npm run groups -- changed          the groups that the files you changed belong to, since your branch left origin/main: fetch that first
//   npm run groups -- changed HEAD     the same for what is not committed yet. Any commit can stand there
//   npm run test:group -- blitz-bay    that group's tests, without a browser
//   npm run test:group -- engine 1/2   the first half of them. GitHub runs every group at once, and the big ones in parts
//   npm run scenes -- @blitz-bay       that group's scenes, in a real browser, one at a time
// The tests of The Lost Heart lie with its code, in heart/tests, and are called `heart/brain` here. They are all in `lost-heart`.
// A name that ends in * is every name that begins so. `paths` are the words in a file's path that make it the group's.
import { readdirSync, readFileSync } from 'node:fs'

const words = text => text.trim().split(/\s+/).filter(Boolean)

export const GROUPS = {
  // It has no lists: whatever the others do not list is its own.
  engine: {
    about:
      'Building, pieces, vehicles and physics, the world and its destinations as a system, the menus, the wardrobe and sound: whatever no single island owns',
    paths: [],
  },
  online: {
    about: 'Playing together: the relay, parties, friends and accounts, the Discord bots and the Activity',
    paths: [
      '^relay/',
      '^src/net/',
      '^discord/',
      '^src/discord/',
      '^accounts/',
      'party',
      'friends',
      'together',
      'connect',
    ],
    unit: words(`
      accounts
      act
      act-asks-fuzz
      act-builds-fuzz
      act-kinds
      asks-nested
      connect
      connection
      discord-*
      effort
      friends
      friends-calm
      games
      gone-underfoot
      guest-hears
      guest-says
      homeward
      honest-host
      host-door
      host-hears
      host-tales
      host-tells
      huge-patch
      messages
      names
      new-piece
      off-jack
      parties
      party-id
      party-refused
      relay-*
      rooms
      saves-guests
      saves-signing
      stance
      taken-away
      temple
      together
      track
      version
      wire-fuzz
    `),
    scenes: words(`
      activity
      allies
      connect
      emoteFriends
      friends
      friendsParty
      games
      guest-*
      leaving
      lobby
      lostHeart
      heartVoyage
      heartHome
      heartWay
      heartWayPhone
      heartWindows
      heartPanel
      heartAway
      heartOnline
      heartFriend
      online
      party
      partyfull
      partygames
      partylead
      report
      serviceTogether
      together
      worldsBefore
      worldsParty
    `),
  },
  battle: {
    about: 'Heroes, foes and fighting, which Training Ground, Beacon Keep and Four Forts share',
    paths: ['battle', 'hero', 'fighter', 'foes', 'horde', 'ally'],
    unit: words(`
      arena
      battle-blows
      battle-fallen
      battle-foes
      battle-heroes
      battle-skills
      battle-waves
      cast
      entrances
      hud
      kits
    `),
    scenes: words(`
      blows
      cast
      duel
      emoteHeroes
      follow
      guard
      phone-above
      phone-fight
      phone-notch
      phone-tablet
      rogue
      target
      volley
    `),
  },
  island: {
    about:
      'Green Isle and what is reached from it: the harbor and the boats, Volcano Island, the Cinder Forge and the Emberkeel, Kestrel Rock, the Skyworks and the Windhover',
    paths: [
      'forge',
      'emberkeel',
      'kestrel',
      'skyworks',
      'hoist',
      'puzzles/rig',
      'rigging',
      'ironclad',
      'voyage',
      'sanctuary',
      'summit-gate',
      'shallows',
      'cliff-faces',
      'coast-chart',
      'rock-pool',
      'mooring',
      'traveler',
      'volcano',
      'harbor',
      'haven',
      'boat',
      'eagle',
      'windhover',
      'berths',
      'places/island/',
    ],
    unit: words(`
      beacons
      berth-checker
      berth-clear
      berth-lying
      berth-shared
      berth-taking
      bushes
      calm
      chimneys
      compass
      eagle
      emberkeel
      forge
      forge-sound
      havens
      helm
      hoist
      hoist-lever
      hoist-lever-told
      hoist-quest
      hoist-rail
      hoist-shared
      mountain-today
      molds-board
      molds-checker
      molds-light-and-sound
      molds-pouring
      molds-solver
      pip-keys
      pod
      quays
      sanctuary
      saves-mountain
      skyworks
      skyworks-sound
      stand
      summit-gate
      tides
      towing
      voyage
      windhover
    `),
    scenes: words(`
      arrivals
      course
      eagle
      forge*
      harbor*
      heartDoors
      heartFar
      heartFirst
      heartPedestal
      heartPhone
      heartRefused
      heartSail
      heartSite
      heartStall
      heartStay
      heartSummit
      heartSummitPhone
      heartSwim
      ironclad
      phone-eagle
      skyworks*
      studsVolcano
      voyage*
      windhover
    `),
  },
  desert: {
    about: 'Amber Reach: the sand and its worms, the temple and its walls, the Sunbarque',
    paths: ['desert', 'temple', 'worm', 'lookout', 'barque', 'sand', 'dune', 'pairs', 'mosaic', 'places/desert/'],
    unit: words(`
      borders
      desert
      dry-building
      dry-checker
      dry-models
      dry-sand
      dry-worms
      landing
      lookout
      mosaic
      pairs-checker
      pairs-light
      pairs-linking
      pairs-shared
      pairs-solver
      puzzle-checker
      puzzle-door
      puzzle-quest
      puzzle-shared
      puzzle-wall
      ride
      ride-sound
      worm-impact
      rooms-sound
      sunbarque
      temple-sound
      wall-sound
    `),
    scenes: words(`
      arrivalsSand
      barqueShow
      desert
      garageDesert
      hoverDesert
      lookout*
      outpost
      pace
      phone-worm
      ride
      studsTemple
      temple*
      wormrun
    `),
  },
  'blitz-bay': {
    about: 'Blitz Bay: the football',
    paths: ['football', 'blitz'],
    unit: words(`
      football
      football-*
    `),
    scenes: words(`
      blitzBay
      football*
    `),
  },
  'rivet-works': {
    about: 'Rivet Works: the engineering jobs, the workshop and the deliveries',
    paths: ['engineering', '(?<!sky)works', 'rivet', 'freight', 'delivery', 'audio/(record_)?bridge'],
    unit: words(`
      bridge-sound
      engineering
      engineering-*
      first-delivery
      workshop
      works-ramp
    `),
    scenes: words(`
      benchModels
      works*
      workshopViews
    `),
  },
  'siege-isles': {
    about: 'Siege Isles: plots, catapults and the match',
    paths: ['siege', 'catapult', 'src/net/match', 'src/core/match'],
    unit: words(`
      siege-catapults
      siege-forts
      siege-kept
      siege-kept-window
      siege-match
      rock-sounds
    `),
    scenes: words(`
      phone-siege
      phone-siege-kept
      phone-sling
      phone-watch
      siege
      siege-kept
    `),
  },
  'four-forts': {
    about: 'Four Forts: capture the flag',
    paths: ['flag', 'forts', 'four-forts'],
    unit: words(`
      flag
      forts
    `),
    scenes: words(`
      flag
      fortSound
      phone-fallen
      rivals
    `),
  },
  'beacon-keep': {
    about: 'Beacon Keep: the castle and its waves',
    paths: ['castle', 'beacon', 'keep'],
    unit: words(`
      castle
    `),
    scenes: words(`
      castle
      castleSound
      phone-castle
      phone-sizes-fight
    `),
  },
  'training-ground': {
    about: 'Training Ground: the arena and the horde',
    paths: ['arena', 'training'],
    unit: words(`

    `),
    scenes: words(`
      arenaSound
      battle
      entrances
    `),
  },
  'lost-heart': {
    about:
      'The Lost Heart: the adventure behind the copper doors. Its scenes are with those of Green Isle and `online`',
    paths: ['^heart/', '^heart\\.html$'],
    unit: words(`
      heart/*
    `),
  },
}

const fits = (pattern, name) => (pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : pattern === name)
const namesAt = (folder, end) =>
  readdirSync(new URL(folder, import.meta.url))
    .filter(f => f.endsWith(end))
    .map(f => f.slice(0, -end.length))
    .sort()
/** All the test files, by name: `siege-match` is tests/siege-match.test.ts, and `heart/brain` is heart/tests/brain.test.mjs. */
export const unitTests = () => [
  ...namesAt('.', '.test.ts'),
  ...namesAt('../heart/tests/', '.test.mjs').map(n => `heart/${n}`),
]
/** Where the test file of such a name is. */
export const fileOf = name =>
  name.startsWith('heart/') ? `heart/tests/${name.slice('heart/'.length)}.test.mjs` : `tests/${name}.test.ts`
/** The groups that list a name, if any do. */
const listedIn = (kind, name) => Object.keys(GROUPS).filter(g => GROUPS[g][kind]?.some(p => fits(p, name)))
/** The groups that a test file (`unit`) or a scene (`scenes`) belongs to. There should be one: the engine's, if nobody lists it. */
export const groupsOf = (kind, name) => {
  const listed = listedIn(kind, name)
  return listed.length ? listed : ['engine']
}
/** Those of `all` that are in a group. */
export const namesIn = (group, kind, all) => all.filter(n => groupsOf(kind, n).includes(group))
/** All the tests, in parts that a small computer gets through in minutes: each group that has any, and the big ones cut up. */
export const parts = (units = unitTests(), most = 40) =>
  Object.keys(GROUPS).flatMap(g => {
    const n = Math.ceil(namesIn(g, 'unit', units).length / most)
    return n > 1 ? Array.from({ length: n }, (_, i) => `${g} ${i + 1}/${n}`) : n ? [g] : []
  })
/** What is wrong with the lists: a test in two groups, and a line that names nothing. */
export function troubles(units, scenes) {
  const out = []
  for (const [kind, all, what] of [
    ['unit', units, 'test file'],
    ['scenes', scenes, 'scene'],
  ]) {
    for (const name of all) {
      const g = groupsOf(kind, name)
      if (g.length > 1) out.push(`The ${what} ${name} is in ${g.join(' and ')}. It belongs to one`)
    }
    for (const [g, group] of Object.entries(GROUPS))
      for (const p of group[kind] ?? [])
        if (!all.some(n => fits(p, n))) out.push(`${g} lists the ${what} ${p}, and there is none`)
  }
  return out
}
/** The world that a destination's file says it is reached from, or nothing when the file cannot be read. */
function worldOf(path) {
  try {
    return JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')).world
  } catch {
    return undefined
  }
}
const byPath = path => Object.keys(GROUPS).filter(g => GROUPS[g].paths.some(p => new RegExp(p).test(path)))
/**
 * The groups that a changed file belongs to, by the words in its path. A file of no island's is the engine's.
 * `scenes` are the names of all the scenes there are, which cannot be read here: that takes the installed packages, and GitHub asks for
 * `parts` without them.
 */
export function groupsFor(path, { scenes = [], world = worldOf } = {}) {
  if (path.startsWith('islands/')) {
    // An island's file, a destination's, a pack of models or the sounds asked for: the engine's tests read them all, and so do those of
    // the island that it is, or that it is reached from. Every island's group has the island's own name.
    const id =
      /^islands\/([^/]+)\.json$/.exec(path)?.[1] ?? (path.startsWith('islands/destinations/') ? world(path) : '')
    return [...new Set(['engine', ...(id in GROUPS ? [id] : []), ...byPath(path)])]
  }
  // Some of its files have a word of an island in their names, as `keeper` has.
  if (GROUPS['lost-heart'].paths.some(p => new RegExp(p).test(path))) return ['lost-heart']
  if (!/^(src|relay|discord|accounts|places|blender|audio|public|tests|scripts)\//.test(path)) return []
  const test = /^tests\/(?:scenes\/)?([^/]+?)(?:\.test\.ts|\.mjs)$/.exec(path)?.[1]
  // A file beside the scenes may only help them, and then nobody lists its name because it is no scene's. It goes by its path.
  const known = (kind, all) => (all.includes(test) ? groupsOf : listedIn)(kind, test)
  const named = test ? [...known('unit', unitTests()), ...known('scenes', scenes)] : []
  if (named.length) return [...new Set(named)]
  const found = byPath(path)
  return found.length ? found : ['engine']
}
