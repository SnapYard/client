import type { Live } from '../manage/live.ts'
import { bits } from '../manage/permissions.ts'
import { Refused, type Rest } from '../rest.ts'
import type { Book } from './book.ts'
import { count, type Rules, tierFor } from './rules.ts'

/** Discord's number for somebody who is not in the server. */
const GONE = 10007
/** For the log, which names nobody: what went wrong without the member that it went wrong for. */
const forAnybody = (text: string) => text.replace(/\/members\/\d+/g, '/members/…')

/**
 * The roles of the tiers, on one server. Everything that gives or takes a role goes through here, and it knows no role but the ladder's:
 * whatever else somebody holds is never touched.
 */
export class Ladder {
  private readonly rest: Rest
  private readonly home: string
  private readonly rules: Rules
  private readonly note: (text: string) => void
  /** The ladder's roles that are there and stand below the bot's own, by name. */
  private readonly ids = new Map<string, string>()
  private readonly said = new Set<string>()
  /** The channel that new tiers are announced in, once it is found. */
  private news = ''
  readonly count = { given: 0, taken: 0, refused: 0, announced: 0 }

  constructor(rest: Rest, home: string, rules: Rules, note: (text: string) => void) {
    this.rest = rest
    this.home = home
    this.rules = rules
    this.note = note
  }
  /** Says something once, however often it comes up. */
  once(text: string) {
    if (this.said.has(text)) return
    // More kinds of trouble than this are not worth remembering each.
    if (this.said.size >= 200) this.said.clear()
    this.said.add(text)
    this.note(text)
  }
  /** Finds the ladder's roles as the server has them now. What is wrong with one is said once, and points are counted all the same. */
  look(live: Live) {
    this.ids.clear()
    const may = live.boss || !!(live.mine & bits(['MANAGE_ROLES'])),
      later = 'Points are counted all the same, and “points sync” gives the roles once that is put right'
    if (!may) this.once(`The bot may not manage roles on this server, so it gives none. ${later}`)
    for (const t of this.rules.tiers) {
      let role
      try {
        role = live.role(t.role)
      } catch (e) {
        this.once(`${(e as Error).message}. ${later}`)
        continue
      }
      if (!role) this.once(`There is no role called ${t.role}. ${later}`)
      else if (role.position >= live.height)
        this.once(`The role ${t.role} does not stand below the bot’s own, so the bot cannot give it. ${later}`)
      else if (may) this.ids.set(t.role, role.id)
    }
    try {
      this.news = live.channel(this.rules.announce, false)?.id ?? ''
      if (!this.news) this.once(`There is no channel #${this.rules.announce}, so new tiers are not announced`)
    } catch (e) {
      this.news = ''
      this.once(`${(e as Error).message}. Until then new tiers are not announced`)
    }
  }
  /** Whether this is one of the ladder's roles that the bot can give. */
  has(role: string) {
    return [...this.ids.values()].includes(role)
  }
  /** What must change for somebody who holds these roles to hold their tier's role and no other of the ladder. */
  plan(tier: string, holds: string[]) {
    const want = this.ids.get(tier),
      names = new Map([...this.ids].map(([name, id]) => [id, name]))
    // While their tier's role cannot be given, they keep the one that they have.
    if (tier && !want) return { give: [], take: [] }
    return {
      give: want && !holds.includes(want) ? [{ id: want, name: tier }] : [],
      take: holds.filter(id => id !== want && names.has(id)).map(id => ({ id, name: names.get(id)! })),
    }
  }
  fits(tier: string, holds: string[]) {
    const p = this.plan(tier, holds)
    return !p.give.length && !p.take.length
  }
  /** The roles that somebody holds, or nothing if they are not in the server. */
  private async held(user: string) {
    try {
      return (await this.rest.get<{ roles: string[] }>(`/guilds/${this.home}/members/${user}`)).roles
    } catch (e) {
      if (e instanceof Refused && e.status === 404) return undefined
      throw e
    }
  }
  /**
   * Makes somebody's roles fit their tier, and says in words what it did. `holds` are their roles when an event has just said them, which
   * saves asking. It never throws: what Discord refuses is said once in the log, and counted.
   */
  async settle(user: string, tier: string, holds?: string[]): Promise<string[]> {
    const done: string[] = []
    try {
      const has = holds ?? (await this.held(user))
      if (!has) return ['They are not in the server, so no role was changed']
      const { give, take } = this.plan(tier, has)
      // The new one first, so that nobody is without a tier in between.
      for (const [role, on] of [...give.map(r => [r, true] as const), ...take.map(r => [r, false] as const)]) {
        // Whatever else is asked of it, a role that is not the ladder's goes nowhere.
        if (!this.has(role.id)) continue
        await this.rest.ask(on ? 'PUT' : 'DELETE', `/guilds/${this.home}/members/${user}/roles/${role.id}`)
        this.count[on ? 'given' : 'taken']++
        done.push(`${on ? 'Gave' : 'Took'} the role ${role.name}`)
      }
    } catch (e) {
      if (e instanceof Refused && (e.code === GONE || e.status === 404))
        return [...done, 'They are not in the server, so no role was changed']
      this.count.refused++
      const why = e instanceof Error ? e.message : 'unknown fault'
      this.once(forAnybody(`A role could not be changed: ${why}`))
      done.push(`A role could not be changed: ${why}`)
    }
    return done
  }
  /** One line where the rules say, which calls nobody: the name is shown and no notice is sent. */
  async cheer(user: string, tier: string) {
    if (!this.news || this.rules.tiers.find(t => t.role === tier)?.quiet) return
    try {
      // A line that cannot be written within a minute is old news, and too many at once must not pile up.
      await this.rest.ask(
        'POST',
        `/channels/${this.news}/messages`,
        { content: `<@${user}> has reached **${tier}**.`, allowed_mentions: { parse: [] } },
        { patience: 60_000 },
      )
      this.count.announced++
    } catch (e) {
      this.count.refused++
      this.once(`A new tier could not be announced: ${e instanceof Error ? e.message : 'unknown fault'}`)
    }
  }
}

