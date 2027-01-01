import { el } from '../../ui/dom.ts'
import { type BodyPlan, type Passport, sketch, bodyLabel } from '../../../heart/facade.mjs'
import { alertLine, button, small, header, sheetPage, sign } from './tools.ts'
import type { Panel } from './station.ts'

const rowTitle = (b: BodyPlan) =>
  el('div', { className: 'pip-title' }, el('b', {}, b.name), el('span', {}, bodyLabel(b.design)))
const isWorn = (book: Passport, row: BodyPlan) => book.forms[book.pick].id === row.id
export function shelf(panel: Panel) {
  const { book } = panel
  const present = book.forms[book.pick]
  const list = el('div', { className: 'pip-library' })
  const back = () => shelf(panel)
  const why = alertLine()
  const refresh = (error: string) => {
    if (error) why.textContent = error
    else back()
  }
  function edit(row: BodyPlan, remove: boolean) {
    const prompt = el('div', { className: 'pip-change' }, sketch(row.design, panel.g.stage, book.who), rowTitle(row))
    const name = el('input', { value: row.name, maxLength: 24, ariaLabel: 'Body name', autocomplete: 'off' })
    const apply = button(
      remove ? 'Delete body' : 'Save name',
      () => {
        refresh(remove ? book.remove(row.id) : book.rename(row.id, name.value))
      },
      remove ? 'trash' : 'done',
      remove ? 'pip-danger' : 'pip-call',
    )
    name.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        apply.click()
      }
    }
    const promptText = remove
      ? 'Only this body will leave My creatures. ' + book.who.name + ' keeps every lesson.'
      : 'This changes the body name. Your companion is still ' + book.who.name + '.'
    const content = sheetPage(
      header(remove ? 'Delete body?' : 'Rename body', back, panel.close),
      [prompt, ...(remove ? [] : [name]), el('p', {}, promptText)],
      [why, el('div', { className: 'pip-actions' }, button('Cancel', back), apply)],
    )
    panel.show('form', content, back)
    if (!remove) {
      name.focus({ preventScroll: true })
      name.select()
    }
  }
  for (const b of [present, ...book.shelf.filter(o => o.id !== present.id)]) {
    const worn = isWorn(book, b)
    const title = rowTitle(b)
    if (worn) title.append(el('em', {}, book.log.away ? 'Selected' : 'Wearing'))
    else if (b.issue) title.append(el('em', { className: 'pip-pending' }, 'Needs work'))
    const tools = el(
      'div',
      { className: 'pip-row-tools' },
      button('Rebuild', () => panel.rebuild(b, back), 'build'),
      small('Rename ' + b.name, () => edit(b, false), 'rename'),
    )
    if (!worn) {
      const del = small('Delete ' + b.name, () => edit(b, true), 'trash')
      tools.append(del)
      if (!b.issue)
        tools.prepend(button(book.log.away ? 'Select' : 'Switch', () => panel.wear(b.id, why), 'done', 'pip-call'))
    }
    const item = el('section', { className: 'pip-entry' }, sketch(b.design, panel.g.stage, book.who), title, tools)
    if (b.issue) item.title = b.issue
    list.append(item)
  }
  const top = el(
    'div',
    { className: 'pip-shelf-note' },
    sign('heart'),
    el('span', {}, 'One Heart. ' + book.who.name + ' remembers every lesson in every body.'),
  )
  panel.show(
    'library',
    sheetPage(
      header('My creatures', panel.home, panel.close),
      [top, list],
      [why, button('New body', () => panel.rebuild(undefined, back), 'add', 'pip-new pip-ride')],
    ),
    panel.home,
  )
}
