// Recordings that contributors bring: that the record of them is honest, and that the game finds and plays them, while it is worked on
// and when it is built. Nobody listens here. The recordings of these tests are silence, made by the tests in a folder of their own.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import RAPIER from '@dimforge/rapier3d-compat'
import { marks, publish, recorded } from '../keeping.ts'
import { recordings } from '../relay/aws/guard.ts'
import { OPEN, type Open, openFile } from '../src/audio/open.ts'
import type { Island } from '../src/core/island.ts'
import { checkFiles, checkRecord, LIMITS } from './open-recordings.ts'

const root = fileURLToPath(new URL('../', import.meta.url)),
  read = (f: string) => readFileSync(join(root, f), 'utf8'),
  ours = (JSON.parse(read('audio/sounds.json')) as string[]).map(f => f.replace(/\.\w+$/, '')),
  about = { by: 'Ada Example', license: 'CC-BY-SA-4.0', from: 'Recorded by me beside a water mill' },
  dir = mkdtempSync(join(tmpdir(), 'open-sounds-')),
  assets = join(dir, 'assets'),
  open = join(assets, 'open-sounds')
after(() => rmSync(dir, { recursive: true }))

/** An MP3 of silence: frames of 128 kbit/s at 44.1 kHz, each 1152 samples in 417 bytes. */
const mp3 = (seconds: number) => {
    const frame = Buffer.alloc(417)
    frame.set([0xff, 0xfb, 0x90, 0x00])
    return Buffer.concat(Array(Math.ceil((seconds * 44100) / 1152)).fill(frame))
  },
  box = (kind: string, ...inside: Buffer[]) => {
    const all = Buffer.concat(inside),
      head = Buffer.alloc(8)
    head.writeUInt32BE(all.length + 8)
    head.write(kind, 4, 'latin1')
    return Buffer.concat([head, all])
  },
  /** The boxes of an M4A, with nothing to hear in them. */
  m4a = (seconds: number, more: Buffer[] = [], codec = 'mp4a') => {
    const mvhd = Buffer.alloc(100),
      hdlr = Buffer.alloc(24),
      stsd = Buffer.alloc(16)
    mvhd.writeUInt32BE(1000, 12)
    mvhd.writeUInt32BE(seconds * 1000, 16)
    hdlr.write('soun', 8, 'latin1')
    stsd.write(codec, 12, 'latin1')
    const track = box('mdia', box('hdlr', hdlr), box('minf', box('stbl', box('stsd', stsd))))
    return Buffer.concat([
      box('ftyp', Buffer.from('M4A ')),
      box('moov', box('mvhd', mvhd), box('trak', track), ...more),
      box('mdat', Buffer.alloc(9)),
    ])
  }

const MINE: Open[] = [
    { name: 'mill-wheel', for: 'source', ...about, loop: [0.5, 8], meters: 4, gain: 0.8 },
    { name: 'mill-room', for: 'room', ...about, loop: [0.5, 6], enter: [7, 2], now: [[9, 0.5]] },
    { name: 'mill-loft', for: 'room', ...about, loop: [0.5, 6] },
    { name: 'mill-gate', for: 'door', ...about, cue: [0, 5], seconds: 4 },
    { name: 'miller', for: 'voice', ...about, lines: { offer: [0, 3] } },
    { name: 'mill-song', for: 'song', ...about, title: 'The Mill at Night' },
    { name: 'kite-wing', for: 'engine', ...about },
  ],
  fileOf = (o: Open) => `${o.name}.${o.for === 'song' ? 'm4a' : 'mp3'}`,
  credits = MINE.map(o => `| \`${fileOf(o)}\` | ${o.by} | ${o.license} | ${o.from} |`).join('\n')
mkdirSync(open, { recursive: true })
for (const o of MINE) writeFileSync(join(open, fileOf(o)), o.for === 'song' ? m4a(90) : mp3(10))

// The game reads the record when it is loaded, so these are put in it first, with the names of what a built game or a dev server has.
const real = [...OPEN]
OPEN.push(...MINE)
let answers: (url: string) => string | null = () => null
const asked: string[] = []
Object.assign(globalThis, {
  __RECORDED__: recorded(assets),
  fetch: async (url: string) => {
    asked.push(url)
    const file = answers(url)
    return file && existsSync(file) ? new Response(readFileSync(file)) : new Response('', { status: 404 })
  },
})
registerHooks({
  load(url, c, next) {
    const got = next(url, c)
    if (!/\/src\/asset\.ts(\?|$)/.test(url)) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
  },
})
await RAPIER.init()
const { WANTED } = await import('../src/audio/wanted.ts')
// The first is still on the list of what is wanted, with a stand-in: what has been recorded comes before it.
WANTED.push({ name: 'mill-wheel', for: 'source', what: 'A slow wheel', meanwhile: 'water' })
const { RoomAudio, roomSound, sourceSound } = await import('../src/audio/rooms.ts'),
  { doorSound } = await import('../src/audio/temple.ts'),
  { lineOf } = await import('../src/audio/voices.ts'),
  { Recordings } = await import('../src/audio/recordings.ts'),
  { songsOf } = await import('../src/audio/music.ts'),
  { checkIsland, ISLANDS } = await import('../src/core/island.ts'),
  { DESTINATIONS } = await import('../src/core/destination.ts'),
  { Sim } = await import('../src/core/sim.ts'),
  { Terrain } = await import('../src/core/terrain.ts'),
  { checkWanted, unknownSounds } = await import('./sounds.ts')

