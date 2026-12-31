// Builds once, serves the build, then plays the named scenes one after another, so that the computer stays usable.
// Usage: npm run scenes -- build drive
// LANES=3 plays three at a time, on a machine with nothing else to do.
// LIVE=1 draws every moment of a wait instead of hurrying through it, and PERF=1 measures frames.
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { constants, setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { GROUPS, namesIn } from './groups.mjs'
import { ONLINE, SCENES, SKIPPED } from './scenes.mjs'
import { fileOf } from './scenes/destination.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)),
  // `@blitz-bay` is every scene of that group: see groups.mjs.
  asked = process.argv.slice(2),
  noGroup = asked.filter(n => n[0] === '@' && !(n.slice(1) in GROUPS)),
  names = [
    ...new Set(
      asked.flatMap(n =>
        n[0] === '@' && n.slice(1) in GROUPS ? namesIn(n.slice(1), 'scenes', Object.keys(SCENES)) : [n],
      ),
    ),
  ],
  unknown = names.filter(n => !(n in SCENES) && !noGroup.includes(n))
if (!names.length || unknown.length || noGroup.length) {
  console.error(
    `${noGroup.length ? `No group called ${noGroup.join(', ')}. Groups: ${Object.keys(GROUPS).join(' ')}. ` : ''}${unknown.length ? `No scene called ${unknown.join(', ')}. ` : ''}Scenes: ${Object.keys(SCENES).join(' ')}`,
  )
  process.exit(1)
}
// Whatever else is being done on this computer goes first. The browsers inherit it.
setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
const open = []
async function serve(port, outDir, more = {}) {
  await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true }, ...more })
  open.push(await preview({ root, logLevel: 'warn', build: { outDir }, preview: { port, strictPort: true } }))
}
// DESTINATION may be a file that is not among the game's own. A build that knows it too is made for it.
const guest = process.env.DESTINATION?.endsWith('.json') && fileOf(process.env.DESTINATION)
if (guest)
  await serve(5189, 'test-results/destination', {
    plugins: [
      {
        name: 'one more destination',
        transform: (code, id) =>
          id.endsWith('/src/core/destination-list.ts')
            ? `${code}\nDESTINATIONS.push(${readFileSync(guest, 'utf8')})`
            : null,
      },
    ],
  })
else await serve(5189, 'dist')
// These need a build that talks to a relay, by way of the slow line that each lays to it.
if (names.some(n => ONLINE.has(n))) {
  process.env.VITE_RELAY = 'ws://localhost:5192'
  process.env.VITE_FIREBASE = 'local'
  // Made up: the game inside Discord speaks to a stand-in.
  process.env.VITE_DISCORD_APP = '100000000000000001'
  await serve(5191, 'test-results/online')
  delete process.env.VITE_RELAY
  delete process.env.VITE_DISCORD_APP
  delete process.env.VITE_FIREBASE
}
// This one also speaks to the Discord bot's server, which the scene runs itself.
if (names.includes('connect')) {
  process.env.VITE_DISCORD = 'http://localhost:5193/discord'
  process.env.VITE_FIREBASE = 'local'
  await serve(5194, 'test-results/connect')
  delete process.env.VITE_DISCORD
  delete process.env.VITE_FIREBASE
}
// Accounts need the local Firebase beside them.
let firebase = null
if (['friends', 'friendsParty', 'connect'].some(n => names.includes(n))) {
  firebase = spawn(process.execPath, [`${root}accounts/run.mjs`], {
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: true,
  })
  await new Promise((done, no) => {
    firebase.stdout.on('data', d => String(d).includes('All emulators ready') && done())
    firebase.on('exit', () => no(new Error('The local Firebase did not start. Run npm ci in accounts/')))
  })
}
const play = name =>
  new Promise(done => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('./play.mjs', import.meta.url)), name], {
      cwd: root,
      stdio: 'inherit',
    })
    const from = performance.now()
    p.on('error', () => done(1))
    p.on('exit', code => {
      const how = code === SKIPPED ? 'skipped' : code ? 'FAILED' : 'passed'
      console.log(`${how} ${name} in ${((performance.now() - from) / 1000).toFixed(1)} s`)
      done(code === SKIPPED ? 0 : (code ?? 1))
    })
  })
let bad = 0
// Each scene draws the whole game. Without a graphics card one needs the whole machine.
const lanes = process.env.NO_GPU ? 1 : Math.max(1, Math.min(4, Number(process.env.LANES) || 1)),
  alone = lanes === 1
const online = names.filter(n => ONLINE.has(n)),
  left = names.filter(n => !ONLINE.has(n))
await Promise.all(
  (alone ? [names] : [online, ...Array(lanes - 1).fill(left)]).map(async mine => {
    // Those online share a port, so one lane plays them in turn.
    for (const list of alone ? [mine] : [mine, left]) while (list.length) if (await play(list.shift())) bad++
  }),
)
for (const s of open) await s.close()
if (firebase) {
  firebase.removeAllListeners('exit')
  // Windows has no groups of programs to stop at once.
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(firebase.pid), '/T', '/F'])
  else process.kill(-firebase.pid, 'SIGINT')
  await new Promise(done => firebase.on('exit', done))
}
process.exit(bad ? 1 : 0)
