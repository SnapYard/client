import type { ChannelPlan, Layout, PostPlan } from './layout.ts'
import type { Channel, Live, Message } from './live.ts'
import type { Plan } from './plan.ts'

/** The small last line by which the bot knows a message that it keeps, whatever else it has said in that channel. */
const mark = (p: PostPlan) => `-# Kept up to date by the Snapyard bot (${p.file.replace(/\.md$/, '')})`
/** Discord trims what it is given. */
const tidy = (s: string) => s.replace(/[^\S\n]+$/gm, '').trim()

/** The text as it is posted, with links to channels and roles. Nothing if one of them is not there yet. */
function render(p: PostPlan, words: (file: string) => string, l: Layout, live: Live) {
  let whole = true
  const body = words(p.file).replace(/\{([#@])([^}]*)\}/g, (_, sign: string, name: string) => {
    const kind = l.categories.flatMap(c => c.channels).find(c => c.name === name)?.kind,
      id = sign === '#' ? live.channel(name, kind === 'voice')?.id : live.role(name)?.id
    if (!id) whole = false
    return sign === '#' ? `<#${id}>` : `<@&${id}>`
  })
  return whole ? tidy(`${body}\n${mark(p)}`) : null
}
const pinned = async (c: Channel, live: Live) =>
  (await live.rest.get<{ items: { message: Message }[] }>(`/channels/${c.id}/messages/pins?limit=50`)).items.map(
    i => i.message,
  )

/** Finds a message that we keep: among the newest, the pinned and the first of a channel. */
async function find(p: PostPlan, c: Channel, live: Live, pins: Message[]) {
  const last = (m: Message) => m.author.id === live.me && tidy(m.content).split('\n').at(-1) === mark(p),
    some = (q: string) => live.rest.get<Message[]>(`/channels/${c.id}/messages?limit=100${q}`)
  return pins.find(last) ?? (await some('')).find(last) ?? (await some('&after=0')).find(last)
}

async function planPost(
  p: PostPlan,
  c: ChannelPlan,
  l: Layout,
  live: Live,
  words: (f: string) => string,
  { steps }: Plan,
) {
  const voice = c.kind === 'voice',
    channel = () => live.channel(c.name, voice)!,
    is = channel(),
    pin = p.pin ?? !voice,
    pins = is && pin ? await pinned(is, live) : [],
    m = is ? await find(p, is, live, pins) : undefined,
    send = (method: string, path: string) =>
      live.rest.ask<Message>(method, path, { content: render(p, words, l, live)!, allowed_mentions: { parse: [] } }),
    stick = (id: string) => live.rest.ask('PUT', `/channels/${channel().id}/messages/pins/${id}`)
  if (!m) {
    steps.push({
      say: `Post ${p.file} in ${voice ? `the chat of “${c.name}”` : `#${c.name}`}${pin ? ' and pin it' : ''}`,
      act: async () => {
        const made = await send('POST', `/channels/${channel().id}/messages`)
        if (pin) await stick(made.id)
      },
    })
    return
  }
  if (tidy(m.content) !== render(p, words, l, live))
    steps.push({
      say: `Change what ${p.file} says in ${voice ? `the chat of “${c.name}”` : `#${c.name}`}, in place`,
      act: () => send('PATCH', `/channels/${channel().id}/messages/${m.id}`),
    })
  if (pin && !pins.some(x => x.id === m.id)) steps.push({ say: `Pin ${p.file} in #${c.name}`, act: () => stick(m.id) })
}

export async function planPosts(l: Layout, live: Live, words: (file: string) => string, plan: Plan) {
  for (const c of l.categories.flatMap(c => c.channels))
    for (const p of c.posts ?? []) await planPost(p, c, l, live, words, plan)
}
