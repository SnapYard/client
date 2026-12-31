import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import type { Kit } from '../src/core/kit.ts'
import { WORKS_MISMATCH } from '../src/net/messages.ts'
import type { Report } from '../src/net/report.ts'
import type { Studio } from '../src/render/showroom.ts'
import type { UiEvents } from '../src/ui/ui.ts'
import { click, find, focused, fresh, press, settle, type } from './page.ts'

// Vite fills this in when the game is built.
registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!url.endsWith('/src/ui/friends.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
  },
})
Object.assign(globalThis, { __RECORDED__: [] })
const { SettingsPage } = await import('../src/ui/settings.ts'),
  { ISLANDS } = await import('../src/core/island.ts'),
  { Finder } = await import('../src/ui/finder.ts'),
  { SaveWindow } = await import('../src/ui/builds.ts'),
  { Gallery } = await import('../src/ui/showroom.ts'),
  { farewell, refused } = await import('../src/ui/notice.ts'),
  { TogetherPage } = await import('../src/ui/together.ts'),
  { ReportWindow } = await import('../src/ui/report.ts'),
  { FriendsPage } = await import('../src/ui/friends.ts')

const kit = { id: 'k1', name: 'Red Car', at: 1, parts: [], edges: [] } as unknown as Kit
const COMPOSING = { isComposing: true }

test('a double click on Clear the island does not clear it, and a later click does', t => {
  let now = 1000,
    cleared = 0
  t.mock.method(performance, 'now', () => now)
  const world = ISLANDS.find(i => !i.battle && !i.match)!,
    page = new SettingsPage(
      world,
      false,
      false,
      { quality: 'high', sound: true, music: true, emoteFX: true, breakage: true } as never,
      { reset: () => cleared++ } as unknown as UiEvents,
    )
  page.root.hidden = false
  fresh(page.root)
  const yes = find(page.root, 'button', 'Clear it')
  click(find(page.root, 'button', 'Clear the island'))
  now += 200
  click(yes)
  assert.equal(cleared, 0)
  now += 400
  click(yes)
  assert.equal(cleared, 1)
})
test('Swap the islands is there only while there is a copy, and a double click does not put it back', t => {
  let now = 1000,
    copied = 0,
    swaps = 0
  t.mock.method(performance, 'now', () => now)
  const world = ISLANDS.find(i => !i.battle && !i.match)!,
    open = (visiting: boolean, game: boolean) => {
      const page = new SettingsPage(
        world,
        visiting,
        game,
        { quality: 'high', sound: true, music: true, emoteFX: true, breakage: true } as never,
        { copied: () => copied, swap: () => swaps++ } as unknown as UiEvents,
      )
      page.root.hidden = false
      fresh(page.root)
      page.look()
      return page
    },
    page = open(false, false),
    swap = find(page.root, 'button', 'Swap the islands'),
    row = swap.parentElement ?? (swap.parentNode as HTMLElement)
  assert.ok(row.hidden)
  copied = 181
  page.look()
  assert.ok(!row.hidden)
  assert.match(row.textContent, /Kept copy181 pieces\. Changes places with this island/)
  click(swap)
  now += 200
  click(swap)
  assert.equal(swaps, 1)
  now += 400
  copied = 0
  click(swap)
  assert.equal(swaps, 2)
  assert.ok(row.hidden, 'nothing is left to bring back')
  copied = 181
  for (const [visiting, game] of [
    [true, false],
    [false, true],
  ])
    assert.equal(find(open(visiting, game).root, 'button', 'Swap the islands'), undefined)
})
test('Back to the start is there for whoever visits an open world too, above Start over, and not in a game', () => {
  let went = 0
  const world = ISLANDS.find(i => i.id === 'island')!,
    open = (visiting: boolean, game: boolean) => {
      const page = new SettingsPage(
        world,
        visiting,
        game,
        { quality: 'high' } as never,
        { toStart: () => went++, copied: () => 0 } as unknown as UiEvents,
      )
      page.root.hidden = false
      return fresh(page.root)
    }
  const own = open(false, false)
  assert.match(own.textContent, /Back to the start.*Only you go\. All that is built stays.*Start over/)
  click(find(own, 'button', 'Go there'))
  click(find(open(true, false), 'button', 'Go there'))
  assert.equal(went, 2)
  assert.equal(find(open(true, false), 'button', 'Clear the island'), undefined)
  for (const visiting of [false, true]) assert.equal(find(open(visiting, true), 'button', 'Go there'), undefined)
})

