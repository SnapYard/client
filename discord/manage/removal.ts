import { Refused } from '../rest.ts'
import type { Layout } from './layout.ts'
import { byPlace, byRank, CATEGORY, type Channel, type Live, type Role, text } from './live.ts'
import type { Plan } from './plan.ts'

/** What Discord answers when a community server cannot do without a channel. */
const NEEDED = 50074

async function remove(kind: string, id: string, live: Live) {
  await live.rest.ask('DELETE', kind === 'role' ? `/guilds/${live.id}/roles/${id}` : `/channels/${id}`)
  const list: { id: string }[] = kind === 'role' ? live.roles : live.channels
  list.splice(
    list.findIndex(x => x.id === id),
    1,
  )
}

/** Something to remove, as it is named on the command line: `channel:general`, `voice:General`, `category:Text Channels`, `role:Old`. */
export function planRemoval(name: string, l: Layout, live: Live, { steps, notes }: Plan) {
  const [, kind, what] = /^(role|channel|voice|category|message):(.+)$/.exec(name) ?? []
  if (!kind) throw new Error(`--delete takes role:, channel:, voice:, category: or message: and a name, not “${name}”`)
  const gone = () => notes.push(`There is no ${kind} ${what} to delete`),
    channels = l.categories.flatMap(c => c.channels)
  if (
    kind === 'role'
      ? l.roles?.some(r => r.name === what) || what === '@everyone'
      : kind === 'category'
        ? l.categories.some(c => c.name === what)
        : kind !== 'message' && channels.some(c => c.name === what && (c.kind === 'voice') === (kind === 'voice'))
  )
    throw new Error(`The ${kind} ${what} is in the layout. Take it out there before deleting it`)
  if (kind === 'message') {
    const [name, id] = what.split('/'),
      c = live.channel(name, false)
    if (!c || !/^\d{17,20}$/.test(id ?? ''))
      throw new Error('--delete message: takes a channel and the message’s id, as in message:talk/123')
    steps.push({
      say: `Delete message ${id} in #${name}, for good`,
      act: () => live.rest.ask('DELETE', `/channels/${c.id}/messages/${id}`),
    })
    return
  }
  const is =
    kind === 'role' ? live.role(what) : kind === 'category' ? live.category(what) : live.channel(what, kind === 'voice')
  if (!is) {
    gone()
    return
  }
  steps.push({
    say: `Delete ${kind === 'role' ? `the role ${what}` : `${text(is as Channel)}${kind === 'category' ? ', but not what is in it' : ' and everything in it'}`}, for good`,
    act: () => remove(kind, is.id, live),
  })
}

/** Why a role has to stay, or nothing. */
function roleStays(r: Role, live: Live) {
  if (r.tags && 'premium_subscriber' in r.tags) return 'Discord gives it to those who boost the server'
  if (r.managed) return r.tags?.bot_id ? 'it belongs to a bot' : 'Discord or an app looks after it'
  if (r.position >= live.height) return 'it stands above the bot’s own role. Drag the bot’s role to the top first'
  return ''
}
/** Why a channel has to stay, or nothing. By the time anything is deleted, the layout's own rules and updates channels are in use. */
function channelStays(c: Channel, l: Layout, live: Live) {
  const g = live.guild,
    community = l.server?.community ?? g.features.includes('COMMUNITY')
  if (!community) return ''
  if (c.id === g.rules_channel_id && !l.server?.rules) return 'it is the rules channel of a community server'
  if (c.id === g.public_updates_channel_id && !l.server?.updates)
    return 'it is where Discord writes to the maintainers of a community server'
  return ''
}
/** Deletes all of these, which the layout does not have, but for what Discord needs or looks after itself. */
export function planExact(
  l: Layout,
  live: Live,
  channels: Channel[],
  roles: Role[],
  spare: (id: string) => boolean,
  p: Plan,
) {
  if (!l.categories.some(c => c.channels.length))
    throw new Error('This layout has no channels, and a server cannot be left with none')
  const at = (c: Channel) => (c.parent_id ? live.channels.find(x => x.id === c.parent_id)?.name : ''),
    all = [
      ...channels
        .toSorted((a, b) => Number(a.type === CATEGORY) - Number(b.type === CATEGORY) || byPlace(a, b))
        .map(c => ({
          id: c.id,
          kind: c.type === CATEGORY ? ('category' as const) : ('channel' as const),
          say: `${text(c)}${at(c) ? ` in ${at(c)}` : ''}`,
          stays: channelStays(c, l, live),
        })),
      ...roles
        .toSorted(byRank)
        .map(r => ({ id: r.id, kind: 'role' as const, say: `role ${r.name}`, stays: roleStays(r, live) })),
    ]
  for (const { id, kind, say, stays } of all) {
    if (stays) p.notes.push(`Stays: ${say}, because ${stays}`)
    else if (spare(id)) p.notes.push(`Not in the layout, and left alone: ${say}`)
    else {
      p.doomed.push({ id, kind, say })
      p.steps.push({
        id,
        say: `Delete the ${say.replace(/^#/, 'channel #')}${kind === 'channel' ? ' and everything written in it' : ''}, for good`,
        act: async () => {
          try {
            await remove(kind, id, live)
            return undefined
          } catch (e) {
            if (e instanceof Refused && e.code === NEEDED) return `Discord does not allow it: ${e.message}`
            throw e
          }
        },
      })
    }
  }
}
