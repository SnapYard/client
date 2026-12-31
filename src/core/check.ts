/** Says in plain words what is wrong with a data file. Safe to give anything, from anyone. */
export const COLOR = /^#[0-9a-f]{6}$/i
/** One word, for what code or another file names: letters and numbers, the first a small letter. No dashes. */
export const WORD = /^[a-z][a-zA-Z0-9]*$/
/** Something out of a file, as a message quotes it: in a few letters, whatever it is and however long. */
export function said(v: unknown) {
  const s = Array.isArray(v) ? 'a list' : typeof v === 'object' && v !== null ? 'a group of fields' : String(v)
  return s.length > 40 ? `${s.slice(0, 40)}…` : s
}
export type Check = (v: unknown, at: string, say: (problem: string) => void) => void
export const num =
  (lo: number, hi: number): Check =>
  (v, at, say) => {
    if (typeof v !== 'number' || !(v >= lo && v <= hi)) say(`${at} should be a number from ${lo} to ${hi}`)
  }
export const text =
  (most: number, like?: RegExp): Check =>
  (v, at, say) => {
    if (typeof v !== 'string' || !v || v.length > most || (like && !like.test(v)))
      say(
        `${at} should be ${like === COLOR ? 'a color like #4f9a34' : like === WORD ? `one word of at most ${most} letters and numbers that begins with a small letter, like tuningFork` : like ? `lower-case letters, numbers and dashes, at most ${most}` : `text of at most ${most} letters`}`,
      )
  }
export const one =
  (of: readonly string[]): Check =>
  (v, at, say) => {
    if (typeof v !== 'string' || !of.includes(v)) say(`${at} should be one of: ${of.join(', ')}`)
  }
export const flag: Check = (v, at, say) => {
  if (typeof v !== 'boolean') say(`${at} should be true or false`)
}
export const list =
  (of: Check, least: number, most: number): Check =>
  (v, at, say) => {
    if (!Array.isArray(v) || v.length < least || v.length > most) say(`${at} should be a list of ${least} to ${most}`)
    else v.forEach((x, i) => of(x, `${at}[${i}]`, say))
  }
export const row =
  (...of: Check[]): Check =>
  (v, at, say) => {
    if (!Array.isArray(v) || v.length !== of.length) say(`${at} should be a list of ${of.length}`)
    else of.forEach((c, i) => c(v[i], `${at}[${i}]`, say))
  }
export const thing = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
/** Names ending in ? may be left out. Anything else in it is a mistake. */
export const shape =
  (of: Record<string, Check>): Check =>
  (v, at, say) => {
    if (!thing(v)) {
      say(`${at} should be a group of fields`)
      return
    }
    const names = Object.keys(of).map(k => k.replace('?', ''))
    for (const k of Object.keys(v))
      if (!names.includes(k)) say(`${at ? `${at}.` : ''}${said(k)} is not a field. There is: ${names.join(', ')}`)
    for (const [k, c] of Object.entries(of)) {
      const name = k.replace('?', ''),
        where = at ? `${at}.${name}` : name
      if (Object.hasOwn(v, name)) c(v[name], where, say)
      else if (!k.endsWith('?')) say(`${where} is missing`)
    }
  }
/** A group whose names are the file's own: each is checked the same way. */
export const each =
  (name: Check, of: Check, least: number, most: number): Check =>
  (v, at, say) => {
    if (!thing(v) || Object.keys(v).length < least || Object.keys(v).length > most) {
      say(`${at} should be a group of ${least} to ${most}`)
      return
    }
    for (const [k, x] of Object.entries(v)) {
      name(k, `${at}: the name ${said(k)}`, say)
      of(x, `${at}.${said(k)}`, say)
    }
  }
/** A limit: above, below or between, give or take a wobble. */
export const RANGE = { 'above?': num(-1e4, 1e4), 'below?': num(-1e4, 1e4), 'wobble?': num(-1e3, 1e3) }
export const NOISE = { scale: num(0.0001, 1), seed: num(0, 1e6), 'octaves?': num(1, 6) }
