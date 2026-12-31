// What every model was last built from. Blender does not run in the public checks, so nothing there can build a model again to
// see that it still comes out the same. Instead build.mjs writes down here, in made.json, a mark of what a model uses of each
// script (reach.ts) and one of the file that came out, and tests/made.test.ts compares them with what is in the repository.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { PARTS } from '../src/core/catalog.ts'
import type { PartDef } from '../src/core/catalog/types.ts'
import { ramp } from '../src/core/engineering/canyon.ts'
import { contracts } from '../src/core/engineering/contracts.ts'
import { jobs } from '../src/core/engineering/sites.ts'
import { CLOTHES } from '../src/core/look/files.ts'
import { listed, reached } from './reach.ts'

/** A model's file, and each thing it was built from: scripts by name, and what they were told by the game. */
export interface Made {
  model: string
  from: Record<string, string>
}
/** By the model's file in public/assets/, without its ending: `parts/pit-lamp`, `wardrobe/hats`, `castle`. */
export type Marks = Record<string, Made>

const ASSETS = new URL('../public/assets/', import.meta.url),
  RECORD = new URL('./made.json', import.meta.url)
/** What a model is built from besides scripts, as it is named in the record, and where to find it. */
const TOLD: Record<string, string> = { entry: 'its entry in src/core/catalog/', yard: 'src/core/engineering/' }

const mark = (what: string | Uint8Array) => createHash('sha256').update(what).digest('hex').slice(0, 12)
const vec = (v: { x: number; y: number; z: number }) => [v.x, v.y, v.z]
/** A piece as the recipes in Blender read it. */
export const described = ({ connectors, shapes, ...rest }: PartDef) => ({
  ...rest,
  connectors: connectors.map(c => ({ type: c.type, link: c.link, pos: vec(c.pos), dir: vec(c.dir) })),
})
/** The names of the yard's jobs and the course of its ramp, for the scripts that build them. */
export const yard = () => ({ workshops: jobs.map(j => [j, contracts[j].name, contracts[j].giver]), ramp })

/** Every script of blender/ as it is now, by name. */
export const scripts = () => {
  const dir = new URL('./', import.meta.url)
  return Object.fromEntries(
    readdirSync(dir)
      .filter(f => f.endsWith('.py'))
      .map(f => [f.slice(0, -3), readFileSync(new URL(f, dir), 'utf8')]),
  )
}
/** Every model of the game. What a landmark looks like from afar is copied from its pack, which tests/far.test.ts looks after. */
export const models = () =>
  (readdirSync(ASSETS, { recursive: true }) as string[])
    .filter(f => /(?<!-far|\.part)\.glb$/.test(f))
    .map(f => f.slice(0, -4).replaceAll('\\', '/'))
    .sort()

const piece = (model: string) => PARTS.find(p => `parts/${p.id}` === model)
/** The marks that what a model is built from has now, by name. What is gone has none. */
function marksOf(model: string, from: string[], all: Record<string, string>): Record<string, string | undefined> {
  const p = piece(model),
    own = p && listed(all.parts, p.mesh),
    // build_assets.py starts all of it by these.
    text = reached(
      from.filter(f => f in all && !(p && f === 'parts')),
      [...(own ? own.used : ['build']), 'reset', 'clear', 'export'],
      all,
    )
  return Object.fromEntries(
    from.map(f => {
      if (f === 'yard') return [f, mark(JSON.stringify(yard()))]
      if (f === 'entry') return [f, p && entry(p)]
      return [f, f === 'parts' && own ? mark(own.text) : f in all ? mark(text[f]) : undefined]
    }),
  )
}
function entry(p: PartDef) {
  // None of these is in the shape of a piece.
  const { name, category, tags, mass, volume, tint, ...rest } = described(p)
  // Another computer may work out the last digits of a place differently. A model rounds them off as well.
  return mark(JSON.stringify(rest, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 + 0 : v)))
}

