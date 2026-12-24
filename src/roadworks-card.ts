import type { FieldContext } from './field'
import { assistive } from './hud-things'
import { tr } from './i18n'
import { roadMachines, roadSteps, type MachineKind } from './roadworks-play'

// The machines as pictures: the one at work in the corner, and those that did
// the work on the card when the road is open.

export function roadMachineIcon(kind:MachineKind) {
  const wheel=(x:number,r=6)=>'<circle cx="'+x+'" cy="35" r="'+r+'" fill="#12263b"/><circle cx="'+x+'" cy="35" r="'+(r*.45)+'" fill="#bdebf1"/>'
  const track='<rect x="5" y="30" width="36" height="11" rx="5" fill="#14283e"/><path d="M11 35.5h24" stroke="#c0dee6" stroke-dasharray="3 2" stroke-width="4"/>'
  const cab='<path fill="#14314b" d="M18 29V12h14l6 17Z"/><path fill="#bdebf1" d="M22 23v-8h8l3 8Z"/>'
  let body:string
  if(kind==='tracked'||kind==='wheeled')body=(kind==='tracked'?track:wheel(12)+wheel(32))+cab+
    '<g class="rw-arm"><path d="M4 29v-9h14v6h16L47 4l12 22-3 2-10-15-8 17Z"/><path d="m59 23 5 13-16 3 7-12Z"/></g>'
  else if(kind==='truck'||kind==='hauler')body=
    '<g class="rw-bed"><path d="M7 14h29l3-4h4l-5 17H11Z" transform="rotate('+(kind==='hauler'?-13:0)+' 11 27)"/></g>'+
    '<path d="M8 27h33V13h12l8 11v9H8Z"/><path fill="#a9e3ef" d="M45 22v-6h6l5 6Z"/>'+
    wheel(15)+wheel(28)+wheel(51,kind==='hauler'?8:6)
  else body=cab+(kind==='roller'?wheel(15,8)+'<g class="rw-drum"><path d="M5 18h16v8h25l4 7H6Z"/><circle cx="48" cy="31" r="11" fill="#688299"/><circle cx="48" cy="31" r="6"/></g>':
    track+'<g class="rw-blade"><path d="M4 29V18h15v6h23v6Zm34 1 17 4V20h6l-1 13 5 7H51v-4l-13-2Z"/></g>')
  return '<svg aria-hidden="true" viewBox="0 0 68 46" fill="#ffba35" stroke="#08192d" stroke-width="2" stroke-linejoin="round">'+body+'</svg>'
}

/** The machine at work, and one pip for every step. No words, no numbers. */
export class StepStrip {
  private readonly root?: HTMLElement
  private readonly pictures: HTMLElement[] = []
  private readonly pips: HTMLElement[] = []
  private shown = -1; private on = false
  constructor(ctx: Pick<FieldContext, 'hud'>) {
    if (typeof document === 'undefined' || !ctx.hud?.append) return
    const root = this.root = document.createElement('div')
    root.className = 'roadworks'
    root.setAttribute('aria-hidden', 'true')
    root.hidden = true
    root.innerHTML = '<div class="rw-board"><div>' + roadSteps.map(kind => '<i hidden>' + roadMachineIcon(kind) + '</i>').join('') + '</div><p>' + roadSteps.map(() => '<b></b>').join('') + '</p></div>'
    this.pictures = [...root.querySelectorAll<HTMLElement>('i')]
    this.pips = [...root.querySelectorAll<HTMLElement>('b')]
    ctx.hud.append(root)
  }
  update(step: number, on: boolean) {
    const { root } = this
    if (!root) return
    if (this.on !== on) { this.on = on; root.hidden = !on }
    if (step === this.shown) return
    this.shown = step
    this.pictures.forEach((picture, i) => { picture.hidden = i !== step })
    this.pips.forEach((pip, i) => { pip.className = i < step ? 'done' : i === step ? 'now' : '' })
  }
  dispose() { this.root?.remove() }
}

// The finish card: bright, the machines that did it, the heading and the three buttons.
export function roadworksResult() {
  const picture=(m:typeof roadMachines[number])=>'<li>'+roadMachineIcon(m.kind)+'<span class="'+assistive+'">'+m.name+'</span></li>'
  const go=(id:string,label:string,outline:string)=>'<button class="action" data-act="'+id+'"><svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+outline+
    '" fill="none" stroke="currentColor" stroke-width="2.5"/></svg><span>'+label+'</span></button>'
  return `<section class="overlay story-result roadworks-result">
    <p>${tr('Road crew','Vegavinna')}</p>
    <h2>${tr('Road 624 is open again!','Vegur 624 er opinn á ný!')}</h2>
    <ol class="rw-card-stickers">${roadMachines.filter(m=>roadSteps.includes(m.kind)).map(picture).join('')}</ol>
    <nav class="menu">
      ${go('story-menu',tr('Valley map','Kort af Sandinum'),'M4 7l8-3 8 3 8-3v21l-8 3-8-3-8 3ZM12 4v21M20 7v21')}
      ${go('story-retry',tr('Play again','Spila aftur'),'M5 6v8h8M5 14a11 11 0 1 1 2 9')}
      ${go('home',tr('Main menu','Aðalvalmynd'),'M3 15 16 4l13 11M6 13v15h7v-9h6v9h7V13')}
    </nav>
  </section>`
}
