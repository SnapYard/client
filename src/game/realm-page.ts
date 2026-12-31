import type { WorldKeeper } from '../ui/worlds.ts'
import { askWhere } from '../ui/worlds-ask.ts'
import { changes, forget, keptAt, restore } from './before.ts'
import type { Game } from './game.ts'
import { choose, chosen, exists, make, noMore, realms, remove, rename, standing, unaskedName } from './realm.ts'
import { type Answer, type Asking, partyName } from './realm-party.ts'
import { openHere } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'save' | 'together'>>

const BLOCKED = 'This browser is blocking saves, so nothing was changed'
const list = () => realms().map(r => ({ ...r, ...standing(r.id), before: keptAt(r.id) }))
function unused() {
  const taken = new Set(realms().map(r => r.name))
  let n = realms().length + 1
  while (taken.has(`World ${n}`)) n++
  return `World ${n}`
}
/** The worlds as the menu shows them. To open another, the page saves this one and loads again, as when we go to another island. */
export function worldsOf(game: () => Needs | null, say: (text: string, seconds?: number) => void): WorldKeeper {
  const open = (id: string) => {
    if (!exists(id)) return say('That world was deleted in another tab')
    if (game()?.save() === false || !choose(id))
      return say('This browser has no room to save what is here, so you can’t switch worlds', 6)
    location.reload()
  }
  return {
    list,
    names: realms,
    here: openHere,
    full: noMore,
    unused,
    open,
    make(name) {
      const id = make(name)
      if (id) open(id)
      else say(noMore() || BLOCKED, 6)
    },
    rename(id, name) {
      if (!rename(id, name)) say(BLOCKED, 6)
    },
    remove(id) {
      // Never the one that is open here, whoever asks.
      if (id === openHere() || !remove(id)) say(BLOCKED, 6)
    },
    changes,
    closes: id => id === openHere() && !!game()?.together.host,
    restore(id) {
      if (!restore(id)) say('The copy could not be put back, so nothing was changed', 6)
      // What stands here is not what is saved now. As the page goes it tells so by the stamp, and saves nothing over it.
      else if (id === openHere()) location.reload()
    },
    forget,
  }
}
/** Asks a leader which world their party plays in, on a page that has no game yet. */
export function askWorld(seconds: number): Asking {
  let end = () => '',
    done: (a: Answer) => void
  const answer = new Promise<Answer>(d => (done = d)),
    say = (a: Answer) => {
      end()
      done(a)
    }
  end = askWhere(
    {
      list,
      names: realms,
      here: chosen,
      full: noMore,
      unused: () => partyName(),
      unanswered: () => unaskedName(partyName()),
      open: id => say({ open: id }),
      make: name => say({ make: name }),
      rename,
      remove,
      changes,
      closes: () => false,
      restore,
      forget,
    },
    seconds,
  )
  return { answer, end: () => end() }
}
