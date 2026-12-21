import type { Drive } from './types'
import { BakeVoice, cueIndex, lineSeconds, type BakeCue } from './bakery-voice'

// Seven stations, one hero verb each (spec section 4). Progress is counted
// in half beats so it stays an integer in the save. The hero verb is worth
// two, any other fresh press one. Nothing is graded, wrong or timed out.
export const recipe = ['pour','mix','knead','shape','rise','bake','share'] as const
export type BakeStep = typeof recipe[number]
export const fills:Record<BakeStep,number> = {pour:6,mix:16,knead:16,shape:12,rise:16,bake:10,share:6}
export const stampIds = ['car','tractor','sheep','star','heart'] as const
export type StampId = typeof stampIds[number]
export type BakeryPhase = 'intro' | 'drive' | 'outro' | 'done'
export type BakeMode = 'arrive' | 'indoors' | 'slide' | 'lead' | 'live' | 'show' | 'bell' | 'burst' | 'feast' | 'out' | 'done'
type Page = {step:BakeStep, beats:number, stamps:StampId[]}
export type BakeInput = Pick<Drive,'steer'|'throttle'> & Partial<Pick<Drive,'brake'|'boost'|'handbrake'|'item'|'shiftUp'|'shiftDown'>>
export type BakeEvent =
  | {kind:'beat', step:BakeStep, size:number, hero:boolean, assist?:boolean}
  | {kind:'tap'} | {kind:'flip'} | {kind:'notch', notch:number}
  | {kind:'stamp', stamp:StampId, index:number} | {kind:'choose', stamp:StampId, dir:number}
  | {kind:'hand', index:number} | {kind:'station', step:BakeStep} | {kind:'live', step:BakeStep}
  | {kind:'show', step:BakeStep} | {kind:'bell'} | {kind:'ring'} | {kind:'skip'} | {kind:'indoors'}
  | {kind:'feast'} | {kind:'kolla'} | {kind:'firework'} | {kind:'out'} | {kind:'done'} | {kind:'hint'} | {kind:'assist'}

const key='sandur.bakery.v2', oldKey='sandur.bakery.v1', keepsakeKey='sandur.bakery.keepsake.v1'
let unsaved:string|null|undefined

function storage() {
  try {return window.localStorage} catch {return undefined}
}
export function readBake():Page|undefined {
  let raw=unsaved
  if(raw===undefined) {
    try {raw=storage()?.getItem(key)} catch { /* Session-only save. */ }
  }
  if(!raw)return
  try {
    const {v,step,beats,stamps}=JSON.parse(raw) as Page & {v:number}
    if(v!==2||!recipe.includes(step)||!Number.isInteger(beats)||beats<0)return
    const index=recipe.indexOf(step), shape=recipe.indexOf('shape')
    // Bake may wait at a full timer for its bell; share keeps the last
    // hand-over replayable, so it never saves a finished table.
    if(beats>fills[step]||(step==='share'&&beats>=fills.share)||((step==='shape'||step==='share')&&beats%2))return
    const count=step==='shape'?beats/2:index>shape?6:0
    if(!Array.isArray(stamps)||stamps.length!==count||!stamps.every(s=>stampIds.includes(s)))return
    return {step,beats,stamps}
  } catch { return }
}
function save(page?:Page) {
  const raw=page?JSON.stringify({v:2,...page}):null
  try {
    const store=storage()
    if(!store)throw Error('No storage')
    if(raw)store.setItem(key,raw)
    else store.removeItem(key)
    unsaved=undefined
  } catch { unsaved=raw }
}
function forget(id:string) {
  try {storage()?.removeItem(id)} catch { /* Nothing to remove. */ }
}
/** The six stamps of the last finished bake, for the map and finish card. */
export function readKeepsake():StampId[]|undefined {
  try {
    const stamps=JSON.parse(storage()?.getItem(keepsakeKey)??'null') as unknown
    if(Array.isArray(stamps)&&stamps.length===6&&stamps.every(s=>stampIds.includes(s)))return stamps as StampId[]
  } catch { /* No keepsake. */ }
}

