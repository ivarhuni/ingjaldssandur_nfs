import { tr } from './i18n'
import type { CarriedPedal } from './story-controls'
import { farmGame } from './christmas-games-farm'
import { finaleGame } from './christmas-games-finale'

/** Rounds at every stop. Each round fills a run of the picture's eight slots. */
export const christmasRounds=3
export const christmasSlots=8
export const christmasRuns:readonly number[]=[3,3,2]
/**
 * The four jobs. press: every press adds one slot (a bulb up the eaves).
 * catch: one press on the swing drops a run of presents into the sleigh.
 * conduct: every press is a beat of the horn and adds one voice to the choir.
 * hold: holding fills the lantern; a full lantern sends a run of shapes up.
 */
export type ChristmasJob='press'|'catch'|'conduct'|'hold'
export const christmasJobs:readonly ChristmasJob[]=['press','catch','conduct','hold']

/** The button a job is played with: the horn conducts the choir, every other job takes the item key. */
export const christmasAction=(job:ChristmasJob):'reset'|'item'=>job==='conduct'?'reset':'item'
/**
 * A fresh press for the job this frame. item is the item key, horn is
 * Kvitta, which sounds the vehicle's horn. At the choir the honk the child
 * hears is the beat that brings the voice in; the item key still works
 * there. Elsewhere the horn only honks.
 */
export const christmasPress=(job:ChristmasJob,item:boolean,horn:boolean)=>item || job==='conduct' && horn
/**
 * Two seats play an open stop as a page: each seat's own fresh press, a
 * pedal press as a press, a pedal held after that press as held go. A pedal
 * carried in from the road plays nothing, so a parent still holding go
 * cannot play the child's job. Solo and LAN keep the road's input, where go
 * held from the road plays the stop.
 */
export const christmasPages=(open:boolean,seats:{coop:boolean}|undefined)=>open && !!seats?.coop
/**
 * One frame of input at an open stop. press is a fresh press for the job,
 * held is go held down (the floor), and release asks a seat to let go of a
 * pedal carried in from the road while nothing else holds go.
 */
export function christmasInput(job:ChristmasJob,input:{item?:boolean,kvitta?:boolean,throttle:number,carriedPedal?:readonly CarriedPedal[]}) {
  const held=input.throttle>.5
  return {press:christmasPress(job,!!input.item,!!input.kvitta),held,release:held?noPedals:input.carriedPedal??noPedals}
}
const noPedals:readonly CarriedPedal[]=[]

/** Seconds the job prompt holds after a press or held go before the release cue returns. */
export const christmasReleaseHold=1.5
/**
 * Whether the picture asks a carried pedal to be let go. Once a press or
 * held go has played, the job prompt holds for christmasReleaseHold, so the
 * cue does not flash with every press of the other seat.
 */
export class ChristmasReleaseCue {
  private since=Infinity
  update(dt:number,played:boolean,carried:boolean) {
    this.since=played?0:this.since+dt
    return carried && this.since>=christmasReleaseHold-1e-9
  }
}
/**
 * The keys the release cue shows and its words. Each carried seat's own go
 * key (pedal names it by seat). When both seats read the same key, as two
 * pads both reading R2, each key carries its seat's pips.
 */
export function christmasReleaseKeys(carried:readonly CarriedPedal[],pedal:(seat:'driver'|'helper')=>string) {
  const same=carried.length>0 && pedal('driver')===pedal('helper')
  const keys=carried.map(({seat,player}):{key:string,player?:'P1'|'P2'}=>same?{key:pedal(seat),player}:{key:pedal(seat)})
  const text=keys.length>1?tr('Release both and press again','Slepptu báðum og ýttu aftur'):
    tr('Release '+(keys[0]?.key??'')+' and press again','Slepptu '+(keys[0]?.key??'')+' og ýttu aftur')
  return {keys,text}
}

