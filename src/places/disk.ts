/** Every file in islands/, for tests and tools, which run in Node. page.ts does the same for the browser. */
import { readdirSync, readFileSync } from 'node:fs'
import { inOrder } from './order.ts'

/** Files that are not JSON, and why. They are left out, so that one broken file does not stop every test. */
export const unreadable: Record<string, string> = {}

/** What is in each file of a folder, by its path from the top of the project. */
export function filesIn(folder: string): Record<string, unknown> {
  const out: Record<string, unknown> = {},
    dir = new URL(`../../${folder}/`, import.meta.url)
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json')) continue
    const path = `${folder}/${f}`
    try {
      out[path] = JSON.parse(readFileSync(new URL(encodeURIComponent(f), dir), 'utf8'))
    } catch (e) {
      unreadable[path] = (e as Error).message
    }
  }
  return out
}

export const islands = inOrder(filesIn('islands'))
export const destinations = inOrder(filesIn('islands/destinations'))
export const models = inOrder(filesIn('islands/models'))
for (const [path, why] of Object.entries(unreadable)) console.error(`${path} is left out. It is not JSON: ${why}`)