const hero:Record<BakeStep,BakeCue> = {pour:'hint-hold',mix:'hint-steer',knead:'hint-press',shape:'hint-press',rise:'hint-hold',bake:'hint-press',share:'hint-press'}
const payoff:Partial<Record<BakeStep,BakeCue>> = {pour:'pour-yes',mix:'mix-yes',knead:'knead-yes',shape:'shape-yes',rise:'rise-yes'}
// Gummi rolls and cuts before the stamps; he slides the tray in and takes
// the bellows before the timer. Then the station's big moment plays out.
const lead:Record<BakeStep,number> = {pour:0,mix:0,knead:0,shape:1.5,rise:0,bake:1,share:0}
const show:Record<BakeStep,number> = {pour:1.5,mix:1.9,knead:1.7,shape:2.3,rise:1.9,bake:0,share:0}
export const SLIDE=1.2, BURST=3.2, FEAST=12, OUT=10, ARRIVAL_SKIP=2.5
const gap:Record<BakeStep,number> = {pour:1.2,mix:.5,knead:.6,shape:.9,rise:1,bake:1,share:2.5}
const IDLE=16, ASSIST=6

// press: any fresh press, a steering push included; button: a fresh press
// that is not steering; held: a pedal or button kept down.
type Read = {pedal:boolean, pedalDown:boolean, pedalUp:boolean, side:number, turned:boolean, swing:boolean,
  press:boolean, button:boolean, held:boolean, item:boolean}

// Any input moves things on. A held pedal repeats slowly, never stamps
// early and never rings the bell or hands a roll until that moment's hint
// has played twice. With no input at all Gummi's hand helps from 16 s, but
// the bell and the hand-overs always wait for a press.
export class BakePlay {
  phase:BakeryPhase='intro'
  mode:BakeMode='arrive'
  readonly page:Page
  readonly voice:BakeVoice
  readonly events:BakeEvent[]=[]
  private readonly queued:BakeEvent[]=[]
  /** Carousel stamp: it stays where steering left it. */
  stamp=0
  /** Seconds in the current mode. */
  clock=0
  /** Seconds since the mission started, for the arrival camera. */
  intro=0
  skipped=false
  handed=0
  bellSaid=0
  /** 0 before a hint, 1 and 2 after each, for the pictogram's size. */
  hintLevel=0
  private hold=0
  private used=0
  private sinceHero=0
  private sinceBeat=1e9
  private sinceInput=0
  private idleBeats=0
  private hints=0
  private assisted=false
  private suggested=false
  private slowSweeps=0
  private chose=false
  private steerHeld=0
  private pedalWas=false
  private sideWas=0
  private lastSide=0
  private brakeWas=false
  private boostWas=false
  private handbrakeWas=false
  private pressed=false
  private readonly seconds:(index:number)=>number

  constructor(resume:boolean,seconds:(index:number)=>number=lineSeconds) {
    this.seconds=seconds
    this.voice=new BakeVoice(seconds)
    const book=resume?readBake():undefined
    forget(oldKey)
    if(!book)save()
    this.page=book??{step:'pour',beats:0,stamps:[]}
    if(book) {
      this.phase='drive'
      this.enter(book.step,false)
    } else this.voice.say(0,'instruction')
  }

  get notches() {
    const {step,beats}=this.page
    return step==='bake'?Math.min(5,Math.floor(beats/2)):step==='share'?5:0
  }
  /** How far a held pedal has come toward its next beat, 0 to 1. */
  get charge() {
    const step=this.page.step
    const per=step==='pour'?1.2:step==='rise'?1:step==='bake'?1.6:step==='shape'?2:1.2
    return this.mode==='live'?Math.min(1,(this.hold-this.used)/per):0
  }
  /** Seconds since the third hand-over. */
  feast=0
  get indoors() {return this.mode!=='arrive'}

