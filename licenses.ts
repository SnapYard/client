import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const text = (file: string | URL) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim()
/** Some packages, such as Firebase's, name this license without carrying its text. */
const APACHE = new URL('node_modules/typescript/LICENSE', import.meta.url)

/** The folder of the package that a module is in, if it is in one. */
function packageOf(id: string) {
  const found = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(id.replaceAll('\\', '/').replace(/[?#].*$/, ''))
  return found && !id.startsWith('\0') && existsSync(join(found[1], 'package.json')) ? found[1] : null
}
/**
 * A package that carries copies of others. Discord's SDK keeps those it needs in `output/lib/<name>`, under no terms but its own,
 * so theirs are read from the packages themselves, which are installed beside it.
 */
function carriedIn(id: string) {
  const found = /^(.*\/node_modules\/)@discord\/embedded-app-sdk\/output\/lib\/([^/]+)\//.exec(
    id.replaceAll('\\', '/').replace(/[?#].*$/, ''),
  )
  if (!found || id.startsWith('\0')) return null
  const dir = found[1] + found[2]
  if (!existsSync(join(dir, 'package.json')))
    throw new Error(`${found[2]} is inside Discord's SDK, and its own terms are not installed: see licenses.ts`)
  return dir
}
/** Copies in three.js that are called otherwise than the package they come from. */
const IN_THREE: Record<string, string> = { meshopt_decoder: 'meshoptimizer' }
/**
 * three.js carries copies of other libraries in `examples/jsm/libs`, without their terms. Those are read from the libraries' own
 * packages, which are installed for the types of three.js. The build stops at a copy whose terms are not here.
 */
function carriedInThree(id: string) {
  const found = /^(.*\/node_modules\/)three\/examples\/jsm\/libs\/([^/.]+)/.exec(id.replaceAll('\\', '/'))
  if (!found || id.startsWith('\0')) return null
  const name = IN_THREE[found[2]] ?? found[2],
    dir = found[1] + name
  if (!existsSync(join(dir, 'package.json')))
    throw new Error(`${name} is inside three.js, and its own terms are not installed: see licenses.ts`)
  return dir
}
/** The masks that earcut puts a point's two coordinates into one number with. Making the code small keeps them, in one notation or the other. */
const EARCUT = [0x00ff00ff, 0x0f0f0f0f, 0x33333333, 0x55555555].map(
  n => new RegExp(`\\b(?:${n}|0x0*${n.toString(16)})\\b`, 'i'),
)
/**
 * three.js also has a copy of earcut inside its main file, where no path tells of it, for ShapeGeometry and ExtrudeGeometry. So it is
 * known by its code in what the build writes. The build stops at it too, unless its terms are here.
 */
function carriedInMain(dirs: Iterable<string>, written: string[]) {
  const three = [...dirs].find(d => d.endsWith('/node_modules/three'))
  if (!three || !written.some(code => EARCUT.every(mask => mask.test(code)))) return null
  const dir = three.replace(/three$/, 'earcut')
  if (!existsSync(join(dir, 'package.json')))
    throw new Error(
      'earcut is inside three.js (ShapeGeometry and ExtrudeGeometry use it), and its own terms are not installed: see licenses.ts',
    )
  return dir
}
function describe(dir: string) {
  const about = JSON.parse(text(join(dir, 'package.json'))) as {
      name: string
      version: string
      license?: string
      author?: string | { name: string }
    },
    by = typeof about.author === 'string' ? about.author.replace(/\s*[<(].*$/, '') : about.author?.name,
    files = readdirSync(dir)
      .filter(f => /^(licen[cs]e|copying|notice|copyright)[^/]*$/i.test(f))
      .sort()
      .map((f): string | URL => join(dir, f))
  if (!files.length && about.license === 'Apache-2.0') files.push(APACHE)
  if (!files.length) throw new Error(`${about.name} has no license text, and the site must carry one: see licenses.ts`)
  return {
    title: `${about.name} ${about.version} (${about.license ?? 'see below'})${by ? `, by ${by}` : ''}`,
    terms: files.map(f => text(f)).join('\n\n'),
  }
}

/** Puts `licenses.txt` in the built site: the terms of every package and font in it, as they ask. */
export function licenses(): Plugin {
  return {
    name: 'snapyard-licenses',
    apply: 'build',
    generateBundle(_, bundle) {
      const ids = [...this.getModuleIds()],
        dirs = new Set(
          [...ids.map(packageOf), ...ids.map(carriedIn), ...ids.map(carriedInThree)].filter(d => d !== null),
        ),
        inMain = carriedInMain(
          dirs,
          Object.values(bundle).flatMap(f => (f.type === 'chunk' ? [f.code] : [])),
        ),
        same = new Map<string, string[]>()
      if (inMain) dirs.add(inMain)
      for (const { title, terms } of [...dirs].sort().map(describe))
        same.set(terms, [...(same.get(terms) ?? []), title])
      const line = '='.repeat(80)
      const source =
        // The mark at the start tells browsers that this is UTF-8, whatever the server says.
        `\ufeffSnapyard is made with these packages and fonts. Each keeps its own license.\n\n${[...same]
          .map(([terms, titles]) => `${line}\n${titles.join('\n')}\n${line}\n\n${terms}\n`)
          .join('\n')}`
      // Pages that were open before the file was renamed link to the second.
      for (const fileName of ['licenses.txt', 'licences.txt']) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}
