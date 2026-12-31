import { type ChannelPlan, KINDS, type Layout, type Rights, type RolePlan } from './layout.ts'
import { byPlace, byRank, CATEGORY, type Channel, isVoice, type Live, type Overwrite, text } from './live.ts'
import { bits, difference, namesIn } from './permissions.ts'
import { planPosts } from './posts.ts'
import { planExact, planRemoval } from './removal.ts'
import { planOnboarding, planServer, planWelcome } from './server.ts'

/** One change: what it is, in words, and how it is made. By then the changes before it have been. */
export interface Step {
  say: string
  act(): Promise<unknown>
  /** What it deletes. If Discord does not allow that, `act` gives its words, and the rest can go on. */
  id?: string
}
export interface Plan {
  steps: Step[]
  /** What is worth knowing but changes nothing. */
  notes: string[]
  /** What `exact` would delete, by its id, for whoever has to agree to it. */
  doomed: Doomed[]
}
export interface Doomed {
  id: string
  say: string
  kind: 'channel' | 'category' | 'role'
}
const colorOf = (r: RolePlan) => (r.color ? Number.parseInt(r.color.slice(1), 16) : undefined)
const listed = (all: string[]) => all.join(', ')

function planRoles(l: Layout, live: Live, { steps, notes }: Plan) {
  const at = `/guilds/${live.id}/roles`,
    { rest } = live,
    plans = l.roles ?? []
  if (l.everyone) {
    const was = BigInt(live.role('@everyone')!.permissions),
      want = bits(l.everyone)
    if (was !== want)
      steps.push({
        say: `What everybody may do: ${difference(was, want)}`,
        act: () => rest.ask('PATCH', `${at}/${live.id}`, { permissions: String(want) }),
      })
  }
  for (const r of plans) {
    const is = live.role(r.name),
      color = colorOf(r),
      body = {
        name: r.name,
        ...(r.may && { permissions: String(bits(r.may)) }),
        ...(color !== undefined && { colors: { primary_color: color, secondary_color: null, tertiary_color: null } }),
        ...(r.apart !== undefined && { hoist: r.apart }),
        ...(r.mentionable !== undefined && { mentionable: r.mentionable }),
      }
    if (!is) {
      steps.push({
        say: `Make the role ${r.name}${r.color ? `, colored ${r.color}` : ''}${r.apart ? ', shown apart' : ''}. ${r.may?.length ? `It may ${listed(r.may)}` : 'It gives no permissions'}`,
        // Without a word about permissions a new role gets everybody's.
        act: async () => live.roles.push(await rest.ask('POST', at, { permissions: '0', ...body })),
      })
      continue
    }
    if (is.position >= live.height)
      notes.push(`${is.name} stands above the bot’s own role, so the bot cannot change it`)
    const now = is.colors?.primary_color ?? is.color ?? 0,
      what = [
        ...(is.name === r.name ? [] : [`call it ${r.name}`]),
        ...(r.may && BigInt(is.permissions) !== bits(r.may) ? [difference(BigInt(is.permissions), bits(r.may))] : []),
        ...(color !== undefined && now !== color ? [`color it ${r.color}`] : []),
        ...(r.apart !== undefined && is.hoist !== r.apart
          ? [r.apart ? 'show it apart' : 'no longer show it apart']
          : []),
        ...(r.mentionable !== undefined && is.mentionable !== r.mentionable
          ? [r.mentionable ? 'let anybody mention it' : 'no longer let anybody mention it']
          : []),
      ]
    if (what.length)
      steps.push({
        say: `Role ${is.name}: ${what.join('; ')}`,
        act: async () => Object.assign(is, await rest.ask('PATCH', `${at}/${is.id}`, body)),
      })
  }
  // A new role comes in below all the others.
  const old = plans.map(r => live.role(r.name)).map((is, i) => ({ is, name: plans[i].name })),
    will = [...old.filter(o => o.is).sort((a, b) => byRank(a.is!, b.is!)), ...old.filter(o => !o.is)]
  if (will.every((o, i) => o.name === plans[i].name)) return
  // Discord refuses all of it if one of them is, or would come, as high as the bot's own role.
  if (plans.length >= live.height || old.some(o => o.is && o.is.position >= live.height))
    notes.push(
      'The roles are not in the order of the layout, and the bot cannot move them, because its own role is not high enough. In the server’s settings, under Roles, drag the bot’s role to the top. If it is there already, drag any role and drop it, which makes Discord count them afresh. Then run apply again',
    )
  else
    steps.push({
      say: `Put the roles in this order, the highest first: ${listed(plans.map(r => r.name))}`,
      act: () =>
        rest.ask(
          'PATCH',
          at,
          plans.toReversed().map((r, i) => ({ id: live.role(r.name)!.id, position: i + 1 })),
        ),
    })
}

