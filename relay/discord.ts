import { createHash, createPublicKey, type KeyObject, verify } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'

/**
 * Discord shows the game inside itself, as an Activity, on a host of its own that is named after the application. Everything such a page
 * asks for reaches us through Discord's proxy, so the address it comes from is Discord's and the same for everybody there.
 */
export const frameOf = (app: string) => `https://${app}.discordsays.com`
export const isApp = (app: string) => /^\d{17,20}$/.test(app)

/** How a bare Ed25519 key is wrapped for Node to read it. */
const WRAP = Buffer.from('302a300506032b6570032100', 'hex')
/** The application's public key, as Discord's developer pages show it: 64 hex digits. Null for anything else. */
export function keyOf(hex: string): KeyObject | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null
  return createPublicKey({ key: Buffer.concat([WRAP, Buffer.from(hex, 'hex')]), format: 'der', type: 'spki' })
}

const one = (h: string | string[] | undefined) => (typeof h === 'string' ? h : '')
/**
 * Who is calling from inside Discord, when its proxy says so and has signed it: a name to count them by in place of an address, or null.
 * That is its "proxy authentication". The name is a fingerprint, so that nobody's Discord id is kept here. What is not signed is never
 * believed, and the proxy passes on calls that it did not sign as well.
 */
export function playerOf(headers: IncomingHttpHeaders, app: string, key: KeyObject | null, now = Date.now()) {
  const payload = one(headers['x-discord-proxy-payload']),
    signature = one(headers['x-signature-ed25519']),
    stamp = one(headers['x-signature-timestamp'])
  if (!key || !payload || !signature || !stamp || payload.length > 2048 || signature.length > 128) return null
  try {
    const signed = Buffer.from(payload, 'base64')
    if (!verify(null, signed, key, Buffer.from(signature, 'base64'))) return null
    const said = JSON.parse(signed.toString('utf8')) as Record<string, unknown>
    if (said.application_id !== app || String(said.created_at) !== stamp) return null
    if (typeof said.expires_at !== 'number' || said.expires_at * 1000 <= now) return null
    if (typeof said.user_id !== 'string' || !/^\d{1,24}$/.test(said.user_id)) return null
    return `discord:${createHash('sha256').update(`${app}:${said.user_id}`).digest('base64url').slice(0, 16)}`
  } catch {
    return null
  }
}
