// Targeted checks for contributors. Run from the project with node scripts/playtest.ts --help.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { PART_BY_ID } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination-list.ts'
import { ISLANDS } from '../src/core/island.ts'
import { reportFlights } from './playtest/flight.ts'

const root = new URL('../', import.meta.url)
type Check = { tests: string[]; scene: string; tryIt: string; target?: 'ISLAND' | 'PIECE' | 'DESTINATION' }
const checks: Record<string, Check> = {
  island: {
    target: 'ISLAND',
    tests: ['islands'],
    scene: 'islandVisit',
    tryIt: 'Reach the new activity from spawn, then try getting back. Check the view on arrival.',
  },
  flight: {
    target: 'ISLAND',
    tests: [],
    scene: 'islandVisit',
    tryIt: 'Look at the worst ring from the previous turn. Try both speeds, then miss and recover.',
  },
  destination: {
    target: 'DESTINATION',
    tests: ['destinations', 'borders'],
    scene: 'destination',
    tryIt: 'Travel there from the starting island. Try a wrong move, finish the quest and return.',
  },
  piece: {
    target: 'PIECE',
    tests: ['models', 'search', 'search-order', 'undo'],
    scene: 'piece',
    tryIt: 'Turn the piece, attach it, try an overlap, undo, save and reload.',
  },
  vehicle: {
    tests: ['vehicle', 'suspension'],
    scene: 'drive',
    tryIt: 'Start on the jack. Turn, brake, reverse on a slope and recover from a crash.',
  },
  creature: {
    tests: ['eagle', 'worm-impact'],
    scene: 'eagle',
    tryIt: 'Watch the approach, obstruction and recovery. Check the animation at normal speed.',
  },
  puzzle: {
    tests: ['puzzle-checker', 'pairs-solver', 'puzzle-door', 'puzzle-shared'],
    scene: 'templePairs',
    tryIt: 'Try the intended solution, an invalid shortcut, a reset and a second attempt.',
  },
  outfit: {
    tests: ['look', 'figure-wear', 'emotes'],
    scene: 'wardrobe',
    tryIt: 'Equip it. Watch it while moving, then reopen the wardrobe and check the selection.',
  },
  multiplayer: {
    tests: ['together', 'both-sides'],
    scene: 'together',
    tryIt: 'Act as a guest and check both views. Leave and rejoin while the host keeps playing.',
  },
  custom: {
    tests: [],
    scene: '',
    tryIt: 'Exercise the new behavior directly. Compare the expected outcome with what the player sees.',
  },
}
function help() {
  console.log('node scripts/playtest.ts <kind> [id] [--plan] [--view] [--test name] [--scene name]')
  for (const [name, c] of Object.entries(checks))
    console.log('  ' + name + (c.target ? ' <' + c.target.toLowerCase() + '-id>' : '') + '   ' + c.tryIt)
  console.log('Use --plan to list checks. --view adds the matching browser scene. --test adds a test file by name.')
  console.log('--scene runs a named scene instead of the default view. For custom work name a test or scene.')
}

export function planFor(args: string[]) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      plan: { type: 'boolean' },
      view: { type: 'boolean' },
      test: { type: 'string', multiple: true },
      scene: { type: 'string', multiple: true },
    },
  })
  const [kind, id] = positionals
  if (!Object.hasOwn(checks, kind)) throw Error('Choose a kind from node scripts/playtest.ts --help')
  const check = checks[kind]
  if (positionals.length !== (check.target ? 2 : 1))
    throw Error(
      'Expected ' + kind + (check.target ? ' followed by the ' + check.target.toLowerCase() + ' id' : ' without an id'),
    )
  const island = check.target === 'ISLAND' ? ISLANDS.find(i => i.id === id) : undefined
  if (check.target === 'ISLAND' && !island)
    throw Error('Unknown island ' + id + '. Use the id in islands/, such as island for Green Isle.')
  if (check.target === 'PIECE' && !PART_BY_ID.has(id)) throw Error('Unknown piece ' + id + '. See src/core/catalog/.')
  if (check.target === 'DESTINATION' && !DESTINATIONS.some(d => d.id === id))
    throw Error('Unknown destination ' + id + '. See islands/destinations/.')
  const bird = island?.courses?.some(s => s.ride === 'eagle')
  if (kind === 'flight' && !bird) throw Error('No eagle course on ' + island?.name)
  const names = new Set(check.tests)
  if (kind === 'island') {
    if (island?.road.length) names.add('lap')
    if (island?.courses?.length) names.add('course')
  }
  for (const n of values.test ?? []) names.add(n)
  const tests = Array.from(names, n => {
    const path = 'tests/' + n + '.test.ts'
    if (!/^[a-z0-9-]+$/i.test(n) || !existsSync(new URL(path, root)))
      throw Error('No such test. Use a name like vehicle for tests/vehicle.test.ts.')
    return path
  })
  const scenes = values.scene ?? (values.view && check.scene ? [check.scene] : [])
  if (scenes.some(n => !/^[a-z][a-z0-9-]*$/i.test(n) || n === 'postcards'))
    throw Error('Choose a browser scene by name. Generate or replace menu images separately.')
  if (kind === 'custom' && !tests.length && !scenes.length)
    throw Error('For custom work use --test <name> or --scene <name>.')
  const env: Record<string, string> = check.target ? { [check.target]: id } : {}
  return {
    dry: !!values.plan,
    places: !!island || check.target === 'DESTINATION',
    fly: bird ? island : undefined,
    env,
    tests,
    scenes,
    tryIt: check.tryIt,
    baseline: !check.target && kind !== 'custom',
  }
}
function run(args: string[], env: Record<string, string> = {}) {
  console.log('node ' + args.join(' '))
  const child = spawnSync(process.execPath, args, {
    cwd: fileURLToPath(root),
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
  if (child.error) throw child.error
  if (child.status !== 0) throw Error('Check did not finish successfully. See the first failure above.')
}

function play(args: string[]) {
  if (!args.length || args.includes('--help')) return help()
  const p = planFor(args)
  const call = p.dry ? (cmd: string[]) => console.log('node ' + cmd.join(' ')) : run
  if (p.baseline) console.log('These examples check existing mechanics. Add --test or --scene for a new behavior.')
  for (const [k, v] of Object.entries(p.env)) console.log(k + '=' + v)
  if (p.places) call(['scripts/check-places.ts'])
  if (p.fly) {
    if (p.dry) console.log('Check every eagle ring and fly each course at cruise and boost.')
    else if (!reportFlights(p.fly)) process.exitCode = 1
  }
  if (p.tests.length) call(['--test', ...p.tests])
  if (p.scenes.length) call(['tests/scenes-run.mjs', ...p.scenes], p.env)
  console.log('Try in the game: ' + p.tryIt)
}
if (import.meta.main) {
  try {
    play(process.argv.slice(2))
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exitCode = 1
  }
}
