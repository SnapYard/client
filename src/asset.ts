import { KEPT, keptName, plain, soundMarks } from './kept.ts'

/**
 * The mark of each file that is kept, by its path in public/assets, as the build wrote it down: `soundMarks` says what of it can be
 * gone by. Nothing while the game is being worked on.
 */
export const MARKS: Record<string, string> = (typeof __KEPT__ === 'undefined' ? null : __KEPT__) ?? {}
const { marks, whole } = soundMarks(MARKS),
  named = Object.keys(marks).length > 0,
  /** What the list lacks, and has been told of. */
  missed = new Set<string>()
if (!whole && (typeof MARKS !== 'object' || Object.keys(MARKS).length)) console.warn('The list of files is spoiled')

/** The address of a file of public/assets, by its path there: `parts/brick-2x4.glb`, `sounds/place.wav`. */
export function asset(path: string) {
  const mark = marks[path]
  if (!mark && named && !plain(path) && !missed.has(path)) {
    missed.add(path)
    console.warn('Not in the list of files:', path)
  }
  return `${import.meta.env.BASE_URL}${mark ? `${KEPT}/${keptName(path, mark)}` : `assets/${path}`}`
}
