import { HOME, type Island, ISLANDS, islandOf } from '../core/island.ts'
import { FRAMED, pageWith } from '../discord/frame.ts'
import { fullToday } from '../net/full.ts'
import type { Welcome } from '../net/guest.ts'
import { joinParty, type PartyLine } from '../net/party.ts'
import * as relay from '../net/relay.ts'
import type { Ending, Wire } from '../net/wire.ts'
import { farewell, HOME_WAY, notice } from '../ui/notice.ts'
import { browserName } from './store.ts'

/**
 * A party's link, `?party=<id>&island=<island>`, brings everybody who opens it together, and they stay together: when their leader goes to
 * another island, or leaves, every page loads again and finds its place by itself. Whoever makes the link makes up the id: a long random one.
 * Inside Discord nobody makes a link: everybody who has the game open in one voice channel is a party, and `discord/frame.ts` puts its id in the address.
 */
const query = new URLSearchParams(location.search)
export const PARTY = query.get('party')
/** Seconds that a friend waits for the leader to load their island. */
export const PATIENCE = 90
/** What this tab keeps of its party from one page to the next: its key, who led, and what to say on arriving. */
const KEPT = 'snapyard-party'
interface Kept {
  id: string
  key: string
  lead: number
  name: string
  /** Set while following: what the page says as it loads. The game then starts by itself. */
  title?: string
}
function recall(): Kept | null {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null
    return k?.id === PARTY ? k : null
  } catch {
    return null
  }
}
const was = PARTY ? recall() : null

/** A world that is open before there is a game to show in it. */
export interface Held extends relay.Opened {
  island: string
  /** Lets those in who came meanwhile, once the door has somebody to answer it. */
  hand(): void
}
/** Our party, while we are in one. */
export let band: Band | null = null

/** What to say while the page finds out where to go. */
export const seeking = () =>
  notice(
    was?.title ?? (FRAMED ? 'Starting' : 'Joining'),
    was?.title ? 'This takes a moment.' : FRAMED ? 'Looking for the others here' : 'Looking for your friends',
  )

/**
 * Goes where the link leads. Does not come back if it leads nowhere: then the page says why. A leader first `settles` which of their worlds
 * the party plays in: nobody can come in before that. `stays` does not come back once the relay has given us up.
 */
export async function reach(
  url: string,
  enter: (w: Wire) => Promise<Welcome>,
  onIsland?: (island: Island) => void,
  settles?: (island: Island, stays: () => Promise<void>) => Promise<void>,
): Promise<Held | (Welcome & { code: string })> {
  const id = PARTY!,
    asked = query.get('island'),
    island = asked ? ISLANDS.find(i => i.id === asked) : HOME
  if (!/^[a-z0-9]{20,40}$/.test(id)) return stop('That link isn’t whole', 'Part of it is missing. Ask for it again.')
  if (!url) return stop('You can’t join right now', 'This copy of the game has no relay, which such a link needs.')
  if (!island)
    return stop(
      'That island isn’t here',
      `The link is for an island that this game doesn’t have. You can all play on ${HOME.name} instead.`,
      [`Play on ${HOME.name}`, pageWith({ party: id, island: HOME.id })],
    )
  const line = await joinParty(url, id, island.id, browserName(), was?.key),
    b = (band = new Band(id, line))
  for (;;) {
    // Guests already know which island the party is on: start loading its assets while waiting for the leader.
    if (!b.leads) onIsland?.(islandOf(line.state.island))
    const s = await b.turn()
    if (b.leads) {
      const at = islandOf(s.island)
      try {
        await settles?.(at, () => b.stays())
        const held = hold(await relay.open(url, at.id, { party: id, seat: line.key }), at.id)
        b.at = { island: at.id, code: held.code, hosting: true }
        return held
      } catch (e) {
        b.quit() // the next of us may have more luck
        throw e
      }
    }
    onIsland?.(islandOf(s.island))
    try {
      const w = await enter(await relay.call(url, s.code!, browserName(), line.key))
      if (w.island.id !== s.island) {
        // The leader's page shows another island than the party is on. If the party is just moving there is a new world in a
        // moment. If not, following it would load this page again and again.
        w.wire.close()
        if (await b.changed(s.code, 3000)) continue
        b.quit()
        return stop('Your party’s game can’t be joined', 'Its leader has another island open than the party is on.')
      }
      b.at = { island: w.island.id, code: s.code!, hosting: false }
      return { ...w, code: s.code! }
    } catch (e) {
      // It may have closed because the party went on, or has another leader.
      if (await b.changed(s.code, 3000)) continue
      b.quit() // or the others would wait for this page once it is on us to lead
      throw e
    }
  }
}
function stop(title: string, text: string, ...ways: [string, string][]) {
  notice(title, text, ...ways, HOME_WAY)
  return new Promise<never>(() => {})
}
const seconds = (ms: number) => new Promise(done => setTimeout(done, ms))

