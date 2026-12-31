// What is heard in the Skyworks on Kestrel Rock: its hall, the dome behind the shutter, the shutter itself and Rigger Wren.
// Not the sound itself: `node audio/measure.mjs --cuts skyworks` measures that, where the recordings are.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Cue } from '../src/audio/recordings.ts'
import { roomSound } from '../src/audio/rooms.ts'
import { DOME, HALL, SHUTTER, SINKS, WREN } from '../src/audio/skyworks-cuts.ts'
import { doorSound } from '../src/audio/temple.ts'
import { lineOf, type Line } from '../src/audio/voices.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Terrain } from '../src/core/terrain.ts'
import { linesOf, unknownSounds } from './sounds.ts'

const rock = DESTINATIONS.find(d => d.id === 'kestrel-rock')!

test('Rigger Wren says what is written, and a line that has been written anew is only read until it is recorded', () => {
  const wren = rock.people!.find(p => p.voice === 'rigger-wren')!,
    { offer, helping, stuck, ready, finished } = wren.quest!,
    said = linesOf('record_skyworks.py')
  // What the recording says, beside what is written now. On taking her quest she says what she says while you are at it.
  const lines: [Line, string, string | undefined][] = [
    ['offer', said.offer, offer],
    ['taken', said.taken, helping],
    ['helping', said.helping, helping],
    ['stuck', said.stuck, stuck],
    ['ready', said.ready, ready],
    ['done', said.greet, wren.greeting],
  ]
  for (const [line, spoken, written] of lines)
    assert.equal(
      !!lineOf('rigger-wren', line),
      spoken === written,
      `${line}: record it again, or take it out of VOICES so that it is only read`,
    )
  assert.ok(said.call.startsWith(finished!))
  assert.ok(lineOf('rigger-wren', 'call'))
  // All of what she says of her hoists is recorded.
  assert.deepEqual(
    lines.filter(([line]) => lineOf('rigger-wren', line)).map(([line]) => line),
    ['offer', 'taken', 'helping', 'stuck', 'ready', 'done'],
  )
  assert.equal(Object.keys(WREN).length, 7)
})

test('the cuts lie one after another, and coming in is the moment that it is elsewhere', () => {
  for (const cuts of [WREN, HALL, DOME, SHUTTER]) {
    let end = 0
    for (const [start, length] of Object.values(cuts) as Cue[]) {
      assert.ok(start >= end + 0.1 && length > 1)
      end = start + length
    }
  }
  // As long as coming into the temple or the forge: it is the same kind of moment.
  for (const [, length] of [HALL.enter, DOME.reveal]) assert.ok(length >= 12 && length < 15)
})

test('both rooms and the shutter have their recordings, and the shutter takes as long as it sounds', () => {
  assert.deepEqual(unknownSounds(rock), [])
  const rooms = (rock.rooms ?? []).map(r => r.sound)
  assert.deepEqual(rooms.toSorted(), ['hangar-hall', 'star-dome'])
  for (const name of rooms) assert.ok(roomSound(name!), name)
  const [shutter] = new Terrain(rock.world).doors.filter(d => d.sound === 'great-shutter')
  assert.ok(shutter, 'the shutter is a door of the world that the rock is in')
  assert.deepEqual([shutter.seconds, doorSound('great-shutter')!.seconds], [SINKS, SINKS])
  assert.ok(SHUTTER.sinks[1] > SINKS + 1 && SHUTTER.sinks[1] < SINKS + 4, 'and it rings out after it has stopped')
})

test('nothing with a note in it goes on and on: the hall has wind for a bed, and the dome nothing', () => {
  const hall = roomSound('hangar-hall')!,
    dome = roomSound('star-dome')!
  assert.deepEqual(
    hall.beds.map(b => b.cue),
    [HALL.air],
  )
  assert.deepEqual([dome.beds, dome.local], [[], []])
})
