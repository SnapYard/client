// The groups of tests by island, from the command line. tests/groups.mjs says what each line does.
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { GROUPS, groupsFor, namesIn, troubles, unitTests } from './groups.mjs'
import { SCENES } from './scenes.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)),
  [what = 'list', ...asked] = process.argv.slice(2),
  // `1/2`, the first of two parts. Node deals the files out among them.
  part = what === 'test' && /^\d+\/\d+$/.test(asked.at(-1)) ? asked.pop() : '',
  rest = asked,
  units = unitTests(),
  scenes = Object.keys(SCENES),
  unknown = rest.filter(g => !(g in GROUPS))
const table = groups => {
  for (const g of groups)
    console.log(
      `${g.padEnd(16)} ${String(namesIn(g, 'unit', units).length).padStart(3)} test files  ${String(namesIn(g, 'scenes', scenes).length).padStart(3)} scenes   ${GROUPS[g].about}`,
    )
}
const git = (...a) => {
  try {
    return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}
if (what === 'list') {
  table(Object.keys(GROUPS))
  for (const t of troubles(units, scenes)) console.log(t)
} else if (what === 'changed') {
  // Against where this branch left main, with what is not committed yet.
  const base = rest[0] ?? (git('merge-base', 'HEAD', 'origin/main') || git('merge-base', 'HEAD', 'main') || 'HEAD'),
    files = [
      ...git('diff', '--name-only', base).split('\n'),
      ...git('ls-files', '--others', '--exclude-standard').split('\n'),
    ].filter(Boolean),
    hit = new Map()
  // These say which tests and scenes there are, and a change to them alone does not touch the engine.
  const lists = files.filter(f => f === 'tests/groups.mjs' || f === 'tests/scenes.mjs')
  for (const f of files)
    if (!lists.includes(f)) for (const g of groupsFor(f, { scenes })) hit.set(g, [...(hit.get(g) ?? []), f])
  if (!hit.size && !lists.length) console.log('Nothing that a test covers has changed.')
  else {
    table(Object.keys(GROUPS).filter(g => hit.has(g)))
    for (const [g, f] of hit)
      console.log(`\n${g}: ${f.slice(0, 8).join(' ')}${f.length > 8 ? ` and ${f.length - 8} more` : ''}`)
    if (hit.has('engine'))
      console.log(
        '\nThe engine is under every island. While you work on something small, the test files beside it are enough: `npm run check` runs them all at the end, and so does GitHub.',
      )
  }
  if (lists.length) console.log(`\n${lists.join(' and ')}: node --test tests/groups.test.ts`)
} else if (what === 'show' && rest.length && !unknown.length) {
  for (const g of rest) {
    console.log(`${g}: ${GROUPS[g].about}`)
    console.log(`  test files: ${namesIn(g, 'unit', units).join(' ')}`)
    console.log(`  scenes: ${namesIn(g, 'scenes', scenes).join(' ')}`)
  }
} else if (what === 'test' && rest.length && !unknown.length) {
  const files = rest.flatMap(g => namesIn(g, 'unit', units)).map(n => `tests/${n}.test.ts`)
  console.log(`${rest.join(', ')}: ${files.length} test files${part && `, part ${part}`}`)
  // Asked for no file, Node would run every test there is.
  if (files.length)
    process.exitCode =
      spawnSync(
        process.execPath,
        ['--test', '--test-force-exit', ...(part ? [`--test-shard=${part}`] : []), ...files],
        { cwd: root, stdio: 'inherit' },
      ).status ?? 1
} else {
  console.error(
    `${unknown.length ? `No group called ${unknown.join(', ')}. ` : ''}Use: list, changed, show <group>, test <group> [1/2]. Groups: ${Object.keys(GROUPS).join(' ')}`,
  )
  process.exitCode = 1
}
