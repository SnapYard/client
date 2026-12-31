import type { Blocked } from '../blocks.ts'

/** Where somebody is playing. `code` is there when anyone may join. */
export interface Whereabouts {
  island: string
  name: string
  free: number
  code: string
}
export interface Friend {
  uid: string
  name: string
  /** Null while they are not online, or do not want it known. */
  at: Whereabouts | null
}
export interface Invite {
  uid: string
  name: string
  island: string
  place: string
  /** The code of their world, or the id of their party. */
  code: string
  /** Whether it is to a party, which stays together from game to game. */
  party: boolean
  at: number
}
export type Named = { uid: string; name: string }
export interface Social {
  /** `wait` until we know, `out` when nobody is signed in, `naming` until they have chosen a name. */
  phase: 'wait' | 'out' | 'naming' | 'in'
  connected: boolean
  name: string
  hidden: boolean
  friends: Friend[]
  /** Who wants to be friends with us, and whom we have asked. */
  requests: Named[]
  sent: Named[]
  blocked: Blocked[]
  invites: Invite[]
}
