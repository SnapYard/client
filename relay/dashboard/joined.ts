import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

const IMPORT = /^import \{([^}]*)\} from '(\.{1,2}\/[\w./-]+\.mjs)'$/gm,
  EXPORT = /^export (?=(?:const|(?:async )?function|class) ([\w$]+))/gm

/**
 * A script and all that it imports as one, so that the page can carry the whole of it and ask for nothing more. Each file keeps a scope of
 * its own, so two of them may use the same name for different things. It knows `import { some, names } from './a-file.mjs'`, and `export` in
 * front of a const, a function or a class. Anything else it refuses, and so files that import each other in a circle.
 */
export async function joined(first: URL) {
  const names = new Map<string, string>(),
    parts: string[] = []
  const add = async (at: URL, from: string[]): Promise<string> => {
    const known = names.get(at.href)
    if (known) return known
    if (from.includes(at.href)) throw new Error(`${basename(at.pathname)} imports itself, by way of others`)
    const text = await readFile(at, 'utf8'),
      gives = [...text.matchAll(EXPORT)].map(m => m[1])
    // One after the other, so that the same files always make the same script.
    const files: string[] = []
    for (const [, , file] of text.matchAll(IMPORT)) files.push(await add(new URL(file, at), [...from, at.href]))
    const body = text.replace(IMPORT, (_, some: string) => `const {${some}} = ${files.shift()}`).replace(EXPORT, '')
    if (/^(import|export)\b/m.test(body))
      throw new Error(`${basename(at.pathname)} has an import or export that joined.ts does not know`)
    const name = `file${names.size}`
    names.set(at.href, name)
    parts.push(`const ${name} = (() => {\n${body.trimEnd()}\nreturn { ${gives.join(', ')} }\n})()\n`)
    return name
  }
  await add(first, [])
  return parts.join('')
}
