// Names shared by animation, field observations and the practice table.
export const acts = ['Fetch', 'Follow', 'Wait', 'Dodge', 'Fly']
export const fetchIt = 0,
  follow = 1,
  wait = 2,
  dodge = 3,
  fly = 4

export function notice({
  prize = false,
  near = false,
  gear = false,
  edge = false,
  pal = false,
  moving = false,
  pad = false,
}) {
  return [prize, near, gear, edge, pal, moving, pad].reduce((m, seen, i) => m | (seen ? 1 << i : 0), 0)
}
