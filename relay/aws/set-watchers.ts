import { BlockList } from 'node:net'
import { readWatcher } from '../watchers.ts'

/** Where the relay's service looks for the list. Only root may change it, so not even the relay can. */
export const WATCHERS = '/etc/snapyard/watchers'
const HOME = new BlockList()
for (const [net, bits] of [
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
] as const)
  HOME.addSubnet(net, bits, 'ipv4')
HOME.addSubnet('fc00::', 7, 'ipv6')
HOME.addSubnet('fe80::', 10, 'ipv6')
HOME.addAddress('::1', 'ipv6')

/** The commands for the server that put this list in place of the one it has, or only show that one. Throws at the first word that is not fit to go there. */
export function watcherCommands(words: string[]) {
  const show = `if [ -s ${WATCHERS} ]; then cat ${WATCHERS}; else echo 'Nobody is on the list'; fi`
  if (!words.length) return [show]
  const list = words.length === 1 && words[0] === 'nobody' ? [] : words.map(readWatcher)
  for (const w of list)
    if (HOME.check(w.net, w.family))
      throw new Error(
        `${w.text} is an address inside a home or office, which the relay never sees. Give the one that the internet sees: curl -4 https://checkip.amazonaws.com`,
      )
  // Beside the file and then swapped, so that the relay never reads half a list.
  return [
    'set -e',
    'install -d -m 0755 /etc/snapyard',
    `${list.length ? `printf '%s\\n' ${list.map(w => `'${w.text}'`).join(' ')}` : ':'} > ${WATCHERS}.new`,
    `chmod 0644 ${WATCHERS}.new`,
    `mv ${WATCHERS}.new ${WATCHERS}`,
    list.length ? show : "echo 'Nobody is on the list'",
  ]
}
