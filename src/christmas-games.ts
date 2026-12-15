import { tr } from './i18n'
import { farmGame } from './christmas-games-farm'
import { finaleGame } from './christmas-games-finale'

export interface ChristmasActivity {
  title:string
  helper:string
  total:number
  // Full 1000 x 600 stage. Phase crosses the target at .5. Hit advances
  // from zero to one as this round's prop settles into the finished scene.
  draw(ctx:CanvasRenderingContext2D,time:number,round:number,phase:number,hit:number,seed:number):void
}

export function christmasActivity(stop:number):ChristmasActivity {
  switch(stop) {
    case 0:case 1:return farmGame(stop)
    case 2:case 3:return finaleGame(stop)
    default:throw new RangeError('Unknown Christmas stop')
  }
}

const places=['Hraun','Samkomuhúsið','Ástún','Sæból']
const finish=(stop:number)=>[
  tr('Every light is glowing!', 'Öll ljósin loga!'),
  tr('The sleigh is full!', 'Sleðinn er fullur!'),
  tr('The whole choir is singing!', 'Allur kórinn syngur!'),
  tr('The valley is glowing!', 'Dalurinn ljómar!'),
][stop]
const melodies=[
  [0,2,4,7,4,7,9,12],
  [7,4,7,9,7,4,2,0],
  [0,4,7,12,11,9,7,12],
  [0,2,4,5,7,9,11,12],
]

/** No input is ever consumed for a second round. A child who presses early
 * arms the catch. After the target passes, the next swing brings it back. */
export class ChristmasRhythm {
  readonly total:number
  earned:number
  time=0
  phase=0
  returning=false
  queued=false
  hit=0
  done=false
  constructor(readonly stop:number,readonly seed=0,restored=0) {
    this.total=christmasActivity(stop).total
    this.earned=Number.isInteger(restored)?Math.max(0,Math.min(this.total,restored)):0
  }

  get round() {return Math.min(this.total-1,this.earned-Number(this.hit>0))}
  get ready() {return !this.hit && this.phase>=.38 && this.phase<=.62}
  get period() {return 5.1+.32*Math.sin(this.seed+this.round*3.72+this.stop*1.7)}
  get progress() {return this.earned/this.total}

  /** Returns a single bell frequency, in Hz, on the frame of the catch. */
  update(seconds:number,press:boolean):number|undefined {
    if(this.done)return
    if(this.earned===this.total && !this.hit) {this.done=true;return}
    const dt=Math.max(0,Math.min(seconds,.1))
    this.time+=dt
    if(this.hit>0) {
      this.hit+=dt/(this.round===this.total-1?2.6:1.8)
      if(this.hit>=1) {
        this.hit=0
        this.phase=0
        this.returning=false
        this.done=this.earned===this.total
      }
      return
    }

    if(press)this.queued=true
    const next=this.phase+dt/this.period
    if((press&&this.ready) || (this.queued && this.phase<=.62 && next>=.5)) {
      this.queued=false
      this.phase=.5
      // The star, chime and resumable checkpoint all belong to this frame.
      // Keep drawing this round until its celebration ends.
      this.earned++
      this.hit=.0001
      const note=melodies[this.stop][this.round%8]
      return 261.625565*2**(note/12)
    }
    if(next>=1)this.returning=!this.returning
    this.phase=next%1
  }
}

const hand=`<svg class="christmas-finger" viewBox="0 0 62 66" aria-hidden="true">
  <path fill="#fffaf1" stroke="#091e37" stroke-width="4" stroke-linejoin="round"
    d="M28 61 6 39C1 33 8 27 13 31l9 6V10c0-10 12-10 12 0v16c1-7 10-7 11 0 2-4 9-2 9 3 6 0 7 7 5 15l-6 17Z"/>
  <path fill="#f44625" stroke="#091e37" stroke-width="3" d="M25 54h31v10H25Z"/>
</svg>`

/** One overlay per stop. The field session owns timing, sound and storage.
 * The only pointer action it needs is a tap anywhere on the picture. */
