// Files of public/assets that a browser may keep for good: published, each has a mark of what is in it in its name, so that a
// changed file is a new file and an unchanged one is never asked about again. `keeping.ts` gives them their names when the game
// is built, and `asset.ts` asks for them by those names.

/** The folder that they are published in, beside `assets`. Everything in it is kept; nothing else is. */
export const KEPT = 'kept'

/** What style sheets and pages name outright keeps its place and its name. */
export const plain = (path: string) => path === 'title.webp' || path.startsWith('ui/')

/** A file's name with its mark before the ending: `parts/brick-2x4.glb` is `parts/brick-2x4.3f9a1c2b0d.glb`. */
export const keptName = (path: string, mark: string) => path.replace(/(\.[^./]+)?$/, `.${mark}$1`)

/**
 * The endings of kept files that are published squeezed, as gzip makes them, where that makes a file at least a tenth smaller:
 * a build squeezes them (`keeping.ts`) and `fetchKept` unsqueezes them (`kept-store.ts`). Only a type that every reader gets
 * through `fetchKept` may be here: a file that is asked for by its address, as a song or a picture is, would arrive squeezed.
 */
export const SQUEEZED = ['.glb']
/** Whether a kept file of this path may be published squeezed. */
export const squeezes = (path: string) => SQUEEZED.some(ending => path.endsWith(ending))
/** Whether these bytes begin as a squeezed file does. */
export const isSqueezed = (bytes: Uint8Array) => bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b

/**
 * What of a list of marks can be gone by, whatever was handed over as one: a path that stays inside `assets`, and a mark as
 * `keeping.ts` makes them. Anything else in it counts as a file without a mark. `whole` says that nothing had to be left out:
 * only then does the list tell which files a browser may throw away.
 */
export function soundMarks(list: unknown): { marks: Record<string, string>; whole: boolean } {
  const marks: Record<string, string> = Object.create(null)
  if (typeof list !== 'object' || list === null || Array.isArray(list)) return { marks, whole: false }
  const all = Object.entries(list)
  for (const [path, mark] of all)
    if (inside(path) && typeof mark === 'string' && /^[0-9a-f]{10}$/.test(mark)) marks[path] = mark
  const kept = Object.keys(marks).length
  return { marks, whole: kept > 0 && kept === all.length }
}
/** Whether a path names a file below the folder it is counted from, and nothing over it or on another site. */
const inside = (path: string) =>
  !/[:\\?#%]/.test(path) && path.split('/').every(step => step && step !== '.' && step !== '..')
