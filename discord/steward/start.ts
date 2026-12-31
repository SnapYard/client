import { COMMANDS } from '../points/answers.ts'
import type { Rest } from '../rest.ts'

/** Has Discord offer the commands in this server, unless it does already. Without them points are counted all the same. */
export async function register(rest: Rest, app: string, home: string, note: (text: string) => void) {
  const at = `/applications/${app}/guilds/${home}/commands`
  try {
    const held = await rest.get<{ name?: string; description?: string; type?: number }[]>(at),
      same =
        held.length === COMMANDS.length &&
        COMMANDS.every(c => held.some(h => h.name === c.name && h.description === c.description && h.type === c.type))
    if (same) return
    await rest.ask('PUT', at, COMMANDS)
    note(`Registered ${COMMANDS.map(c => `/${c.name}`).join(', ')} in this server`)
  } catch (e) {
    note(
      `The commands could not be registered, so there are none: ${e instanceof Error ? e.message : 'unknown fault'}. Points are counted all the same`,
    )
  }
}
/** The user that the play bot posts as. The server's list of its apps says so; an application and its bot usually have one number. */
export async function playBot(rest: Rest, app: string, home: string) {
  try {
    const all = await rest.get<{ application?: { id?: string; bot?: { id?: string } } }[]>(
      `/guilds/${home}/integrations`,
    )
    return all.find(i => i.application?.id === app)?.application?.bot?.id ?? app
  } catch {
    return app
  }
}
