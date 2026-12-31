// Every browser scene by name, for `play.mjs`: whatever the files in `scenes/` export as `SCENES`. A new file there needs no line here.
// What a scene needs from those who play it is said beside it, on its own function:
//   lantern.startsItself = true   It loads the game itself, on the island or the phone it needs. The rest find it at the menu of Green Isle.
//   lantern.online = true         It needs a relay, and the build that talks to one. Such a scene starts itself too.
//   lantern.long = 2              It may take twice as long as the others.
//   lantern.newcomer = true       Its players have never been here, see the box of first steps and are told where to sail or ride. All others know already.
import { readdirSync } from 'node:fs'

const NOTES = { startsItself: 'boolean', online: 'boolean', long: 'number', newcomer: 'boolean' }
/** All the scenes of some files, given as a name and what the file exports. It throws at what would otherwise go unnoticed. */
export function gather(files) {
  const all = {},
    from = {}
  for (const [file, { SCENES = {} }] of files)
    for (const [name, scene] of Object.entries(SCENES)) {
      if (Object.hasOwn(all, name)) throw new Error(`Two scenes are called ${name}: in ${from[name]} and in ${file}`)
      if (typeof scene !== 'function') throw new Error(`The scene ${name} in ${file} is not a function`)
      for (const [note, value] of Object.entries(scene))
        if (!Object.hasOwn(NOTES, note) || typeof value !== NOTES[note])
          throw new Error(`The scene ${name} in ${file} has ${note} = ${value}. See the top of tests/scenes.mjs`)
      all[name] = scene
      from[name] = file
    }
  return all
}

const names = readdirSync(new URL('./scenes/', import.meta.url))
  .filter(f => f.endsWith('.mjs'))
  .sort()
export const SCENES = gather(await Promise.all(names.map(async f => [f, await import(`./scenes/${f}`)])))

const those = needed => Object.keys(SCENES).filter(n => needed(SCENES[n]))
export const ONLINE = new Set(those(s => s.online))
export const STARTS_ITSELF = new Set(those(s => s.startsItself || s.online))
/** How many times longer than the others a scene may take. */
export const LONG = Object.fromEntries(those(s => s.long).map(n => [n, SCENES[n].long]))
/** How a scene's play ends when it could check nothing, such as one that needs recordings that are not there. */
export const SKIPPED = 3
