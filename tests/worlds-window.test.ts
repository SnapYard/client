// The window with a player's worlds, and the question that a party's leader answers, on a page without pictures.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { find, focused, fresh, press, settle, type } from './page.ts'

registerHooks({
  resolve: (s, c, next) =>
    s === './islands.ts'
      ? { url: "data:text/javascript,export const picture = () => ''", shortCircuit: true, format: 'module' }
      : next(s, c),
})
const { WorldsWindow } = await import('../src/ui/worlds.ts'),
  { askWhere } = await import('../src/ui/worlds-ask.ts')
type Row = import('../src/ui/worlds.ts').WorldRow
const row = (id: string, name: string, pieces = 0): Row => ({
  id,
  name,
  at: 0,
  pieces: { island: pieces },
  jobs: 0,
  begun: 0,
  copies: 0,
  unread: false,
  bare: !pieces,
  before: null,
})
let rows: Row[], did: string[], full: string
const keeper = {
  list: () => rows,
  names: () => rows,
  here: () => 'a',
  full: () => full,
  unused: () => 'World 3',
  unanswered: () => 'Party, December 27',
  open: (id: string) => void did.push(`open ${id}`),
  make: (name: string) => void did.push(`make ${name}`),
  rename: (id: string, name: string) => void did.push(`rename ${id} ${name}`),
  remove(id: string) {
    rows = rows.filter(r => r.id !== id)
    full = ''
    did.push(`remove ${id}`)
  },
  changes: () => [
    { island: 'island', was: 1204, now: 12 },
    { island: 'rivet-works', was: 0, now: 0 },
  ],
  closes: (id: string) => id === 'a',
  restore: (id: string) => void did.push(`restore ${id}`),
  forget: (id: string) => void did.push(`forget ${id}`),
}
/** Longer than the moment in which a second click does nothing. */
const later = () => new Promise(done => setTimeout(done, 400))
beforeEach(() => {
  rows = [row('a', 'Mine', 1200), row('b', 'Ours', 3)]
  did = []
  full = ''
})
function opens() {
  const ui = fresh(),
    w = new WorldsWindow(
      ui,
      keeper,
      (name, go) => {
        did.push(`leaves for ${name}`)
        go()
      },
      () => did.push('closed'),
    )
  w.open()
  return ui
}