/** The people we came with. The relay says who leads and where they are, and this page goes there. */
export class Band {
  readonly line: PartyLine
  private readonly id: string
  private heard = () => {}
  /** The world that this page has come to, and what it can do once it shows it. */
  at: { island: string; code: string; hosting: boolean } | null = null
  private game: { island: Island; leader(): string; stop(): void } | null = null
  /** What the page before kept, if we are still who we were then. */
  private readonly before: Kept | null
  /** Whether this page is on its way out already. */
  private leaving = false
  /** Whether the party has been asked to go to another island, and the relay has yet to say that it does. */
  private moving = false
  private lost = false
  /** Who led when this page last said who does. */
  private told: number
  constructor(id: string, line: PartyLine) {
    this.id = id
    this.line = line
    this.before = was?.key === line.key ? was : null
    this.told = this.before?.lead ?? line.state.lead
    line.hear = () => {
      this.heard()
      this.settle()
    }
    line.over = (why, how) => {
      if (this.leaving) return
      this.lost = true
      this.heard()
      // The notice is all there is to do now: nobody goes on playing under it, with the mouse still the game's.
      this.game?.stop()
      // Those who were removed hear it from the world as well, and in the same words.
      if (how === 'removed' || fullToday(how)) farewell(how, false)
      else notice('You were disconnected', `${why}.`, ['Rejoin', location.href], HOME_WAY)
    }
    addEventListener('pagehide', () => {
      if (!this.leaving) line.going()
    })
    this.remember(was?.title)
  }
  get leads() {
    return this.line.state.me === this.line.state.lead
  }
  get link() {
    return location.origin + pageWith({ party: this.id, island: this.line.state.island })
  }
  private remember(title?: string) {
    const kept: Kept = {
      id: this.id,
      key: this.line.key,
      lead: this.told,
      name: this.game?.leader() || was?.name || '',
      title,
    }
    try {
      sessionStorage.setItem(KEPT, JSON.stringify(kept))
    } catch {
      // Without storage we come back as somebody new, if there is room.
    }
  }
  /** Waits until there is a world to go to, or it is on us to open one. */
  async turn() {
    while (!this.leads && this.line.state.code === null) {
      if (this.lost) await new Promise<never>(() => {})
      await new Promise<void>(done => {
        this.heard = done
      })
    }
    return this.line.state
  }
  /** Does not come back once the relay has given us up: the page has said so. */
  stays() {
    return this.lost ? new Promise<never>(() => {}) : Promise.resolve()
  }
  /** Whether the party goes on in another world than this, now or within a moment. */
  async changed(code: string | null, ms: number) {
    const end = performance.now() + ms
    while (!this.lost && !this.leads && this.line.state.code === code) {
      if (performance.now() > end) return false
      await Promise.race([
        new Promise<void>(done => {
          this.heard = done
        }),
        seconds(ms),
      ])
    }
    return !this.lost
  }

