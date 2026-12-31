/** What can be said after `cells`: nothing for a new cell, `router` to start the router again as well, `back` for a relay by itself. */
export const HOWS = ['', 'router', 'back']

/**
 * Makes the commands that send the relay to its server into those that send it as a cell behind the router: see server/roll.sh.
 * Not in use yet. `back` stops router and cells first and then installs the relay by itself, as those commands always did.
 */
export function cellCommands(commands: string[], how: string) {
  const at = commands.findIndex(c => / \S+\/aws\/server\/install\.sh /.test(c))
  if (at < 0 || !HOWS.includes(how)) throw new Error('Say cells, cells router or cells back')
  const roll = `${commands[at].replace(/install\.sh .*$/, 'roll.sh')}${how ? ` ${how}` : ''}`
  // Rolling keeps the releases that still run by itself: what follows the install would remove them.
  return how === 'back' ? [...commands.slice(0, at), roll, ...commands.slice(at)] : [...commands.slice(0, at), roll]
}