export interface ChristmasActivity {
  title:string
  helper:string
  job:ChristmasJob
  /** Rounds to finish the stop. */
  total:number
  // Full 1000 x 600 stage. Round is the slot being filled, 0 to 7. Phase
  // crosses the target at .5. Hit advances from zero to one as this slot's
  // prop settles into the finished scene.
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

const runEnd=(round:number)=>christmasRuns.slice(0,round+1).reduce((a,b)=>a+b,0)
/** Seconds of held go between two automatic beats. */
export const christmasHeldBeat=.6
/** Seconds of holding that fill the lantern; a press adds pressFill. */
export const christmasHoldFill=1.3
const pressFill=.34
/** Seconds the "aftur!" encore waits for a fresh press before the stop ends. */
export const christmasEncoreSeconds=4
/** Seconds the encore prompt shows before a press counts, so a masher sees it first. */
export const christmasEncoreDelay=.6
/** Encores a stop plays; after the last one the finished picture rests and the stop ends by itself. */
export const christmasEncores=2
/** Seconds the finished picture rests after the last encore. */
export const christmasEncoreRest=1.5
/** Seconds a light or a voice is celebrated before the next press can cut in; one press waits. */
export const christmasPressLockout=.25

/** No input is ever consumed for a second round. A child who presses early
 * arms the catch. After the target passes, the next swing brings it back.
 * Held go (held) plays every job by itself, so hold only finishes a stop;
 * the encore wants a fresh press, so holding never loops it. */
export class ChristmasRhythm {
  readonly total:number
  readonly job:ChristmasJob
  earned:number
  /** Slots started so far, 0 to 8. */
  sung:number
  time=0
  phase=0
  returning=false
  queued=false
  hit=0
  /** 0 to 1 of the lantern (hold job). */
  fill=0
  /** Seconds left of the wait after a finish (the "aftur!" prompt, or the rest after the last encore), or 0. */
  encore=0
  /** Slot of the encore replay, or -1. */
  replay=-1
  /** Encores started. */
  encores=0
  /** Seconds the current wait has shown. */
  private waited=0
  done=false
  private beat=0
  private finished=false
  constructor(readonly stop:number,readonly seed=0,restored=0) {
    const activity=christmasActivity(stop)
    this.total=activity.total
    this.job=activity.job
    this.earned=Number.isInteger(restored)?Math.max(0,Math.min(this.total,restored)):0
    this.sung=this.earned?runEnd(this.earned-1):0
    this.finished=this.earned===this.total
  }

  /** The picture's slot: the one celebrating, else the next to fill. */
  get round() {return this.replay>=0?this.replay:Math.min(christmasSlots-1,Math.max(0,this.sung-Number(this.hit>0)))}
  /** Every slot is filled and nothing is celebrating: the stop shows its finished picture. */
  get settled() {return this.replay<0 && this.hit===0 && this.sung>=christmasSlots}
  /** True while the encore prompt asks "aftur?". */
  get asking() {return this.encore>0 && this.encores<christmasEncores}
  /**
   * What the picture draws: the slot, the swing phase and the celebration.
   * A settled stop draws the last slot's celebration at its end, so the
   * finished picture holds through the prompt instead of losing its last light.
   */
  get scene() {
    if(this.settled)return {round:christmasSlots-1,phase:.5,hit:1}
    return {round:this.round,phase:this.returning?1-this.phase:this.phase,hit:this.hit}
  }
  get ready() {
    if(this.hit || this.encore>0 || this.finished)return false
    return this.job!=='catch' || this.phase>=.38 && this.phase<=.62
  }
  get period() {return 5.1+.32*Math.sin(this.seed+this.round*3.72+this.stop*1.7)}
  get progress() {return this.earned/this.total}

  private note(slot:number) {
    return 261.625565*2**(melodies[this.stop][slot%8]/12)
  }
  /** Seconds the celebration of a slot lasts. */
  private length(slot:number) {
    if(this.replay>=0)return slot===christmasSlots-1?1.4:.3
    const last=christmasRuns.some((_,r)=>runEnd(r)-1===slot)
    if(last)return slot===christmasSlots-1?2.6:1.8
    return this.job==='press' || this.job==='conduct'?.45:.32
  }
  private start(slot:number) {
    this.hit=.0001
    this.phase=.5
    return this.note(slot)
  }
  /** Press and conduct: the next light or voice. */
  private next() {
    this.queued=false
    const slot=this.sung++
    if(this.sung===runEnd(this.earned))this.earned++
    return this.start(slot)
  }
  private wait(seconds:number) {
    this.encore=seconds
    this.waited=0
  }