test('a world is picked, named, and made, and the open one only closes the window', async () => {
  let ui = opens()
  find(ui, '.pick', 'Ours').click()
  assert.deepEqual(did, ['leaves for Ours', 'open b'])
  find(ui, '.pick', 'Mine').click()
  await settle()
  assert.deepEqual([did.at(-1), ui.querySelector('dialog')], ['closed', null])
  ui = opens()
  find(ui, '.make').click()
  type(focused(), '  Rae’s  garage')
  press('Enter')
  assert.deepEqual(did.slice(-2), ['leaves for Rae’s garage', 'make Rae’s garage'])
  ui = opens()
  const tools = [...ui.querySelectorAll<HTMLElement>('.tool')]
  tools.find(t => t.ariaLabel === 'Rename Ours')!.click()
  type(focused(), 'Theirs')
  press('Enter')
  assert.equal(did.at(-1), 'rename b Theirs', 'and the same Enter does not open it')
})
test('deleting asks first, keeps by default, and is not there for the world that is open', async () => {
  const ui = opens(),
    tool = (name: string) => [...ui.querySelectorAll<HTMLElement>('button')].find(b => b.ariaLabel === name)
  assert.equal(tool('Delete Mine'), undefined)
  tool('Delete Ours')!.click()
  assert.match(ui.textContent, /Delete Ours\?3 pieces on 1 island, gone for good\./)
  assert.equal(focused().textContent, 'Keep it')
  find(ui, 'button', 'Delete it').click()
  assert.deepEqual(did, [], 'a second click where the first one was does nothing')
  await later()
  find(ui, 'button', 'Keep it').click()
  assert.deepEqual([did, rows.length], [[], 2])
  tool('Delete Ours')!.click()
  await later()
  find(ui, 'button', 'Delete it').click()
  assert.deepEqual(did, ['remove b'])
  assert.equal(tool('Delete Ours'), undefined)
})
test('the question before a world is deleted names all that goes, and says that nothing is there only of a new one', () => {
  const says = (more: Partial<Row>) => {
    rows = [row('a', 'Mine', 1), { ...row('b', 'Ours'), pieces: {}, bare: false, ...more }]
    const ui = opens(),
      card = find(ui, '.pick', 'Ours').textContent
    ;[...ui.querySelectorAll<HTMLElement>('button')].find(b => b.ariaLabel === 'Delete Ours')!.click()
    return [card, find(ui, '.sure-of').textContent.replace('Keep itDelete it', '')]
  }
  assert.deepEqual(says({ bare: true }), ['OursNew', 'Delete Ours?Nothing is built there yet.'])
  assert.deepEqual(says({}), ['OursEmpty', 'Delete Ours?Nothing stands there now.'])
  assert.deepEqual(says({ begun: 1 }), ['Ours1 job begun', 'Delete Ours?1 job begun, gone for good.'])
  assert.deepEqual(says({ copies: 2 }), ['Ours2 kept copies', 'Delete Ours?2 kept copies, gone for good.'])
  assert.deepEqual(says({ unread: true }), [
    'OursPart of it can’t be read',
    'Delete Ours?A part that can’t be read, gone for good.',
  ])
  assert.equal(
    says({ pieces: { island: 1200, desert: 4 }, jobs: 3, begun: 2, copies: 1, before: 1, unread: true })[1],
    'Delete Ours?1,204 pieces on 2 islands, 3 jobs done, 2 jobs begun, 1 kept copy, the copy from before a visit, and a part that can’t be read, gone for good.',
  )
})
test('a world goes back to before others came only after it is said what is lost, and that it ends a game', async () => {
  const at = new Date(2025, 11, 27, 15, 40).getTime()
  assert.equal(find(opens(), '.before'), undefined)
  rows[0].before = rows[1].before = at
  let ui = opens()
  const offer = 'Restore to before the visit that began December 27 at 3:40 PM'
  assert.equal(find(ui, '.before').textContent, offer)
  find(ui, '.before').click()
  assert.equal(focused().textContent, 'Cancel')
  assert.equal(
    find(ui, '.sure-of').textContent.replace('Delete the copyCancelRestore', ''),
    'Restore Mine?Green Isle (1,204 pieces, now 12) and Rivet Works go back to December 27 at 3:40 PM. Whatever anyone built, changed or solved there since then is gone for good. This closes your game, and everyone playing with you will be disconnected.',
  )
  find(ui, 'button', 'Restore').click()
  assert.deepEqual(did, [], 'a second click where the first one was does nothing')
  await later()
  find(ui, 'button', 'Cancel').click()
  assert.deepEqual(did, [])
  for (const [press, does] of [
    ['Restore', 'restore b'],
    ['Delete the copy', 'forget b'],
  ]) {
    ui = opens()
    ui.querySelectorAll<HTMLElement>('.before')[1].click()
    assert.doesNotMatch(ui.textContent, /disconnected/)
    await later()
    find(find(ui, '.sure-of'), 'button', press).click()
    assert.equal(did.at(-1), does)
  }
})
test('a copy that nobody knows the time of is offered without one', async () => {
  rows[0].before = rows[1].before = 0
  let ui = opens()
  assert.equal(find(ui, '.before').textContent, 'Restore to before a visit')
  find(ui, '.before').click()
  assert.match(
    find(ui, '.sure-of').textContent,
    /^Restore Mine\?Green Isle \(1,204 pieces, now 12\) and Rivet Works go back to how they were before a visit\. Whatever/,
  )
  await later()
  find(find(ui, '.sure-of'), 'button', 'Delete the copy').click()
  assert.equal(did.at(-1), 'forget a')
  rows = [{ ...row('a', 'Mine', 1) }, { ...row('b', 'Ours', 3), before: 0 }]
  ui = opens()
  ;[...ui.querySelectorAll<HTMLElement>('button')].find(b => b.ariaLabel === 'Delete Ours')!.click()
  assert.match(find(ui, '.sure-of').textContent, /3 pieces on 1 island and the copy from before a visit, gone for good/)
})
test('where there can be no other, it says why and how to free a place', async () => {
  full = '4 worlds is the most. Delete one to make another'
  const ui = opens()
  assert.ok((find(ui, '.make') as HTMLButtonElement).disabled)
  assert.equal(find(ui, '.no-more').textContent, full)
  find(ui, '.trash-word').click()
  await later()
  find(ui, 'button', 'Delete it').click()
  assert.ok(!(find(ui, '.make') as HTMLButtonElement).disabled)
  assert.equal(ui.querySelector('.no-more'), null)
})
test('the leader’s question: another world, a new one, or a place freed for it, and the name typed so far', async () => {
  let ui = fresh(),
    end = askWhere(keeper, 30)
  assert.match(ui.textContent, /Where will your party build\?.*Mine.*New world.*30 s.*Another world.*Ours/)
  assert.equal(find(ui, 'button', 'Delete'), undefined)
  find(ui, '.pick', 'Ours').click()
  assert.deepEqual(did, ['open b'])
  assert.equal(end(), '')
  assert.equal(ui.querySelector('dialog'), null)
  ui = fresh()
  end = askWhere(keeper, 30)
  find(ui, '.fresh').click()
  type(focused(), 'Bricks ')
  assert.equal(end(), 'Bricks')
  full = '4 worlds is the most. Delete one to make another'
  ui = fresh()
  end = askWhere(keeper, 30)
  assert.equal(find(ui, '.fresh').textContent, 'New world', 'what cannot be pressed does not say that it starts')
  assert.match(ui.textContent, /Starts by itself in 30 s, in “Party, December 27”/)
  assert.ok((find(ui, '.fresh') as HTMLButtonElement).disabled)
  find(ui, '.trash-word').click()
  await later()
  find(ui, 'button', 'Delete it').click()
  assert.equal(did.at(-1), 'remove b')
  assert.ok(!(find(ui, '.fresh') as HTMLButtonElement).disabled)
  end()
})
