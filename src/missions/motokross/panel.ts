import './motokross.css'

// The figures before the gate falls. The laps and the one key are the frame's own.

export class Panel {
  readonly root = document.createElement('div')
  private readonly count = document.createElement('div')

  constructor(hud: HTMLElement) {
    this.root.className = 'mx'
    this.root.setAttribute('aria-hidden', 'true')
    this.count.className = 'mx-count'
    this.root.append(this.count)
    hud.append(this.root)
  }
  beat(text: string) {
    this.count.textContent = text
    // It is white from the first moment to the last and then gone: half faded it is an empty outline on the bright clouds.
    const at = 'translate(-50%,-50%) scale('
    this.count.animate([{ transform: at + '1.6)', opacity: 1 }, { transform: at + '1)', opacity: 1, offset: .22 }, { transform: at + '1)', opacity: 1, offset: .92 }, { transform: at + '.55)', opacity: 1, offset: .999 }, { transform: at + '.55)', opacity: 0 }], { duration: 780, easing: 'cubic-bezier(.2,1,.3,1)', fill: 'forwards' })
  }
  dispose() { this.root.remove() }
}
