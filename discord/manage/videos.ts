import { closeSync, openSync, rmSync, writeSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeHook } from '../videos.ts'
import type { Live } from './live.ts'

/** The channel that new videos are posted in, and the role that is called, by their names in the layout. */
const CHANNEL = 'videos',
  ROLE = 'Video alerts',
  /** Discord allows no name with its own in it. */
  NAME = 'Snapyard videos'
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

interface Webhook {
  id: string
  name: string | null
  token?: string
  application_id: string | null
}
/** Makes or takes away the address that new videos are posted through. It is only ever written to a file, and never printed. */
export async function videos([how, file]: string[], app: string, live: Live, out: (line: string) => void) {
  if (how !== 'make' && how !== 'remove') throw new Error('videos takes make and a new file, or remove')
  const ours = (await live.rest.get<Webhook[]>(`/guilds/${live.id}/webhooks`)).filter(
    w => w.application_id === app && w.name === NAME,
  )
  if (how === 'remove') {
    for (const w of ours) await live.rest.ask('DELETE', `/webhooks/${w.id}`)
    out(ours.length ? 'Taken away. Nothing can be posted with it any more, so delete its file too' : 'There is none')
    return
  }
  if (!file) throw new Error('videos make takes the name of a new file to keep the address in')
  if (!/^(\.\.|\/|[A-Z]:)/i.test(relative(ROOT, resolve(file))))
    throw new Error('Keep that file outside this repository, for whoever has it can post in your server')
  if (ours.length) throw new Error('There is one already. Take it away first, with: videos remove')
  const channel = live.channel(CHANNEL, false),
    role = live.role(ROLE)
  if (!channel || !role)
    throw new Error(`The server needs the channel #${CHANNEL} and the role ${ROLE}. Apply the layout first`)
  let f: number
  try {
    f = openSync(file, 'wx', 0o600)
  } catch (e) {
    const { code } = e as NodeJS.ErrnoException
    throw new Error(code === 'EEXIST' ? `${file} is there already` : `${file} could not be made: ${code}`, { cause: e })
  }
  let made: Webhook | undefined
  try {
    made = await live.rest.ask<Webhook>('POST', `/channels/${channel.id}/webhooks`, { name: NAME })
    if (!made.token) throw new Error('Discord gave no address')
    writeSync(f, writeHook({ id: made.id, token: made.token, role: role.id }))
  } catch (e) {
    rmSync(file, { force: true })
    if (made) await live.rest.ask('DELETE', `/webhooks/${made.id}`)
    throw e
  } finally {
    closeSync(f)
  }
  out(`Made. Its address is in ${file}, which only you can read. To send it to the server:`)
  out(`  node relay/aws/deploy.mjs bot-videos ${file} <the id of your YouTube channel>`)
}
