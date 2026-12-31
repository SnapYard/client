// Which lines of the scripts a model can come from. A script holds the recipes of many models, and a new one beside them must not
// make the others look old. So a script is cut at its left edge into functions, classes, constants and imports, and a model has only
// those that it can reach by name. Where that cannot be told, a line counts for every model: better built once too often than too seldom.

/** A script without what cannot change a model: empty lines, comments on lines of their own, and what a script or a function says of itself. */
const bare = (text: string) =>
  text
    .replaceAll('\r', '')
    .split('\n')
    .map(l => l.trimEnd())
    .filter(l => l && !/^\s*#/.test(l))
    .join('\n')
    .replace(/(?<![^])"""[^]*?"""\n|(?<=^[ \t]*(?:def|class) .*:\n)[ \t]*"""[^]*?"""(?:\n|$)/gm, '')

interface Block {
  text: string
  /** What it gives a name to, or nothing if it does something else, and so may matter to anybody. */
  names?: string[]
  words: string[]
}
const words = (text: string): string[] => text.match(/[A-Za-z_]\w*/g) ?? []

/** An import, name by name: `from mold import shell as skin` gives `skin`, and leads to `shell`. */
function imports(text: string): Block[] {
  const [, from = '', list] = /^(?:from (\S+) )?import ([^]*)$/.exec(text.replace(/#.*$/gm, ''))!
  return words(list).length
    ? list
        .replace(/[()\\]/g, '')
        .split(',')
        .map(s => s.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .map(s => {
          const [name, as = name] = s.split(' as ')
          return { text: `from ${from} import ${s}`, names: [as.split('.')[0]], words: words(name) }
        })
    : [{ text, words: [] }]
}
/** What a function, a class or a plain constant is called. Two constants on a line, or a decorator, are too much to tell. */
function named(text: string): string[] | undefined {
  const def = /^(?:def|class) (\w+)/.exec(text)
  if (def) return [def[1]]
  const set = /^(\w+(?:, *\w+)*) = /.exec(text)
  return set && !text.includes(';') && text.split(' = ').length === 2 ? set[1].split(/, */) : undefined
}

const known = new Map<string, Block[]>()
/** The blocks of a script, in their order. */
function blocks(text: string): Block[] {
  const was = known.get(text)
  if (was) return was
  const cut: string[] = []
  for (const l of bare(text).split('\n')) {
    const last = cut.at(-1)
    if (last && (/^[\s)\]}]/.test(l) || (last.startsWith('@') && !/^(def|class) /m.test(last))))
      cut[cut.length - 1] += `\n${l}`
    else cut.push(l)
  }
  const out = cut.flatMap(t =>
    /^(from|import) /.test(t) ? imports(t) : [{ text: t, names: named(t), words: words(t) }],
  )
  known.set(text, out)
  return out
}

/** For each of these scripts, what of it can be reached from the words `start`. */
export function reached(from: string[], start: string[], all: Record<string, string>): Record<string, string> {
  const every = from.flatMap(f => blocks(all[f]).map(b => ({ f, b }))),
    by = new Map<string, Block[]>(),
    seen = new Set<string>(),
    on = new Set<Block>(),
    todo = [...start]
  const take = (b: Block) => {
    if (on.has(b)) return
    on.add(b)
    for (const w of b.words) todo.push(w)
  }
  for (const { b } of every)
    if (b.names) for (const n of b.names) by.set(n, [...(by.get(n) ?? []), b])
    else take(b)
  while (todo.length) {
    const w = todo.pop()!
    if (seen.has(w)) continue
    seen.add(w)
    for (const b of by.get(w) ?? []) take(b)
  }
  const out: Record<string, string> = Object.fromEntries(from.map(f => [f, '']))
  for (const { f, b } of every) if (on.has(b)) out[f] += `${b.text}\n`
  return out
}

/** parts.py for one shape: without the lines of its lists that name the recipes of others, and with the imports that are left in use. */
export function listed(text: string, mesh: string) {
  const all = blocks(text).filter(b => !/^from \S* import \*$/.test(b.text)),
    brought = (b: Block) => /^from \S* import /.test(b.text),
    rest = all
      .filter(b => !brought(b))
      .map(b =>
        /^\w+ = dict\(\n/.test(b.text)
          ? b.text.replace(/^ {4}(\w+)=\w+,\n/gm, (line, name: string) => (name === mesh ? line : ''))
          : b.text,
      ),
    // The names of shapes in quotes are not those of their recipes.
    used = words(rest.join('\n').replace(/'\w+'/g, ''))
  return {
    text: [...all.filter(b => brought(b) && used.includes(b.names![0])).map(b => b.text), ...rest].join('\n'),
    used,
  }
}

/** Names that two of these scripts both give: where a third takes everything from both, the later one wins, and no mark can tell. */
export const twice = (from: string[], all: Record<string, string>) => {
  const given = from.flatMap(f => [
    ...new Set(blocks(all[f]).flatMap(b => (/^from /.test(b.text) ? [] : (b.names ?? [])))),
  ])
  return [...new Set(given.filter((n, i) => given.indexOf(n) !== i))].sort()
}
