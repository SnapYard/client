export const percent = n => Math.round(n * 100) + '%'
export const change = (was, now) => {
  const from = percent(was),
    to = percent(now)
  if (from !== to) return from + ' → ' + to
  const exact = v => (v * 100).toFixed(1) + '%'
  return exact(was) === exact(now) ? exact(now) + ' · Learned' : exact(was) + ' → ' + exact(now)
}