  /** Enter, A or a click: one more press during play, a firework in the feast. */
  advance() {
    if(this.phase==='intro') {
      if(this.mode==='arrive'&&this.intro>=ARRIVAL_SKIP&&!this.skipped) {
        this.skipped=true
        this.queued.push({kind:'skip'})
      }
    } else if(this.phase==='drive')this.pressed=true
    else if(this.phase==='outro')this.queued.push({kind:'firework'})
  }
  /** A click on a stamp chooses it and stamps. */
  pick(stamp:number) {
    if(this.page.step!=='shape'||this.phase!=='drive')return
    if(stamp!==this.stamp)this.choose(stamp-this.stamp,stamp)
    this.pressed=true
  }

  tick(dt:number,input:BakeInput) {
    // Events live for one tick; the confirm key's land in the next one.
    this.events.length=0
    this.events.push(...this.queued)
    this.queued.length=0
    this.voice.update(dt)
    this.clock+=dt
    const read=this.read(input)
    switch(this.mode) {
      case 'arrive':
        this.intro+=dt
        if(this.intro>=this.seconds(0)) {
          this.to('indoors')
          this.voice.say(1,'instruction')
          this.events.push({kind:'indoors'})
        }
        break
      case 'indoors':
        this.intro+=dt
        if(this.clock>=Math.max(3.4,this.seconds(1)+.6)) {
          this.phase='drive'
          save(this.page)
          this.enter('pour',true)
        }
        break
      case 'slide':
        if(read.press)this.events.push({kind:'tap'})
        if(this.clock>=SLIDE) {
          this.to(lead[this.page.step]?'lead':'live')
          this.events.push({kind:'live',step:this.page.step})
        }
        break
      case 'lead':
        if(this.page.step==='shape')this.steering(dt,read)
        if(this.clock>=lead[this.page.step])this.to('live')
        break
      case 'live':
        this.live(dt,read)
        break
      case 'show':
        if(read.press)this.events.push({kind:'tap'})
        if(this.clock>=show[this.page.step])this.enter(recipe[recipe.indexOf(this.page.step)+1],true)
        break
      case 'bell':
        this.bell(read)
        break
      case 'burst':
        if(read.press)this.events.push({kind:'tap'})
        if(this.clock>=BURST)this.enter('share',true)
        break
      case 'feast':
        this.feast+=dt
        if(read.press)this.events.push({kind:'firework'})
        if(this.clock>=1&&this.clock-dt<1)this.say('kolla','instruction')
        if(this.clock>=5&&this.clock-dt<5)this.say('outro','instruction')
        if(this.clock>=OUT) {
          this.to('out')
          this.events.push({kind:'out'})
        }
        break
      case 'out':
        this.feast+=dt
        if(this.clock>=FEAST-OUT) {
          this.to('done')
          this.phase='done'
          save()
          try {storage()?.setItem(keepsakeKey,JSON.stringify(this.page.stamps))} catch { /* Keepsake is optional. */ }
          this.events.push({kind:'done'})
        }
        break
    }
  }

  private to(mode:BakeMode) {
    this.mode=mode
    this.clock=0
  }

  private say(cue:BakeCue,kind:Parameters<BakeVoice['say']>[1]) {
    return this.voice.say(cueIndex(cue),kind)
  }

  private read(input:BakeInput):Read {
    const pedal=input.throttle>.12
    const pedalDown=pedal&&!this.pedalWas, pedalUp=!pedal&&this.pedalWas
    this.pedalWas=pedal
    const side=input.steer<-.37?-1:input.steer>.37?1:0
    const turned=side!==0&&side!==this.sideWas
    const swing=side!==0&&side!==this.lastSide
    this.sideWas=side
    if(side)this.lastSide=side
    const brake=(input.brake??0)>.3, boost=!!input.boost, handbrake=!!input.handbrake
    const other=(brake&&!this.brakeWas)||(boost&&!this.boostWas)||(handbrake&&!this.handbrakeWas)||!!input.shiftUp||!!input.shiftDown
    this.brakeWas=brake
    this.boostWas=boost
    this.handbrakeWas=handbrake
    const item=!!input.item, extra=this.pressed
    this.pressed=false
    const button=item||pedalDown||other||extra
    return {pedal,pedalDown,pedalUp,side,turned,swing,press:button||turned,button,item,
      held:pedal||brake||boost||handbrake}
  }