  /** Returns a single bell frequency, in Hz, on the frame a slot fills. */
  update(seconds:number,press:boolean,held=false):number|undefined {
    if(this.done)return
    const dt=Math.max(0,Math.min(seconds,.1))
    this.time+=dt
    const tapper=this.job==='press' || this.job==='conduct'
    if(this.hit>0) {
      const slot=this.round
      this.hit+=dt/this.length(slot)
      if(tapper && this.replay<0) {
        // A light or a voice keeps the pace of a fast presser: after a
        // short celebration the next press cuts in, and one press waits.
        if(press)this.queued=true
        const runEnds=this.sung===runEnd(this.earned-1)
        if(this.queued && !runEnds && this.hit*this.length(slot)>=christmasPressLockout)return this.next()
      }
      if(this.hit<1)return
      this.hit=0
      if(this.replay>=0) {
        if(this.replay<christmasSlots-1)return this.start(++this.replay)
        this.replay=-1
        this.wait(this.encores<christmasEncores?christmasEncoreSeconds:christmasEncoreRest)
        return
      }
      // A caught present or a full lantern runs on through its round.
      const auto=this.job==='catch' || this.job==='hold'
      if(auto && this.sung<runEnd(this.earned-1))return this.start(this.sung++)
      this.phase=0
      this.returning=false
      this.fill=0
      this.beat=0
      if(this.earned===this.total) {
        this.queued=false
        this.wait(christmasEncoreSeconds)
        return
      }
      if(tapper && this.queued)return this.next()
      return
    }
    if(this.encore>0 || this.finished) {
      this.waited+=dt
      if(press && this.asking && this.waited>=christmasEncoreDelay) {
        this.encore=0
        this.replay=0
        this.encores++
        return this.start(0)
      }
      this.encore-=dt
      if(this.encore<=0)this.done=true
      return
    }
    // Held go beats at a steady, unhurried pace.
    this.beat=held?this.beat+dt:christmasHeldBeat-.15
    const beat=held && this.beat>=christmasHeldBeat
    if(beat)this.beat=0
    if(tapper) {
      if(!press && !beat)return
      return this.next()
    }
    if(this.job==='hold') {
      this.fill=Math.min(1,this.fill+(held?dt/christmasHoldFill:0)+(press?pressFill:0))
      this.phase=.5*this.fill
      if(this.fill<1)return
      this.earned++
      return this.start(this.sung++)
    }
    if(press || held)this.queued=true
    const next=this.phase+dt/this.period
    if((press&&this.ready) || (this.queued && this.phase<=.62 && next>=.5)) {
      this.queued=false
      // The star, chime and resumable checkpoint all belong to this frame.
      // Keep drawing this run until its celebration ends.
      this.earned++
      return this.start(this.sung++)
    }
    if(next>=1)this.returning=!this.returning
    this.phase=next%1
  }
}

// An arrow over a key that pops up: let go.
const lift=`<svg class="christmas-lift" viewBox="0 0 26 30" aria-hidden="true">
  <path fill="#fffaf1" stroke="#091e37" stroke-width="3.5" stroke-linejoin="round" d="M13 2 2 14h7v14h8V14h7Z"/>
</svg>`
// The seat pips of story-seats.ts (styled by story-seats.css): one for P1, two for P2.
const pips=(player?:'P1'|'P2')=>player?'<span class="seat-pips" aria-hidden="true"><i></i>'+(player==='P2'?'<i></i>':'')+'</span>':''
// The two "let go" notes, rising, the second this many seconds after the first.
const letGoNotes=[392,587.33] as const
const letGoGap=.13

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
  private release:readonly CarriedPedal[]=[]
  private asking=false
  private readonly releaseCue=new ChristmasReleaseCue()
  private letGo=0
  private readonly otherPad:HTMLElement
  private readonly otherKey:HTMLElement
  private readonly seat:HTMLElement
  private readonly otherSeat:HTMLElement

