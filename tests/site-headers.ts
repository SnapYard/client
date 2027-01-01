// What the live site sends with every page, read from relay/aws/stack.yaml. A preview on this computer sends none of it.
import { readFileSync } from 'node:fs'

const stack = readFileSync(new URL('../relay/aws/stack.yaml', import.meta.url), 'utf8')
/** The name of each header, and its text from what the stack says between the braces. */
const KNOWN: Record<string, [name: string, text: (said: string) => string | undefined]> = {
  ContentTypeOptions: ['x-content-type-options', () => 'nosniff'],
  ContentSecurityPolicy: ['content-security-policy', s => /ContentSecurityPolicy: "([^"]*)"/.exec(s)?.[1]],
  ReferrerPolicy: ['referrer-policy', s => /ReferrerPolicy: ([\w-]+)/.exec(s)?.[1]],
  StrictTransportSecurity: [
    'strict-transport-security',
    s => /AccessControlMaxAgeSec: (\d+)/.exec(s)?.[1].replace(/^/, 'max-age='),
  ],
}
/** All of them. One that is not known here is an error, so that a new one is tried in a browser too. */
export function siteHeaders(text = stack): Record<string, string> {
  const block = /^( *)ResponseHeadersPolicyConfig:\n((?:\1 .*\n)+)/m.exec(text)?.[2]
  if (!block) throw Error('relay/aws/stack.yaml no longer says what is sent with the pages')
  const [head, lines] = block.split(/^ *SecurityHeadersConfig:\n/m),
    more = `${head}${lines}`.match(/^ *\w+(?=:\s*$)/m)
  if (!lines || more) throw Error(`tests/site-headers.ts does not know these headers: ${more?.[0].trim()}`)
  return Object.fromEntries(
    lines
      .split('\n')
      .filter(l => l.trim() && !l.trim().startsWith('#'))
      .map(l => {
        const [, key, said] = /^ *(\w+): \{(.*)\}\s*$/.exec(l) ?? [],
          value = KNOWN[key]?.[1](said)
        if (!value) throw Error(`tests/site-headers.ts cannot read this header: ${l.trim()}`)
        return [KNOWN[key][0], value]
      }),
  )
}
/** Who may show the pages in a frame, by the policy: `'self'` is the site itself. */
export const framers = (headers = siteHeaders()) =>
  (headers['content-security-policy'] ?? '')
    .split(';')
    .map(d => d.trim().split(/\s+/))
    .find(([name]) => name === 'frame-ancestors')
    ?.slice(1)
