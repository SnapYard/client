import { Rest } from './rest.ts'
import { FILES, needApp, type ToolSettings, type Which } from './settings.ts'

export const BOTS = { play: 'the bot that people play with', admin: 'the bot that looks after your server' }
/** Which of the two bots an application is, if either. */
export const whose = (app: string, s: Pick<ToolSettings, 'apps'>) =>
  (['play', 'admin'] as const).find(w => s.apps[w] === app)

/**
 * Speaks as one of the two bots, and makes sure that it is that one: Discord says which application a token is for. `reason` goes into the
 * audit log of a server that is changed.
 */
export async function speakAs(which: Which, s: ToolSettings, api?: string, reason = '') {
  const app = needApp(which, s.apps[which]),
    rest = new Rest(s.token(which), api, reason),
    { id } = await rest.get<{ id: string }>('/applications/@me')
  if (id !== app) {
    const is = whose(id, s)
    throw new Error(
      `The token in ${FILES[which]} is that of ${is ? BOTS[is] : 'another bot'}. This needs ${BOTS[which]}`,
    )
  }
  return { rest, id }
}
