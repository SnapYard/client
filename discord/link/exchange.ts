import { API } from '../rest.ts'
import { isId } from '../settings.ts'
import { Unwell, Wrong } from './faults.ts'

/** Milliseconds that Discord may take to answer. */
const SLOWEST = 8000

export interface Exchange {
  /** Our application. */
  app: string
  /** Where Discord sent them back to, exactly as it is on the application's OAuth2 page, if it sent them anywhere. */
  redirect?: string
  /** What the page made up before it sent them to Discord. Only the page that began can know it. */
  verifier?: string
  /** The application's client secret. Discord does not ask for it when there is a verifier. */
  secret?: string
  api?: string
}
async function ask(url: string, init: RequestInit) {
  try {
    const r = await fetch(url, {
      ...init,
      headers: { 'user-agent': 'DiscordBot (https://snapyard.org, 1)', ...init.headers },
      signal: AbortSignal.timeout(SLOWEST),
    })
    return { status: r.status, said: (await r.json()) as unknown }
  } catch {
    throw new Unwell('discord')
  }
}

/** Turns the code that Discord gave somebody's page into a token that speaks for them. A code of another application is refused by Discord. */
export async function exchange(code: string, { app, redirect, verifier, secret, api = API }: Exchange) {
  const { status, said } = await ask(`${api}/oauth2/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: app,
        code,
        ...(redirect ? { redirect_uri: redirect } : {}),
        ...(verifier ? { code_verifier: verifier } : {}),
        ...(secret ? { client_secret: secret } : {}),
      }),
    }),
    token = (said as { access_token?: unknown } | null)?.access_token
  if (status === 400) throw new Wrong('code')
  if (status !== 200 || typeof token !== 'string' || !token) throw new Unwell('discord')
  return token
}
/** Whose token it is. One that was given to another application, or that may not say who they are, is refused. */
export async function holder(token: string, app: string, api = API) {
  const { status, said } = await ask(`${api}/oauth2/@me`, { headers: { authorization: `Bearer ${token}` } }),
    { application, scopes, user } = (said ?? {}) as {
      application?: { id?: unknown }
      scopes?: unknown
      user?: { id?: unknown }
    }
  if (status === 401) throw new Wrong('code')
  if (status !== 200) throw new Unwell('discord')
  if (application?.id !== app || !Array.isArray(scopes) || !scopes.includes('identify') || !isId(user?.id))
    throw new Wrong('code')
  return user.id
}