  /** The game is here. Says what is new since the page before, and whether to start playing at once. */
  arrive(game: NonNullable<Band['game']>, say: (text: string, seconds?: number) => void) {
    this.game = game
    const { nth, lead } = this.line.state,
      { before } = this,
      { match, battle, football } = game.island,
      others = before && before.lead !== lead,
      // What a party builds is kept in its leader's world, and never comes to another's.
      whose = before?.lead === this.line.state.me ? 'you' : before?.name,
      went = whose && !match && !battle && !football ? ` What you built there stays with ${whose}.` : ''
    if (others)
      // The world says who its owner is a moment after we are in it.
      void this.named(game).then(name => {
        say(`${this.leads ? 'You lead' : `${name || 'Somebody else'} leads`} the party now.${went}`, 7)
        this.remember()
      })
    else if (this.leads && !before)
      say(
        nth
          ? 'That party is full. You lead a new one'
          : FRAMED
            ? 'You lead. Everybody who opens Snapyard here plays with you'
            : 'You lead the party. Others join by the link',
        7,
      )
    this.told = lead
    this.remember()
    this.settle()
    return !!was?.title
  }
  private async named(game: NonNullable<Band['game']>) {
    for (let i = 0; i < 80 && !this.leads && !game.leader(); i++) await seconds(100)
    return game.leader()
  }
  /** Goes where the party is, if that is not here. */
  private settle() {
    const { at, game } = this,
      { island, code } = this.line.state
    if (!at || this.leaving || this.moving || this.lost) return
    const name = game?.leader() || this.before?.name
    if (this.leads) {
      if (!at.hosting) this.follow('You lead the party now')
    } else if (island !== at.island) this.follow(`Following ${name || 'your party'} to ${islandOf(island).name}`)
    else if (at.hosting || (code && code !== at.code)) this.follow('Following your party')
    else if (!code) {
      game?.stop()
      if (this.line.state.lead !== this.told) notice('Your party has a new leader', 'This takes a moment.')
      else
        notice(
          `${name || 'Your leader'} has left`,
          'Your party stays together. If they aren’t back in a moment, the next of you leads. Your own islands and saved builds are just as you left them.',
        )
    }
  }
  /** Our line to the leader's world has ended. Whether the party will see to it. */
  adrift(how: Ending) {
    if (how === 'removed') return false
    if (this.lost) return true // and the page says so
    void this.changed(this.at?.code ?? null, 3000).then(on => {
      if (on) this.settle()
      else if (!this.lost && !this.leaving) farewell(how, false)
    })
    return true
  }
  /** Nobody can come to the world that we opened any more. If the relay still knows us we open another. */
  async shut() {
    await seconds(3000)
    if (this.leads && !this.lost) this.follow('Following your party')
  }
  private follow(title: string) {
    if (this.leaving) return
    this.leaving = true
    this.remember(title)
    this.game?.stop()
    notice(title, 'This takes a moment.')
    const to = new URL(this.link)
    history.replaceState(history.state, '', to)
    location.reload()
  }
  /** Takes the party to another island. Says no if the relay does not hear us. */
  async take(to: string) {
    if (!this.leads || this.leaving || this.moving) return false
    // Not `leaving`: a line that ends while we wait has to be heard, or nothing ever says that it has.
    this.moving = true
    this.line.move(to)
    const end = performance.now() + 4000
    while (this.line.state.island !== to && !this.lost && performance.now() < end) await seconds(30)
    this.moving = false
    if (this.line.state.island !== to || this.lost) return false
    this.follow(`Going to ${islandOf(to).name}`)
    return true
  }
  /**
   * Hands the party to somebody else in it, who leads from now on, in a world of their own. `ask` tells the relay which of our
   * guests. Says no if nothing comes of it: they came by the code of this world, and are not of the party.
   */
  async hand(name: string, ask: () => void) {
    if (!this.leads || this.leaving || this.moving) return false
    this.moving = true
    ask()
    const end = performance.now() + 4000
    while (this.leads && !this.lost && performance.now() < end) await seconds(30)
    this.moving = false
    if (this.leads || this.lost) return false
    this.follow(`${name} leads the party now`)
    return true
  }
  quit() {
    this.leaving = true
    this.line.leave()
  }
  /** Leaves for good, and goes home. If we led, the next of them does. */
  leave() {
    this.quit()
    location.href = pageWith()
  }
}

function hold({ door, code }: relay.Opened, island: string): Held {
  const waiting = new Map<Wire, string[]>()
  let lost: Ending | null = null
  door.answer = w => {
    const said: string[] = []
    waiting.set(w, said)
    w.hear = text => said.push(text)
    w.closed = () => waiting.delete(w)
  }
  door.closed = (how = 'lost') => {
    lost = how
  }
  addEventListener('pagehide', () => door.close())
  return {
    door,
    code,
    island,
    hand() {
      for (const [w, said] of waiting) {
        door.answer(w)
        for (const text of said) w.hear(text)
      }
      waiting.clear()
      if (lost) door.closed?.(lost)
    },
  }
}
