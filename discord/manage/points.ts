import { Book } from '../points/book.ts'
import { checked, handOver, hold, type Job } from '../points/desk.ts'
import { carry, lineOf, markOf } from '../points/hand.ts'
import { Ladder, sync } from '../points/roles.ts'
import { count, describe, readRules, type Rules } from '../points/rules.ts'
import { isId, type ToolSettings } from '../settings.ts'
import { speakAs } from '../speak.ts'
import { Live } from './live.ts'

const REASON = 'Snapyard tiers'
/** How many the list shows. */
const SHOWN = 20

export interface Asked {
  /** Only say what `sync` would do. */
  dry: boolean
  /** The maintainer who gives or takes, by their Discord id. */
  by?: string
  server?: string
}
const idOf = (word = '') => /^(?:<@!?)?(\d{17,20})>?$/.exec(word)?.[1]
const when = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')

/** Speaks as the bot that looks after the server, and looks at the server's roles. Giving and taking roles needs this. */
async function atServer(s: ToolSettings, rules: Rules, home: string, out: (line: string) => void, api?: string) {
  if (!isId(home)) throw new Error('Say which server: set DISCORD_HOME to its id, or add --server <id>')
  const { rest } = await speakAs('admin', s, api, REASON),
    said = (line: string) => out(rest.hide(line)),
    me = (await rest.get<{ id: string }>('/users/@me')).id,
    // What goes wrong with one member's role is among the lines about that member.
    ladder = new Ladder(rest, home, rules, line => line.startsWith('A role could not') || said(line))
  ladder.look(await new Live(rest, home, me).look())
  return { rest, ladder, said }
}
/** Does a job at once if no steward has the file, and hands it to the steward if one does. Either way the points are written by one program. */
async function byHand(
  job: Job,
  file: string,
  s: ToolSettings,
  rules: Rules,
  asked: Asked,
  out: (l: string) => void,
  api?: string,
) {
  const held = hold(file)
  if ('by' in held) {
    for (const line of await handOver(file, job)) out(line)
    return
  }
  try {
    const home = asked.server ?? s.home,
      { rest, ladder, said } = await atServer(s, rules, home, out, api),
      book = await Book.open(file)
    for (const line of await carry(job, { book, rules, ladder, rest, home, now: Date.now })) said(line)
  } finally {
    held.release()
  }
}
async function show(words: string[], file: string, rules: Rules, out: (line: string) => void) {
  const book = await Book.read(file),
    now = Date.now(),
    id = idOf(words[0])
  if (!words.length) {
    const top = book.top(SHOWN)
    for (const [i, [who, m]] of top.entries()) out(`${String(i + 1).padStart(2)}. ${lineOf(who, m, rules, now)}`)
    out(top.length ? `${count(book.size)} members in ${file}` : `Nobody has points yet in ${file}`)
    return
  }
  if (!id) throw new Error(`points takes nothing, a member’s id, give, take, forget, sync or rules. Not ${words[0]}`)
  const m = book.of(id)
  if (!m) {
    out(`${id} has no points`)
    return
  }
  out(lineOf(id, m, rules, now))
  const today = Object.entries(m.day === Math.floor(now / 86_400_000) ? m.today : {})
  out(`  Today: ${today.map(([k, v]) => `${k} ${v}`).join(', ') || 'nothing yet'}`)
  if (m.firsts.length) out(`  Had once: ${m.firsts.join(', ')}`)
  for (const n of m.notes)
    out(`  ${when(n.at)} UTC: ${n.n > 0 ? `given ${n.n}` : `${-n.n} taken`}${n.by ? ` by ${n.by}` : ''}, “${n.why}”`)
}

/** The command `points`: looking needs only the file, and whatever changes a role also needs the bot. */
export async function points(
  words: string[],
  asked: Asked,
  s: ToolSettings,
  out: (line: string) => void,
  api?: string,
) {
  const file = s.points?.file,
    [how, who, ...more] = words
  if (!file) throw new Error('Set SNAPYARD_POINTS to the file that points are kept in')
  const rules = readRules(s.points?.rules || undefined)
  if (how === 'rules') {
    // Connecting an account is among them only where the steward would be shown the file that says who has.
    for (const line of describe(rules, { linked: !!s.points?.links }))
      out(line.replaceAll('**', '').replaceAll('`', ''))
  } else if (how === 'give' || how === 'take') {
    // The number may be left out when giving: then it is what the rules say help is worth.
    const said = /^\d+$/.test(more[0] ?? ''),
      n = said ? Number(more[0]) : how === 'give' ? rules.earn.helped.points : NaN,
      why = more.slice(said ? 1 : 0).join(' ')
    if (!idOf(who) || !n) throw new Error(`points ${how} takes a member’s id, a number of points and why, in quotes`)
    if (asked.dry) throw new Error('--dry goes with points sync. Giving and taking have no trial run')
    const job = checked({
      what: 'adjust',
      mark: markOf(rules),
      member: idOf(who),
      n: how === 'give' ? n : -n,
      why,
      by: asked.by ?? '',
    })
    await byHand(job, file, s, rules, asked, out, api)
  } else if (how === 'forget') {
    if (!idOf(who) || more.length || asked.dry) throw new Error('points forget takes a member’s id, and nothing else')
    await byHand(checked({ what: 'forget', mark: markOf(rules), member: idOf(who) }), file, s, rules, asked, out, api)
  } else if (how === 'sync' && asked.dry) {
    const home = asked.server ?? s.home,
      { rest, ladder, said } = await atServer(s, rules, home, out, api)
    for (const line of await sync(await Book.read(file), rules, ladder, rest, home, true)) said(line)
  } else if (how === 'sync') await byHand({ what: 'sync', mark: markOf(rules) }, file, s, rules, asked, out, api)
  else await show(words, file, rules, out)
}
