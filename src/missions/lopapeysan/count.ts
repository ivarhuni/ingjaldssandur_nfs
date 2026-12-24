// Two ewes in the corner of the glass, a white one and a brown one: round in their
// wool until the clipper has been all the way round, and slim after it.

const ewe = (wool: string, face: string) => `<svg viewBox="0 0 72 60"><g stroke="#0a1a2c" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path fill="${face}" d="M22 40v15h5V40M44 40v15h5V40"/><path data-wool="on" fill="${wool}" d="M14 38q-9-3-7-11q-3-8 6-11q3-8 12-6q6-7 14-2q9-3 13 5q8 3 6 11q3 8-5 12q-3 7-11 5q-7 6-14 1q-9 4-14-4Z"/><path data-wool="off" fill="${wool}" d="M13 40q-4-12 4-15q16-4 31-2l6-5l4 9l-3 4q1 5-1 8q-20 6-41 1Z"/><path fill="${face}" d="M53 25q-1-9 6-10q8 1 9 8q0 5-5 6l-6 1Z"/><path fill="${face}" d="M56 19q-7-5-11-1q4 6 10 4Z"/><circle cx="60" cy="21" r="1.2" fill="#0a1a2c"/></g></svg>`

export class Count {
  private readonly root?: HTMLElement
  constructor(hud: HTMLElement | undefined) {
    if (!hud || typeof document === 'undefined') return
    const root = this.root = document.createElement('div')
    root.className = 'wool-count'
    root.hidden = true
    root.setAttribute('aria-hidden', 'true')
    root.innerHTML = `<style>.wool-count{position:absolute;left:2.6vh;top:2.6vh;display:flex;gap:1.4vh;padding:.8vh 1.4vh;background:#07182ad9;border-radius:1.1vh}.wool-count[hidden]{display:none}.wool-count svg{display:block;height:6vh;width:7.2vh;opacity:.5}.wool-count i[data-now] svg,.wool-count i[data-done] svg{opacity:1}.wool-count [data-wool=off],.wool-count i[data-done] [data-wool=on]{display:none}.wool-count i[data-done] [data-wool=off]{display:inline}</style><i>${ewe('#f6efdf', '#e6d3b3')}</i><i>${ewe('#b27a4c', '#8a5a38')}</i>`
    hud.append(root)
  }
  /** Which one is at hand, and how many are shorn. Nobody sees it when there is nothing to count. */
  show(on: boolean, now: number, done: number) {
    const { root } = this
    if (!root) return
    root.hidden = !on
    root.querySelectorAll('i').forEach((i, n) => { i.toggleAttribute('data-now', n === now); i.toggleAttribute('data-done', n < done) })
  }
  dispose() { this.root?.remove() }
}
