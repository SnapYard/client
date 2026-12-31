import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import type { Plugin } from 'vite'
import { FOLDER } from './src/audio/open.ts'
import { isSqueezed, KEPT, keptName, plain, squeezes } from './src/kept.ts'

const ASSETS = fileURLToPath(new URL('public/assets', import.meta.url))

/** Every file under a folder, by its path from there, with forward strokes. */
function files(dir: string, under = ''): string[] {
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(dir, `${under}${e.name}/`) : e.name.startsWith('.') ? [] : [`${under}${e.name}`],
  )
}
/**
 * The mark of each file that is kept: the first ten letters of what its contents hash to. Its contents as they lie in
 * public/assets, whatever squeezing makes of them, so that a name does not change with the tool that squeezes. A type that may be
 * published squeezed has other marks than it would have otherwise: a page from before the type was squeezed, which is still open
 * somewhere and cannot unsqueeze, goes on asking for the names that it knows, and never meets a squeezed file under one of them.
 */
export function marks(dir = ASSETS): Record<string, string> {
  const out: Record<string, string> = {}
  if (existsSync(dir))
    for (const path of files(dir).sort())
      if (!plain(path))
        out[path] = createHash('sha256')
          .update(squeezes(path) ? 'squeezed:' : '')
          .update(readFileSync(join(dir, path)))
          .digest('hex')
          .slice(0, 10)
  return out
}

/**
 * The recordings that are here, as the game asks for them: those that only maintainers have by name alone, and the open ones, which
 * are in the repository, with their folder. A copy of the game without the first still plays the second.
 */
export function recorded(dir = ASSETS): string[] {
  const within = (folder: string) => {
    const at = join(dir, folder)
    return existsSync(at) ? readdirSync(at) : []
  }
  return [
    ...within('sounds'),
    ...within(FOLDER)
      .filter(f => /\.(mp3|m4a)$/.test(f))
      .map(f => `${FOLDER}/${f}`),
  ]
}

/**
 * A kept file as it is published squeezed, or nothing where it is published as it is: its type is not one that is squeezed
 * (`SQUEEZED` in src/kept.ts), or squeezing does not make it a tenth smaller. A file that itself begins as a squeezed one does
 * is squeezed whatever that saves, so that a page is never wrong about which of the two it has.
 */
export async function squeezed(path: string, bytes: Uint8Array): Promise<Buffer | null> {
  if (!squeezes(path)) return null
  const small = await promisify(gzip)(bytes, { level: 9 })
  return small.length <= bytes.length * 0.9 || isSqueezed(bytes) ? small : null
}

/**
 * Moves the kept files of a build out of `assets` into their own folder, each under the name that has its mark, and squeezed
 * where that pays. All at once: squeezing is most of the work, and it is done beside the build.
 */
export async function publish(found: Record<string, string>, out: string) {
  await Promise.all(
    Object.entries(found).map(async ([path, mark]) => {
      const from = join(out, 'assets', path),
        to = join(out, KEPT, keptName(path, mark))
      if (!existsSync(from)) throw new Error(`${path} was not copied into the build`)
      mkdirSync(dirname(to), { recursive: true })
      const small = squeezes(path) ? await squeezed(path, readFileSync(from)) : null
      if (!small) return renameSync(from, to)
      writeFileSync(to, small)
      rmSync(from)
    }),
  )
}

/**
 * Publishes models, light, pictures and recordings under names that say what is in them, in a folder of their own. A browser
 * that has one never asks about it again, and a page never gets an old file under a new name. Models are published squeezed,
 * which halves them on the way; the page unsqueezes them. Only for a build: while somebody works on the game the files are
 * asked for where they lie, as they are.
 */
export function keeping(): Plugin {
  let found: Record<string, string> = {},
    out = ''
  return {
    name: 'snapyard-keeping',
    config(_, { command }) {
      found = command === 'build' ? marks() : {}
      return { define: { __KEPT__: JSON.stringify(found) } }
    },
    configResolved(c) {
      out = resolve(c.root, c.build.outDir)
    },
    async closeBundle() {
      await publish(found, out).catch((e: Error) => this.error(e.message))
    },
  }
}
