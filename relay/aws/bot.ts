import { constants, publicEncrypt } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Putting the Discord bot on the relay's server, for deploy.mjs. Nothing here touches the relay, or prints a token. */

/** What of discord/ is only for a maintainer's own computer. */
const AT_HOME = ['manage', 'manage.ts', 'layout', 'README.md', 'commands.ts']

/** The part of the Firebase app's settings that the bot needs, to know who is signed in. None of it is secret. */
export function projectOf(text: string) {
  const { projectId, databaseURL } = JSON.parse(text) as Record<string, unknown>
  if (typeof projectId !== 'string' || typeof databaseURL !== 'string')
    throw new Error('SNAPYARD_FIREBASE_FILE must have projectId and databaseURL')
  return { projectId, databaseURL }
}
/** Gathers what the bot needs to run: its own files, and the island files whose names it offers. Without a project nobody can connect an account. */
export function gather(root: string, out: string, project: ReturnType<typeof projectOf> | null = null) {
  cpSync(join(root, 'discord'), join(out, 'discord'), {
    recursive: true,
    filter: f => !AT_HOME.some(a => f === join(root, 'discord', a)),
  })
  mkdirSync(join(out, 'islands'))
  for (const f of readdirSync(join(root, 'islands')).filter(f => f.endsWith('.json')))
    cpSync(join(root, 'islands', f), join(out, 'islands', f))
  for (const f of ['install-bot.sh', 'open-way.sh', 'snapyard-discord.service', 'Caddyfile'])
    cpSync(join(root, 'relay/aws/server', f), join(out, f))
  if (project) writeFileSync(join(out, 'accounts.json'), `${JSON.stringify(project)}\n`)
  writeFileSync(join(out, 'package.json'), '{ "private": true, "type": "module" }\n')
}
/** What the server does to put a release of the bot to work. */
export function installCommands(bucket: string, id: string, domain: string) {
  const to = `/opt/snapyard/bot/releases/${id}`
  return [
    'set -e',
    `mkdir -p ${to}`,
    `aws s3 cp --only-show-errors s3://${bucket}/${id}.tgz - | tar -xz -C ${to} --no-same-owner`,
    `chmod -R a+rX ${to}`,
    `bash ${to}/install-bot.sh ${domain}`,
    // Keeps the last three.
    'ls -1d /opt/snapyard/bot/releases/* | sort | head -n -3 | grep -vxF "$(readlink /opt/snapyard/bot/current)" | xargs -r rm -rf',
  ]
}

/** Opens the way to the bot through the web server, with the release that is there. */
export const wayCommands = (domain: string) => [`bash /opt/snapyard/bot/current/open-way.sh ${domain}`]

const script = (js: string) => `node -e "$(echo ${Buffer.from(js).toString('base64')} | base64 -d)"`
/** Kept in memory by the server, and only for root. */
const KEY = '/run/snapyard-token-key',
  TOKEN = '/etc/snapyard/discord-token'

/** The server makes a pair of keys for one token, keeps the secret half, and prints the other. */
export const keyCommands = (key = KEY) => [
  script(`
    const { generateKeyPairSync } = require('node:crypto'), { rmSync, writeFileSync } = require('node:fs')
    const k = generateKeyPairSync('rsa', { modulusLength: 3072, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })
    rmSync(${JSON.stringify(key)}, { force: true })
    writeFileSync(${JSON.stringify(key)}, k.privateKey, { mode: 0o600, flag: 'wx' })
    process.stdout.write(k.publicKey)
  `),
]
/** Locks a token so that only the server can open it. */
export function seal(token: string, publicKey: string) {
  if (!/^[\w.-]{50,200}$/.test(token)) throw new Error('What is in that file does not look like a bot’s token')
  return lock(token, publicKey)
}
export function lock(text: string, publicKey: string) {
  if (!/^-----BEGIN PUBLIC KEY-----\n[\w+/=\n]+-----END PUBLIC KEY-----$/.test(publicKey))
    throw new Error('The server did not answer with a key')
  return publicEncrypt(
    { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(text),
  ).toString('base64')
}
/** The server opens it, keeps the token in a file that only root can read, and starts the bot again if there is one. */
export const tokenCommands = (sealed: string, key = KEY, file = TOKEN) => [
  'set -e',
  script(`
    const { constants, privateDecrypt } = require('node:crypto'), fs = require('node:fs')
    const key = fs.readFileSync(${JSON.stringify(key)})
    fs.rmSync(${JSON.stringify(key)})
    const token = privateDecrypt({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(${JSON.stringify(sealed)}, 'base64'))
    const at = ${JSON.stringify(file)}, next = at + '.new'
    fs.mkdirSync(require('node:path').dirname(at), { recursive: true })
    fs.rmSync(next, { force: true })
    fs.writeFileSync(next, token, { mode: 0o600, flag: 'wx' })
    fs.renameSync(next, at)
  `),
  'echo "The token is in place"',
  'if systemctl is-enabled -q snapyard-discord 2>/dev/null; then systemctl restart snapyard-discord; echo "The bot was started again"; fi',
]
