import './trick-hud.css'
import type { TrickRun } from './race-tricks'
import { tr } from './i18n'

// The move on the glass: the button this seat has under its thumb, three dots
// that fill as the bars go by, an arrow for whoever has to steer, and a stamp
// for how it went. Everything else about it stands on the road.

const stamps = () => ['',tr('Nice!','Flott!'),tr('Great!','Frábært!'),tr('Perfect!','Fullkomið!')]

export class TrickHud {
  readonly root = document.createElement('div')
  private readonly key:HTMLElement
  private readonly dots:HTMLElement[]
  private readonly stamp:HTMLElement
  private readonly again:HTMLElement
  private readonly times:HTMLElement
  private more = false
  private extra = 0
  private phase = ''
  private bars = -1
  private count = 0

  constructor(parent:HTMLElement, private readonly label:()=>string, private readonly setKey:(node:HTMLElement,key:string)=>void) {
    this.root.className = 'trick-hud'
    this.root.innerHTML = `<div class="trick-call"><i></i><i></i><i></i><kbd></kbd>
      <svg viewBox="0 0 40 32" aria-hidden="true"><path d="M3 11H20V3L37 16L20 29V21H3Z" fill="#ffc61a" stroke="#14233b" stroke-width="3" stroke-linejoin="round"/></svg></div>
      <div class="trick-stamp" role="status"></div><div class="trick-more"><kbd></kbd><b></b></div>`
    this.key = this.root.querySelector('kbd')!
    this.dots = Array.from(this.root.querySelectorAll('i'))
    this.stamp = this.root.querySelector('.trick-stamp')!
    this.again = this.root.querySelector('.trick-more kbd')!
    this.times = this.root.querySelector('.trick-more b')!
    this.root.dataset.phase = 'away'
    parent.append(this.root)
  }

  update(run:TrickRun, steer:boolean) {
    const phase = run.phase
    if(phase!==this.phase) {
      this.phase = this.root.dataset.phase = phase
      if(phase!=='away' && phase!=='done') this.setKey(this.key,this.label())
      this.root.classList.toggle('steers',steer)
      this.root.classList.toggle('to-left',run.side<0)
    }
    if(run.bars!==this.bars) {
      this.bars = run.bars
      this.dots.forEach((dot,i)=>dot.classList.toggle('lit',i<run.bars))
    }
    // In the air every further press is a further turn: the button hops as fast as a thumb can.
    if(run.more!==this.more) {
      this.more = run.more
      if(this.more) this.setKey(this.again,this.label())
      this.root.classList.toggle('more',this.more)
    }
    if(run.extra!==this.extra) {
      this.extra = run.extra
      if(this.extra) {
        this.times.textContent = '×'+(this.extra+1)
        this.times.classList.remove('pop')
        void this.times.offsetWidth
        this.times.classList.add('pop')
      }
    }
    if(run.count!==this.count) {
      this.count = run.count
      const grade = run.grade ?? 0
      if(grade) {
        this.stamp.textContent = stamps()[grade]
        this.root.dataset.grade = String(grade)
        this.stamp.classList.remove('pop')
        void this.stamp.offsetWidth
        this.stamp.classList.add('pop')
      }
    }
  }
}
