// The command that puts up a new relay on this computer without closing a game, with real programs: a router and two cells.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { cellCommands } from '../relay/aws/cells.ts'
import { up } from '../relay/local.ts'
import { until, visitor, yard } from './relays.ts'

// `up` hands this on to the programs that it starts.
process.env.HOST = '127.0.0.1'

test(
  'a new cell is put up beside the old one, which stops by itself when its last game has gone',
  { timeout: 60_000 },
  async t => {
    const said: string[] = [],
      y = await up({ port: 0, log: text => said.push(text) })
    t.after(() => y.stop())
    const url = `ws://127.0.0.1:${y.port}`,
      old = await yard(url),
      a = await visitor(url, old.code),
      [first] = y.cells()
    await until(() => old.wires.length === 1, 'arrival')
    const next = await y.roll()
    assert.deepEqual(y.cells(), [first, next])
    assert.ok(said.includes(`A new cell is on port ${next}, and the one on port ${first} is draining`), said.join('\n'))
    // Nobody in the old world has noticed anything, and it can still be joined.
    a.wire.send('still here')
    await until(() => old.heard.includes('0:still here'), 'the old world to go on')
    const b = await visitor(url, old.code)
    await until(() => old.wires.length === 2, 'a newcomer to the old world')
    assert.deepEqual([old.gaps, old.left, a.was, b.was], [[], [], { gaps: 0, closed: 0 }, { gaps: 0, closed: 0 }])
    // A new world begins on the new cell: it is still there when the old cell has gone.
    const fresh = await yard(url),
      c = await visitor(url, fresh.code)
    old.door.close()
    await until(() => y.cells().length === 1, 'the old cell to stop', 10_000)
    assert.deepEqual(y.cells(), [next])
    assert.ok(said.includes(`The cell on port ${first} has stopped`))
    c.wire.send('on the new one')
    await until(() => fresh.heard.includes('0:on the new one'), 'the new world to go on')
    assert.deepEqual([fresh.gaps, fresh.left, c.was], [[], [], { gaps: 0, closed: 0 }])
    // And once more, with nobody on the cell that goes: it stops at once.
    const third = await y.roll()
    await until(() => y.cells().length === 2 && !y.cells().includes(first), 'the third')
    assert.deepEqual(y.cells(), [next, third])
    fresh.door.close()
    await until(() => y.cells().length === 1, 'the second to stop', 10_000)
    assert.equal((await yard(url)).code.length, 10)
  },
)

const read = (name: string) => readFileSync(new URL(`../relay/${name}`, import.meta.url), 'utf8')
/**
 * A folder that stands for the server's disk, with releases to roll from, and commands that only keep what they were told: which services
 * run, and what was asked of them.
 */
