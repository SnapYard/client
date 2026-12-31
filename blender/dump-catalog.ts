// Writes the parts catalog as JSON so Blender builds exactly what the physics engine simulates.
import { writeFileSync } from 'node:fs'
import { PARTS } from '../src/core/catalog.ts'
import * as units from '../src/core/units.ts'
import { described, yard } from './made.ts'

const parts = PARTS.map(described)
writeFileSync(new URL('./catalog.json', import.meta.url), JSON.stringify({ units, parts, ...yard() }))
console.log(`${parts.length} parts`)