  /** pedal names a seat's go pedal, for the cue that asks a seat to let a carried pedal go. */
  constructor(host:HTMLElement,stop:number,private readonly onWin:()=>void,private readonly hint:()=>string=()=>'',
    seed=0,restored=0,private readonly motion=true,private readonly chime?:(frequencyHz:number)=>void,
    private readonly pedal:(seat:'driver'|'helper')=>string=()=>'') {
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
        <span class="christmas-pad" data-other hidden><kbd></kbd><span class="christmas-seat"></span>${lift}</span>
        <span class="christmas-pad"><kbd></kbd><span class="christmas-seat"></span>${lift}${hand}</span>
        <span class="christmas-action"></span>
      </button>`
    const canvas=root.querySelector('canvas')!
    canvas.width=1500
    canvas.height=900
    this.ctx=canvas.getContext('2d',{alpha:false})!
    this.ctx.scale(1.5,1.5)
    this.button=root.querySelector('button')!
    const [other,pad]=root.querySelectorAll<HTMLElement>('.christmas-pad')
    this.otherPad=other
    this.otherKey=other.querySelector('kbd')!
    this.otherSeat=other.querySelector('.christmas-seat')!
    this.key=pad.querySelector('kbd')!
    this.seat=pad.querySelector('.christmas-seat')!
    root.toggleAttribute('data-motion',motion)
    this.helper=root.querySelector('.christmas-action')!
    this.stars=[...root.querySelectorAll<HTMLElement>('.christmas-count i')]
    this.count=root.querySelector('.christmas-count b')!
    host.appendChild(root)
    root.addEventListener('click',()=>{this.tapped=true})
    this.draw()
  }

  get earned() {return this.rhythm.earned}
  get job() {return this.rhythm.job}
  get progress() {return this.rhythm.progress}
  get done() {return this.rhythm.done}

  /**
   * press is a fresh press or tap; held is go held down, which plays the job
   * slowly by itself; release names the seats whose pedal, carried in, must
   * be let go first.
   */
  update(dt:number,press=false,held=false,release:readonly CarriedPedal[]=[]) {
    if(this.disposed || this.done)return
    this.release=release
    this.asking=this.releaseCue.update(dt,press||held||this.tapped,release.length>0)
    if(this.letGo>0 && (this.letGo-=dt)<=0)this.chime?.(letGoNotes[1])
    const note=this.rhythm.update(dt,press||this.tapped,held)
    this.tapped=false
    if(note!==undefined)this.chime?.(note)
    if(this.done) {this.onWin();return}
    // Leave the simulation at the native field rate even on high-refresh
    // monitors. The illustration needs at most sixty new pictures per second.
    if(note!==undefined || press || this.rhythm.time-this.lastDraw>=1/60-1e-6)this.draw()
  }

  private draw() {
    const {ctx,game,rhythm:r}=this
    const {time,phase,hit}=r
    this.lastDraw=time
    const scene=r.scene
    ctx.save()
    game.draw(ctx,this.motion?time:0,scene.round,scene.phase,scene.hit,r.seed)
    ctx.restore()
    const caught=hit>0
    const count=r.earned
    // Slots filled so far, for checks that cannot see a short celebration.
    const slot=r.sung+(r.job==='hold'?':'+r.fill.toFixed(2):'')
    if(this.root.dataset.slot!==slot)this.root.dataset.slot=slot
    if(this.shown!==count) {
      this.shown=count
      this.count.textContent=count+' / '+game.total
      this.stars.forEach((s,i)=>s.classList.toggle('lit',i<count))
    }
    const waiting=r.replay>=0?'again':r.encore>0?(r.asking?'encore':'win'):
      caught?(count===game.total?'win':'hit'):r.queued?'armed':r.ready?'ready':'wait'
    // Only a waiting picture asks for the release: a press or held go plays on.
    const state=this.asking && (waiting==='wait' || waiting==='ready')?'release':waiting
    const release=state==='release'?christmasReleaseKeys(this.release,this.pedal):undefined
    const text=release?release.text:state==='again'?tr('Again!','Aftur!'):
      state==='encore'?tr('Again? Press!','Aftur? Ýttu!'):
      state==='win'?finish(r.stop):
      state==='hit'?tr('Got it!', 'Komið!'):
      state==='armed'?tr('Ready!', 'Klárt!'):game.helper
    if(state!==this.state || this.helper.textContent!==text) {
      // One short rising "let go" each time the cue appears, never looping.
      if(state==='release' && this.state!=='release') {
        this.chime?.(letGoNotes[0])
        this.letGo=letGoGap
      }
      this.state=state
      this.root.dataset.cue=state
      this.helper.textContent=text
      this.button.setAttribute('aria-label',text)
    }
    const keys=release?.keys ?? [{key:this.hint()||tr('Tap','Ýttu')}]
    const binding=(release?'release:':'')+keys.map(k=>k.key+(k.player??'')).join(' ')
    if(binding!==this.binding) {
      this.binding=binding
      // The last key is the main pad, which carries the finger.
      const main=keys[keys.length-1],other=keys.length>1?keys[0]:undefined
      this.key.textContent=main.key
      this.seat.innerHTML=pips(main.player)
      this.otherPad.hidden=!other
      this.otherKey.textContent=other?.key ?? ''
      this.otherSeat.innerHTML=pips(other?.player)
    }
    // The fingertip repeats the gesture each pass, without making the move
    // on the child's behalf. Keep it visible even before the first press.
    // A press job has no swing: the fingertip taps on its own slow beat.
    // Asking for a release, the finger rests lifted off the key.
    const travel=state==='release'?0:r.job==='catch'?Math.max(0,1-Math.abs(phase-.5)*6):this.motion?.5-.5*Math.cos(time*4):1
    this.root.style.setProperty('--press',String(caught||r.queued?1:travel))
  }

  dispose() {
    this.disposed=true
    this.root.remove()
  }
}
