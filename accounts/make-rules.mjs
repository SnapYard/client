// Writes database.rules.json. The rules are what really guards accounts: a page can be tampered with, these cannot.
// They are written here because Firebase wants each one on a single line. Usage: node make-rules.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs'

const DAY = 24 * 3600 * 1000,
  line = s => s.replace(/\s+/g, ' ').trim(),
  /** The whole database as it would be after the write, from `n` levels down. */
  after = n => `newData${'.parent()'.repeat(n)}`,
  me = 'auth.uid',
  self = v => `auth != null && ${me} === ${v}`,
  either = (a, b) => `auth != null && (${me} === ${a} || ${me} === ${b})`,
  gone = '!newData.exists()',
  fresh = 'newData.val() === now',
  no = { '.validate': false },
  text = (most, more = '') => ({ '.validate': `newData.isString() && newData.val().length <= ${most}${more}` }),
  /** One write can hold many requests, so it has to say whom it is for as well as when. */
  asked = `${after(3)}.child('asks').child($from).child('at').val() === now && ${after(3)}.child('asks').child($from).child('to').val() === $to`,
  code = { '.validate': 'newData.isString() && newData.val().matches(/^[a-z0-9]{4,20}$/)' }

export const rules = {
  '.read': false,
  '.write': false,
  // Which account has a name, by the name in small letters. Nobody can list them. A name that is given up is kept back for 90 days.
  names: {
    $name: {
      '.read': 'auth != null',
      '.write': line(`auth != null && (
        ((!data.exists() || data.child('uid').val() === ${me} || (data.child('left').isNumber() && data.child('left').val() < now - ${90 * DAY}))
          && newData.child('uid').val() === ${me} && !newData.child('left').exists()
          && ${after(2)}.child('people').child(${me}).child('name').val().toLowerCase() === $name)
        || (data.child('uid').val() === ${me} && newData.child('uid').val() === 'gone' && newData.child('left').val() === now
          && (!${after(2)}.child('people').child(${me}).exists()
            || ${after(2)}.child('people').child(${me}).child('name').val().toLowerCase() !== $name)))`),
      uid: { '.validate': 'newData.isString()' },
      left: { '.validate': 'newData.isNumber()' },
      $other: no,
    },
  },
  people: {
    $uid: {
      // Only whoever has something to do with them can read their name, so that a new name cannot be followed from an old one.
      // Having blocked them is not enough: anybody can do that to anybody.
      '.read': line(
        `auth != null && (${me} === $uid || ${['friends', 'requests', 'sent']
          .map(list => `root.child('${list}').child(${me}).child($uid).exists()`)
          .join(' || ')})`,
      ),
      // The old name has to be given up and the new one taken in the same write, and a new one is allowed every 30 days.
      '.write': line(`${self('$uid')} && (
        (${gone} && ${after(2)}.child('names').child(data.child('name').val().toLowerCase()).child('left').val() === now)
        || (newData.exists()
          && ${after(2)}.child('names').child(newData.child('name').val().toLowerCase()).child('uid').val() === ${me}
          && ((data.exists() && data.child('name').val().toLowerCase() === newData.child('name').val().toLowerCase())
            || (${after(2)}.child('claims').child(${me}).val() === now
              && (!data.exists() || ${after(2)}.child('names').child(data.child('name').val().toLowerCase()).child('left').val() === now)))))`),
      '.validate': "newData.hasChildren(['name'])",
      name: {
        '.validate': line(`newData.isString() && newData.val().matches(/^[A-Za-z][A-Za-z0-9_-]{2,15}$/)
          && !newData.val().matches(/^(mod|mods|system|owner|gone|player|bot|you)$/i)
          && !newData.val().matches(/(snap[-_]*yard|adm[i1l]n|moderator|official|support|staff)/i)`),
      },
      $other: no,
    },
  },
  // When each account last took a name.
  claims: {
    $uid: {
      '.read': self('$uid'),
      '.write': `${self('$uid')} && ${fresh} && (!data.exists() || data.val() < now - ${30 * DAY})`,
    },
  },
  // When each account last sent a request or an invitation, and to whom, so that nobody can send them by the thousand.
  asks: {
    $uid: {
      // It used to be only the time. It goes with the account, and no sooner than the next request might be sent.
      '.write': line(`${self('$uid')} && (!data.child('at').exists() || data.child('at').val() < now - 2000)
        && (newData.child('at').val() === now || (${gone} && !${after(2)}.child('people').child($uid).exists()))`),
      '.validate': "newData.hasChildren(['at', 'to'])",
      at: { '.validate': 'newData.isNumber()' },
      to: text(128),
      $other: no,
    },
  },
  requests: {
    $to: {
      '.read': self('$to'),
      $from: {
        // It goes from both lists at once, or whoever asked could go on reading the name without being seen.
        '.write': line(`${either('$to', '$from')} && (
          (${gone} && !${after(3)}.child('sent').child($from).child($to).exists())
          || (${me} === $from && $to !== $from && !data.exists() && ${fresh}
            && root.child('people').child($to).exists() && root.child('people').child($from).exists()
            && !root.child('blocked').child($to).child($from).exists()
            && !root.child('blocked').child($from).child($to).exists()
            && !root.child('friends').child($to).child($from).exists()
            && ${after(3)}.child('sent').child($from).child($to).exists()
            && ${asked}))`),
      },
    },
  },
  // The same requests, for whoever sent them.
  sent: {
    $from: {
      '.read': self('$from'),
      $to: {
        '.write': line(`${either('$to', '$from')} && (
          (${gone} && !${after(3)}.child('requests').child($to).child($from).exists())
          || (${me} === $from && ${fresh} && ${after(3)}.child('requests').child($to).child($from).val() === now))`),
      },
    },
  },
  // Always both ways around, and only ever by answering a request, which is used up.
  friends: {
    $a: {
      '.read': self('$a'),
      $b: {
        '.write': line(`${either('$a', '$b')} && (
          (${gone} && !${after(2)}.child($b).child($a).exists())
          || (${fresh} && !data.exists() && ${after(2)}.child($b).child($a).val() === now
            && ((${me} === $a && root.child('requests').child($a).child($b).exists())
              || (${me} === $b && root.child('requests').child($b).child($a).exists()))
            && !${after(3)}.child('requests').child($a).child($b).exists()
            && !${after(3)}.child('requests').child($b).child($a).exists()))`),
      },
    },
  },
  // When, and the name that they had, which cannot be read any more. It used to be only the time.
  blocked: {
    $a: {
      '.read': self('$a'),
      $b: {
        '.write': line(`${self('$a')} && (${gone} || ((${fresh} || newData.child('at').val() === now) && $a !== $b
          && root.child('people').child($b).exists()
          && !${after(3)}.child('friends').child($a).child($b).exists()
          && !${after(3)}.child('requests').child($a).child($b).exists()))`),
        '.validate': "newData.isNumber() || newData.hasChildren(['at', 'name'])",
        at: { '.validate': 'newData.isNumber()' },
        name: text(16),
        $other: no,
      },
    },
  },
  hidden: { $uid: { '.read': self('$uid'), '.write': self('$uid'), '.validate': 'newData.val() === true' } },
  // Where somebody is playing, one line for each page they have open. Only friends can read it.
  status: {
    $uid: {
      '.read': `auth != null && (${me} === $uid || root.child('friends').child($uid).child(${me}).exists())`,
      '.write': `${self('$uid')} && ${gone}`,
      $page: {
        '.write': self('$uid'),
        // Sixteen pages at once are enough for anybody, and keep a list that friends download short.
        '.validate': "$page.matches(/^[0-9a-f]$/) && newData.hasChildren(['i', 'n', 'at'])",
        i: text(40),
        n: text(24),
        f: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 3' },
        c: code,
        at: { '.validate': 'newData.val() === now' },
        $other: no,
      },
    },
  },
  invites: {
    $to: {
      '.read': self('$to'),
      $from: {
        '.write': line(`${either('$to', '$from')} && (${gone}
          || (${me} === $from && root.child('friends').child($to).child($from).exists()
            && ${asked}))`),
        '.validate': "newData.hasChildren(['c', 'i', 'n', 'at'])",
        c: code,
        i: text(40),
        n: text(24),
        at: { '.validate': 'newData.val() === now' },
        $other: no,
      },
    },
  },
}
/**
 * Any value can carry a priority beside it, megabytes long, which none of the checks above looks at.
 * So every place that can be written says that it has none.
 */
const BARE = 'newData.getPriority() === null'
function bare(node) {
  for (const [k, v] of Object.entries(node)) if (!k.startsWith('.')) bare(v)
  const was = node['.validate']
  if (was !== false) node['.validate'] = was === undefined ? BARE : `${BARE} && (${was})`
}
for (const [k, v] of Object.entries(rules)) if (!k.startsWith('.')) bare(v)
const at = new URL('./database.rules.json', import.meta.url),
  made = JSON.stringify({ rules }, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(at, 'utf8') !== made) {
    console.error('database.rules.json is out of date. Run: node make-rules.mjs')
    process.exit(1)
  }
} else writeFileSync(at, made)
