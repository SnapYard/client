import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { Layout } from '../discord/manage/layout.ts'
import { Book, type Member, MOST, POSTS } from '../discord/points/book.ts'
import { checked, hold } from '../discord/points/desk.ts'
import { byHand, connected, dayOf, earn, Refusal, streakOf } from '../discord/points/earn.ts'
import { markOf } from '../discord/points/hand.ts'
import {
  DAY,
  describe,
  eventAt,
  faults,
  KINDS,
  moment,
  nextTier,
  readRules,
  type Rules,
  RULES_FILE,
  tierFor,
} from '../discord/points/rules.ts'

const NOON = Date.UTC(2027, 0, 10, 12),
  person = (n: number) => `4000000000000000${String(n).padStart(2, '0')}`,
  fresh = (): Member => ({ total: 0, day: 0, today: {}, streak: 0, last: 0, firsts: [], tier: '', notes: [] }),
  /** The rules as they are shipped, with a change. */
  rules = (change: (r: Rules) => void = () => {}) => {
    const r = readRules()
    change(r)
    return r
  },
  /** Without the bonuses, so that a sum shows the limits alone. */
  bare = () =>
    rules(r => {
      r.firsts = {}
      r.streak.bonuses = []
    }),
  folder = (t: TestContext) => {
    const dir = mkdtempSync(join(tmpdir(), 'snapyard-'))
    t.after(() => rmSync(dir, { recursive: true }))
    return dir
  }

