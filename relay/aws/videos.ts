import { dirname } from 'node:path'
import { readHook } from '../../discord/videos.ts'
import { lock, tokenCommands } from './bot.ts'

/** Telling the bot on the server which YouTube channel to watch, and giving it the address to post to, for deploy.mjs. */

const HOOK = '/etc/snapyard/discord-videos',
  ENV = '/etc/snapyard/discord-videos-env'

/** Locks what the tool wrote, so that only the server can open it. */
export function sealHook(text: string, publicKey: string) {
  readHook(text)
  return lock(text.trim(), publicKey)
}
export function checkChannel(id: string | undefined) {
  if (!/^UC[\w-]{22}$/.test(id ?? ''))
    throw new Error('Say which YouTube channel: its id is UC and 22 more letters. See discord/README.md')
  return id!
}
/** Which channel is no secret. The address is opened there, kept where only root reads it, and the bot starts again. */
export const videoCommands = (sealed: string, channel: string, key?: string, file = HOOK, env = ENV) => [
  'set -e',
  `mkdir -p ${dirname(env)}`,
  `printf 'YOUTUBE_CHANNEL=%s\\n' '${checkChannel(channel)}' > ${env}`,
  ...tokenCommands(sealed, key, file),
]
/** The bot's service wants the file to be there, so it is emptied. */
export const noVideoCommands = (file = HOOK, env = ENV) => [
  'set -e',
  `rm -f ${env}`,
  `if [ -f ${file} ]; then : > ${file}; fi`,
  'echo "No videos are posted any more"',
  'if systemctl is-enabled -q snapyard-discord 2>/dev/null; then systemctl restart snapyard-discord; echo "The bot was started again"; fi',
]