  private enter(step:BakeStep,slide:boolean) {
    const page=this.page
    if(page.step!==step) {
      page.step=step
      page.beats=0
    }
    if(this.phase==='drive')save(page)
    this.to('slide')
    if(!slide)this.clock=SLIDE*.5
    this.hold=this.used=this.sinceHero=this.idleBeats=this.hints=this.hintLevel=this.slowSweeps=this.steerHeld=0
    this.sinceBeat=1e9
    this.sinceInput=0
    this.suggested=this.chose=false
    this.handed=step==='share'?page.beats/2:0
    this.say(step+'-go' as BakeCue,'instruction')
    this.events.push({kind:'station',step})
  }

  private get floor() {return this.voice.heard.has(cueIndex(this.page.step+'-go' as BakeCue))}

  private beat(size:number,isHero:boolean,assist=false) {
    const page=this.page, before=page.beats
    page.beats=Math.min(fills[page.step],page.beats+size)
    if(isHero) {
      this.sinceHero=0
      this.sinceBeat=0
      this.hintLevel=0
    }
    if(page.beats===before)return
    this.events.push({kind:'beat',step:page.step,size,hero:isHero,assist})
    if(page.step==='knead'&&before<8&&page.beats>=8)this.events.push({kind:'flip'})
    if(page.step==='bake'&&Math.floor(page.beats/2)>Math.floor(before/2))this.events.push({kind:'notch',notch:Math.floor(page.beats/2)})
    // The last hand-over stays replayable until the feast has finished.
    if(page.step!=='share'||page.beats<fills.share)save(page)
  }

  private choose(dir:number,to=(this.stamp+dir+stampIds.length)%stampIds.length) {
    this.stamp=to
    this.chose=true
    this.events.push({kind:'choose',stamp:stampIds[to],dir})
    this.say(('stamp-'+stampIds[to]) as BakeCue,'name')
  }

  private stampIt(assist=false) {
    const page=this.page
    if(page.beats>=fills.shape)return
    page.stamps.push(stampIds[this.stamp])
    this.hold=0
    this.events.push({kind:'stamp',stamp:stampIds[this.stamp],index:page.stamps.length-1})
    this.beat(2,true,assist)
    const [a,b]=page.stamps
    if(page.stamps.length===2&&a===b&&!this.chose&&!this.suggested)this.suggested=this.say('shape-more','suggest')
  }

  private hand(assist=false) {
    this.handed++
    this.hold=0
    this.events.push({kind:'hand',index:this.handed-1})
    this.beat(2,true,assist)
    if(this.handed>=3) {
      this.phase='outro'
      this.to('feast')
      this.events.push({kind:'feast'})
    }
  }

  private steering(dt:number,read:Read) {
    if(!read.side) {
      this.steerHeld=0
      return
    }
    if(read.turned) {
      this.steerHeld=0
      this.choose(read.side)
    } else if((this.steerHeld+=dt)>=.5) {
      this.steerHeld-=.5
      this.choose(read.side)
    }
  }