/** The overwrites that a channel is to have. Those for people, and for roles that the layout does not know, stay as they are. */
function overwrites(rights: Rights, live: Live, theirs: Overwrite[]) {
  return [
    ...theirs,
    ...Object.entries(rights).map(([who, { may, not }]) => ({
      id: live.role(who)!.id,
      type: 0,
      allow: String(bits(may)),
      deny: String(bits(not)),
    })),
  ]
}
/** What has to change in who may do what in a channel, in words. */
function rightsDiffer(rights: Rights, c: Channel, l: Layout, live: Live) {
  const known = new Map(['@everyone', ...(l.roles ?? []).map(r => r.name)].map(n => [live.role(n)?.id, n])),
    all = c.permission_overwrites ?? [],
    ours = all.filter(o => o.type === 0 && known.has(o.id)),
    what: string[] = []
  for (const who of new Set([...Object.keys(rights), ...ours.map(o => known.get(o.id)!)])) {
    const o = ours.find(o => known.get(o.id) === who),
      may = difference(BigInt(o?.allow ?? 0), bits(rights[who]?.may)),
      not = difference(BigInt(o?.deny ?? 0), bits(rights[who]?.not))
    if (may) what.push(`allowed to ${who}: ${may}`)
    if (not) what.push(`forbidden to ${who}: ${not}`)
  }
  return { what, theirs: all.filter(o => !ours.includes(o)) }
}
const rightsIn = (r: Rights) =>
  Object.entries(r)
    .flatMap(([who, { may, not }]) => [
      ...(not?.length ? [`${who} may not ${listed(not)}`] : []),
      ...(may?.length ? [`${who} may ${listed(may)}`] : []),
    ])
    .join('; ')

/** Every category and channel of the layout in its order, with what is there now. */
function places(l: Layout, live: Live) {
  return l.categories.flatMap(cat => {
    const is = live.category(cat.name)
    return [
      { cat, plan: null, is, home: null, rights: cat.rights },
      ...cat.channels.map(plan => ({
        cat,
        plan,
        is: live.channel(plan.name, plan.kind === 'voice', is?.id),
        home: is ?? null,
        rights: plan.rights ?? cat.rights,
      })),
    ]
  })
}
type Place = ReturnType<typeof places>[number]

/** What of a channel's own settings has to change. */
function settingsOf(c: ChannelPlan, is: Channel) {
  const body: Record<string, unknown> = {},
    what: string[] = [],
    set = (key: string, value: unknown, was: unknown, say: string) => {
      if (value === undefined || value === was) return
      body[key] = value
      what.push(say)
    }
  set('type', KINDS[c.kind], is.type, `make it a channel for ${c.kind === 'text' ? 'writing' : `${c.kind}s`}`)
  set('topic', c.topic, is.topic ?? '', `topic “${c.topic}”`)
  set('rate_limit_per_user', c.slow, is.rate_limit_per_user ?? 0, `${c.slow} seconds between messages`)
  set('user_limit', c.people, is.user_limit ?? 0, `${c.people || 'any number of'} people`)
  const tags = is.available_tags ?? [],
    fresh = (c.tags ?? []).filter(t => !tags.some(x => x.name === t))
  if (fresh.length) {
    body.available_tags = [...tags, ...fresh.map(name => ({ name }))]
    what.push(`tags ${listed(fresh)}`)
  }
  return { body, what }
}
function planPlace(p: Place, n: number, l: Layout, live: Live, { steps }: Plan) {
  const { plan, is, cat, rights } = p,
    { rest } = live,
    name = (plan ?? cat).name,
    type = plan ? KINDS[plan.kind] : CATEGORY,
    parent = () => (plan ? live.category(cat.name)!.id : undefined)
  if (!is) {
    const more = plan && [
      ...(plan.topic ? [`topic “${plan.topic}”`] : []),
      ...(plan.slow ? [`${plan.slow} seconds between messages`] : []),
      ...(plan.people ? [`${plan.people} people`] : []),
      ...(plan.tags?.length ? [`tags ${listed(plan.tags)}`] : []),
    ]
    steps.push({
      say: `Make ${plan?.kind === 'text' ? '' : 'the '}${plan && plan.kind !== 'text' && plan.kind !== 'voice' ? `${plan.kind} channel ` : ''}${text({ type, name })}${plan ? ` in ${cat.name}` : ''}${[...(more ?? []), ...(rights ? [rightsIn(rights)] : [])].map(m => `. ${m[0].toUpperCase()}${m.slice(1)}`).join('')}`,
      act: async () =>
        live.channels.push(
          await rest.ask('POST', `/guilds/${live.id}/channels`, {
            name,
            type,
            position: n,
            parent_id: parent(),
            topic: plan?.topic,
            rate_limit_per_user: plan?.slow,
            user_limit: plan?.people,
            available_tags: plan?.tags?.map(name => ({ name })),
            ...(rights && { permission_overwrites: overwrites(rights, live, []) }),
          }),
        ),
    })
    return
  }
  if (plan && is.type !== type && !(is.type < 6 && type < 6 && !isVoice(is)))
    throw new Error(
      `There is a ${text(is)} of another kind, which cannot be turned into one for ${plan.kind}. Rename it first`,
    )
  const { body, what } = plan ? settingsOf(plan, is) : { body: {} as Record<string, unknown>, what: [] },
    // Where the layout gives no rights there are to be none for anybody it knows: what an older arrangement left is taken away.
    changed = rightsDiffer(rights ?? {}, is, l, live),
    moves = !!plan && (!p.home || is.parent_id !== p.home.id)
  if (is.name !== name) what.unshift(`call it ${name}`)
  if (moves) what.push(`move it to ${cat.name}`)
  what.push(...changed.what)
  if (!what.length) return
  steps.push({
    say: `${text(is)[0].toUpperCase()}${text(is).slice(1)}: ${what.join('; ')}`,
    act: async () =>
      Object.assign(
        is,
        await rest.ask('PATCH', `/channels/${is.id}`, {
          ...body,
          ...(is.name !== name && { name }),
          ...(moves && { parent_id: parent() }),
          ...(changed.what.length && { permission_overwrites: overwrites(rights ?? {}, live, changed.theirs) }),
        }),
      ),
  })
}
/** Whether the layout's channels would stand in its order, where each has its place in the whole or is new at that place. */
function planOrder(all: Place[], live: Live, { steps }: Plan) {
  const groups = new Map<string, { place: number; id: string; n: number }[]>()
  all.forEach(({ plan, cat, is }, n) => {
    const key = plan ? `${cat.name}/${plan.kind === 'voice'}` : ''
    groups.set(key, [
      ...(groups.get(key) ?? []),
      { place: is?.position ?? n, id: is?.id ?? `9${'0'.repeat(19)}${n}`, n },
    ])
  })
  const wrong = [...groups.values()].some(g => {
    const now = g.toSorted((a, b) => byPlace({ position: a.place, id: a.id }, { position: b.place, id: b.id }))
    return now.some((x, i) => x !== g[i])
  })
  if (!wrong) return
  steps.push({
    say: 'Put the categories and channels in the order of the layout',
    act: () =>
      live.rest.ask(
        'PATCH',
        `/guilds/${live.id}/channels`,
        all.map(({ plan, cat }, position) => ({
          id: (plan
            ? live.channel(plan.name, plan.kind === 'voice', live.category(cat.name)?.id)
            : live.category(cat.name))!.id,
          position,
        })),
      ),
  })
}

