import { checkIsland, type Island } from '../../core/island.ts'
import type { Look } from '../../core/look.ts'
import { read } from '../checked.ts'
import { fullToday } from '../full.ts'
import { tidyPerson, VERSION, WORKS_MISMATCH, WORKS_RULES, type Down, type Up } from '../messages.ts'
import type { Wire } from '../wire.ts'
import { TEMPLE_RULES } from '../temple.ts'

export interface Welcome {
  wire: Wire
  id: number
  name: string
  island: Island
}

/** What a host gives as a reason, whatever it is. */
export const reason = (why: unknown) => (typeof why === 'string' ? why.slice(0, 120) : 'That didn’t work')

/** Introduces us to a host. Fails with the reason if they will not have us. */
export function knock(wire: Wire, name: string, look: Look, patience = 8000): Promise<Welcome> {
  return new Promise((yes, no) => {
    const late = setTimeout(() => {
        wire.close()
        no(new Error('Nobody answered'))
      }, patience),
      stop = (why: string) => {
        clearTimeout(late)
        wire.close()
        no(new Error(why))
      }
    wire.closed = how => {
      clearTimeout(late)
      no(new Error(fullToday(how) || 'That world has closed'))
    }
    wire.hear = text => {
      const m = read<Down>(text)
      if (!m || Array.isArray(m)) return
      if (m.k === 'no') stop(reason(m.why))
      else if (m.k === 'welcome') {
        const wrong = checkIsland(m.island)
        if (wrong.length || !Number.isInteger(m.id)) {
          console.warn('Their island will not do', wrong)
          stop('Their island has something wrong with it')
          return
        }
        if (m.island.sanctuary && m.heart !== TEMPLE_RULES)
          return stop('Both players need the same Green Isle. Reload and try again.')
        if (m.island.engineering && m.works !== WORKS_RULES) return stop(WORKS_MISMATCH)
        clearTimeout(late)
        yes({ wire, id: m.id, name: tidyPerson(m.name), island: m.island })
      }
    }
    const hi = () =>
      wire.send(
        JSON.stringify({ k: 'hi', version: VERSION, heart: TEMPLE_RULES, works: WORKS_RULES, name, look } satisfies Up),
      )
    wire.gap = hi
    hi()
  })
}
