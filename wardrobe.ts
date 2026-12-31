import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const FOLDER = fileURLToPath(new URL('public/assets/wardrobe', import.meta.url))

/** The names of the models in a file, as `slot/item`, whichever bones they go with. A .glb starts with a list of all that is in it. */
function models(file: string): string[] {
  const bytes = readFileSync(file),
    list = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
      scenes: { nodes?: number[] }[]
      nodes?: { name?: string; extras?: { name?: string } }[]
    },
    names = (list.scenes[0].nodes ?? []).map(n => list.nodes![n].extras?.name ?? list.nodes![n].name ?? '')
  return [...new Set(names.map(name => name.split('@')[0]))].sort()
}
/** What is in each file of clothes, by its kind. It is read from the files themselves, so nobody has to keep a list of it. */
export function holdings(dir = FOLDER): Record<string, string[]> {
  if (!existsSync(dir)) return {}
  const files = readdirSync(dir).filter(f => f.endsWith('.glb'))
  return Object.fromEntries(files.sort().map(f => [f.slice(0, -4), models(join(dir, f))]))
}

/**
 * Tells the game which file each thing to wear is in, so that it can fetch what somebody wears and leave the rest for later. While
 * somebody works on the game it is read again whenever Blender has made a file of clothes.
 */
export function wardrobe(): Plugin {
  return {
    name: 'snapyard-wardrobe',
    config: () => ({ define: { __WARDROBE__: JSON.stringify(holdings()) } }),
    configureServer(server) {
      const made = (file: string) => {
        if (/\/assets\/wardrobe\/[^/]+\.glb$/.test(file.replaceAll('\\', '/'))) void server.restart()
      }
      server.watcher.on('add', made).on('change', made).on('unlink', made)
    },
  }
}
