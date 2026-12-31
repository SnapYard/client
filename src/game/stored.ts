/**
 * The only place that knows how saves spell things. The first public version stored a color as `colour`, and the gray dyes as
 * `light-grey` and `dark-grey`. Those names stay in the browser for good: an old save is read here, and a page that has been open since
 * an older version can still read what this one writes, where it would drop every piece without a `colour`.
 * Both ways only touch whole keys, and dyes in a list, which is how a look has them: what a player or a build is called stays as it is.
 * Inside a text that somebody wrote, a quote has a backslash before it.
 */
type Change = [from: RegExp, to: string]
const names = (text: string, changes: Change[]) =>
    /^[[{]/.test(text) ? changes.reduce((t, [from, to]) => t.replace(from, to), text) : text,
  READ: Change[] = [
    [/(?<!\\)"colour":/g, '"color":'],
    [/(?<=[[,])"(light|dark)-grey"(?=[\],])/g, '"$1-gray"'],
  ],
  WRITTEN: Change[] = [
    [/(?<!\\)"color":/g, '"colour":'],
    [/(?<=[[,])"(light|dark)-gray"(?=[\],])/g, '"$1-grey"'],
  ]
/** What the browser has, with our names for things. */
export const fromStored = (text: string) => names(text, READ)
/** What we write, with the names that the browser keeps. */
export const toStored = (text: string) => names(text, WRITTEN)
