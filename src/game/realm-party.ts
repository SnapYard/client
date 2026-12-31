import type { Island } from '../core/island.ts'
import { adopt, begun, chosen, claim, exists, hasCopies, make, makeUnasked, realms } from './realm.ts'
import { openRealm, type Place, stored } from './store.ts'

/** What a leader answers: one of their worlds, or the name of a new one. */
export type Answer = { open: string } | { make: string }
export interface Asking {
  answer: Promise<Answer>
  /** Takes the question away. The name that was being typed for a new world, if any. */
  end(): string
}
/** Seconds to answer. The relay gives a leader 90 to open their game, and it has to load in the rest. */
export const WAIT = 30
/** How many seconds are spent on finding out whether they have built anything. */
const LOOK = 5
/** Which world this tab's party plays in, from one page to the next, and what a party's islands were kept under before they had one. */
const CHOICE = 'snapyard-party-world',
  PLACES = 'snapyard-party-places'
interface Choice {
  id: string
  world: string
  name: string
  /** Its leader did not say where to play. */
  unasked?: boolean
}
function recall(key: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? 'null') as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}
function remember(choice: Choice) {
  try {
    sessionStorage.setItem(CHOICE, JSON.stringify(choice))
  } catch {
    // Then the leader is asked again on the next island.
  }
}
/** The world of a party that this tab has led on an island that is kept, or an empty text. On a match's page another one is open. */
export function worldOf(party: string | null) {
  const choice = recall(CHOICE)
  return party && choice?.id === party && typeof choice.world === 'string' ? choice.world : ''
}
/** What a party's new world is called until its leader says otherwise. */
export function partyName(day = new Date()) {
  const name = `Party, ${day.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`,
    taken = new Set(realms().map(r => r.name))
  let n = 1
  while (taken.has(n > 1 ? `${name} (${n})` : name)) n++
  return n > 1 ? `${name} (${n})` : name
}

/** A game's island is not kept, so there a leader is not asked. They are once the party comes to one that is. */
export const kept = (i: Island) => !i.match && !i.battle && !i.football
/**
 * Opens the world that the party plays in. Its leader is asked once in each party, before anybody can come in. If they do not answer in
 * time it is a new one: never one that is there, which others could then take apart. Who has built nothing yet has nothing to choose:
 * closing the page saves an island even so, and `untouched` tells whether those that are saved are as the game gave them.
 * Only this tab plays in it, for as long as it is in the party: afterwards, and in any other tab, the world from before is open.
 */
export async function settle(
  party: string,
  ask: (seconds: number) => Asking,
  stays = () => Promise.resolve(),
  untouched: (places: Record<string, Place>) => Promise<boolean> = () => Promise.resolve(false),
  seconds = WAIT,
) {
  const before = recall(CHOICE)
  if (before?.id === party && typeof before.world === 'string') {
    openRealm(before.world, String(before.name || partyName()), before.unasked === true)
    return
  }
  const now = chosen()
  let answer: Answer | null = { open: now },
    typed = ''
  const bare = async () => {
    openRealm(now)
    if (hasCopies(now)) return false
    if (!begun(now)) return true
    // Where it cannot be told soon, they are asked: the relay does not wait for long.
    let timer: ReturnType<typeof setTimeout>
    const slow = new Promise<boolean>(done => (timer = setTimeout(() => done(false), LOOK * 1000)))
    const none = await Promise.race([untouched(stored.places ?? {}).catch(() => false), slow])
    clearTimeout(timer!)
    return none
  }
  if (realms().length > 1 || !(await bare())) {
    const asking = ask(seconds)
    let timer: ReturnType<typeof setTimeout>
    const late = new Promise<null>(done => (timer = setTimeout(() => done(null), seconds * 1000)))
    answer = await Promise.race([asking.answer, late])
    if (!answer) typed = asking.end()
    clearTimeout(timer!)
    await stays()
  }
  // Another tab may have deleted it in the meantime.
  if (answer && 'open' in answer && !exists(answer.open)) answer = null
  const name = !answer ? typed || partyName() : 'make' in answer ? answer.make || partyName() : '',
    world = !answer ? makeUnasked(name) : 'open' in answer ? answer.open : make(name, true)
  if (answer) claim(world)
  remember({ id: party, world, name, unasked: !answer })
  openRealm(world, name, !answer)
}
/**
 * A party used to play on islands of its own, which only the leader's tab kept, for as long as it was open. A tab that still has them makes a
 * world of them, and the party goes on in that. Where there is no room they stay, for the next page to try again.
 */
export function adoptOld(party: string | null) {
  const old = recall(PLACES),
    places = old?.places
  if (!places || typeof places !== 'object' || !Object.keys(places).length) return
  const name = partyName(),
    world = adopt(name, Object.keys(places)[0], places)
  if (!world) return
  sessionStorage.removeItem(PLACES)
  if (old.id === party && party) remember({ id: party, world, name })
}