function finder() {
  const did = { closed: 0, forgot: 0, renamed: '', picked: '' },
    f = new Finder(
      {
        closePanel: () => did.closed++,
        forget: () => did.forgot++,
        rename: (_: Kit, name: string) => (did.renamed = name),
        pick: (d: { id: string }) => (did.picked = d.id),
        color() {},
      } as unknown as UiEvents,
      () => null,
      () => {},
    )
  f.kits = [kit]
  const ui = fresh(f.panel)
  f.open(true)
  return { f, did, ui, input: find(f.panel, 'input'), title: find(f.panel, 'h2') }
}
test('the finder closes with Escape and Tab after a click on an empty part of it', () => {
  for (const key of ['Escape', 'Tab']) {
    const { did, title } = finder()
    click(title)
    press(key)
    assert.equal(did.closed, 1, key)
  }
})
test('typing after a click on an empty part of the finder goes to the search box', () => {
  const { f, input, title, did } = finder()
  click(title)
  press('r')
  assert.equal(focused(), input)
  assert.equal((input as HTMLInputElement).value, 'r')
  click(title)
  press('c', { metaKey: true })
  assert.notEqual(focused(), input, 'a shortcut of the browser is left alone')
  press('Enter')
  assert.equal(did.picked, kit.id)
  assert.ok(f.finding)
})
test('Escape and Tab in the question about deleting a build', () => {
  const { f, did, title, input } = finder(),
    ask = () => {
      click(f.panel.querySelectorAll('.tool')[1])
      assert.equal(focused().textContent, 'Keep it')
    },
    asking = () => f.panel.classList.contains('asking')
  ask()
  press('Escape')
  assert.ok(!asking())
  assert.equal(did.closed, 0, 'the finder stays open')
  assert.equal(focused(), input)
  ask()
  click(title)
  press('Escape')
  assert.ok(!asking(), 'also after a click beside it')
  ask()
  press('Tab')
  assert.equal(focused().textContent, 'Delete it')
  press('Tab')
  assert.equal(focused().textContent, 'Keep it')
  press('Tab')
  press('Enter')
  assert.equal(did.forgot, 1)
})
test('the save window closes with Escape and Tab after a click on an empty part of it, and typing goes on', () => {
  let closed = 0
  const saved: string[] = [],
    w = new SaveWindow(
      name => saved.push(name),
      () => closed++,
    )
  fresh(w.root)
  w.open({ parts: [], edges: [] } as never, [], kit)
  const title = find(w.root, 'h2'),
    input = find(w.root, 'input')
  for (const [n, key] of ['Escape', 'Tab'].entries()) {
    click(title)
    press(key)
    assert.equal(closed, n + 1, key)
  }
  click(title)
  press('x')
  assert.equal(focused(), input)
  press('Enter')
  assert.deepEqual(saved, ['Red Carx'])
})
test('Enter that ends a word in an input method saves, renames and picks nothing', () => {
  const saved: string[] = [],
    w = new SaveWindow(
      name => saved.push(name),
      () => {},
    )
  fresh(w.root)
  w.open({ parts: [], edges: [] } as never, [], kit)
  press('Enter', COMPOSING)
  assert.deepEqual(saved, [])
  press('Enter')
  assert.equal(saved.length, 1)

  const { f, did } = finder()
  press('Enter', COMPOSING)
  assert.equal(did.picked, '')
  click(f.panel.querySelectorAll('.tool')[0])
  ;(focused() as HTMLInputElement).value = 'Blue Car'
  press('Enter', COMPOSING)
  assert.equal(did.renamed, '')
  press('Enter')
  assert.equal(did.renamed, 'Blue Car')
})

function garage() {
  const did = { closed: 0, renamed: '' },
    nothing = () => {},
    g = new Gallery(new Proxy({}, { get: () => nothing, set: () => true }) as unknown as Studio, {
      saved: () => [kit],
      starters: () => [],
      close: () => {
        did.closed++
        g.close()
      },
      rename: (_, name) => !!(did.renamed = name),
      duplicate: () => null,
      forget: () => true,
      place: () => '',
      destination: () => ({ action: 'Put on lift', hint: '' }),
      thumb: () => document.createElement('canvas'),
    })
  return { g, did }
}
test('in the garage, Enter that ends a word does not rename', () => {
  const { g, did } = garage()
  fresh()
  g.open()
  click(find(g.root, 'button', 'Rename'))
  const input = find(g.root, 'input')
  input.focus()
  press('Enter', COMPOSING)
  assert.equal(did.renamed, '')
  press('Enter')
  assert.equal(did.renamed, 'Red Car')
  g.close()
})
test('an island that closes while its visitor is in the garage says so in front of everything', async () => {
  const { g, did } = garage(),
    other = document.createElement('dialog'),
    ui = fresh()
  document.body.append(other)
  other.showModal()
  g.open()
  farewell('closed', false)
  await settle()
  assert.equal(did.closed, 1, 'the game hears that its garage is shut, once')
  assert.ok(!document.body.classList.contains('showing-builds'))
  assert.equal(document.querySelector('dialog[open]'), null)
  assert.match(ui.textContent, /This island has closed/)
  let gone = 0
  find(ui, 'a', 'main menu').onclick = () => gone++
  press('Enter')
  press('Escape')
  assert.equal(gone, 2)
  other.remove()
})
test('who cannot join is sent to ask about the link only where that can help', () => {
  const ask = / Ask whoever sent the link whether their island is still open\.$/
  for (const why of ['That island isn’t open', 'That island has closed', 'Nobody answered', 'It is a full moon'])
    assert.match(refused(why), ask, why)
  for (const why of [
    'Your game and theirs are different versions. Reload the page, both of you',
    'This world is full: 4 players is the most',
    'That island is full',
    'The relay can’t be reached',
    'The relay is busy. Try again in a minute',
    'Your party is open in another window',
  ])
    assert.equal(refused(why), `${why}.`)
  assert.equal(refused(WORKS_MISMATCH), WORKS_MISMATCH)
})
test('who opens an island is told what others can do there, and who may sign in is said beside the button', () => {
  const open = (game: boolean) => {
      const page = new TogetherPage({} as never, 'Ann', false, true, game)
      page.show('link', [{ who: { id: 0, name: 'Ann' }, me: true } as never])
      return page.root.textContent
    },
    warns = /Whoever joins can build, and can take things apart/
  assert.match(open(false), warns)
  assert.doesNotMatch(open(true), warns)
  const friends = new FriendsPage({} as never)
  friends.root.hidden = false
  fresh(friends.root)
  friends.show({ phase: 'out', friends: [], requests: [], invites: [], sent: [], blocked: [] } as never)
  assert.match(friends.root.textContent, /Accounts are for people 13 and older\./)
})
test('a garage that is put away by the game does not close the next one', async () => {
  const { g, did } = garage()
  fresh()
  g.open()
  g.close()
  await settle()
  assert.equal(did.closed, 0)
})

test('somebody typing their name keeps the keyboard when a friend arrives or leaves', () => {
  const page = new TogetherPage(
      { open() {}, close() {}, home() {}, name() {}, list() {}, remove() {} } as never,
      'Ann',
      false,
      true,
    ),
    me = { who: { id: 0, name: 'Ann' }, me: true } as never,
    friend = { who: { id: 1, name: 'Bob' }, me: false } as never,
    order = () => [...page.root.children[0].children].map(e => e.textContent)
  page.root.hidden = false
  fresh(page.root)
  page.show('link', [me])
  const name = page.root.querySelectorAll('input')[1]
  type(name, 'Anna')
  const before = order()
  page.show('link', [me, friend])
  assert.equal(focused(), name)
  assert.equal((name as HTMLInputElement).value, 'Anna')
  assert.match(page.root.textContent, /Bob/)
  assert.match(page.root.textContent, /2 of/)
  page.show('link', [me])
  assert.equal(focused(), name)
  assert.deepEqual(order(), before, 'everything is where it was')
  find(page.root, 'input.switch').focus()
  page.show('link', [me], false, true)
  assert.ok(focused().classList.contains('switch'))
  page.show(null, [me])
  assert.match(page.root.textContent, /Your name/)
  page.show(null, [me], true)
  assert.doesNotMatch(page.root.textContent, /Your name/)
  page.show('link', [me])
  assert.deepEqual(order(), before)
})

function report() {
  const sent: { text: string; done: () => void; fail: (e: Error) => void }[] = [],
    w = new ReportWindow('1', text => new Promise<void>((done, fail) => sent.push({ text, done, fail })))
  document.body.append(w.window)
  return {
    w,
    sent,
    words: find(w.window, 'textarea') as HTMLTextAreaElement,
    go: find(w.window, 'button', 'Send') as HTMLButtonElement,
  }
}
test('a report that is still being sent cannot be sent twice, and what is written meanwhile is kept', async () => {
  fresh()
  const { w, sent, words, go } = report()
  w.open('')
  type(words, 'It broke')
  click(go)
  w.window.close()
  w.open('')
  assert.ok(go.disabled)
  type(words, 'Something else')
  assert.ok(go.disabled)
  click(go)
  assert.equal(sent.length, 1)
  sent[0].done()
  await settle()
  assert.equal(words.value, 'Something else')
  assert.ok(w.window.open)
  assert.ok(!go.disabled)
  click(go)
  sent[1].done()
  await settle()
  assert.equal(words.value, '')
  assert.ok(!w.window.open)
  // One that fails can be tried again.
  w.open('')
  type(words, 'Third')
  click(go)
  sent[2].fail(new Error('No network'))
  await settle()
  assert.match(w.window.textContent, /No network/)
  assert.ok(!go.disabled)
  assert.equal(words.value, 'Third')
})

test('the window says everything that goes with a report before it is sent', () => {
  fresh()
  const { w } = report(),
    // Whatever is added to a report has to be named here, and so in the window.
    said: Record<keyof Report, RegExp> = {
      text: /What happened/,
      build: /build 1\b/,
      island: /the island/,
      at: /where you are/,
      doing: /what you are doing/,
      players: /how many are playing/,
      screen: /screen/,
      browser: /browser and system/,
      quality: /graphics setting/,
      fps: /speed/,
      errors: /up to five errors/,
      picture: /Send this picture/,
    }
  w.open('data:image/jpeg;base64,AA==')
  const text = `${(find(w.window, 'textarea') as HTMLTextAreaElement).ariaLabel} ${w.window.textContent}`
  for (const [what, how] of Object.entries(said)) assert.match(text, how, what)
})