test('the rules that are shipped are whole, and name the roles and channels of the layout', () => {
  const r = readRules(),
    l = JSON.parse(readFileSync(new URL('../discord/layout/layout.json', import.meta.url), 'utf8')) as Layout,
    roles = l.roles!.map(x => x.name),
    writing = l.categories.flatMap(c => c.channels).filter(c => c.kind === 'text')
  assert.deepEqual(faults(JSON.parse(readFileSync(RULES_FILE, 'utf8'))), [])
  assert.deepEqual(
    r.tiers.map(t => [t.role, t.from]),
    [
      ['Yardmaster', 3000],
      ['Architect', 1200],
      ['Engineer', 400],
      ['Builder', 100],
      ['Apprentice', 1],
    ],
  )
  assert.deepEqual(
    roles.filter(n => r.tiers.some(t => t.role === n)),
    r.tiers.map(t => t.role),
    'the ladder stands in the layout in the same order, the highest first',
  )
  for (const c of [r.builds, r.announce])
    assert.ok(
      writing.some(x => x.name === c),
      `#${c} is in the layout`,
    )
  assert.deepEqual(r.events, [], 'no event is on until somebody writes one')
  assert.deepEqual(
    KINDS.map(k => [k, r.earn[k].points, r.earn[k].daily]),
    [
      ['play', 10, 30],
      ['joined', 5, 30],
      ['voice', 2, 24],
      ['shown', 15, 30],
      ['liked', 2, 40],
      ['helped', 25, 200],
    ],
  )
  assert.deepEqual(r.firsts, { play: 20, shown: 20, linked: 50 })
  assert.deepEqual(r.streak, {
    counts: ['play', 'joined', 'voice'],
    bonuses: [
      { days: 3, points: 20 },
      { days: 7, points: 60 },
      { days: 30, points: 300 },
    ],
  })
})
test('every kind stops at its limit for the day, and begins again on the next UTC day', () => {
  const r = bare()
  for (const kind of KINDS.filter(k => k !== 'helped')) {
    const m = fresh(),
      { points, daily } = r.earn[kind]
    let got = 0
    for (let i = 0; i < 100; i++) got += earn(m, kind, r, NOON + i * 1000).points
    assert.equal(got, daily, kind)
    assert.equal(earn(m, kind, r, NOON + DAY - 12 * 3_600_000 - 1).points, 0, 'the last moment of the day')
    assert.equal(earn(m, kind, r, NOON + DAY - 12 * 3_600_000).points, points, 'midnight UTC begins another')
  }
  // A limit that is not a multiple gives what is left of it, and many at once count as many.
  const odd = bare(),
    m = fresh()
  odd.earn.voice.daily = 5
  assert.equal(earn(m, 'voice', odd, NOON, 2).points, 4)
  assert.equal(earn(m, 'voice', odd, NOON).points, 1)
  assert.equal(earn(m, 'voice', odd, NOON).points, 0)
  // A kind that gives nothing is off.
  odd.earn.play.points = 0
  assert.deepEqual([earn(m, 'play', odd, NOON).points, m.firsts], [0, []])
})
test('a streak grows by one for each day in a row with a game or time in voice, and pays at 3, 7 and 30', () => {
  const r = rules(x => {
      x.firsts = {}
    }),
    m = fresh(),
    at = (day: number) => NOON + day * DAY
  assert.equal(earn(m, 'play', r, at(0)).points, 10)
  assert.equal(earn(m, 'play', r, at(0) + 5).points, 10, 'a second time on one day adds no day')
  assert.equal(streakOf(m, at(0)), 1)
  // A minute before midnight and a minute after are two days.
  assert.equal(earn(m, 'voice', r, at(1) - 12 * 3_600_000 + 60_000).points, 2)
  assert.equal(earn(m, 'joined', r, at(2) + 12 * 3_600_000 - 60_000).points, 5 + 20, 'the third day')
  assert.equal(earn(m, 'joined', r, at(2) + 12 * 3_600_000 - 1000).points, 5, 'once')
  // What is not a game or voice keeps no streak going.
  assert.equal(earn(m, 'shown', r, at(3)).points, 15)
  assert.equal(streakOf(m, at(3)), 3, 'yesterday still counts')
  assert.equal(streakOf(m, at(4)), 0, 'a missed day ends it')
  assert.equal(earn(m, 'play', r, at(4)).points, 10)
  assert.equal(m.streak, 1)
  const long = fresh(),
    paid: Record<number, number> = {}
  for (let day = 1; day <= 31; day++) {
    const got = earn(long, 'voice', r, at(10 + day)).points
    if (got > 2) paid[day] = got - 2
  }
  assert.deepEqual(paid, { 3: 20, 7: 60, 30: 300 })
  assert.equal(long.streak, 31)
})
test('an event multiplies everything that is earned while it is on, limits and bonuses too, and nothing given by hand', () => {
  const r = rules(x => {
      x.events = [
        { name: 'Double weekend', from: '2027-01-09', to: '2027-01-10', times: 2 },
        { name: 'Happy hour', from: '2027-01-10T18:00Z', to: '2027-01-10T19:00:00+00:00', times: 3 },
        { name: 'Half more', from: '2027-02-01', to: '2027-02-01', times: 1.5 },
      ]
    }),
    m = fresh()
  assert.equal(eventAt(r, Date.UTC(2027, 0, 9) - 1), undefined)
  assert.equal(eventAt(r, Date.UTC(2027, 0, 9))?.name, 'Double weekend')
  assert.equal(eventAt(r, Date.UTC(2027, 0, 11) - 1)?.times, 2, 'the last day is all of that day')
  assert.equal(eventAt(r, Date.UTC(2027, 0, 11)), undefined)
  assert.equal(eventAt(r, Date.UTC(2027, 0, 10, 18, 30))?.name, 'Happy hour', 'of two at once, the greater')
  // The first game: 10 and 20 for the first time, twice over.
  assert.equal(earn(m, 'play', r, NOON).points, 60)
  let got = 60
  for (let i = 0; i < 10; i++) got += earn(m, 'play', r, NOON).points
  assert.equal(got, 2 * (30 + 20), 'the limit for the day is doubled with it')
  assert.equal(connected(m, r, NOON).points, 100)
  assert.equal(byHand(m, 25, 'for the guide', '', r, NOON).points, 25, 'a maintainer’s number is the number')
  assert.equal(earn(fresh(), 'shown', r, Date.UTC(2027, 1, 1, 9)).points, Math.round(35 * 1.5))
  assert.ok(Number.isNaN(moment('2027-02-30')) && Number.isNaN(moment('tomorrow')) && Number.isNaN(moment(5)))
})
test('tiers go up as points are earned, and down only when a maintainer takes points away', () => {
  const r = bare(),
    m = fresh()
  r.earn.helped.daily = 10_000
  assert.deepEqual(earn(m, 'voice', r, NOON), { points: 2, reached: 'Apprentice' })
  assert.deepEqual(earn(m, 'voice', r, NOON), { points: 2 }, 'the same tier is not reached twice')
  assert.deepEqual(byHand(m, 95, 'testing', '', r, NOON), { points: 95 })
  assert.deepEqual(byHand(m, 1, 'testing', '', r, NOON), { points: 1, reached: 'Builder' })
  assert.deepEqual(byHand(m, 3000, 'testing', '', r, NOON), { points: 3000, reached: 'Yardmaster' }, 'several at once')
  assert.equal(nextTier(r, m.total, m.tier), undefined)
  // The thresholds are raised under somebody: they keep what they hold.
  r.tiers.find(t => t.role === 'Yardmaster')!.from = 5000
  assert.equal(tierFor(r, m.total)?.role, 'Architect')
  assert.deepEqual([earn(m, 'play', r, NOON).reached, m.tier], [undefined, 'Yardmaster'])
  assert.equal(nextTier(r, m.total, m.tier), undefined, 'and nothing below what they hold is called the next')
  // Only taking makes the tier follow the total.
  assert.deepEqual(byHand(m, -1, 'a slip', person(9), r, NOON), { points: -1 })
  assert.equal(m.tier, 'Architect')
  assert.deepEqual(byHand(m, -1_000_000, 'starting over', '', r, NOON), { points: -3109 })
  assert.deepEqual([m.total, m.tier], [0, ''], 'nobody goes below nothing')
  assert.equal(nextTier(r, 0, '')?.role, 'Apprentice')
  assert.equal(nextTier(r, 150, 'Builder')?.role, 'Engineer')
  // A role that the rules no longer have counts as none.
  m.tier = 'Journeyman'
  assert.equal(earn(m, 'liked', r, NOON).reached, 'Apprentice')
})
test('what is had once is had once, and by hand there is a limit and a note', () => {
  const r = readRules(),
    m = fresh()
  assert.equal(earn(m, 'play', r, NOON).points, 30, 'the first game that somebody starts')
  assert.equal(earn(m, 'play', r, NOON).points, 10)
  assert.equal(earn(m, 'shown', r, NOON).points, 35, 'the first build that somebody shows')
  assert.equal(earn(m, 'shown', r, NOON + DAY).points, 15)
  assert.equal(earn(m, 'joined', r, NOON).points, 5, 'nothing for the first of a kind that the rules do not name')
  assert.deepEqual([connected(m, r, NOON).points, connected(m, r, NOON + DAY).points], [50, 0])
  assert.deepEqual(m.firsts, ['play', 'shown', 'linked'])
  delete r.firsts.linked
  assert.equal(connected(fresh(), r, NOON).points, 0, 'and nothing when the rules give nothing for it')

  const h = fresh()
  byHand(h, 150, 'wrote the guide', person(9), r, NOON)
  assert.throws(() => byHand(h, 51, 'more', '', r, NOON), Refusal)
  assert.throws(
    () => byHand(fresh(), 201, 'too much', '', r, NOON),
    /more than 200 by hand in a day[^]*daily for helped/,
  )
  assert.equal(h.total, 150, 'what is refused changes nothing')
  byHand(h, 50, 'the rest', '', r, NOON)
  byHand(h, 200, 'next day', '', r, NOON + DAY)
  for (let i = 0; i < 5; i++) byHand(h, -1, `slip ${i}`, '', r, NOON + DAY)
  assert.deepEqual(
    h.notes.map(n => [n.by, n.n, n.why]),
    [0, 1, 2, 3, 4].map(i => ['', -1, `slip ${i}`]),
    'the last five are kept',
  )
  assert.equal(h.notes[0].at, Math.floor((NOON + DAY) / 1000))
  assert.equal(dayOf(NOON), 20_828)
})
test('rules with mistakes in them are refused, with every one of them and where it is', t => {
  const bad = {
      earn: {
        play: { points: 10, daily: 5 },
        joined: { points: -1, daily: 30 },
        voice: { points: 2, daily: 24 },
        shown: { points: 15, daily: 30, minutes: 3 },
        liked: { points: 2, daily: 0, days: 900 },
        dancing: { points: 1, daily: 1 },
      },
      builds: 'Show Your Builds',
      firsts: { play: 0, flying: 5 },
      streak: {
        counts: ['play', 'play', 'sleeping'],
        bonuses: [{ days: 3, points: 20 }, { days: 3, points: 5 }, { days: 1, points: 0 }, 7],
      },
      events: [
        { name: 'Backwards', from: '2027-03-02', to: '2027-03-01', times: 2 },
        { name: 'Double @everyone', from: 'soon', to: '2027-13-01', times: 0 },
        { name: 'Extra', from: '2027-01-01', to: '2027-01-02', times: 2, color: 'red' },
      ],
      tiers: [
        { role: 'Builder', from: 100 },
        { role: 'Builder', from: 0 },
        { role: '@everyone', from: 100, quiet: 'yes' },
      ],
      bonus: {},
    },
    said = faults(bad).join('\n')
  for (const w of [
    'earn.play: daily is 5, which is less than the 10',
    'earn.joined: points must be',
    'earn.voice: minutes must be',
    'earn.shown: “minutes” is not something',
    'earn.liked: daily, the most in one day',
    'earn.liked: days must be',
    'earn.dancing: there is no such kind',
    'earn.helped: it is missing',
    'builds: it must be the name of a channel',
    'announce: it must be the name of a channel',
    'firsts.play: it must be a whole number',
    'firsts.flying: it must be linked or one of',
    'streak.counts: sleeping is not one of',
    'streak.counts: play is there twice',
    'streak.bonuses: two of them are for 3 days',
    'streak.bonuses[2]: days must be',
    'streak.bonuses[2]: points must be',
    'streak.bonuses[3]: it must say days and points',
    'events[0] (“Backwards”): it ends before it begins',
    'events[1]: name must be',
    'events[1]: from must be a day',
    'events[1]: to must be a day',
    'events[1]: times must be a number from 1 to 10',
    'events[2] (“Extra”): “color” is not something',
    'tiers[1] (Builder): from, the points that it starts at',
    'tiers[2]: role must be the name of a role',
    'tiers[2]: quiet must be true or false',
    'tiers: two of them are Builder',
    'tiers: two of them start at 100',
    'The rules: “bonus” is not something',
  ])
    assert.ok(said.includes(w), `${w}\n${said}`)
  assert.match(faults([]).join(), /must be one object/)
  assert.match(faults({}).join('\n'), /earn: [^]*streak: [^]*events: [^]*tiers: /)
  const dir = folder(t),
    file = join(dir, 'points.json')
  assert.throws(() => readRules(file), /could not be read: ENOENT/)
  writeFileSync(file, '{ "earn": ')
  assert.throws(() => readRules(file), /it is not JSON/)
  writeFileSync(file, JSON.stringify(bad))
  assert.throws(() => readRules(file), /will not do:\n {2}[^]*earn\.dancing/)
  // Tiers may stand in any order in the file.
  const good = JSON.parse(readFileSync(RULES_FILE, 'utf8')) as Rules
  good.tiers.reverse()
  writeFileSync(file, JSON.stringify(good))
  assert.deepEqual(readRules(file), readRules())
  assert.equal(markOf(readRules(file)), markOf(readRules()))
  assert.notEqual(markOf(bare()), markOf(readRules()))
})
test('what members read is made from the rules, so it says what the rules say', () => {
  const r = readRules(),
    plain = describe(r, { now: NOON }).join('\n')
  for (const w of [
    'Starting a game with `/play`: 10, and at most 30 a day',
    'Every 10 minutes in a voice channel with somebody else: 2, and at most 24 a day',
    'A post in #show-your-builds: 15',
    'Each person who reacts to your post in #show-your-builds: 2, and at most 40',
    'a maintainer gives it by hand: 25, and at most 200',
    'The first game you start: +20',
    'Connecting your Snapyard account with `/link`: +50',
    '3 days: +20, 7 days: +60, 30 days: +300',
    'Days begin at midnight UTC',
    'Apprentice from 1, Builder from 100, Engineer from 400, Architect from 1,200, Yardmaster from 3,000',
  ])
    assert.ok(plain.includes(w), `${w}\n${plain}`)
  assert.doesNotMatch(plain, /Now:|Coming:/)
  r.earn.play.points = 12
  r.earn.liked.points = 0
  r.tiers[0].from = 9000
  r.events = [
    { name: 'Launch week', from: '2027-01-08', to: '2027-01-14', times: 2 },
    { name: 'Spring', from: '2027-03-20', to: '2027-03-21', times: 1.5 },
  ]
  const now = describe(r, { now: NOON, linked: false, channel: n => `<#${n}>`, when: ms => `<t:${ms / 1000}:f>` }).join(
    '\n',
  )
  assert.match(now, /`\/play`: 12,/)
  assert.match(now, /Yardmaster from 9,000/)
  assert.ok(!now.includes('reacts') && !now.includes('/link'), 'what gives nothing, or cannot be seen, is left out')
  assert.match(now, /A post in <#show-your-builds>/)
  const at = (month: number, day: number) => `<t:${Date.UTC(2027, month, day) / 1000}:f>`
  assert.ok(now.includes(`**Now: Launch week.** Everything you earn counts 2 times, until ${at(0, 15)}`), now)
  assert.ok(now.includes(`**Coming: Spring.** Everything counts 1.5 times, from ${at(2, 20)} to ${at(2, 22)}`), now)
})

test('the file keeps everything, is bounded, and one that cannot be read is never written over', async t => {
  const dir = folder(t),
    file = join(dir, 'points.json'),
    book = await Book.open(file),
    r = readRules(),
    a = book.enroll(person(1))!
  assert.equal(book.size, 1)
  earn(a, 'play', r, NOON)
  byHand(a, 25, 'helped a newcomer', person(9), r, NOON)
  book.enroll(person(2))!.total = 500
  book.posts.set(person(50), { author: person(1), at: Math.floor(NOON / 1000), liked: [person(2)] })
  await Promise.all([book.save(), book.save(), book.save()])
  assert.ok(!existsSync(`${file}.new`), 'it is written beside and moved into place')
  assert.equal(readFileSync(file, 'utf8').includes('helped a newcomer'), true)
  const again = await Book.read(file)
  assert.deepEqual(again.of(person(1)), a)
  assert.deepEqual([...again.posts], [...book.posts])
  assert.deepEqual(
    again.top(5).map(([id, m]) => [id, m.total]),
    [
      [person(2), 500],
      [person(1), 55],
    ],
  )
  assert.equal(again.of(person(3)), undefined)
  // Nothing is in it but numbers, the names of kinds and roles, and what a maintainer wrote.
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), {
    members: [
      [
        person(1),
        55,
        20_828,
        { play: 10, helped: 25 },
        1,
        20_828,
        ['play'],
        'Apprentice',
        [[person(9), 25, 'helped a newcomer', 1_799_582_400]],
      ],
      [person(2), 500, 0, {}, 0, 0, [], '', []],
    ],
    posts: [[person(50), person(1), 1_799_582_400, [person(2)]]],
  })
  // Writing within two seconds, for what happens all the time.
  book.of(person(2))!.total = 501
  book.touch()
  book.touch()
  await book.save()
  assert.equal((await Book.read(file)).of(person(2))!.total, 501)

  for (const [text, why] of [
    ['{"members":[', /is not whole, so it is left as it is/],
    ['{"members":{}}', /has no lists/],
    [`{"members":[["x",1,0,{},0,0,[],"",[]]],"posts":[]}`, /a line in it is not whole/],
    [`{"members":[["${person(1)}",-1,0,{},0,0,[],"",[]]],"posts":[]}`, /not whole/],
    [`{"members":[["${person(1)}",1,0,{"dancing":1},0,0,[],"",[]]],"posts":[]}`, /not whole/],
    [`{"members":[],"posts":[["${person(1)}","${person(2)}",5,["nobody"]]]}`, /not whole/],
  ] as const) {
    writeFileSync(file, text)
    await assert.rejects(Book.open(file), why)
    assert.equal(readFileSync(file, 'utf8'), text)
  }
})
test('there is room for fifty thousand members and no more, and old posts are forgotten', async t => {
  const book = await Book.open(join(folder(t), 'points.json')),
    id = (n: number) => String(400_000_000_000_000_000n + BigInt(n))
  for (let n = 0; n < MOST; n++) assert.ok(book.enroll(id(n)))
  assert.equal(book.enroll(id(MOST)), undefined)
  assert.ok(book.enroll(id(7)), 'whoever is in it stays')
  assert.equal(book.size, 50_000)
  const now = NOON / 1000
  for (let n = 0; n < POSTS + 20; n++)
    book.posts.set(id(n), { author: id(1), at: now - (n < 5 ? 40 : 1) * 86_400, liked: [] })
  assert.equal(book.prune(NOON, 30), 20, 'the oldest go when there are too many')
  assert.equal(book.posts.size, POSTS)
  book.posts.set(id(9000), { author: id(1), at: now - 31 * 86_400, liked: [] })
  book.posts.set(id(9001), { author: id(1), at: now - 29 * 86_400, liked: [] })
  assert.equal(book.prune(NOON, 30), 3, 'two for the room, and the one that is too old')
  assert.ok(book.posts.has(id(9001)) && !book.posts.has(id(9000)) && !book.posts.has(id(1)))
})
test('one program at a time has the file, and what another left behind is taken over', t => {
  const file = join(folder(t), 'points.json'),
    mine = hold(file)
  assert.ok('release' in mine)
  assert.deepEqual(hold(file), { by: process.pid })
  mine.release()
  // A program that is gone: no process has this number.
  writeFileSync(`${file}.lock`, '99999999')
  const next = hold(file)
  assert.ok('release' in next)
  assert.equal(readFileSync(`${file}.lock`, 'utf8'), String(process.pid))
  next.release()
  assert.ok(!existsSync(`${file}.lock`))

  const job = { what: 'adjust', mark: 'm', member: person(1), n: 5, why: ' for\u001b[31m help ', by: '' }
  assert.deepEqual(checked(job), { ...job, why: 'for [31m help' })
  assert.deepEqual(checked({ what: 'sync', mark: 'm', more: 1 }), { what: 'sync', mark: 'm' })
  for (const [wrong, why] of [
    [{ ...job, member: 'somebody' }, /Discord id/],
    [{ ...job, n: 0 }, /whole number/],
    [{ ...job, n: 1.5 }, /whole number/],
    [{ ...job, n: 2_000_000 }, /whole number/],
    [{ ...job, why: '  ' }, /Say why/],
    [{ ...job, by: 'me' }, /--by/],
    [{ ...job, what: 'delete' }, /not something to do/],
    [null, /not something to do/],
  ] as const)
    assert.throws(() => checked(wrong), why)
  assert.equal(JSON.stringify(checked({ ...job, why: 'x'.repeat(500) })).length, JSON.stringify(job).length + 180)
})
