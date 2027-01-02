// Builds assets with several single-threaded Blender processes side by side.
// Usage: node blender/build.mjs [parts figure wardrobe scenery voyage desert eagle siege course foes castle arena stadium works sky sky-desert sky-dusk textures title interface]
//        node blender/build.mjs temple   (or any pack of landmarks: islands/models/<pack>.json, made by build() in blender/<pack>.py)
//        node blender/build.mjs parts:brick-2x4,cone-1x1   (only those pieces)
//        node blender/build.mjs wardrobe:hats,held   (only those kinds of clothes: CLOTHES in src/core/look/files.ts)
//        node blender/build.mjs light:temple   (the baked light of a pack's landmark: about 30 minutes, or 3 with FINE=0.06 before it for a rough look)
//        node blender/build.mjs mix:temple     (the same light mixed anew from the last bake: seconds)
// A light uses 4 processors, or as many as THREADS says: a last bake, to commit, is made with 4, or its sculpture is not what
// building the pack alone gives. DEVICE=METAL before a light traces its rays on a Mac's graphics card: the temple in under
// 5 minutes where the processor takes 30. Everything here gives way to other programs.
// Set BLENDER to the program if it is not found by itself.
import { spawn, spawnSync } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CLOTHES } from '../src/core/look/files.ts'

const APP = '/Applications/Blender.app/Contents/MacOS/Blender'
const BLENDER = process.env.BLENDER ?? (process.platform === 'darwin' && existsSync(APP) ? APP : 'blender')
const script = fileURLToPath(new URL('./build_assets.py', import.meta.url))
const SHARDS = 6
const OWN = [
    'parts',
    'figure',
    'wardrobe',
    'scenery',
    'voyage',
    'desert',
    'eagle',
    'siege',
    'course',
    'foes',
    'castle',
    'arena',
    'stadium',
    'works',
    'sky',
    'sky-desert',
    'sky-dusk',
    'textures',
    'title',
    'interface',
  ],
  PACKS = readdirSync(new URL('../islands/models/', import.meta.url))
    .filter(f => f.endsWith('.json'))
    .map(f => f.slice(0, -5))
const want = process.argv.slice(2).length ? process.argv.slice(2) : [...OWN, ...PACKS]
const taken = PACKS.filter(p => OWN.includes(p))
if (taken.length) {
  console.error(
    `islands/models/${taken[0]}.json: there is another file of models called ${taken[0]}. Choose another name`,
  )
  process.exit(1)
}
// A new pack's script may be what writes its file in islands/models/, so the script alone is enough to start with.
const isPack = name =>
  PACKS.includes(name) || (/^[a-z0-9-]+$/.test(name) && existsSync(new URL(`./${name}.py`, import.meta.url)))
const strange = want.filter(w => !w.includes(':') && !OWN.includes(w) && !isPack(w))
if (strange.length) {
  console.error(
    `Nothing here makes ${strange.join(', ')}. There is: ${[...OWN, ...PACKS].join(', ')}. A new pack needs blender/<pack>.py`,
  )
  process.exit(1)
}
const MADE_WITH = '5.3.1'
const found = spawnSync(BLENDER, ['--version'], { encoding: 'utf8' }).stdout?.match(/Blender (\S+)/)?.[1]
if (found && found !== MADE_WITH)
  console.warn(
    `This is Blender ${found}, and the models here were made with ${MADE_WITH}. Pieces you did not change may come out different: commit only yours.`,
  )
await import('./dump-catalog.ts') // Blender works from the catalog as it is now
const { made, note, scripts } = await import('./made.ts')
const source = scripts() // as they are now, before the first model is built from them
const ids = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8')).parts.map(p => p.id)
const only = want.filter(w => w.startsWith('parts:')).flatMap(w => w.slice(6).split(','))
const unknown = only.filter(id => !ids.includes(id))
if (unknown.length) {
  console.error(`No piece called ${unknown.join(', ')} in src/core/catalog/`)
  process.exit(1)
}
const some = want.filter(w => w.startsWith('wardrobe:')).flatMap(w => w.slice(9).split(',')),
  kinds = want.includes('wardrobe') ? CLOTHES : CLOTHES.filter(k => some.includes(k)),
  odd = some.filter(k => !CLOTHES.includes(k))
