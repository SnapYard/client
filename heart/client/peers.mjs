// Keep the same names as the Green Isle crew. Numbers distinguish two
// friends with the same name, regardless of their clothes or headwear.
export function peer(link, id) {
  const name = link.port.name(id)
  if (!name) return 'Player ' + (id + 1)
  const all = [0, ...(link.info?.visitors ?? [])]
  return all.some(n => n !== id && link.port.name(n) === name) ? name + ' · ' + (id + 1) : name
}
export const tint = id => ['#ffc632', '#ff9782', '#78d7ff', '#8eeaae'][id]
