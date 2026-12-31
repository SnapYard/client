// Sounds that a destination asks for before anybody has recorded them. Not the sound itself: what the game decides to play.
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Cue, Recordings } from '../src/audio/recordings.ts'
import { RoomAudio, roomSound, sourceSound } from '../src/audio/rooms.ts'
import { doorSound, TempleAudio } from '../src/audio/temple.ts'
import { lineOf, voicesNear } from '../src/audio/voices.ts'
import { WANTED, type Wanted } from '../src/audio/wanted.ts'
import { checkDestination, DESTINATIONS } from '../src/core/destination.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { checkWanted, RECORDED, unknownSounds } from './sounds.ts'

await RAPIER.init()
const what = 'A slow wooden wheel turning in a stream, close by.',
  ask = (name: string, kind: Wanted['for'], meanwhile?: string): Wanted => ({ name, for: kind, what, meanwhile })
/** Asks for these until the test is over. */
function want(t: TestContext, ...all: Wanted[]) {
  WANTED.push(...all)
  t.after(() => WANTED.splice(-all.length))
}

test('every sound that a destination names is recorded, or on the list of those that are wanted', () => {
  assert.deepEqual(
    DESTINATIONS.flatMap(d => unknownSounds(d)),
    [],
  )
  assert.deepEqual(checkWanted(WANTED), [])
})

test('a name that is neither is refused, with what to write to ask for it', () => {
  const d = structuredClone(DESTINATIONS.find(o => o.rooms?.some(r => r.sources) && o.doors?.length)!)
  d.rooms![0].sound = 'mill-room'
  d.rooms![0].sources![0].kind = 'mill-wheel'
  d.doors![0].sound = 'mill-gate'
  d.people![0].voice = 'miller'
  assert.deepEqual(checkDestination(d), [], 'the file itself is sound')
  const said = unknownSounds(d, [])
  assert.equal(said.length, 4)
  assert.match(
    said[1],
    /a source in the room .* names the sound mill-wheel, .*Recorded are: .*hearth.*add this to islands\/sounds\/wanted\.json: \{"name":"mill-wheel","for":"source"/,
  )
  // What it says to write is right as it stands.
  const asked = said.map(s => JSON.parse(s.slice(s.indexOf('{'))) as Wanted)
  assert.deepEqual(checkWanted(asked), [])
  assert.deepEqual(unknownSounds(d, asked), [])
  // Asking for a room is not asking for a door.
  assert.equal(unknownSounds(d, [ask('mill-gate', 'room')]).length, 4)
})

test('the list says what is wrong with it, and what has since been recorded', () => {
  const wrong = (...w: unknown[]) => checkWanted(w).join('\n')
  assert.equal(wrong({ name: 'mill-wheel', for: 'source', what, meanwhile: 'water' }), '')
  assert.match(wrong({ name: 'hearth', for: 'source', what }), /hearth, for a source, has been recorded: take it off/)
  assert.equal(wrong({ name: 'hearth', for: 'room', what }), '', 'a room of that name is something else')
  assert.match(
    wrong({ name: 'mill-wheel', for: 'source', what, meanwhile: 'stone-hall' }),
    /stone-hall in the meantime, which is no recorded source\. There is: /,
  )
  assert.match(wrong({ name: 'miller', for: 'voice', what, meanwhile: 'captain-finn' }), /would say other words/)
  assert.match(wrong({ name: 'mill', for: 'room', what }, { name: 'mill', for: 'room', what }), /asked for twice/)
  assert.match(wrong({ name: 'mill', for: 'house', what }), /for should be one of: room, source, door, voice/)
  assert.match(wrong({ name: 'mill', for: 'room' }), /what is missing/)
  assert.match(wrong({ name: 'mill', for: 'room', what, file: 'a.mp3' }), /file is not a field/)
})

test('a wanted sound has its stand-in, or nothing, and never one of another kind', t => {
  want(
    t,
    ask('mill-room', 'room', 'stone-hall'),
    ask('mill-wheel', 'source', 'water'),
    ask('mill-gate', 'door', 'iron-gate'),
    ask('mill-loft', 'room'),
    ask('mill-stone', 'source'),
    ask('mill-hatch', 'door'),
    ask('miller', 'voice'),
    // Mistakes that the checker refuses are still only silent.
    ask('muddle', 'door', 'stone-hall'),
    ask('parrot', 'voice', 'captain-finn'),
    ask('one', 'room', 'two'),
    ask('two', 'room', 'one'),
  )
  assert.equal(roomSound('mill-room'), roomSound('stone-hall'))
  assert.equal(sourceSound('mill-wheel'), sourceSound('water'))
  assert.equal(doorSound('mill-gate'), doorSound('iron-gate'))
  for (const silent of [
    roomSound('mill-loft'),
    sourceSound('mill-stone'),
    doorSound('mill-hatch'),
    doorSound('muddle'),
    roomSound('one'),
    doorSound('mill-room'),
    lineOf('miller', 'offer'),
    lineOf('parrot', 'offer'),
  ])
    assert.equal(silent, undefined)
  for (const kind of RECORDED.source) assert.ok(sourceSound(kind)!.file, `${kind} has a recording of its own`)
})

/** What the game begins to play, on a walk into the forge's hall, and what it fetches. */
function walk(sound: string, kind: string, there = true) {
  const terrain = new Terrain('island'),
    hall = terrain.rooms.find(r => r.key.endsWith('/forge-hall'))!,
    o = terrain.offshore.find(l => l.spec.id === hall.place)!,
    begun: { cue: Cue; loop: boolean }[] = [],
    fetched = new Set<string>(),
    param = () => ({
      value: 0,
      setTargetAtTime(v: number) {
        this.value = v
      },
    }),
    node = () => ({
      context: ctx,
      gain: param(),
      pan: param(),
      frequency: param(),
      Q: param(),
      connect: (n: unknown) => n,
      disconnect() {},
      stop() {},
    }),
    ctx = {
      currentTime: 0,
      sampleRate: 8000,
      createBiquadFilter: node,
      createStereoPanner: node,
      createGain: node,
      createConvolver: node,
      createBuffer: () => ({ copyToChannel() {} }),
    },
    from = {
      ctx,
      out: {},
      load: (f: string) => fetched.add(f),
      get: () => (there ? {} : undefined),
      play(_: unknown, cue: Cue, _gain: number, _rate = 1, loop = false) {
        begun.push({ cue, loop })
        return { s: node(), g: node() }
      },
    } as unknown as Recordings,
    sim = new Sim(RAPIER, terrain),
    audio = new RoomAudio(from, () => 0.5)
  // Only this room, for what is next door has sounds of its own.
  Object.assign(terrain, { rooms: [{ ...hall, sound, sources: hall.sources.map(s => ({ ...s, kind })) }] })
  for (const x of [120, 110, 100, 95, 90, 85, 80, 78, 76, 74, 72, 70]) {
    ctx.currentTime += 0.05
    sim.character.pos.set(o.x + x, 1.6, o.z - 6)
    audio.frame(sim, false)
  }
  return { begun, fetched }
}

test('a room and what goes on in it play their stand-ins, and are silent without', t => {
  want(
    t,
    ask('mill-room', 'room', 'stone-hall'),
    ask('mill-wheel', 'source', 'lava-fall'),
    ask('mill-loft', 'room'),
    ask('mill-stone', 'source'),
  )
  const hall = roomSound('stone-hall')!,
    wheel = sourceSound('lava-fall')!
  const both = walk('mill-room', 'mill-wheel')
  assert.ok(both.begun.some(b => b.cue === hall.beds[0].cue && b.loop))
  assert.equal(both.begun.filter(b => b.cue === hall.enter!.cue).length, 1)
  assert.ok(
    both.begun.some(b => b.cue === wheel.cue && b.loop),
    'from where the wheel is',
  )
  assert.deepEqual([...both.fetched].sort(), [hall.file, wheel.file].sort())
  const none = walk('mill-loft', 'mill-stone')
  assert.deepEqual([none.begun, [...none.fetched]], [[], []])
  // A fire is a fire, in a room that has yet to be recorded and in one that was recorded without.
  for (const sound of ['mill-loft', 'stone-hall'])
    assert.ok(
      walk(sound, 'hearth').begun.some(b => b.cue === sourceSound('hearth')!.cue),
      sound,
    )
  // With no recordings there is nothing to hear, stand-in or not.
  assert.deepEqual(walk('mill-room', 'mill-wheel', false).begun, [])
})

test('a door that waits for its sound opens all the same, and somebody whose voice is wanted is read', t => {
  want(t, ask('mill-gate', 'door', 'iron-gate'), ask('mill-hatch', 'door'), ask('miller', 'voice'))
  const sinking = (sound: string) => {
    const sim = new Sim(RAPIER, new Terrain('island')),
      [door] = sim.terrain.doors,
      begun: Cue[] = [],
      audio = new TempleAudio({
        ctx: { currentTime: 0 },
        load() {},
        get: () => ({}),
        play: (_: unknown, cue: Cue) => (begun.push(cue), { s: {}, g: { gain: { setTargetAtTime() {} } } }),
      } as unknown as Recordings)
    door.sound = sound
    sim.character.pos.set(door.x + 8, 2, door.z)
    audio.frame(sim, false)
    door.open = 0.001
    audio.frame(sim, false)
    return begun.length
  }
  assert.deepEqual(['iron-gate', 'mill-gate', 'mill-hatch'].map(sinking), [1, 1, 0])
  const land = new Terrain('island').offshore[0],
    [who] = land.spec.people!,
    mine = { ...land, spec: { ...land.spec, people: [{ ...who, voice: 'miller' }] } } as typeof land
  assert.deepEqual(voicesNear([mine], mine), [])
})
