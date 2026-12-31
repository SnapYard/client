import { destinationsOf } from '../destination-list.ts'
import { isPack, packsOf } from '../models.ts'
import { BUILDINGS, SCENERY, type SceneryKind } from '../scenery.ts'
import { leadsOut, type Island } from './spec.ts'

/** The model files an island needs for itself, without its destinations. */
function ownModels(i: Island) {
  const plants = [...i.plants.map(p => p.plant), i.waterside ?? {}].flatMap(p => Object.keys(p) as SceneryKind[])
  const files = new Set<string>([
    ...packsOf((i.landmarks ?? []).map(s => s.kind)),
    ...plants.map(k => SCENERY[k].file),
    ...(i.buildings ?? []).map(b => BUILDINGS[b.kind].file),
  ])
  if (i.gates?.length) files.add(BUILDINGS.gate.file)
  if (i.pier) files.add('voyage')
  if (i.worms?.length) files.add('desert')
  if (i.eagles?.length) files.add('eagle')
  if (i.match) files.add('siege')
  if (i.football) files.add('stadium')
  if (i.engineering) files.add('works')
  if (i.battle) {
    files.add('foes')
    if (i.battle.beacon) files.add('castle')
    if (i.battle.contest) files.add('arena')
  }
  if (i.courses?.length) files.add('course')
  return files
}
/** The model files that the destinations of an island need. */
function modelsAbroad(i: Island) {
  const files = new Set<string>()
  if (leadsOut(i))
    for (const d of destinationsOf(i))
      for (const f of packsOf([
        ...(d.sites ?? []).map(s => s.kind),
        ...(d.finds ?? []).flatMap(f => f.model ?? []),
        ...(d.doors ?? []).flatMap(o => o.model ?? []),
        // What grows wild, and what comes with a shape.
        ...(d.scatter?.plants ?? []).flatMap(p => Object.keys(p.plant)),
        ...d.land.forms.flatMap(f =>
          f.shape === 'falls' ? ['columns', 'coconut', 'ginger'] : f.shape === 'airstrip' && f.lights ? ['taxi'] : [],
        ),
      ]))
        files.add(f)
  return files
}
/** The model files an island needs. */
export const modelsOf = (i: Island): string[] => [...new Set([...ownModels(i), ...modelsAbroad(i)])]
/**
 * The packs of an island's destinations that it does not need for itself. They come after the start, as somebody is on the way
 * there. Until then their landmarks are drawn as they look from afar, from the pack's file of far models, and are as solid as ever.
 */
export function laterOf(i: Island): string[] {
  const own = ownModels(i)
  return [...modelsAbroad(i)].filter(f => isPack(f) && !own.has(f))
}
