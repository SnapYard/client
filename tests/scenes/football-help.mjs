export const button = key => '.gridiron button:not([hidden]):not(.bay-target)[data-code="' + key + '"]'
export const phase = (p, n) => p.waitForFunction(n => game.sim.football.field.phase === n, n, { timeout: 12000 })
export const seated = (p, n, id) =>
  p.waitForFunction(([n, id]) => game.sim.football.field.seats[n].owner === id, [n, id], { timeout: 10000 })
