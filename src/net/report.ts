/** What goes with a bug report. Nothing in it says who sent it. */
export interface Report {
  text: string
  build: string
  island: string
  /** Where in the world, and what was going on there. */
  at: number[]
  doing: string
  players: number
  screen: string
  browser: string
  quality: string
  fps: number
  /** What has gone wrong on this page so far. */
  errors: string[]
  /** What it looked like, as a small JPEG. */
  picture?: string
}
/** Codes that let people into a game must not end up in a report. */
export const hideCodes = (s: string) => s.replace(/([?&](?:join|party)=)[^&\s"')]*/gi, '$1…')

/** Sends it to the relay, which keeps it. Plain text, so that no browser has to ask first. */
export async function sendReport(relay: string, r: Report) {
  const a = await fetch(`${relay.replace(/^ws/, 'http').replace(/\/+$/, '')}/report`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify(r),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => ({ ok: false, status: 0 }))
  if (!a.ok)
    throw new Error(
      a.status === 429
        ? 'That is a lot of reports at once. Try again in an hour'
        : 'It could not be sent. Try again in a minute',
    )
}
