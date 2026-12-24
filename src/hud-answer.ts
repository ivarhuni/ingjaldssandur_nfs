// What to do about the thing that comes: one cyan sign beside the prize, an
// arrow to steer by or a shield with the button on it. It is the only thing on
// the glass that beats.
export type Answer = -1 | 0 | 1 | 'block'

const arrow = '<svg viewBox="0 0 100 100"><path d="M52 6 96 50 52 94V69H6V31H52Z" fill="#04101f" stroke="#04101f" stroke-width="10" stroke-linejoin="round"/><path d="M52 6 96 50 52 94V69H6V31H52Z" fill="#5de8ee"/><path d="M56 21 85 50H12V37H56Z" fill="#d9feff"/></svg>'
const shield = '<svg viewBox="0 0 100 100"><path d="M50 3 92 16V50C92 74 73 90 50 98 27 90 8 74 8 50V16Z" fill="#04101f" stroke="#04101f" stroke-width="6" stroke-linejoin="round"/><path d="M50 3 92 16V50C92 74 73 90 50 98 27 90 8 74 8 50V16Z" fill="#5de8ee"/><path d="M50 12 83 22V50C83 58 80 65 76 70L17 26V22Z" fill="#b6fafb"/></svg>'

export class AnswerSign {
  readonly root = document.createElement('div')
  private readonly key: HTMLElement
  private shown: Answer = 0
  private label = ''

  /** `put` writes a button as it is printed on the pad in hand. */
  constructor(motion: boolean, private readonly put: (key: HTMLElement, name: string) => void) {
    this.root.className = 'hud-answer' + (motion ? ' with-motion' : '')
    this.root.setAttribute('aria-hidden', 'true')
    this.root.hidden = true
    this.root.innerHTML = `<i>${arrow}</i><i>${shield}<kbd></kbd></i>`
    this.key = this.root.querySelector('kbd')!
  }

  /** Writes only when the answer changes. */
  show(answer: Answer, key = '') {
    if (answer !== this.shown) {
      this.shown = answer
      this.root.hidden = !answer
      this.root.dataset.way = answer === 'block' ? 'block' : answer < 0 ? 'left' : 'right'
    }
    if (answer === 'block' && key !== this.label) this.put(this.key, this.label = key)
  }
}
