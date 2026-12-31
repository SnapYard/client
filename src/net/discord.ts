/**
 * Connecting a Discord account to the player's own Snapyard account. The Discord bot keeps the connection, on the relay's server (see
 * `discord/link/`). Discord sends the player back to `connect.html` with a code, which is only good together with what this page made up.
 */
const AUTHORIZE = 'https://discord.com/oauth2/authorize'
/** What the page that began keeps for itself: in this browser and nowhere else. */
const PENDING = 'snapyard-discord'
/** What Discord sent back, when the page that began is no longer there to hear of it. */
export const RETURNED = 'snapyard-discord-back'
/** Where the window that comes back from Discord tells the page that began. */
export const CHANNEL = 'snapyard-discord'
/** Milliseconds that somebody may take on Discord's page. */
const LONGEST = 10 * 60_000

const WORDS = new Map(
  Object.entries({
    signin: 'Sign in again first',
    name: 'Choose your username first',
    code: 'Discord did not confirm that it is you. Try again',
    busy: 'That is a lot of tries. Wait a few minutes',
    full: 'No more accounts can be connected right now',
    google: 'Your account could not be checked. Try again in a minute',
  }),
)
const AWAY = 'Discord could not be reached. Try again in a minute'

/** Whether the account is connected, as the bot's own server says. */
export interface Standing {
  /** The bot's application on Discord. */
  app: string
  connected: boolean
  /** What they are called on Discord, if that was asked for and is known. */
  called: string
}
/** Asks the server as the player whose token this is. Throws with words for them. */
export async function askServer(
  base: string,
  what: 'me' | 'connect' | 'disconnect',
  token: string,
  body: object = {},
): Promise<Standing> {
  let status = 0,
    said: Partial<Standing> & { why?: string }
  try {
    const r = await fetch(`${base}/${what}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
    status = r.status
    said = ((await r.json()) ?? {}) as typeof said
  } catch {
    throw new Error(AWAY)
  }
  if (status !== 200 || typeof said.app !== 'string') throw new Error(WORDS.get(String(said.why)) ?? AWAY)
  const { app, connected, called } = said
  return { app, connected: connected === true, called: typeof called === 'string' ? called.slice(0, 40) : '' }
}

interface Pending {
  state: string
  verifier: string
  /** The Snapyard account that began. */
  account: string
  at: number
}
const secret = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(
    /[+/=]/g,
    c => ({ '+': '-', '/': '_' })[c] ?? '',
  )

/** Makes up what only this browser knows, and gives the address of Discord's own page that asks the player. */
export async function begin(app: string, account: string, back: string) {
  const p: Pending = { state: secret(), verifier: secret(), account, at: Date.now() },
    hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(p.verifier)))
  localStorage.setItem(PENDING, JSON.stringify(p))
  const url = new URL(AUTHORIZE)
  url.search = String(
    new URLSearchParams({
      response_type: 'code',
      client_id: app,
      scope: 'identify',
      redirect_uri: back,
      state: p.state,
      code_challenge: btoa(String.fromCharCode(...hash)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_' })[c] ?? ''),
      code_challenge_method: 'S256',
      // Always shows which Discord account it is.
      prompt: 'consent',
    }),
  )
  return { state: p.state, url: url.href }
}
/** What this browser began and Discord now answers, if it did and not too long ago. */
export function pending(state: unknown): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) ?? 'null') as Pending | null
    return p && typeof state === 'string' && p.state === state && Date.now() - p.at < LONGEST ? p : null
  } catch {
    return null
  }
}
/** The same, once: nothing of it is left for a second try. */
export function takePending(state: unknown) {
  const p = pending(state)
  if (p) localStorage.removeItem(PENDING)
  return p
}
/** What Discord said: a code, or nothing if the player would rather not. */
export interface Returned {
  state: string
  code: string
}
