import { Refused } from '../rest.ts'
import { FILTER, type Layout, NOTIFICATIONS, QUIET, VERIFICATION } from './layout.ts'
import type { Live } from './live.ts'
import type { Plan } from './plan.ts'

/** The id of a channel for the layout's name for it, or nothing if it is still to be made. */
const idOf = (name: string, l: Layout, live: Live) =>
  live.channel(
    name,
    l.categories.some(c => c.channels.some(x => x.name === name && x.kind === 'voice')),
  )?.id

/** The server's own settings. What the layout does not say stays as it is. */
export function planServer(l: Layout, live: Live, { steps }: Plan) {
  const s = l.server
  if (!s) return
  const g = live.guild,
    what: string[] = [],
    body: Record<string, () => unknown> = {},
    set = (key: string, value: unknown, was: unknown, say: string) => {
      if (value === undefined || value === was) return
      body[key] = () => value
      what.push(say)
    },
    channel = (key: string, name: string | undefined, was: string | null, say: string) => {
      if (!name || (was && idOf(name, l, live) === was)) return
      body[key] = () => idOf(name, l, live)
      what.push(`${say} #${name}`)
    }
  set('name', s.name, g.name, `call it ${s.name}`)
  set('description', s.description, g.description, `describe it as “${s.description}”`)
  set(
    'default_message_notifications',
    s.notifications && NOTIFICATIONS[s.notifications],
    g.default_message_notifications,
    `tell people of ${s.notifications} unless they choose otherwise`,
  )
  set(
    'verification_level',
    s.verification && VERIFICATION[s.verification],
    g.verification_level,
    `verification ${s.verification}`,
  )
  set(
    'explicit_content_filter',
    s.filter && FILTER[s.filter],
    g.explicit_content_filter,
    `look through pictures from ${s.filter}`,
  )
  channel('system_channel_id', s.system, g.system_channel_id, 'Discord’s own notices go to')
  if (s.quiet)
    set(
      'system_channel_flags',
      // Notices that the layout has no word for stay as they are.
      (g.system_channel_flags & ~0b1111) | s.quiet.reduce((n, q) => n | (1 << QUIET[q]), 0),
      g.system_channel_flags,
      s.quiet.length ? `no notices of ${s.quiet.join(', ')}` : 'every notice',
    )
  channel('rules_channel_id', s.rules, g.rules_channel_id, 'the rules are in')
  channel('public_updates_channel_id', s.updates, g.public_updates_channel_id, 'Discord writes to the maintainers in')
  if (s.community !== undefined && s.community !== g.features.includes('COMMUNITY')) {
    const others = g.features.filter(f => f !== 'COMMUNITY')
    set(
      'features',
      s.community ? [...others, 'COMMUNITY'] : others,
      null,
      s.community ? 'make it a community server' : 'no longer a community server',
    )
  }
  if (what.length)
    steps.push({
      say: `The server: ${what.join('; ')}`,
      act: async () => {
        const all = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v()]))
        Object.assign(live.guild, await live.rest.ask('PATCH', `/guilds/${live.id}`, all))
      },
    })
}

interface Welcome {
  description: string | null
  welcome_channels: { channel_id: string; description: string; emoji_name: string | null }[]
}
export async function planWelcome(l: Layout, live: Live, { steps }: Plan) {
  const w = l.welcomeScreen
  if (!w) return
  const on = live.guild.features.includes('WELCOME_SCREEN_ENABLED'),
    now = live.guild.features.includes('COMMUNITY')
      ? await live.rest.get<Welcome>(`/guilds/${live.id}/welcome-screen`).catch((e: unknown) => {
          // A server that never had one says that there is none.
          if (e instanceof Refused && e.status === 404) return null
          throw e
        })
      : null,
    want = () => ({
      description: w.description ?? null,
      welcome_channels: w.channels.map(c => ({
        channel_id: idOf(c.channel, l, live) ?? '',
        description: c.text,
        emoji_id: null,
        emoji_name: c.emoji ?? null,
      })),
    }),
    plain = (x: Welcome | null) =>
      JSON.stringify([
        x?.description ?? null,
        x?.welcome_channels.map(c => [c.channel_id, c.description, c.emoji_name ?? null]),
      ])
  if (on && plain(now) === plain(want())) return
  steps.push({
    say: `The welcome screen: show ${w.channels.map(c => `#${c.channel}`).join(', ')}`,
    act: () => live.rest.ask('PATCH', `/guilds/${live.id}/welcome-screen`, { enabled: true, ...want() }),
  })
}

interface Prompt {
  id: string
  title: string
  single_select: boolean
  required: boolean
  options: {
    id: string
    title: string
    description: string | null
    channel_ids: string[]
    role_ids: string[]
    emoji?: { name: string | null }
  }[]
}
interface Onboarding {
  enabled: boolean
  default_channel_ids: string[]
  prompts: Prompt[]
}
let made = 0
/** An id for something new, made as Discord makes its own: the time since 2015, and a number. */
const fresh = () => String((BigInt(Date.now() - 1_420_070_400_000) << 22n) | BigInt(made++ & 4095))

export async function planOnboarding(l: Layout, live: Live, { steps }: Plan) {
  const o = l.onboarding
  if (!o) return
  const now = await live.rest.get<Onboarding>(`/guilds/${live.id}/onboarding`),
    ids = (names: string[] | undefined, of: (n: string) => string | undefined) =>
      (names ?? []).map(n => of(n) ?? '').sort(),
    channel = (n: string) => idOf(n, l, live),
    want = o.questions.map(q => ({
      title: q.title,
      single_select: !!q.one,
      required: !!q.required,
      answers: q.answers,
    })),
    sketch = (x: typeof want) =>
      x.map(q => [
        q.title,
        q.single_select,
        q.required,
        q.answers.map(a => [
          a.title,
          a.text ?? null,
          a.emoji ?? null,
          ids(a.channels, channel),
          ids(a.roles, n => live.role(n)?.id),
        ]),
      ]),
    is = now.prompts.map(q => [
      q.title,
      q.single_select,
      q.required,
      q.options.map(a => [
        a.title,
        a.description || null,
        a.emoji?.name || null,
        a.channel_ids.toSorted(),
        a.role_ids.toSorted(),
      ]),
    ])
  if (
    now.enabled &&
    JSON.stringify(now.default_channel_ids.toSorted()) === JSON.stringify(ids(o.channels, channel)) &&
    JSON.stringify(is) === JSON.stringify(sketch(want))
  )
    return
  steps.push({
    say: `What newcomers see: ${o.channels.map(c => `#${c}`).join(', ')}, and ${o.questions.length ? `the question ${o.questions.map(q => `“${q.title}”`).join(', ')}` : 'no questions'}`,
    act: () =>
      live.rest.ask('PUT', `/guilds/${live.id}/onboarding`, {
        enabled: true,
        mode: 0,
        default_channel_ids: ids(o.channels, channel),
        prompts: want.map(q => {
          const old = now.prompts.find(p => p.title === q.title)
          return {
            id: old?.id ?? fresh(),
            type: 0,
            title: q.title,
            single_select: q.single_select,
            required: q.required,
            in_onboarding: true,
            options: q.answers.map(a => ({
              id: old?.options.find(x => x.title === a.title)?.id ?? fresh(),
              title: a.title,
              description: a.text ?? null,
              channel_ids: ids(a.channels, channel),
              role_ids: ids(a.roles, n => live.role(n)?.id),
              ...(a.emoji && { emoji_name: a.emoji }),
            })),
          }
        }),
      }),
  })
}
