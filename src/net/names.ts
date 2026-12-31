/** What a username may be. The rules in `accounts/` check names again. */
const RESERVED = /^(mod|mods|system|owner|gone|player|bot|you)$/i,
  /** Wherever they stand in a name, and however they are spelled: nobody is to pass for one of us. */
  OURS = /(snap[-_]*yard|adm[i1l]n|moderator|official|support|staff)/i
/** What is wrong with a username, or an empty string. */
export function nameTrouble(n: string) {
  if (n.length < 3) return 'Use at least 3 letters'
  if (n.length > 16) return 'Use 16 letters at most'
  if (!/^[A-Za-z]/.test(n)) return 'Start with a letter'
  if (!/^[A-Za-z0-9_-]+$/.test(n)) return 'Use only letters, numbers, - and _'
  if (RESERVED.test(n) || OURS.test(n)) return 'That name is reserved'
  return ''
}