test('a friend asked for while the username is still being taken is asked for after it', async () => {
  const done: string[] = []
  let taken = (_: string) => {}
  const page = new FriendsPage({
    claim: () => new Promise<string>(ok => (taken = ok)),
    ask: (who: string) => {
      done.push(who)
      return Promise.resolve('')
    },
  } as never)
  page.root.hidden = false
  fresh(page.root)
  const social = { name: '', connected: true, friends: [], requests: [], invites: [], sent: [], blocked: [] }
  page.show({ ...social, phase: 'naming' } as never)
  type(find(page.root, 'input'), 'ann')
  press('Enter')
  // The account says it has the name before the answer to taking it has come.
  page.show({ ...social, phase: 'in', name: 'ann' } as never)
  type(find(page.root, 'input'), 'bob')
  press('Enter')
  press('Enter')
  assert.deepEqual(done, [], 'one thing at a time')
  taken('')
  await settle()
  assert.deepEqual(done, ['bob'], 'not lost, and not twice')
})
test('pressing Enter twice asks for a friend once', async () => {
  const asked: string[] = []
  let answer = (_: string) => {}
  const page = new FriendsPage({
    ask: (who: string) => {
      asked.push(who)
      return new Promise<string>(done => (answer = done))
    },
  } as never)
  page.root.hidden = false
  fresh(page.root)
  page.show({
    phase: 'in',
    name: 'ann',
    connected: true,
    friends: [],
    requests: [],
    invites: [],
    sent: [],
    blocked: [],
  } as never)
  type(find(page.root, 'input'), 'bob')
  press('Enter')
  press('Enter')
  assert.deepEqual(asked, ['bob'])
  answer('')
  await settle()
  assert.match(page.root.textContent, /You asked bob/)
  type(find(page.root, 'input'), 'cat')
  press('Enter')
  assert.deepEqual(asked, ['bob', 'cat'])
  answer('')
  await settle()
})
test('the blocked are listed by name, or by the day when no name was kept', () => {
  const undone: string[] = [],
    page = new FriendsPage({ unblock: (uid: string) => Promise.resolve((undone.push(uid), '')) } as never)
  page.root.hidden = false
  fresh(page.root)
  page.show({
    phase: 'in',
    name: 'ann',
    connected: true,
    friends: [],
    requests: [],
    invites: [],
    sent: [],
    blocked: [
      { uid: 'u1', name: 'Pest', at: 1 },
      { uid: 'u2', name: '', at: Date.UTC(2026, 11, 24, 12) },
    ],
  } as never)
  click(find(page.root, 'button', 'Account'))
  assert.match(page.root.textContent, /Pest/)
  assert.match(page.root.textContent, /SomebodyBlocked on December 24, 2026/)
  assert.equal(page.root.textContent.match(/Blocked on/g)!.length, 1)
  click([...page.root.querySelectorAll('button')].filter(b => b.textContent === 'Unblock')[1])
  assert.deepEqual(undone, ['u2'])
})
test('somebody who signed in and chose no username can delete the sign-in, and is asked first', async () => {
  let erased = 0,
    out = 0,
    answer = 'Google has to confirm it is you first. Nothing was deleted'
  const page = new FriendsPage({
      erase: () => Promise.resolve((erased++, answer)),
      signOut: () => Promise.resolve(void out++),
    } as never),
    naming = {
      phase: 'naming',
      name: '',
      connected: true,
      friends: [],
      requests: [],
      invites: [],
      sent: [],
      blocked: [],
    } as never,
    push = (text: string) => click(find(page.root, 'button', text))
  page.root.hidden = false
  fresh(page.root)
  page.show(naming)
  push('Delete my sign-in')
  push('Keep it')
  push('Delete my sign-in')
  assert.equal(erased, 0)
  push('Yes, delete it')
  await settle()
  assert.equal(erased, 1)
  assert.match(page.root.textContent, /Nothing was deleted/, 'why it was not is said')
  answer = ''
  push('Delete my sign-in')
  push('Yes, delete it')
  await settle()
  assert.equal(erased, 2)
  assert.match(page.root.textContent, /Your sign-in is deleted/)
  push('Delete my sign-in')
  push('Sign out')
  assert.deepEqual([out, erased], [1, 2])
  page.show(naming)
  assert.ok(find(page.root, 'button', 'Delete my sign-in'), 'and it asks again the next time')
})
