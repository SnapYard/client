import { el } from './dom.ts'

/** Asks whoever has others in their game before the page leaves it. `together` when they all come along. */
export function askSwitch(
  sheet: HTMLElement,
  title: string,
  text: string,
  together: boolean,
  done: (on: boolean) => void,
) {
  const ask = el('dialog', { className: 'switch-island', ariaLabel: title })
  ask.append(
    el('h2', { textContent: title }),
    el('p', { textContent: text }),
    el(
      'div',
      {},
      el('button', {
        className: together ? 'stay' : 'quiet',
        textContent: 'Stay here',
        onclick: () => ask.close(),
      }),
      el('button', {
        className: together ? 'quiet' : 'danger',
        textContent: together ? 'Go together' : 'Close and switch',
        onclick: () => ask.close('switch'),
      }),
    ),
  )
  ask.onclose = () => {
    ask.remove()
    done(ask.returnValue === 'switch')
  }
  sheet.append(ask)
  ask.showModal()
}
