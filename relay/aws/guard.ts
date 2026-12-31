/** What deploy.mjs looks at before it publishes anything, or changes what is running. Nothing here calls out. */
import { isApp } from '../discord.ts'

const WEB = [
  'apiKey',
  'authDomain',
  'databaseURL',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
  'measurementId',
]

/**
 * The settings of the Firebase web app, for the page that everybody downloads: only what such an app has. A service account's key is
 * JSON too and is kept in the same sort of place, and it must never be published.
 */
export function webSettings(text: string): Record<string, string> {
  const all = JSON.parse(text) as Record<string, unknown> | null
  if (!all || typeof all !== 'object' || Array.isArray(all))
    throw new Error('SNAPYARD_FIREBASE_FILE must hold the settings of the Firebase web app')
  if ('private_key' in all || 'client_email' in all || all.type === 'service_account')
    throw new Error(
      'SNAPYARD_FIREBASE_FILE holds the key of a service account, which must never be published. It must hold the settings of the web app',
    )
  const out: Record<string, string> = {}
  for (const k of WEB) if (typeof all[k] === 'string') out[k] = all[k]
  for (const k of ['apiKey', 'projectId', 'databaseURL', 'appId'])
    if (!out[k]) throw new Error(`SNAPYARD_FIREBASE_FILE must have ${k}`)
  return out
}

/**
 * The number of the Discord application that the pages are built with, or nothing. `connecting` is whether they will offer to connect
 * Discord: whoever publishes that has an application, and forgetting its number would take the game out of Discord.
 */
export function applicationOf(given: string | undefined, connecting: boolean) {
  const app = given?.trim() ?? ''
  if (app && !isApp(app))
    throw new Error('SNAPYARD_DISCORD_APP must be the id of a Discord application: a number of 17 to 20 digits')
  if (!app && connecting)
    throw new Error(
      'Set SNAPYARD_DISCORD_APP to the Discord application’s id: this would publish with connecting Discord',
    )
  return app
}

export interface Change {
  ResourceChange: { Action: string; Replacement?: string; ResourceType: string; LogicalResourceId: string }
}
/** What a change to the stack does to something that is there: nothing, takes it away, or puts another in its place, perhaps. */
export function harm({ ResourceChange: r }: Change): '' | 'REMOVE' | 'REPLACE' | 'REPLACE?' {
  if (r.Action === 'Remove') return 'REMOVE'
  if (r.Replacement === 'True') return 'REPLACE'
  return r.Replacement === 'Conditional' ? 'REPLACE?' : ''
}
/** One line of a plan. */
export const planLine = (c: Change) => {
  const r = c.ResourceChange,
    h = harm(c)
  return `${r.Action.padEnd(7)}${h && h !== 'REMOVE' ? `${h} ` : ''}${r.ResourceType.replace('AWS::', '')}  ${r.LogicalResourceId}`
}

/**
 * The recordings that a checkout should have and has not, and those that it has and the list does not know. The list is
 * audio/sounds.json: the names only, since the recordings themselves are not in this repository.
 */
export function recordings(known: string[], there: string[]) {
  const have = new Set(there),
    listed = new Set(known)
  return {
    silent: known.filter(f => !have.has(f)),
    unknown: there.filter(f => !listed.has(f) && !f.startsWith('.')).sort(),
  }
}

/** Whether something is the name of a site, and nothing that a shell would read as more than a name. */
export const isDomain = (d: string) =>
  /^(?=.{4,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d)
/** What the site's door compares a visitor's answer with, from a file that holds `name:password`. Null if it holds no such thing. */
export function passwordOf(file: string) {
  const text = file.trim()
  return /^[^:\s]+:\S.*$/.test(text) && !text.includes('\n') ? Buffer.from(text).toString('base64') : null
}
/**
 * What the server is asked to do to bring itself up to date: Amazon Linux stays at the versions it was made with until it is told,
 * and Node comes with it. The services start again with what is new, and the relay is looked at as everybody reaches it.
 */
export const updateCommands = (domain: string) => [
  'set -e',
  'cloud-init status --wait >/dev/null || true',
  'dnf upgrade -y -q --releasever=latest',
  'systemctl daemon-reload',
  'systemctl restart relay caddy',
  'systemctl is-enabled -q snapyard-discord 2>/dev/null && systemctl restart snapyard-discord || true',
  `for i in $(seq 60); do curl -fsS -m 3 --resolve relay.${domain}:443:127.0.0.1 https://relay.${domain}/healthz >/dev/null 2>&1 && break; sleep 0.5; done`,
  `curl -fsS -m 3 --resolve relay.${domain}:443:127.0.0.1 https://relay.${domain}/healthz >/dev/null && echo "Up to date, and the relay answers"`,
  'node --version',
  // A new kernel is only used after the server starts again, which this does not do by itself.
  '[ "$(rpm -q kernel --last | head -1 | cut -d" " -f1)" = "kernel-$(uname -r)" ] || echo "A newer kernel is installed. It is used once the server is restarted: aws ec2 reboot-instances"',
]

/** The folder of what a browser may keep: the same name as `KEPT` in src/kept.ts, which a test holds it to. */
export const KEPT = 'kept'
/**
 * How long a browser may keep each file of the pages, as the passes of an upload: the label, and which files it is for, in the
 * words of `aws s3 sync` (the last word that fits a file decides). The page goes last, so it never asks for a file that is
 * not there yet.
 *
 * What is named by its contents may be kept: a changed file is a new file. Models, light and recordings are in `kept/` under
 * such names (`keeping.ts`), and the build names its own pictures and letters so. For a month at a time, so that what nobody
 * has asked for in a month is the first thing a browser throws out. Whatever keeps its name from one build to the next (what
 * pages and style sheets name outright) is asked about every time.
 */
export function labels(): [control: string, which: string[]][] {
  const no = (...names: string[]) => names.flatMap(n => ['--exclude', n]),
    yes = (...names: string[]) => names.flatMap(n => ['--include', n]),
    kept = `${KEPT}/*`,
    scripts = ['*.js', '*.css'],
    outright = ['assets/title.webp', 'assets/ui/*']
  return [
    [
      `public,max-age=${30 * 24 * 3600},immutable`,
      [...no('*'), ...yes(kept, 'assets/*'), ...no(...scripts, ...outright)],
    ],
    ['public,max-age=3600', [...no('*'), ...yes(...scripts), ...no(kept)]],
    ['no-cache', [...no('*.html', ...scripts, kept, 'assets/*'), ...yes(...outright)]],
    ['no-cache', [...no('*'), ...yes('*.html')]],
  ]
}