test('every open recording has its entry, its file and its credit, and is what every browser plays', () => {
  assert.deepEqual(checkRecord(real, ours), [])
  assert.deepEqual(checkFiles(real, join(root, 'public/assets/open-sounds'), read('CREDITS.md')), [])
})

test('the check says what is wrong with an entry', () => {
  assert.deepEqual(checkRecord(MINE, ours), [])
  const wrong = (more: object, base: object = MINE[0]) => checkRecord([{ ...base, ...more }], ours).join('\n')
  assert.match(wrong({ license: 'CC-BY-NC-4.0' }), /license should be one of: CC-BY-SA-4\.0, CC-BY-4\.0, CC0-1\.0/)
  assert.match(wrong({ by: undefined }), /by should be text/)
  assert.match(wrong({ from: '' }), /from should be text/)
  assert.match(wrong({ name: '../../mill' }), /name should be/)
  assert.match(wrong({ name: 'forge-hall' }), /forge-hall is the name of one of the maintainers' recordings/)
  assert.match(wrong({ name: 'low-tide' }, MINE[5]), /the name of one of the maintainers' recordings/)
  assert.match(wrong({ gain: 3 }), /gain should be a number from 0\.05 to 1/)
  assert.match(wrong({ file: 'x.mp3' }), /file is not a field/)
  assert.match(wrong({ for: 'music' }), /for should be one of: source, room, door, voice, song, engine/)
  assert.match(wrong({ loop: undefined }), /loop should be a list/)
  assert.match(checkRecord([MINE[0], MINE[0]], ours).join(), /there twice/)
  assert.match(checkRecord({}, ours).join(), /should be a list/)
})

test('the check says what is wrong with a file', () => {
  assert.deepEqual(checkFiles(MINE, open, credits), [])
  const [wheel] = MINE,
    song = MINE[5],
    at = join(dir, 'wrong'),
    /** One recording with these bytes, or none. */
    wrong = (o: Open, bytes: Buffer | null, said = credits) => {
      rmSync(at, { recursive: true, force: true })
      mkdirSync(at)
      if (bytes) writeFileSync(join(at, fileOf(o)), bytes)
      return checkFiles([o], at, said).join('\n')
    }
  assert.equal(wrong(wheel, mp3(10)), '')
  assert.match(wrong(wheel, null), /mill-wheel\.mp3 is in islands\/sounds\/open\.json and not in public/)
  assert.match(wrong(wheel, mp3(10), 'nothing'), /CREDITS\.md has no line/)
  assert.match(wrong(wheel, mp3(5)), /\[0\.5, 8\] goes past its end/)
  assert.match(wrong(wheel, mp3(61)), /may last 60/)
  assert.match(wrong(wheel, Buffer.concat([Buffer.from('ID3'), mp3(10)])), /has notes of the program or the phone/)
  assert.match(wrong(wheel, Buffer.concat([mp3(10), Buffer.from('TAGmine')])), /something after its sound/)
  assert.match(wrong(wheel, mp3(10).subarray(0, -9)), /cut short/)
  assert.match(wrong(wheel, Buffer.from('RIFF1234WAVEfmt ')), /is no MP3/)
  assert.match(wrong(song, m4a(241)), /may last 240/)
  const notes = (...inside: Buffer[]) => wrong(song, m4a(90, [box('udta', ...inside)])),
    list = (...inside: Buffer[]) => box('meta', Buffer.alloc(4), box('ilst', ...inside))
  assert.match(notes(box('\xa9xyz', Buffer.from('+52.1-001.2/'))), /has notes of the program or the phone/)
  assert.match(notes(list(box('\xa9nam', Buffer.from('My street')))), /has notes of the program or the phone/)
  assert.equal(notes(list()), '', 'ffmpeg leaves an empty one')
  assert.match(wrong(song, m4a(90, [], 'alac')), /is not AAC/)
  assert.match(wrong(song, mp3(10)), /broken, or no M4A/)
  assert.match(wrong(song, Buffer.concat([m4a(90), box('free', Buffer.alloc(LIMITS.song.bytes))])), /may have 3000000/)
  assert.match(checkFiles([], open, credits).join('\n'), /mill-wheel\.mp3 has no entry/)
  // Together they may not make every copy of the repository a large one.
  const many = Array.from({ length: 11 }, (_, i): Open => ({ ...song, name: `song-${i}` })),
    fat = Buffer.concat([m4a(90), box('free', Buffer.alloc(LIMITS.song.bytes - 1000))])
  rmSync(at, { recursive: true })
  mkdirSync(at)
  for (const o of many) writeFileSync(join(at, fileOf(o)), fat)
  const said = checkFiles(many, at, many.map(o => `\`${fileOf(o)}\` ${o.by} ${o.license}`).join('\n'))
  assert.equal(said.length, 1)
  assert.match(said[0], /All of them together/)
})

/** A walk into the forge's hall, with these sounds in its place. What was asked for, and which parts were begun. */
async function walk(sound: string, kind: string) {
  const terrain = new Terrain('island'),
    hall = terrain.rooms.find(r => r.key.endsWith('/forge-hall'))!,
    o = terrain.offshore.find(l => l.spec.id === hall.place)!,
    begun: string[] = [],
    param = () => ({ value: 0, setTargetAtTime() {} }),
    node = () => ({
      context: ctx,
      gain: param(),
      pan: param(),
      frequency: param(),
      Q: param(),
      playbackRate: param(),
      connect: (n: unknown) => n,
      disconnect() {},
      stop() {},
      start(_: number, from: number) {
        begun.push(`${this.buffer} from ${(this.loopStart ?? from).toFixed(1)}`)
      },
      buffer: '',
      loopStart: undefined as number | undefined,
    }),
    ctx: Record<string, unknown> & { currentTime: number } = {
      currentTime: 0,
      sampleRate: 8000,
      createBiquadFilter: node,
      createStereoPanner: node,
      createGain: node,
      createConvolver: node,
      createBufferSource: node,
      createBuffer: () => ({ copyToChannel() {} }),
      // Known by its bytes, which are whole.
      decodeAudioData: async (b: ArrayBuffer) => `${b.byteLength} bytes`,
    }
  asked.length = 0
  const from = new Recordings(ctx as unknown as AudioContext, node() as unknown as AudioNode),
    sim = new Sim(RAPIER, terrain),
    audio = new RoomAudio(from, () => 0.5)
  Object.assign(terrain, { rooms: [{ ...hall, sound, sources: hall.sources.map(s => ({ ...s, kind })) }] })
  for (const x of [250, 200, 120, 110, 100, 95, 90, 85, 80, 78, 76, 74, 72, 70]) {
    ctx.currentTime += 0.05
    sim.character.pos.set(o.x + x, 1.6, o.z - 6)
    audio.frame(sim, false)
    await new Promise(done => setTimeout(done, 5))
  }
  return { begun: [...new Set(begun)].sort(), asked: [...asked].sort() }
}
const whole = `${mp3(10).length} bytes`

test('while the game is worked on, a destination that names an open recording gets it, and not the stand-in', async t => {
  assert.deepEqual(recorded(assets).sort(), MINE.map(o => `open-sounds/${fileOf(o)}`).sort())
  assert.equal(sourceSound('mill-wheel')!.file, openFile('mill-wheel'))
  assert.equal(roomSound('mill-room')!.file, openFile('mill-room'))
  assert.equal(doorSound('mill-gate')!.file, openFile('mill-gate'))
  assert.deepEqual(lineOf('miller', 'offer'), { file: openFile('miller'), cue: [0, 3] })
  const warned = t.mock.method(console, 'warn', () => {})
  // The dev server gives every file of public/ where it lies.
  answers = url => join(dir, url)
  const heard = await walk('mill-room', 'mill-wheel')
  assert.deepEqual(heard.asked, ['/assets/open-sounds/mill-room.mp3', '/assets/open-sounds/mill-wheel.mp3'])
  assert.deepEqual(heard.begun, [`${whole} from 0.5`, `${whole} from 7.0`], 'its air, the wheel, coming in')
  const loft = await walk('mill-loft', 'mill-wheel')
  assert.deepEqual(loft.begun, [`${whole} from 0.5`], 'a room with no moment of coming in has its air')
  // The maintainers' recordings are not here, and a room that names one is silent as ever.
  assert.deepEqual(await walk('forge-hall', 'hearth'), { begun: [], asked: [] })
  assert.equal(warned.mock.callCount(), 0)
})

test('a destination may name an open recording, and the list of what is wanted says to take it off', () => {
  const d = structuredClone(DESTINATIONS.find(o => o.rooms?.some(r => r.sources) && o.doors?.length)!)
  Object.assign(d.rooms![0], { sound: 'mill-room' })
  Object.assign(d.rooms![0].sources![0], { kind: 'mill-wheel' })
  Object.assign(d.doors![0], { sound: 'mill-gate' })
  Object.assign(d.people![0], { voice: 'miller' })
  assert.deepEqual(unknownSounds(d, []), [])
  assert.match(checkWanted(WANTED).join(), /mill-wheel, for a source, has been recorded: take it off/)
})

test('an island that names an open song has it, also in a copy without the songs of the maintainers', () => {
  const island = { ...ISLANDS[0], sound: { songs: ['first-light', 'mill-song'] } } as Island
  assert.deepEqual(checkIsland(island), [])
  assert.deepEqual(songsOf(island.sound.songs), [
    { id: 'mill-song', name: 'The Mill at Night', file: 'open-sounds/mill-song.m4a' },
  ])
})

test('a built game asks for each under the name that it was published by, and it is there', async t => {
  const out = join(dir, 'out'),
    found = marks(assets)
  assert.equal(Object.keys(found).length, MINE.length)
  cpSync(assets, join(out, 'assets'), { recursive: true })
  await publish(found, out)
  // The page of a built game knows the marks when it loads, so that module is loaded once more with them.
  Object.assign(globalThis, { __KEPT__: found })
  t.after(() => Object.assign(globalThis, { __KEPT__: undefined }))
  const { asset } = (await import(`../src/asset.ts?${'built'}`)) as typeof import('../src/asset.ts')
  for (const o of MINE) {
    const path = `open-sounds/${fileOf(o)}`,
      address = asset(path)
    assert.match(address, new RegExp(`^/kept/open-sounds/${o.name}\\.[0-9a-f]{10}\\.m`), 'kept, under a mark')
    assert.deepEqual(readFileSync(join(out, address)), readFileSync(join(assets, path)), 'the very file, not squeezed')
  }
})

test('fetching the recordings of the maintainers leaves the open ones alone, and neither counts as the other', () => {
  const copy = join(dir, 'copy'),
    theirs = join(dir, 'audio'),
    mine = join(copy, 'public/assets/open-sounds/mill-wheel.mp3'),
    git = (...args: string[]) => execFileSync('git', args, { cwd: theirs, stdio: 'ignore' })
  // audio/fetch.mjs in a copy that has nothing else, and a repository of recordings that has one of the same name.
  for (const d of [join(copy, 'audio'), dirname(mine), join(theirs, 'sounds'), join(theirs, 'takes')])
    mkdirSync(d, { recursive: true })
  cpSync(join(root, 'audio/fetch.mjs'), join(copy, 'audio/fetch.mjs'))
  writeFileSync(mine, 'mine')
  for (const f of ['sounds/mill-wheel.mp3', 'sounds/arena.mp3', 'takes/one.mp3']) writeFileSync(join(theirs, f), 'ours')
  git('init', '-q')
  git('add', '-A')
  git('-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'x')
  execFileSync(process.execPath, [join(copy, 'audio/fetch.mjs')], {
    env: { ...process.env, SNAPYARD_AUDIO: `file://${theirs}` },
    stdio: 'ignore',
  })
  assert.equal(readFileSync(join(copy, 'public/assets/sounds/arena.mp3'), 'utf8'), 'ours')
  assert.equal(readFileSync(mine, 'utf8'), 'mine')
  assert.deepEqual(recorded(join(copy, 'public/assets')).sort(), [
    'arena.mp3',
    'mill-wheel.mp3',
    'open-sounds/mill-wheel.mp3',
  ])
  // What publishing compares with its list is the maintainers' folder alone: site() in relay/aws/deploy.mjs.
  assert.match(read('relay/aws/deploy.mjs'), /const sounds = join\(ROOT, 'public\/assets\/sounds'\)/)
  assert.deepEqual(recordings(['arena.mp3'], ['arena.mp3']), { silent: [], unknown: [] })
})

test('Git takes an open recording, and never one of the maintainers', t => {
  const ignored = (f: string) => {
    try {
      execFileSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: root, stdio: 'ignore' })
      return true
    } catch (e) {
      return (e as { status?: number }).status === 1 ? false : null
    }
  }
  if (ignored('README.md') === null) return t.skip('not a copy made by Git')
  assert.equal(ignored('public/assets/sounds/arena.mp3'), true)
  assert.equal(ignored('public/assets/open-sounds/mill-wheel.mp3'), false)
  assert.equal(ignored('public/assets/open-sounds/mill-song.m4a'), false)
})
