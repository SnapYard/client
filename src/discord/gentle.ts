/** Some servers refuse a page that asks for hundreds of files in the same moment. Inside Discord the game asks for a few at a time, and asks again for what was refused. */

const AT_ONCE = 32,
  TRIES = 7,
  REFUSED = new Set([429, 502, 503, 504]),
  EMPTY = new Set([204, 205, 304])

/** `fetch` for this page's own files: a few at once, each whole before the next starts, and again when it was refused. Anything else goes as it was. */
export function gently(
  plain: typeof fetch,
  here: string,
  wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms)),
): typeof fetch {
  let busy = 0
  const queue: (() => void)[] = [],
    turn = () => (busy < AT_ONCE ? (busy++, Promise.resolve()) : new Promise<void>(r => queue.push(r))),
    done = () => {
      const next = queue.shift()
      if (next) next()
      else busy--
    }
  return async (input, init) => {
    const asked = input instanceof Request ? input : null,
      method = (init?.method ?? asked?.method ?? 'GET').toUpperCase(),
      url = asked ? asked.url : String(input)
    if (method !== 'GET' || !URL.canParse(url, here) || new URL(url, here).origin !== new URL(here).origin)
      return plain(input, init)
    await turn()
    try {
      for (let n = 1; ; n++) {
        try {
          const r = await plain(asked ? asked.clone() : input, init)
          if (!REFUSED.has(r.status) || n === TRIES) {
            if (!r.ok || EMPTY.has(r.status)) return r
            // The place is kept until the whole file is here, so that no more than a few are on their way.
            return new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers })
          }
        } catch (e) {
          if (n === TRIES || (init?.signal ?? asked?.signal)?.aborted) throw e
        }
        await wait(Math.min(4000, 250 * 2 ** (n - 1)) * (0.5 + Math.random()))
      }
    } finally {
      done()
    }
  }
}

/** A picture on the page that was refused is asked for again, three times at most. */
export function picturesAgain(page: Document, wait = (again: () => void, ms: number) => void setTimeout(again, ms)) {
  const tries = new WeakMap<HTMLImageElement, number>()
  page.addEventListener(
    'error',
    e => {
      const img = e.target,
        n = img instanceof HTMLImageElement ? (tries.get(img) ?? 0) : 3
      if (!(img instanceof HTMLImageElement) || n >= 3 || !img.getAttribute('src')) return
      tries.set(img, n + 1)
      const src = img.src
      wait(() => img.src === src && (img.src = src), 600 * 2 ** n)
    },
    true,
  )
}
