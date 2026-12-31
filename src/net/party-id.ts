/** The ids of parties: making one up, and telling one from the code of a world. */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789'
/**
 * As long as a party's id is when the game makes it up: the shortest that the relay takes, and the longest that an invitation
 * to a friend can carry (`accounts/make-rules.mjs`). A world's code is half as long, so the two are never taken for each other.
 */
export const PARTY_ID = 20
/** An id for a new party, as hard to guess as a password of twenty letters. */
export function partyId(random: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))) {
  let id = ''
  // 252 is seven times 36: what is over that would make some letters likelier than others.
  while (id.length < PARTY_ID) for (const b of random(32)) if (b < 252 && id.length < PARTY_ID) id += LETTERS[b % 36]
  return id
}
/** Whether what an invitation carries is a party's id, and not the code of a world. */
export const isPartyId = (code: string) => /^[a-z0-9]{20,40}$/.test(code)
