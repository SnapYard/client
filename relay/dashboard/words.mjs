// Words for numbers and times.
export const count = n => Math.round(n).toLocaleString('en')
export const many = (n, one, more = `${one}s`) => `${count(n)} ${Math.round(n) === 1 ? one : more}`
export const bytes = n => {
  const units = ['bytes', 'kB', 'MB', 'GB', 'TB']
  let i = 0
  while (n >= 999.5 && i < units.length - 1) {
    n /= 1000
    i++
  }
  return `${i && n < 9.95 ? n.toFixed(1).replace('.0', '') : Math.round(n)} ${units[i]}`
}
export const rate = n => `${bytes(n)}/s`
export const percent = n => (n > 0 && n < 0.01 ? 'under 1%' : `${Math.floor(n * 100)}%`)
export const time = seconds => {
  const [d, h, m] = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60]
  if (d) return `${many(d, 'day')}${h ? ` ${many(h, 'hour')}` : ''}`
  if (h) return `${many(h, 'hour')}${m ? ` ${m} min` : ''}`
  return m ? `${m} min` : `${count(seconds)} seconds`
}
export const clock = minute => new Date(minute * 6e4).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
export const weekday = minute => new Date(minute * 6e4).toLocaleDateString('en', { weekday: 'short' })
export const date = day =>
  new Date(day * 864e5).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })
