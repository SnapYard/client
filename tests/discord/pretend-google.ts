// A pretend Google on this computer: the keys that Firebase signs with, the tokens of people who are signed in, and their names in the database.
import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'

export const PROJECT = 'pretend-snapyard'

/** One value of a certificate, as DER writes it. */
const der = (tag: number, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts),
    n = body.length,
    length = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]
  return Buffer.concat([Buffer.from([tag, ...length]), body])
}
/** A certificate that the key signs for itself, because Google gives its keys as certificates and Node can only read those. */
function certificate(publicKey: KeyObject, privateKey: KeyObject) {
  const sha256WithRsa = der(0x30, der(6, Buffer.from('2a864886f70d01010b', 'hex')), der(5)),
    name = der(0x30, der(0x31, der(0x30, der(6, Buffer.from('550403', 'hex')), der(12, Buffer.from('pretend'))))),
    dates = der(0x30, der(0x17, Buffer.from('250101000000Z')), der(0x17, Buffer.from('450101000000Z'))),
    about = der(
      0x30,
      der(2, Buffer.from([1])),
      sha256WithRsa,
      name,
      dates,
      name,
      publicKey.export({ type: 'spki', format: 'der' }),
    ),
    signature = sign('sha256', about, privateKey),
    whole = der(0x30, about, sha256WithRsa, der(3, Buffer.from([0]), signature))
  return `-----BEGIN CERTIFICATE-----\n${whole.toString('base64').replace(/.{64}/g, '$&\n')}\n-----END CERTIFICATE-----\n`
}
const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 })
const text = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')

export async function pretendGoogle(t: Pick<TestContext, 'after'>, clock: { now: number }) {
  const g = {
    keys: { one: pair() } as Record<string, ReturnType<typeof pair>>,
    /** What the answer with the keys says about keeping them, and whether there is an answer. */
    keep: 'public, max-age=3600, must-revalidate' as string,
    well: true,
    looks: 0,
    /** Names by account, as the database has them. Reading one takes a token. */
    names: new Map<string, string>(),
    reads: [] as string[],
    more: () => pair(),
    /** A token for somebody, with anything in it changed. */
    token(uid: string, claims: object = {}, head: object = {}, by = 'one', key?: KeyObject) {
      const now = Math.floor(clock.now / 1000),
        what = `${text({ alg: 'RS256', kid: by, typ: 'JWT', ...head })}.${text({
          iss: `https://securetoken.google.com/${PROJECT}`,
          aud: PROJECT,
          auth_time: now - 100,
          user_id: uid,
          sub: uid,
          iat: now - 10,
          exp: now + 3590,
          ...claims,
        })}`
      return `${what}.${sign('sha256', Buffer.from(what), key ?? g.keys[by].privateKey).toString('base64url')}`
    },
    url: '',
  }
  const http = createServer((q, r) => {
    const at = new URL(q.url!, 'http://x')
    if (!g.well) return void r.writeHead(500).end()
    if (at.pathname === '/keys') {
      g.looks++
      r.writeHead(200, { 'content-type': 'application/json', 'cache-control': g.keep }).end(
        JSON.stringify(
          Object.fromEntries(Object.entries(g.keys).map(([k, p]) => [k, certificate(p.publicKey, p.privateKey)])),
        ),
      )
      return
    }
    const uid = /^\/people\/([^/]+)\/name\.json$/.exec(at.pathname)?.[1],
      token = at.searchParams.get('auth')
    if (!uid || !token) return void r.writeHead(401).end('{"error":"Permission denied"}')
    g.reads.push(uid)
    r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(g.names.get(uid) ?? null))
  })
  await new Promise<void>(done => http.listen(0, '127.0.0.1', done))
  g.url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
  t.after(async () => {
    http.closeAllConnections()
    await new Promise(done => http.close(done))
  })
  return g
}