export interface Removing {
  /** Things to delete, by name. */
  remove?: string[]
  /** Whether to delete all that is not in the layout, but for what `spare` says no to. */
  exact?: { spare(id: string): boolean }
}
/** Everything that would have to change for a server to be as the layout says, in an order in which it can be done. */
export async function plan(
  l: Layout,
  live: Live,
  words: (file: string) => string,
  { remove = [], exact }: Removing = {},
): Promise<Plan> {
  for (const r of l.roles ?? []) if (r.was) live.was.role.set(r.name, r.was)
  for (const c of l.categories) {
    if (c.was) live.was.category.set(c.name, c.was)
    for (const x of c.channels) if (x.was) live.was.channel.set(`${x.name}/${x.kind === 'voice'}`, x.was)
  }
  const p: Plan = { steps: [], notes: [], doomed: [] },
    all = places(l, live),
    late = (x: Place) => x.plan?.kind === 'announcement' || x.plan?.kind === 'forum'
  if (!live.boss)
    p.notes.push(
      `The bot is not an administrator here. It may ${listed(namesIn(live.mine)) || 'do nothing'}, which can be too little`,
    )
  planRoles(l, live, p)
  all.forEach((x, n) => {
    if (!late(x)) planPlace(x, n, l, live, p)
  })
  // Announcement channels and forums can only be made once the server is a community, and that needs some of the others.
  planServer(l, live, p)
  all.forEach((x, n) => {
    if (late(x)) planPlace(x, n, l, live, p)
  })
  planOrder(all, live, p)
  for (const r of remove) planRemoval(r, l, live, p)
  await planPosts(l, live, words, p)
  await planWelcome(l, live, p)
  await planOnboarding(l, live, p)
  const ours = new Set([...all.map(x => x.is?.id), ...(l.roles ?? []).map(r => live.role(r.name)?.id)]),
    channels = live.channels.filter(c => !ours.has(c.id)),
    roles = live.roles.filter(r => r.id !== live.id && !ours.has(r.id))
  // Last of all, when everything that the layout wants is there.
  if (exact) {
    planExact(l, live, channels, roles, exact.spare, p)
    const same = all.filter(x => x.plan && x.is).map(x => text(x.is!))
    if (same.length)
      p.notes.push(`Already there and in the layout, so they stay with what is written in them: ${listed(same)}`)
  } else {
    const others = [...channels.map(text), ...roles.filter(r => !r.managed).map(r => `role ${r.name}`)]
    if (others.length) p.notes.push(`Not in the layout, and left alone: ${listed(others)}`)
  }
  return p
}
