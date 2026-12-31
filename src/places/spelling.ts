/**
 * The files in islands/ use American spelling. A file with the British one works as well, so that nobody's island breaks over a
 * letter, and `npm run places` says which to write.
 */
const FIELDS: Record<string, string> = { colour: 'color', colours: 'colors', centre: 'center' },
  /** Values that code compares, as the whole text or a word of it: a kind of puzzle, dyes and the colors of pieces. */
  VALUES: [RegExp, string][] = [
    [/^moulds$/, 'molds'],
    [/\b(light|dark)-grey\b/g, '$1-gray'],
    [/^(Light|Dark) Grey$/, '$1 Gray'],
  ]
const value = (v: string) => VALUES.reduce((s, [from, to]) => s.replace(from, to), v)

/** A copy of what is in a file, in American spelling. `say` hears of each field or value that was not. */
export function american(v: unknown, say?: (at: string, was: string, use: string) => void, at = ''): unknown {
  if (typeof v === 'string') {
    const use = value(v)
    if (use !== v) say?.(at, v, use)
    return use
  }
  if (Array.isArray(v)) return v.map((x, i) => american(x, say, `${at}[${i}]`))
  if (typeof v !== 'object' || v === null) return v
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      const use = Object.hasOwn(FIELDS, k) && !Object.hasOwn(v, FIELDS[k]) ? FIELDS[k] : k,
        where = at ? `${at}.${k}` : k
      if (use !== k) say?.(where, k, use)
      return [use, american(x, say, where)]
    }),
  )
}
/** A line for each British spelling in a file, with what to write. */
export function british(v: unknown) {
  const out: string[] = []
  american(v, (at, was, use) => out.push(`${at}: ${was} is spelled ${use} here`))
  return out
}