  private live(dt:number,read:Read) {
    const step=this.page.step, fill=fills[step]
    this.sinceHero+=dt
    this.sinceBeat+=dt
    this.sinceInput+=dt
    // Steering at the stamps only chooses, so it never keeps Gummi's hand away.
    if(step==='shape'?read.button||read.held:read.press||read.held||read.side!==0) {
      this.sinceInput=0
      this.idleBeats=0
    }
    switch(step) {
      case 'pour': case 'rise': {
        const per=step==='pour'?1.2:1
        if(read.pedal) {
          this.sinceHero=0
          this.hold+=dt
          while(this.hold-this.used>=per) {
            this.used+=per
            this.beat(2,true)
          }
        } else {
          if(read.pedalUp&&this.used===0&&this.hold>0)this.beat(1,false)
          this.hold=this.used=0
        }
        if(read.press&&!read.pedalDown)this.beat(1,false)
        break
      }
      case 'mix': case 'knead': {
        const isHero=step==='mix'?read.swing:read.item
        if(isHero) {
          if(this.sinceBeat>=gap[step]) {
            if(step==='mix'&&this.sinceHero>.9&&this.sinceHero<1e8)this.slowSweeps++
            this.beat(2,true)
            if(this.slowSweeps>=4&&!this.suggested)this.suggested=this.say('mix-more','suggest')
          } else this.events.push({kind:'tap'})
        } else if(read.press)this.beat(1,false)
        this.held(dt,read,1.2,()=>this.beat(1,false))
        break
      }
      case 'shape': {
        this.steering(dt,read)
        if(read.button) {
          if(read.pedalDown)this.hold=0
          if(this.sinceBeat>=gap.shape)this.stampIt()
          else this.events.push({kind:'tap'})
        } else if(read.pedal&&(this.hold+=dt)>=2)this.stampIt()
        if(!read.pedal)this.hold=0
        break
      }
      case 'bake': {
        if(this.page.beats<fill) {
          if(read.pedalDown) {
            if(this.sinceBeat>=gap.bake)this.beat(2,true)
            else this.events.push({kind:'tap'})
          } else if(read.press)this.beat(1,false)
          this.held(dt,read,1.6,()=>this.beat(2,true))
        }
        break
      }
      case 'share': {
        if(read.press) {
          if(!this.handed||this.sinceBeat>=gap.share)this.hand()
          else this.events.push({kind:'tap'})
        } else if(read.pedal&&this.hints>=2&&!this.voice.speaking(cueIndex('hint-press'))) {
          if((this.hold+=dt)>=gap.share)this.hand()
        } else if(!read.pedal)this.hold=0
        break
      }
    }
    if(this.mode!=='live')return
    // Hints at 4 s and 10 s without the hero verb; Gummi's hand from 16 s
    // with no input at all, one small beat every 6 s, never at a hand-over.
    if(this.hintLevel<2&&this.sinceHero>=(this.hintLevel?10:4)&&!(step==='bake'&&this.page.beats>=fill)) {
      if(this.say(hero[step],'hint')) {
        this.hintLevel++
        this.hints++
        this.events.push({kind:'hint'})
      }
    }
    if(step!=='share'&&this.page.beats<fill&&this.sinceInput>=IDLE+ASSIST*this.idleBeats) {
      this.idleBeats++
      this.events.push({kind:'assist'})
      if(!this.assisted)this.assisted=this.say('svona','hint')
      if(step==='shape')this.stampIt(true)
      else this.beat(1,false,true)
    }
    if(this.page.beats>=fill&&this.floor) {
      if(step==='bake') {
        this.to('bell')
        this.bellSaid=0
        this.events.push({kind:'bell'})
      } else if(step!=='share') {
        this.to('show')
        const line=payoff[step]
        if(line)this.say(line,'payoff')
        this.events.push({kind:'show',step})
      }
    }
  }

  // A held pedal repeats every `per` seconds of holding.
  private held(dt:number,read:Read,per:number,act:()=>void) {
    if(!read.pedal) {
      this.hold=this.used=0
      return
    }
    this.hold+=dt
    if(this.hold-this.used>=per) {
      this.used+=per
      act()
    }
  }

  private bell(read:Read) {
    const bell=cueIndex('bell'), at=[0,6,14][this.bellSaid]
    if(at!==undefined&&this.clock>=at&&!this.voice.speaking(bell)&&this.say('bell','instruction'))this.bellSaid++
    const ready=read.press||(read.pedal&&this.bellSaid>=2&&!this.voice.speaking(bell))
    if(!ready)return
    this.events.push({kind:'ring'})
    // The ring answers the reminder, so Ding! never waits behind it.
    if(this.voice.speaking(bell))this.voice.clear()
    this.say('ding','instruction')
    this.to('burst')
  }
}