interface Listed {
  user?: { id: string; bot?: boolean }
  roles: string[]
}
/**
 * Makes everybody's tier follow their total, down as well as up, and their roles follow the tier. This is for after the rules have changed.
 * With `dry` it changes nothing and says what it would do. Members are named by their numbers only.
 */
export async function sync(book: Book, rules: Rules, ladder: Ladder, rest: Rest, home: string, dry: boolean) {
  const lines: string[] = [],
    would = dry ? 'would become' : 'becomes'
  let changes = 0
  for (const [id, m] of book.all()) {
    const tier = tierFor(rules, m.total)?.role ?? ''
    if (tier === m.tier) continue
    lines.push(`${id}: ${m.tier || 'no tier'} ${would} ${tier || 'no tier'}, with ${count(m.total)} points`)
    changes++
    if (!dry) m.tier = tier
  }
  if (changes && !dry) await book.save()
  let after = '0',
    seen = 0
  for (;;) {
    const some = await rest.get<Listed[]>(`/guilds/${home}/members?limit=1000&after=${after}`)
    for (const { user, roles } of some) {
      // A bot earns nothing, and whatever role somebody gave one is theirs to take.
      if (!user || user.bot) continue
      const tier = tierFor(rules, book.of(user.id)?.total ?? 0)?.role ?? '',
        { give, take } = ladder.plan(tier, roles)
      if (!give.length && !take.length) continue
      changes++
      const what = [...give.map(r => `give ${r.name}`), ...take.map(r => `take ${r.name}`)].join(', ')
      if (dry) lines.push(`${user.id}: would ${what}`)
      else lines.push(`${user.id}: ${(await ladder.settle(user.id, tier, roles)).join('. ') || what}`)
    }
    seen += some.length
    const last = some.at(-1)?.user?.id
    if (some.length < 1000 || !last) break
    after = last
  }
  lines.push(
    changes
      ? `${changes} ${changes === 1 ? 'change' : 'changes'} ${dry ? 'would be made' : 'made'}, with ${seen} members looked at`
      : `Every tier and role fits its total, with ${seen} members looked at`,
  )
  return lines
}