/** The scripts that these ones take anything from, and theirs, with themselves. */
export function behind(names: string[], all: Record<string, string>) {
  const out = new Set<string>(),
    todo = [...names]
  while (todo.length) {
    const name = todo.pop()!
    if (out.has(name) || !(name in all)) continue
    out.add(name)
    // It lists the recipes of every piece. The build says which of them a piece used.
    if (name === 'parts') continue
    for (const [, from, plain] of all[name].matchAll(/^[ \t]*(?:from (\w+) import|import ([\w, ]+))/gm))
      for (const n of from ? [from] : plain.split(',').map(s => s.trim().split(' ')[0]))
        // Many take `at` and `rot` from parts.py, which has them from here.
        todo.push(n === 'parts' ? 'parts_shared' : n)
  }
  return [...out].sort()
}

/** What to write down of a model that was just built from `all`. `ran` are the scripts that a piece's recipe went through, or those of a kind of clothes. */
export function made(model: string, all: Record<string, string>, ran = [model]): Made {
  const names = behind(ran, all)
  if (piece(model)) names.push('entry')
  else if (names.some(n => all[n].includes('catalog.json'))) names.push('yard')
  return {
    model: mark(readFileSync(new URL(`${model}.glb`, ASSETS))),
    from: marksOf(model, names, all) as Record<string, string>,
  }
}

/** The record, line by line, so that one left in two halves by a merge can still be read and built over. */
export function record(): Marks {
  if (!existsSync(RECORD)) return {}
  const lines = readFileSync(RECORD, 'utf8').matchAll(/^"(.+?)": (\{.*\}),?\r?$/gm)
  return Object.fromEntries([...lines].map(([, name, what]) => [name, JSON.parse(what) as Made]))
}
/**
 * The record as it is written: a line for each model, by name, so that two people's lines merge. Git takes changes to two lines
 * that touch for one, and there are few kinds of clothes: an empty line keeps each of those apart from the next.
 */
export const written = (all: Marks) => {
  const lines = Object.keys(all)
    .sort()
    .map(m => `${m.startsWith('wardrobe/') ? '\n' : ''}${JSON.stringify(m)}: ${JSON.stringify(all[m])}`)
  return `{\n${lines.join(',\n')}\n}\n`
}
/** Adds to the record, which takes its place only when it is whole, and leaves out models that are gone. */
export function note(news: Marks) {
  const there = new Set(models()),
    part = new URL('./made.json.part', import.meta.url)
  writeFileSync(
    part,
    written(Object.fromEntries(Object.entries({ ...record(), ...news }).filter(([m]) => there.has(m)))),
  )
  renameSync(part, RECORD)
}

/** What to run to build these models again. */
const again = (names: string[]) => {
  const ids = names.filter(n => n.startsWith('parts/')).map(n => n.slice(6)),
    kinds = names.filter(n => n.startsWith('wardrobe/')).map(n => n.slice(9)),
    rest = names.filter(n => !/^(parts|wardrobe)\//.test(n)),
    clothes = kinds.length === CLOTHES.length ? ['wardrobe'] : kinds.length ? [`wardrobe:${kinds.join(',')}`] : [],
    pieces = ids.length > 40 ? ['parts'] : ids.length ? [`parts:${ids.join(',')}`] : []
  return `node blender/build.mjs ${[...pieces, ...clothes, ...rest].join(' ')}`
}
const few = (names: string[]) => {
  const short = names.map(n => n.replace('parts/', ''))
  return short.length > 6 ? `${short.slice(0, 5).join(', ')} and ${short.length - 5} more` : short.join(', ')
}

/** What is wrong, a sentence for each cause: every model whose scripts have changed since, or that is not the file that they gave. */
export function stale(was: Marks, all = scripts(), files = models()) {
  const causes = new Map<string, string[]>(),
    because = (why: string, model: string) => causes.set(why, [...(causes.get(why) ?? []), model])
  for (const model of files) {
    const m = was[model]
    if (!m) {
      because('blender/made.json does not say what this was built from', model)
      continue
    }
    const now = marksOf(model, Object.keys(m.from), all),
      changed = Object.keys(m.from).filter(f => now[f] !== m.from[f])
    if (changed.length)
      because(`${changed.map(f => TOLD[f] ?? `blender/${f}.py`).join(', ')} changed since the last build`, model)
    else if (mark(readFileSync(new URL(`${model}.glb`, ASSETS))) !== m.model)
      because('the file in public/assets/ is not the one that was built from the scripts', model)
  }
  return [...causes].map(([why, names]) => `${few(names)}: ${why}. Run: ${again(names)}`)
}
