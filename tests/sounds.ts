/** Checks the names of sounds: those a destination uses, and those on the list of sounds that are wanted. */
import { readFileSync } from 'node:fs'
import { recordedRooms, recordedSources } from '../src/audio/rooms.ts'
import { recordedDoors } from '../src/audio/temple.ts'
import { recordedVoices } from '../src/audio/voices.ts'
import { WANTED, type Wanted } from '../src/audio/wanted.ts'
import { list, one, shape, text } from '../src/core/check.ts'
import type { Destination } from '../src/core/destination.ts'

const FILE = 'islands/sounds/wanted.json',
  NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const RECORDED: Record<Wanted['for'], readonly string[]> = {
  room: recordedRooms,
  source: recordedSources,
  door: recordedDoors,
  voice: recordedVoices,
}
/** As long as each kind of name may be in a destination's file. */
const LONGEST = { room: 30, source: 20, door: 30, voice: 30 }
const LIST = list(
  shape({ name: text(30, NAME), for: one(Object.keys(RECORDED)), what: text(400), 'meanwhile?': text(30, NAME) }),
  0,
  200,
)

/** Every sound that a destination names, and where. */
const named = (d: Destination): [where: string, kind: Wanted['for'], name: string][] => [
  ...(d.rooms ?? []).flatMap((r): ReturnType<typeof named> => [
    [`the room ${r.id}`, 'room', r.sound],
    ...(r.sources ?? []).map((s): [string, 'source', string] => [`a source in the room ${r.id}`, 'source', s.kind]),
  ]),
  ...(d.doors ?? []).flatMap((o): ReturnType<typeof named> => (o.sound ? [[`the door ${o.id}`, 'door', o.sound]] : [])),
  ...(d.people ?? []).flatMap((p): ReturnType<typeof named> => (p.voice ? [[p.name, 'voice', p.voice]] : [])),
]
/** The names in a destination that are neither recorded nor asked for, and how to ask. */
export const unknownSounds = (d: Destination, wanted: readonly Wanted[] = WANTED) =>
  named(d)
    .filter(([, kind, name]) => !RECORDED[kind].includes(name) && !wanted.some(w => w.for === kind && w.name === name))
    .map(
      ([where, kind, name]) =>
        `${d.id}: ${where} names the sound ${name}, and there is no ${kind} called that. ` +
        `Recorded are: ${RECORDED[kind].join(', ')}. To ask for a new one, add this to ${FILE}: ` +
        JSON.stringify({ name, for: kind, what: 'what it should sound like, in plain words' }),
    )
/** What is wrong with the list of wanted sounds. */
export function checkWanted(v: unknown): string[] {
  const out: string[] = []
  LIST(v, FILE, p => out.push(p))
  if (out.length) return out
  const all = v as Wanted[]
  all.forEach((w, n) => {
    const it = `${FILE}: ${w.name}, for a ${w.for},`,
      there = RECORDED[w.for]
    if (all.findIndex(o => o.for === w.for && o.name === w.name) !== n) out.push(`${it} is asked for twice`)
    if (w.name.length > LONGEST[w.for]) out.push(`${it} should have a name of at most ${LONGEST[w.for]} letters`)
    if (there.includes(w.name)) out.push(`${it} has been recorded: take it off the list`)
    if (w.meanwhile === undefined) return
    if (w.for === 'voice')
      out.push(`${it} cannot have another in the meantime, who would say other words: leave out meanwhile`)
    else if (!there.includes(w.meanwhile))
      out.push(`${it} has ${w.meanwhile} in the meantime, which is no recorded ${w.for}. There is: ${there.join(', ')}`)
  })
  return out
}

/** Every line that a recorder in `audio/` had read out, without its hints for the voice, which are in brackets. */
export function linesOf(file: string): Record<string, string> {
  const text = readFileSync(new URL(`../audio/${file}`, import.meta.url), 'utf8'),
    lines = text
      .slice(text.indexOf('\nLINES = {'))
      .split('\n}')[0]
      .replace(/'\n +'/g, '')
  return Object.fromEntries(
    [...lines.matchAll(/^ {4}'(\w+)': (['"])(.*)\2,$/gm)].map(([, name, , said]) => [
      name,
      said.replace(/\[[^\]]*\] ?/g, '').trim(),
    ]),
  )
}
