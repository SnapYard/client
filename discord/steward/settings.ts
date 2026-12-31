import { needApp, type ToolSettings, toolSettings } from '../settings.ts'

export interface StewardSettings {
  /** The two bots' applications, the server, and the token of the bot that looks after it, as the tool is told of them. */
  keys: ToolSettings
  /** The file that points are kept in. */
  file: string
  /** Another file of rules than the one beside the layout, or nothing. */
  rules: string
  /** The play bot's file of connected accounts, or nothing. */
  links: string
}
export function stewardSettings(
  env: Record<string, string | undefined> = process.env,
  warn?: (text: string) => void,
): StewardSettings {
  // A service gets a copy of the token that the system looks after.
  const keys = toolSettings(env, env.CREDENTIALS_DIRECTORY ? () => {} : warn),
    { file = '', rules = '', links = '' } = keys.points ?? {}
  if (!keys.home) throw new Error('Set DISCORD_HOME to the id of the server whose points these are')
  if (!file) throw new Error('Set SNAPYARD_POINTS to the file that points are kept in')
  // The play bot's messages are what count as games, so its number is needed as well.
  needApp('admin', keys.apps.admin)
  needApp('play', keys.apps.play)
  return { keys, file, rules, links }
}
