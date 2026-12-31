// A stand-in for the few things of Firebase that accounts use, all in memory: a tree of values, those who watch it, and one person who
// is signed in or not. It has none of the rules: accounts/accounts.test.ts tries those on the real thing. `server` is the test's side.
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (what, from, next) =>
    /^firebase\/(app|auth|database)$/.test(what) ? { url: import.meta.url, shortCircuit: true } : next(what, from),
})

type Json = Record<string, unknown>
interface Ref {
  path: string
  key: string | null
}
interface Watcher {
  path: string
  hear: (s: { val(): unknown }) => void
  /** Told instead when they may look no longer. */
  lost?: () => void
}
const NOW = { '.sv': 'timestamp' }
let tree: Json = {},
  watchers: Watcher[] = [],
  listening: ((u: { uid: string } | null) => void)[] = []

export const server = {
  /** Every write, as it was asked for: paths with values, and `null` for what is taken away. */
  writes: [] as Json[],
  /** What the server takes down itself when it loses this page. */
  takesDown: new Set<string>(),
  /** What there was to do with the connection and the sign-in, in order. */
  log: [] as string[],
  /** Says no to a write, as the rules would. */
  refuse: (_: Json): boolean => false,
  /** What goes wrong with signing in, confirming or deleting, by its code. */
  fails: '',
  /** What is kept at a path. */
  at(path: string) {
    return structuredClone(find(path))
  },
  /** Something is written by somebody else. */
  put(all: Json) {
    for (const [path, v] of Object.entries(all)) place(path, v)
    for (const path of Object.keys(all)) tell(path)
  },
  /** The rules do not let this page see a path any more. */
  forbid(path: string) {
    const gone = watchers.filter(w => w.path === path)
    watchers = watchers.filter(w => w.path !== path)
    for (const w of gone) w.lost?.()
  },
  watched: () => watchers.map(w => w.path).sort(),
  become(uid: string) {
    auth.currentUser = uid ? { uid, getIdToken: async () => `proof of ${uid}` } : null
    for (const f of listening) f(auth.currentUser)
  },
  /** An empty database, with nobody signed in. */
  begin() {
    tree = {}
    watchers = []
    listening = []
    auth.currentUser = null
    server.writes.length = server.log.length = 0
    server.takesDown.clear()
    server.refuse = () => false
    server.fails = ''
  },
}
const auth = { currentUser: null as { uid: string; getIdToken(): Promise<string> } | null }

const steps = (path: string) => path.split('/').filter(Boolean)
const find = (path: string) => steps(path).reduce<unknown>((v, k) => (v as Json | null | undefined)?.[k], tree) ?? null
function place(path: string, v: unknown) {
  const all = steps(path),
    last = all.pop()!
  let at = tree
  for (const k of all) at = (at[k] ??= {}) as Json
  if (v === null) delete at[last]
  else at[last] = timed(v)
}
/** With the server's own time wherever that was asked for. */
const timed = (v: unknown): unknown =>
  v === NOW
    ? Date.now()
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, timed(x)]))
      : v
const under = (a: string, b: string) => a === b || a.startsWith(`${b}/`)
const seen = (path: string) => {
  const v = find(path)
  return { val: () => (v && typeof v === 'object' && !Object.keys(v).length ? null : structuredClone(v)) }
}
function tell(path: string) {
  for (const w of [...watchers])
    if (watchers.includes(w) && (under(w.path, path) || under(path, w.path))) w.hear(seen(w.path))
}
async function write(all: Json) {
  server.writes.push(all)
  if (server.refuse(all)) throw new Error('PERMISSION_DENIED: Permission denied')
  server.put(all)
}
async function maybe(what: string) {
  server.log.push(what)
  if (server.fails) throw Object.assign(new Error(server.fails), { code: server.fails })
}

// ---------------------------------------------------------------- firebase/app
export const initializeApp = () => ({})
export const deleteApp = async () => void server.log.push('app deleted')
// ---------------------------------------------------------------- firebase/auth
export class GoogleAuthProvider {
  setCustomParameters() {}
}
export const getAuth = () => auth
export const connectAuthEmulator = () => {}
export function onAuthStateChanged(_: unknown, f: (typeof listening)[number]) {
  listening.push(f)
  return () => void (listening = listening.filter(x => x !== f))
}
export const signInWithPopup = () => maybe('signed in')
export const signInWithCredential = () => maybe('signed in')
export const reauthenticateWithPopup = () => maybe('confirmed')
export async function signOut() {
  await maybe('signed out')
  server.become('')
}
export async function deleteUser() {
  await maybe('deleted')
  server.become('')
}
// ---------------------------------------------------------------- firebase/database
export const getDatabase = () => ({})
export const connectDatabaseEmulator = () => {}
export const goOnline = () => void server.log.push('online')
export const goOffline = () => void server.log.push('offline')
export const ref = (_: unknown, path = ''): Ref => ({ path, key: steps(path).at(-1) ?? null })
export const serverTimestamp = () => NOW
export const get = async (r: Ref) => seen(r.path)
export const set = (r: Ref, v: unknown) => write({ [r.path]: v })
export const remove = (r: Ref) => write({ [r.path]: null })
export const update = (_: Ref, all: Json) => write(all)
export const onDisconnect = (r: Ref) => ({
  remove: async () => void server.takesDown.add(r.path),
  cancel: async () => void server.takesDown.delete(r.path),
})
/** The first answer comes a moment later, as it does over a line. */
export function onValue(r: Ref, hear: Watcher['hear'], lost?: () => void) {
  const w = { path: r.path, hear, lost }
  watchers.push(w)
  queueMicrotask(() => watchers.includes(w) && hear(seen(r.path)))
  return () => void (watchers = watchers.filter(x => x !== w))
}
