import { device } from './device.ts'
import { el } from './dom.ts'

/** Says what is wrong with the game, and shows what goes with it. */
export class ReportWindow {
  readonly window = el('dialog', { className: 'report tray', ariaLabel: 'Report a bug' })
  private readonly words = el('textarea', {
    rows: 4,
    maxLength: 2000,
    placeholder: 'What happened, and what did you expect?',
    ariaLabel: 'What happened',
  })
  private readonly picture = el('img', { alt: 'The game as it was' })
  private readonly with_ = el('input', { type: 'checkbox', className: 'switch', checked: true })
  private readonly shot = el('label', { className: 'setting' }, 'Send this picture', this.picture, this.with_)
  private readonly hint = el('p', { role: 'status' })
  private sending = false
  private readonly go = el('button', { className: 'take brick red', textContent: 'Send' })
  constructor(build: string, send: (text: string, picture: string) => Promise<void>) {
    const no = el('button', { className: 'quiet', textContent: 'Cancel' }),
      usual = `Goes with it: build ${build}, the island, where you are, what you are doing and how many are playing, your browser and system, screen, graphics setting and speed, and up to five errors. Not your name.`
    this.with_.setAttribute('role', 'switch')
    no.onclick = () => this.window.close()
    this.words.oninput = () => this.ready()
    this.go.onclick = async () => {
      const text = this.words.value.trim()
      this.sending = true
      this.ready()
      this.hint.textContent = 'Sending'
      try {
        await send(text, this.with_.checked && !this.shot.hidden ? this.picture.src : '')
        this.hint.textContent = this.usual
        // Whatever has been written since is another report.
        if (this.words.value.trim() === text) {
          this.words.value = ''
          this.window.close()
        }
      } catch (e) {
        this.hint.textContent = e instanceof Error ? e.message : 'It could not be sent'
      }
      this.sending = false
      this.ready()
    }
    // Typing must not move anybody, and Esc only closes the window.
    this.window.onkeydown = e => e.stopPropagation()
    this.window.append(
      el('h2', { textContent: 'Report a bug' }),
      this.words,
      this.shot,
      this.hint,
      el('div', { className: 'ends' }, no, this.go),
    )
    this.usual = usual
  }
  private readonly usual: string
  private ready() {
    this.go.disabled = this.sending || !this.words.value.trim()
  }
  /** With a picture of the game, if there is one. */
  open(picture: string) {
    this.shot.hidden = !picture
    if (picture) this.picture.src = picture
    if (!this.sending) this.hint.textContent = this.usual
    this.ready()
    this.window.showModal()
    // A phone's keyboard would hide what goes with it before anybody has read that.
    if (device.touch) this.words.blur()
    else this.words.focus()
  }
}