if (odd.length) {
  console.error(
    `No kind of clothes called ${odd.join(', ')} in src/core/look/files.ts. There is: ${CLOTHES.join(', ')}`,
  )
  process.exit(1)
}
// A bake works from the place as the game has it now. It is slow, and has the computer's spare time to itself.
const lights = want.filter(w => /^(light|mix):/.test(w))
if (lights.length && want.length > 1) {
  console.error('Bake one light at a time, with nothing else')
  process.exit(1)
}
if (lights.length) {
  const made = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./dump-place.ts', import.meta.url)), want[0].split(':')[1]],
    {
      stdio: 'inherit',
    },
  )
  if (made.status) process.exit(1)
}
// Somebody may be using this computer. What is started from here is as polite as this is.
setPriority(lights.length ? constants.priority.PRIORITY_LOW : constants.priority.PRIORITY_BELOW_NORMAL)
const jobs = [...new Set(want.map(w => (lights.length ? w : w.split(':')[0])))].flatMap(name =>
  name === 'parts' && !only.length
    ? Array.from({ length: SHARDS }, (_, i) => ({ name, shard: `${i}/${SHARDS}` }))
    : [{ name, shard: '0/1' }],
)
const built = {}
const results = await Promise.all(
  jobs.map(
    ({ name, shard }) =>
      new Promise(resolve => {
        const threads = lights.length
          ? (process.env.THREADS ?? '4')
          : ['sky', 'sky-desert', 'sky-dusk', 'title', 'interface'].includes(name) || !OWN.includes(name)
            ? '4' // for a pack because its light is baked with 4: sculpture (`melt`) comes out different with another number
            : '1'
        const p = spawn(
          BLENDER,
          ['-b', '--factory-startup', '-t', threads, '--python-exit-code', '1', '-P', script, '--', name],
          { env: { ...process.env, SHARD: shard, ONLY: only.join(','), KINDS: kinds.join(',') } },
        )
        let log = ''
        p.on('error', () => {
          console.error(
            `Could not start Blender (${BLENDER}). Install it, or set BLENDER to where it is. See CONTRIBUTING.md.`,
          )
          process.exit(1)
        })
        p.stdout.on('data', d => {
          log += d
          if (lights.length) for (const l of String(d).split('\n')) if (l.startsWith('-- ')) console.log(l.slice(3))
        })
        p.stderr.on('data', d => {
          log += d
        })
        p.on('close', code => {
          console.log(
            code ? `FAILED ${name} ${shard}\n${log.slice(-2500)}` : `${name} ${shard} ${log.match(/== .*/)?.[0] ?? ''}`,
          )
          for (const [, id, ran] of log.matchAll(/^-- ran (\S+): (.*)$/gm))
            built[id] = made(id, source, ran.trim().split(' '))
          // Mixing a light anew builds no models.
          const model = name.replace(/^light:/, '')
          if (!code && existsSync(new URL(`../public/assets/${model}.glb`, import.meta.url)))
            built[model] = made(model, source)
          resolve(code)
        })
      }),
  ),
)
// models of pieces that are no longer in the catalog, and of clothes that are no longer listed
for (const [folder, names] of [
  ['parts', ids],
  ['wardrobe', CLOTHES],
]) {
  if (!want.includes(folder)) continue
  const dir = new URL(`../public/assets/${folder}/`, import.meta.url)
  for (const f of readdirSync(dir))
    if (f.endsWith('.glb') && !names.includes(f.slice(0, -4))) {
      rmSync(new URL(f, dir))
      console.log(`removed ${f}`)
    }
}
note(built) // what each was built from, for tests/made.test.ts
process.exit(results.some(Boolean) ? 1 : 0)