function server(t: TestContext) {
  const top = mkdtempSync(join(tmpdir(), 'snapyard-roll-')),
    bin = join(top, 'bin'),
    at = (...path: string[]) => join(top, ...path)
  t.after(() => rmSync(top, { recursive: true }))
  for (const d of ['bin', 'active', 'broken', 'etc/systemd/system', 'etc/snapyard', 'opt/snapyard/releases'])
    mkdirSync(at(d), { recursive: true })
  const put = (name: string, text: string) => {
    writeFileSync(join(bin, name), `#!/bin/bash\n${text}\n`)
    chmodSync(join(bin, name), 0o755)
  }
  put(
    'systemctl',
    `now=""; words=()
while [ $# -gt 0 ]; do case "$1" in --now) now=1;; -s) words+=("$2"); shift;; -*) ;; *) words+=("$1");; esac; shift; done
[ "\${words[0]}" = is-active ] || echo "\${words[*]}\${now:+ now}" >> ${top}/calls
for u in "\${words[@]:1}"; do
  case "\${words[0]}" in
    is-active) [ -e "${top}/active/$u" ] || exit 3;;
    restart) touch "${top}/active/$u";;
    enable) [ -z "$now" ] || touch "${top}/active/$u";;
    disable) [ -z "$now" ] || rm -f "${top}/active/$u";;
  esac
done`,
  )
  // A service answers when it runs and is not broken. The router has the port that the relay by itself had.
  put(
    'curl',
    `port="\${@: -1}"; port="\${port#http://127.0.0.1:}"; port="\${port%%/*}"
unit="relay-cell@$port"; [ "$port" != 5190 ] || unit=relay-router
[ -e "${top}/active/$unit" ] && [ ! -e "${top}/broken/$unit" ]`,
  )
  put(
    'journalctl',
    `[ -e "${top}/blind" ] || for f in "${top}"/active/relay-cell@*; do echo "Cell 127.0.0.1:\${f##*@} answers"; done`,
  )
  const release = (id: string) => {
    cpSync(
      fileURLToPath(new URL('../relay/aws/server', import.meta.url)),
      at('opt/snapyard/releases', id, 'aws/server'),
      {
        recursive: true,
      },
    )
    return at('opt/snapyard/releases', id)
  }
  return {
    at,
    release,
    roll(from: string, ...words: string[]) {
      rmSync(at('calls'), { force: true })
      const done = spawnSync('bash', [join(from, 'aws/server/roll.sh'), ...words], {
        encoding: 'utf8',
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SNAPYARD_TOP: top, SNAPYARD_TRIES: '2' },
      })
      return {
        status: done.status,
        said: done.stdout.trim().split('\n'),
        calls: existsSync(at('calls')) ? readFileSync(at('calls'), 'utf8').trim().split('\n') : [],
      }
    },
    active: () => readdirSync(at('active')).toSorted(),
    list: () => (existsSync(at('etc/snapyard/cells')) ? readFileSync(at('etc/snapyard/cells'), 'utf8') : null),
    link: (name: string) => (existsSync(at('opt/snapyard', name)) ? readlinkSync(at('opt/snapyard', name)) : null),
  }
}
test('on the server the first roll puts a router where the relay was, and every later one drains the cells before', t => {
  const s = server(t),
    [old, one, two, three] = [
      '20261201000000-aaaaaaa',
      '20261227010000-bbbbbbb',
      '20261227020000-ccccccc',
      '20261227030000-ddddddd',
    ].map(s.release)
  // It says no before it has touched anything: to a word it does not know, and on a server where nothing was installed.
  assert.deepEqual(s.roll(one, 'now'), { status: 1, said: ['Say nothing, router or back'], calls: [] })
  assert.deepEqual(s.roll(one), {
    status: 1,
    said: ['Nothing runs here yet: send the relay by itself first'],
    calls: [],
  })
  writeFileSync(s.at('etc/snapyard/env'), 'ORIGIN_SECRET=x\n')
  writeFileSync(s.at('active/relay'), '')
  symlinkSync(old, s.at('opt/snapyard/current'))
  // The first time: the relay by itself stops, which closes its games this once, and a cell and the router start in its place.
  const first = s.roll(one)
  assert.deepEqual(
    [first.status, first.said],
    [0, [`A cell from ${one} takes what is new, on port 5201. The router runs from ${one}`]],
  )
  assert.deepEqual(first.calls, [
    'daemon-reload',
    'disable relay now',
    'enable relay-cell@5201',
    'restart relay-cell@5201',
    'enable relay-router',
    'restart relay-router',
  ])
  assert.deepEqual(s.active(), ['relay-cell@5201', 'relay-router'])
  assert.deepEqual([s.list(), s.link('cells/5201'), s.link('router'), s.link('current')], ['5201\n', one, one, old])
  for (const unit of ['relay-router.service', 'relay-cell@.service'])
    assert.equal(readFileSync(s.at('etc/systemd/system', unit), 'utf8'), read(`aws/server/${unit}`))
  // After that the router stays as it is: the new cell starts, the router finds it, and only then is the cell before told to drain.
  const second = s.roll(two)
  assert.deepEqual(second.calls, [
    'daemon-reload',
    'enable relay-cell@5202',
    'restart relay-cell@5202',
    'kill USR2 relay-cell@5201',
    'disable relay-cell@5201',
  ])
  assert.deepEqual(second.said, [
    'The cell on port 5201 drains',
    `A cell from ${two} takes what is new, on port 5202. The router runs from ${one}`,
  ])
  assert.deepEqual(
    [s.list(), s.link('cells/5201'), s.link('cells/5202'), s.link('router')],
    ['5201\n5202\n', one, two, one],
  )
  // A cell that does not start is taken away again, and nobody was told to drain.
  writeFileSync(s.at('broken/relay-cell@5203'), '')
  const broken = s.roll(three)
  assert.deepEqual(
    [broken.status, broken.said[0], broken.said.at(-1)],
    [1, 'The new cell did not start', 'Nothing else has changed'],
  )
  assert.deepEqual(broken.calls.slice(-1), ['disable relay-cell@5203 now'])
  assert.ok(!broken.calls.some(c => c.startsWith('kill')))
  assert.deepEqual(
    [s.active(), s.list(), s.link('cells/5203')],
    [['relay-cell@5201', 'relay-cell@5202', 'relay-router'], '5201\n5202\n', null],
  )
  rmSync(s.at('broken/relay-cell@5203'))
  // Nor is anybody while the router has not said that it found the new cell.
  writeFileSync(s.at('blind'), '')
  const unseen = s.roll(three)
  assert.deepEqual(
    [unseen.status, unseen.said],
    [1, ['The router has not found the cell on port 5203. The cells before go on as they were, and so does that one']],
  )
  assert.ok(!unseen.calls.some(c => c.startsWith('kill')))
  rmSync(s.at('blind'))
  // The first cell has drained and stopped by itself. With `router` the router starts again too, from the new release.
  for (const gone of ['relay-cell@5201', 'relay-cell@5203']) rmSync(s.at('active', gone))
  const third = s.roll(three, 'router')
  assert.deepEqual(third.calls, [
    'daemon-reload',
    'enable relay-cell@5201',
    'restart relay-cell@5201',
    'enable relay-router',
    'restart relay-router',
    'kill USR2 relay-cell@5202',
    'disable relay-cell@5202',
  ])
  assert.deepEqual(
    third.said.at(-1),
    `A cell from ${three} takes what is new, on port 5201. The router runs from ${three}`,
  )
  assert.deepEqual(
    [s.list(), s.link('cells/5201'), s.link('cells/5202'), s.link('cells/5203'), s.link('router')],
    ['5202\n5201\n', three, two, null, three],
  )
  // A router that does not start: back to the one before, and the new cell is taken away.
  writeFileSync(s.at('broken/relay-router'), '')
  const stuck = s.roll(one, 'router')
  assert.deepEqual(
    [stuck.status, stuck.said[0], stuck.said.at(-1)],
    [1, 'The router did not start', `Went back to the router of ${three}, and it does not answer either`],
  )
  assert.deepEqual([s.list(), s.link('router'), s.link('cells/5203')], ['5201\n5202\n', three, null])
  rmSync(s.at('broken/relay-router'))
  // Releases: the newest five stay, and so does every one that something still runs from.
  const later = ['20261228', '20261229', '20261230', '20261231', '20270101', '20270102'].map(
    day => `${day}000000-eeeeeee`,
  )
  later.forEach(s.release)
  rmSync(s.at('active/relay-cell@5202'))
  assert.equal(s.roll(two).status, 0)
  assert.deepEqual(readdirSync(s.at('opt/snapyard/releases')).toSorted(), [
    '20261201000000-aaaaaaa',
    '20261227020000-ccccccc',
    '20261227030000-ddddddd',
    ...later.slice(1),
  ])
  // Back: everything of the cells stops and goes, for the relay by itself to be installed as it always was.
  const back = s.roll(two, 'back')
  assert.deepEqual([back.status, back.said], [0, ['The router and its cells have stopped']])
  assert.deepEqual(back.calls, [
    'disable relay-router now',
    'disable relay-cell@5201 now',
    'disable relay-cell@5202 now',
  ])
  assert.deepEqual(
    [s.active(), s.list(), s.link('router'), s.link('cells/5201'), s.link('current')],
    [[], null, null, null, old],
  )
})
test('on the server a first roll that fails starts the relay by itself again', t => {
  const s = server(t),
    old = s.release('20261201000000-aaaaaaa'),
    one = s.release('20261227010000-bbbbbbb')
  writeFileSync(s.at('etc/snapyard/env'), 'ORIGIN_SECRET=x\n')
  writeFileSync(s.at('active/relay'), '')
  symlinkSync(old, s.at('opt/snapyard/current'))
  writeFileSync(s.at('broken/relay-cell@5201'), '')
  const cell = s.roll(one)
  assert.deepEqual(
    [cell.status, cell.said[0], cell.said.at(-1)],
    [1, 'The new cell did not start', 'Went back to the relay by itself'],
  )
  assert.deepEqual(cell.calls, [
    'daemon-reload',
    'disable relay now',
    'enable relay-cell@5201',
    'restart relay-cell@5201',
    'disable relay-cell@5201 now',
    'disable relay-router now',
    'enable relay now',
  ])
  assert.deepEqual([s.active(), s.list(), s.link('router'), s.link('cells/5201')], [['relay'], null, null, null])
  rmSync(s.at('broken/relay-cell@5201'))
  writeFileSync(s.at('broken/relay-router'), '')
  const router = s.roll(one)
  assert.deepEqual(
    [router.status, router.said[0], router.said.at(-1)],
    [1, 'The router did not start', 'Went back to the relay by itself'],
  )
  assert.deepEqual(router.calls.slice(-3), [
    'disable relay-cell@5201 now',
    'disable relay-router now',
    'enable relay now',
  ])
  assert.deepEqual([s.active(), s.list(), s.link('router'), s.link('current')], [['relay'], null, null, old])
})
test('the services of router and cells fit each other, and sending the relay by itself is what it was', () => {
  const cell = read('aws/server/relay-cell@.service'),
    router = read('aws/server/relay-router.service'),
    alone = read('aws/server/relay.service'),
    roll = read('aws/server/roll.sh'),
    deploy = read('aws/deploy.mjs'),
    line = (unit: string, name: string) => unit.split('\n').filter(l => l.startsWith(`${name}=`))
  // The router listens where the relay by itself does, behind the same web server, and keeps the same history and list of watchers.
  const port = / PORT=(\d+) /.exec(alone)![1]
  assert.ok(router.includes(` PORT=${port} `) && roll.includes(`wait_for up ${port}`))
  for (const kept of ['HISTORY=%S/snapyard/history.json', 'WATCHERS=/etc/snapyard/watchers'])
    assert.ok(alone.includes(kept) && router.includes(kept) && !cell.includes(kept), kept)
  assert.ok(router.includes(' BEHIND=1 ') && read('router.ts').includes('behind: !!e.BEHIND'))
  assert.ok(router.includes(' CELLS_FILE=/etc/snapyard/cells ') && roll.includes('list="$top/etc/snapyard/cells"'))
  // A cell is a relay with what a relay is given, on the port in its name, and it keeps bug reports where the relay did.
  assert.ok(cell.includes(' PORT=%i CELL=1 ') && read('server.ts').includes('cell: !!e.CELL'))
  assert.ok(cell.includes('REPORTS=%S/snapyard/reports') && alone.includes('REPORTS=%S/snapyard/reports'))
  assert.deepEqual(line(cell, 'EnvironmentFile'), line(alone, 'EnvironmentFile'))
  assert.ok(line(router, 'EnvironmentFile').includes('EnvironmentFile=/etc/snapyard/env'), 'the secret')
  // One that has drained stays stopped. Both are the same user, because they share a folder.
  assert.deepEqual([line(cell, 'Restart'), line(router, 'Restart')], [['Restart=on-failure'], ['Restart=always']])
  assert.deepEqual(line(cell, 'User'), line(router, 'User'))
  assert.deepEqual(
    [line(cell, 'WorkingDirectory'), line(router, 'WorkingDirectory')],
    [['WorkingDirectory=/opt/snapyard/cells/%i'], ['WorkingDirectory=/opt/snapyard/router']],
  )
  assert.ok(roll.includes('links="$top/opt/snapyard/cells" router="$top/opt/snapyard/router"'))
  // What the router says when it has found a cell is what the roll waits for, and the signal is the one that drains.
  assert.ok(
    read('router/cells.ts').includes('`Cell ${c.name} ${state}`') && roll.includes('"Cell 127.0.0.1:$port answers"'),
  )
  assert.ok(
    roll.includes('kill -s USR2') && read('server.ts').includes("process.on('SIGUSR2', () => void relay.drain())"),
  )
  // `relay` sends what it always sent. `cells` sends the same release, and rolls where that installs.
  assert.ok(deploy.includes("else if (what === 'relay') relay()\n"))
  assert.ok(deploy.includes("else if (what === 'cells') relay(process.argv[3] ?? '')\n"))
  assert.ok(deploy.includes('how === undefined ? commands : cellCommands(commands, how)'))
  const commands = [
    'set -e',
    'mkdir -p /r/1',
    'bash /r/1/aws/server/install.sh example.org 123 abc',
    'ls /r | xargs rm',
  ]
  assert.deepEqual(cellCommands(commands, ''), ['set -e', 'mkdir -p /r/1', 'bash /r/1/aws/server/roll.sh'])
  assert.deepEqual(cellCommands(commands, 'router'), ['set -e', 'mkdir -p /r/1', 'bash /r/1/aws/server/roll.sh router'])
  assert.deepEqual(cellCommands(commands, 'back'), [
    'set -e',
    'mkdir -p /r/1',
    'bash /r/1/aws/server/roll.sh back',
    'bash /r/1/aws/server/install.sh example.org 123 abc',
    'ls /r | xargs rm',
  ])
  assert.throws(() => cellCommands(commands, 'now; id'), /Say cells/)
  assert.throws(() => cellCommands(['set -e'], ''), /Say cells/)
})