export class ChristmasGame {
  private readonly root=document.createElement('section')
  private readonly game:ChristmasActivity
  private readonly rhythm:ChristmasRhythm
  private readonly ctx:CanvasRenderingContext2D
  private readonly button:HTMLButtonElement
  private readonly key:HTMLElement
  private readonly helper:HTMLElement
  private readonly stars:HTMLElement[]
  private readonly count:HTMLElement
  private tapped=false
  private disposed=false
  private lastDraw=-1
  private shown=-1
  private state=''
  private binding=''

  constructor(host:HTMLElement,stop:number,private readonly onWin:()=>void,private readonly hint:()=>string=()=>'',
    seed=0,restored=0,private readonly motion=true,private readonly chime?:(frequencyHz:number)=>void) {
    this.game=christmasActivity(stop)
    this.rhythm=new ChristmasRhythm(stop,seed,restored)
    const root=this.root
    root.className='christmas-game'
    root.dataset.stop=String(stop)
    root.innerHTML=`<canvas aria-hidden="true"></canvas>
      <div class="christmas-caption"><small>${places[stop]}</small><h2>${this.game.title}</h2></div>
      <div class="christmas-count" role="status" aria-live="polite">
        <div aria-hidden="true">${'<i></i>'.repeat(this.game.total)}</div><b></b>
      </div>
      <button type="button" class="christmas-tap">
        <span class="christmas-pad"><kbd></kbd>${hand}</span>
        <span class="christmas-action"></span>
      </button>`
    const canvas=root.querySelector('canvas')!
    canvas.width=1500
    canvas.height=900
    this.ctx=canvas.getContext('2d',{alpha:false})!
    this.ctx.scale(1.5,1.5)
    this.button=root.querySelector('button')!
    this.key=root.querySelector('kbd')!
    this.helper=root.querySelector('.christmas-action')!
    this.stars=[...root.querySelectorAll<HTMLElement>('.christmas-count i')]
    this.count=root.querySelector('.christmas-count b')!
    host.appendChild(root)
    root.addEventListener('click',()=>{this.tapped=true})
    this.draw()
  }

  get earned() {return this.rhythm.earned}
  get progress() {return this.rhythm.progress}
  get done() {return this.rhythm.done}

  update(dt:number,press=false) {
    if(this.disposed || this.done)return
    const note=this.rhythm.update(dt,press||this.tapped)
    this.tapped=false
    if(note!==undefined)this.chime?.(note)
    if(this.done) {this.onWin();return}
    // Leave the simulation at the native field rate even on high-refresh
    // monitors. The illustration needs at most sixty new pictures per second.
    if(note!==undefined || press || this.rhythm.time-this.lastDraw>=1/60-1e-6)this.draw()
  }

  private draw() {
    const {ctx,game,rhythm:r}=this
    const {time,phase,round,hit}=r
    this.lastDraw=time
    ctx.save()
    game.draw(ctx,this.motion?time:0,round,r.returning?1-phase:phase,hit,r.seed)
    ctx.restore()
    const caught=hit>0
    const count=r.earned
    if(this.shown!==count) {
      this.shown=count
      this.count.textContent=count+' / '+game.total
      this.stars.forEach((s,i)=>s.classList.toggle('lit',i<count))
    }
    const state=caught?(count===game.total?'win':'hit'):r.queued?'armed':r.ready?'ready':'wait'
    if(state!==this.state) {
      this.state=state
      this.root.dataset.cue=state
      this.helper.textContent=state==='win'?finish(r.stop):
        state==='hit'?tr('Got it!', 'Komið!'):
        state==='armed'?tr('Ready!', 'Klárt!'):game.helper
      this.button.setAttribute('aria-label',this.helper.textContent)
    }
    const binding=this.hint()||tr('Tap','Ýttu')
    if(binding!==this.binding) {
      this.binding=binding
      this.key.textContent=binding
    }
    // The fingertip repeats the gesture each pass, without making the move
    // on the child's behalf. Keep it visible even before the first press.
    const travel=Math.max(0,1-Math.abs(phase-.5)*6)
    this.root.style.setProperty('--press',String(caught||r.queued?1:travel))
  }

  dispose() {
    this.disposed=true
    this.root.remove()
  }
}
