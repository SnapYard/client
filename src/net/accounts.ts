import { deleteApp, type FirebaseApp, type FirebaseOptions, initializeApp } from 'firebase/app'
import {
  type Auth,
  type AuthCredential,
  connectAuthEmulator,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import {
  connectDatabaseEmulator,
  type Database,
  get,
  getDatabase,
  goOffline,
  goOnline,
  onDisconnect,
  onValue,
  ref,
  update,
} from 'firebase/database'
import { Presence } from './accounts/presence.ts'
import { shown } from './accounts/shown.ts'
import type { Social, Whereabouts } from './accounts/social.ts'
import { Mine, Watch } from './accounts/watch.ts'
import {
  blocking,
  friendship,
  invitation,
  naming,
  noFriend,
  noRequest,
  nothingLeft,
  Pace,
  request,
} from './accounts/writes.ts'
import { tidyWords } from './messages.ts'
import { nameTrouble } from './names.ts'

export type { Friend, Invite, Social, Whereabouts } from './accounts/social.ts'

/** How many waiting requests are shown at a time. */
const ASKING = 30
const denied = (e: unknown) => /permission.denied/i.test(e instanceof Error ? e.message : String(e))

/**
 * Accounts, friends and who is online, kept by Firebase. Only loaded by those who sign in.
 * What a person may do is decided by the rules in `accounts/`; what is checked here only makes for better messages.
 */
export class Accounts {
  changed: () => void = () => {}
  private readonly app: FirebaseApp
  private readonly auth: Auth
  private readonly db: Database
  private uid = ''
  /** Whether we know yet who is signed in. */
  private known = false
  private connected = false
  /** Milliseconds that the server's clock is ahead of ours. */
  private ahead = 0
  private mine: Mine | null = null
  private readonly presence = new Presence(p => this.at(p))
  private readonly pace = new Pace()
  private readonly invited = new Set<string>()
  private readonly stops: (() => void)[] = []

  constructor(config: FirebaseOptions | 'local', name?: string) {
    const local = config === 'local'
    this.app = initializeApp(
      local
        ? {
            apiKey: 'local',
            authDomain: 'localhost',
            projectId: 'demo-snapyard',
            databaseURL: 'http://localhost:9000?ns=demo-snapyard-default-rtdb',
          }
        : config,
      name,
    )
    this.auth = getAuth(this.app)
    this.db = getDatabase(this.app)
    if (local) {
      connectAuthEmulator(this.auth, 'http://localhost:9099', { disableWarnings: true })
      connectDatabaseEmulator(this.db, 'localhost', 9000)
    }
    goOffline(this.db) // a connection is only held by somebody who is signed in
    this.stops.push(
      onAuthStateChanged(this.auth, u => this.became(u?.uid ?? '')),
      onValue(this.at('.info/connected'), s => {
        this.connected = s.val() === true
        this.presence.again()
        if (this.connected) this.tell()
        this.changed()
      }),
      onValue(this.at('.info/serverTimeOffset'), s => {
        this.ahead = Number(s.val()) || 0
      }),
    )
  }
  private at(path: string) {
    return ref(this.db, path)
  }
  private became(uid: string) {
    this.known = true
    if (uid !== this.uid) {
      this.mine?.stop()
      this.uid = uid
      this.presence.forget()
      this.invited.clear()
      this.mine = uid
        ? new Mine(
            p => this.at(p),
            uid,
            () => this.heard(),
          )
        : null
      if (uid) goOnline(this.db)
      else goOffline(this.db)
    }
    this.changed()
  }
  /** Something of ours has changed: follow the names and the whereabouts of whoever it is about now. */
  private heard() {
    const m = this.mine
    if (!m?.pages) return // still being set up
    const friends = new Set(Object.keys(m.friends.value ?? {})),
      // Anybody may ask, so only the oldest are followed and shown. The next ones come as these are answered.
      asking = Object.entries(m.requests.value ?? {})
        .sort((a, b) => a[1] - b[1])
        .slice(0, ASKING)
        .map(([u]) => u),
      all = new Set([...asking, ...[m.friends, m.sent].flatMap(w => Object.keys(w.value ?? {}))]),
      follow = <T>(now: Set<string>, has: Map<string, Watch<T>>, path: (u: string) => string) => {
        for (const [u, w] of has)
          if (!now.has(u)) {
            w.stop()
            has.delete(u)
          }
        for (const u of now) if (!has.has(u)) has.set(u, new Watch<T>(this.at(path(u)), () => this.changed()))
      }
    follow(all, m.names, u => `people/${u}/name`)
    follow(friends, m.status, u => `status/${u}`)
    this.tell()
    this.changed()
  }
  private tell() {
    this.presence.tell(this.mine, this.connected)
  }
  where(w: Whereabouts | null) {
    this.presence.move(w)
    this.tell()
  }

  look(): Social {
    const { known, connected, ahead } = this
    return shown(this.mine, { known, connected, ahead })
  }

  /** Our own number, or nothing while nobody is signed in. */
  get me() {
    return this.uid
  }
  /** Proves to a server of ours who we are, for an hour at most. */
  async token() {
    return (await this.auth.currentUser?.getIdToken()) ?? ''
  }

  /** All of these give back what went wrong, or an empty string. */
  async signIn(): Promise<string> {
    const google = new GoogleAuthProvider()
    google.setCustomParameters({ prompt: 'select_account' })
    try {
      await signInWithPopup(this.auth, google)
      return ''
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (/popup-closed|cancelled-popup/.test(code)) return 'The sign-in window was closed'
      if (/popup-blocked/.test(code)) return 'Your browser stopped the sign-in window. Allow pop-ups here and try again'
      if (/network/.test(code)) return 'Could not reach Google. Check your connection'
      console.warn('Sign-in failed', code || e)
      return 'Sign-in did not work. Try again'
    }
  }
  /** For tests, against the local Firebase. */
  async signInWith(c: AuthCredential) {
    await signInWithCredential(this.auth, c)
  }
  async signOut() {
    const line = this.presence.gone(this.uid)
    if (line) await this.write(line)
    await signOut(this.auth)
  }
  private async write(all: Record<string, unknown>, no = 'That did not work. Try again'): Promise<string> {
    if (!this.connected) return 'You are not connected right now'
    try {
      await update(ref(this.db), all)
      return ''
    } catch (e) {
      if (!denied(e)) console.warn('Could not save', e)
      return no
    }
  }
  private who(name: string) {
    return get(this.at(`names/${name.toLowerCase()}`)).then(
      s => s.val() as { uid: string; left?: number } | null,
      () => null,
    )
  }
  /** Takes a username, giving up the one we had. */
  async claim(name: string): Promise<string> {
    const bad = nameTrouble(name)
    if (bad) return bad
    // Somebody else may have signed in by the time that we know whose the name is.
    const { uid } = this,
      old = this.mine?.name.value ?? '',
      has = old.toLowerCase() === name.toLowerCase() ? null : await this.who(name)
    if (has && has.uid !== uid && !(has.left && has.left < Date.now() + this.ahead - 90 * 86_400_000))
      return 'Somebody has that name already'
    return this.write(
      naming(uid, name, old),
      old ? 'You can change your name once every 30 days' : 'Somebody has that name already',
    )
  }
  /**
   * Sends a request or an invitation, no sooner than the rules take another. A page that has just loaded cannot know when its
   * account last sent one: a party begins by loading the page again. So the first of a page is tried once more when it may go.
   */
  private async send(all: Record<string, unknown>, no: string) {
    const { first } = this.pace
    await this.pace.turn()
    const why = await this.write(all, no)
    if (!why || !first || !this.connected) return why
    await this.pace.turn()
    return this.write(all, no)
  }
  /**
   * Somebody we might ask to be friends, by their exact name, and why we cannot. `asked` is when they have asked us. `of` is the
   * account that we were told has the name: a name that is given up can be taken by somebody else.
   */
  async find(name: string, of = '') {
    const m = this.mine,
      lists = m ? [m.friends, m.blocked, m.requests, m.sent] : [],
      no = (why: string) => ({ to: '', name, why, asked: false })
    if (nameTrouble(name)) return no('Nobody has that name')
    // Just after signing in our own lists may still be on their way.
    for (let i = 0; i < 100 && lists.some(l => !l.known); i++) await new Promise(r => setTimeout(r, 50))
    const to = (await this.who(name))?.uid
    if (!m || !to || to === 'gone')
      return no(this.connected ? 'Nobody has that name' : 'You are not connected right now')
    if (of && to !== of) return no('That name belongs to somebody else now. Ask them for their new one')
    if (to === this.uid) return no('That is you')
    if (m.friends.value?.[to]) return no('You are friends already')
    if (m.blocked.value?.[to]) return no('You have blocked them. Unblock them first')
    const asked = !!m.requests.value?.[to]
    if (!asked && m.sent.value?.[to]) return no('You have asked them already')
    const own = await get(this.at(`people/${to}/name`)).then(
      s => tidyWords(s.val(), 16),
      () => '',
    )
    return { to, name: own || name, why: '', asked }
  }
  /** Asks somebody to be friends, by their exact name. If they have asked us already, that settles it. */
  async ask(name: string, of = ''): Promise<string> {
    const { to, why, asked } = await this.find(name, of)
    if (why) return why
    if (asked) return this.accept(to)
    return this.send(request(this.uid, to), 'That request could not be sent')
  }
  accept(uid: string) {
    return this.write(friendship(this.uid, uid))
  }
  /** Turns a request down, or takes ours back. The other side is not told. */
  drop(uid: string) {
    return this.write(noRequest(this.uid, uid))
  }
  unfriend(uid: string) {
    return this.write(noFriend(this.uid, uid))
  }
  block(uid: string) {
    return this.write(blocking(this.uid, uid, this.mine?.names.get(uid)?.value))
  }
  unblock(uid: string) {
    return this.write({ [`blocked/${this.uid}/${uid}`]: null })
  }
  hide(on: boolean) {
    return this.write({ [`hidden/${this.uid}`]: on || null })
  }
  /** Asks a friend into the game with this code. It is taken back when this page goes. */
  async invite(uid: string, w: Whereabouts): Promise<string> {
    const asking = invitation(this.uid, uid, w)
    if (this.connected) await onDisconnect(this.at(`invites/${uid}/${this.uid}`)).remove()
    const why = await this.send(asking, 'That invitation could not be sent')
    if (!why) this.invited.add(uid)
    return why
  }
  /** Takes back every invitation, because the game has closed. */
  async uninvite() {
    if (!this.invited.size) return
    const all = [...this.invited].map(u => [`invites/${u}/${this.uid}`, null])
    this.invited.clear()
    await this.write(Object.fromEntries(all))
  }
  dismiss(uid: string) {
    return this.write({ [`invites/${this.uid}/${uid}`]: null })
  }
  /**
   * Everything of ours, and every mention of us in somebody else's lists. `sure` asks Google again, which it wants before deleting. `first`
   * undoes what is kept elsewhere, while we can still prove who we are. If it says why it cannot, nothing is deleted.
   */
  async erase(sure = true, first = async () => ''): Promise<string> {
    const user = this.auth.currentUser,
      m = this.mine
    if (!user || !m) return 'You are not signed in'
    // A list that has not come yet would stay behind for good.
    if ([m.name, m.friends, m.requests, m.sent, m.blocked, m.invites].some(w => !w.known))
      return 'Still connecting. Try again in a moment'
    try {
      if (sure) await reauthenticateWithPopup(user, new GoogleAuthProvider())
    } catch {
      return 'Google has to confirm it is you first. Nothing was deleted'
    }
    const no = await first()
    if (no) return no
    const all = nothingLeft(this.uid, m),
      name = m.name.value
    this.presence.move(null)
    // When we last asked somebody, and whom: it may go no sooner than we might ask again. Nothing else waits for it.
    const asks = `asks/${this.uid}`
    await this.pace.turn()
    const why = (await this.write({ ...all, [asks]: null })) && (await this.write(all))
    if (why) return why
    try {
      await deleteUser(user)
      return ''
    } catch {
      return `${name ? 'Your name and friends are deleted, but the' : 'The'} sign-in is not${name ? '' : ' deleted'}. Sign in and try again`
    }
  }
  private stopped = false
  async stop() {
    if (this.stopped) return
    this.stopped = true
    this.mine?.stop()
    for (const s of this.stops) s()
    goOffline(this.db)
    await deleteApp(this.app)
  }
}
