import { given, taken } from './browser.ts'
/** What a browser keeps, for tests of the store: all that a page may ask of it, and how many characters fit. */
export const kept = new Map<string, string>()
/** What only one tab keeps. */
export const own = new Map<string, string>()
export const storage = { room: Infinity }
const over = (map: Map<string, string>, room: () => number) => ({
  getItem: (k: string) => given(map.get(k)),
  setItem(k: string, v: string) {
    const used = [...map].reduce((n, [key, text]) => n + (key === k ? 0 : key.length + text.length), 0)
    if (used + k.length + taken(v).length > room()) throw Error('full')
    map.set(k, taken(String(v)))
  },
  removeItem: (k: string) => void map.delete(k),
  key: (i: number) => [...map.keys()][i] ?? null,
  get length() {
    return map.size
  },
})
Object.assign(globalThis, {
  localStorage: over(kept, () => storage.room),
  sessionStorage: over(own, () => Infinity),
})
export const clear = () => {
  kept.clear()
  own.clear()
  storage.room = Infinity
}
