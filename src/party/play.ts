// The rules of the throw, and nothing else: no picture, no sound, no clock of
// its own. Two men lie in a blanket. A press throws them; a press in the air
// does something funny, every time something else. Whoever presses nothing is
// thrown all the same. It runs in fixed steps from a number, so a play can be
// done again by script to the last hair.

export const tick=1/120
export type Who=0|1
export const tricks=['sault','swim','run','star','super','chair','spin','ring','cap','knees'] as const
/** The last one nobody can ask for: it comes by itself when both have pressed together. */
export type Trick=typeof tricks[number]|'five'
/** Seconds each of them takes when nobody is in a hurry. */
export const trickSeconds:Readonly<Record<Trick,number>>={sault:.78,swim:1.35,run:1.2,star:1.0,super:1.3,chair:1.7,spin:.95,ring:1.7,cap:1.15,knees:1.1,five:.85}

/** Metres over the hem of the blanket, and the seconds up and down again. */
export const throws=[{top:3.1,secs:1.80},{top:15,secs:3.5},{top:150,secs:Infinity}] as const
/** Two bodies, two tempers. The boy is light: he flies a little higher and longer. Jói afi is heavy: he leaves the wool a moment later and is back before him. */
export const temper=[{tops:[1.07,1.035],late:[0,0]},{tops:[.84,.92],late:[.10,.05]}] as const
/** What afi dares at the first throw and at the second. At the third there is no holding him. */
const brave:readonly (readonly Trick[])[]=[['cap','knees','run','sault'],['cap','run','knees','star','spin','swim','sault']]
/** What a throw that nobody asked for has of it. */
/** In these nobody sees a face: no photograph of them. */
const turning:readonly Trick[]=['sault','spin','knees','ring']
/** Seconds after they rise until each of them has his head out of the heap. */
export const emerges=(who:Who)=>.42+who*.35
/** With both hands on the handle: what the legs can do. And the seconds of the fall after which it turns inside out. */
const handsFull:readonly Trick[]=['run','knees','spin'], letGo=2.3
export const lazy=[.62,.6,.75] as const
/** The third one: up, a long moment without weight, and down to where the heap is. */
export const great={up:2.7,hang:5.0,down:5.2} as const
/** Seconds: they come running with it, the two leap, and they lie in it before anything can be pressed, and before they are thrown anyway. */
export const times={leap:1.15,land:1.95,least:.34,wait:1.6,heave:.30,still:1.0,rise:1.15,page:4.1} as const

export type PartyEvent=
  |{kind:'five'|'taut'|'miss'|'photo'|'medal'|'still'|'rise'|'laugh'|'page'|'guest'|'top'}
  |{kind:'count',n:0|1|2}
  |{kind:'leap'|'flump',who:Who}
  |{kind:'land'|'throw',who:Who,n:number,power:number}
  |{kind:'trick',who:Who,trick:Trick,times:number}
  |{kind:'poke',who:Who,how:'yank'|'kick'|'shake'}

export interface Flyer {
  state:'away'|'leap'|'in'|'heave'|'air'|'hang'|'down'|'heap'|'up'
  /** Seconds in this state. */
  t:number
  /** The middle of his body over the hem, and metres a second. */
  y:number
  vy:number
  /** Throws behind him. */
  thrown:number
  top:number
  secs:number
  trick?:{kind:Trick,t:number,secs:number,way:1|-1}
  /** Presses that wait for their turn. */
  asks:number
  tricks:number
  /** He has pressed for this throw, or somebody has for him. */
  called:boolean
  /** Side by side with the other one: at the top they clap their hands together. */
  level:boolean
  /** Swing of the blanket under him. */
  spring:number
  /** Seconds that his press waits for the other seat to press too. */
  waited:number
  /** Seconds before he does what was asked: afi has to think first. */
  slow:number
}

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const mix=(a:number,b:number,u:number)=>a+(b-a)*u
/** How deep they lie in it at rest. */
export const lies=.30

export class Play {
  time=0
  readonly men:readonly [Flyer,Flyer]=[fresh(),fresh()]
  /** The great one has begun and is over, they lie in the heap, they are up. */
  phase:'come'|'throws'|'great'|'fall'|'still'|'up'|'page'='come'
  /** Seconds in this phase. */
  at=0
  readonly events:PartyEvent[]=[]
  /** Which count the neighbours are at: how many times it was said. */
  counted=0
  private lot:number
  private readonly bags:[Trick[],Trick[]]=[[],[]]
  private readonly last:[Trick|undefined,Trick|undefined]=[undefined,undefined]
  private readonly fresh:[{kind:Trick,at:number}?,{kind:Trick,at:number}?]=[]
  /** The picture has been asked for. */
  photographed=false
  /** Whether the lens is where faces are seen now: whoever holds it says so. */
  sees:()=>boolean=()=>true
  /** Whether the picture is still being waited for, because nothing was drawn when it was asked for. */
  pending:()=>boolean=()=>false
  private readonly poked:[number,number]=[-1,-1]
  private greeted=false
  /** They hold on to something on the way down, until it has had enough: so long their hands are busy. */
  holds=false
  busy(man:Flyer) {return this.holds&&man.state==='down'&&man.t<letGo}
  /** Metres that the third throw goes up. */
  high:number=throws[2].top
  second:number=throws[1].top
  /** The trick of the photograph. */
  pose?:Trick
  constructor(readonly pair:boolean,readonly seed=1) {this.lot=(seed*7919+13)%2147483647||1}
  random() {
    this.lot=this.lot*48271%2147483647
    return this.lot/2147483647
  }
  get done() {return this.phase==='page'}
  /** Both are in the wool and can be thrown: the key stands on the screen. */
  waits(who:Who) {
    const {state,t}=this.men[who]
    return this.phase==='throws'&&state==='in'&&t>=times.least&&!this.men[who].called
  }

  /** One press of a key. In a pair each has his own man, alone it is both. */
  press(who:Who) {
    for(const k of this.pair?[who]:[0,1] as Who[]) {
      const man=this.men[k]
      // On the way down to the wool a press already means the next throw.
      const near=man.state==='air'&&man.vy<0&&man.y<1.4&&man.thrown<3
      if(man.state==='in'||man.state==='leap'||near)man.called=true
      else if(man.state==='air'||man.state==='hang'||man.state==='down') {
        const late=man.state==='down'&&great.down-man.t<1.5
        if(late||this.busy(man))this.poke(k,'yank')
        if(late)continue
        if(!man.asks&&!this.pair)man.slow=k?.16+.22*this.random():0
        man.asks=Math.min(3,man.asks+1)
      } else if(this.phase!=='page'&&(man.state==='heap'||man.state==='up'))this.poke(k,man.state==='up'&&man.t>emerges(k)?'shake':'kick')
    }
  }
  /** Where there is no room for a trick a press does something all the same, to the last one before the page. Four times a second is enough. */
  private poke(who:Who,how:'yank'|'kick'|'shake') {
    if(this.time-this.poked[who]<.25)return
    this.poked[who]=this.time
    this.events.push({kind:'poke',who,how})
  }

  step() {
    this.time+=tick
    this.at+=tick
    const {men,events}=this
    if(this.phase==='come') {
      men.forEach((man,k)=>{
        const begin=times.leap+k*.13
        if(man.state==='away'&&this.time>=begin) {man.state='leap';man.t=0;events.push({kind:'leap',who:k as Who})}
        else if(man.state==='leap') {
          man.t+=tick
          if(man.t>=times.land-times.leap)this.land(k as Who,7.5)
        }
      })
      if(this.time-tick<.95&&this.time>=.95)events.push({kind:'taut'})
      if(men.every(m=>m.state==='in'))this.go('throws')
      else for(const man of men)if(man.state==='in')this.swing(man)
      return
    }
    men.forEach((man,k)=>this.fly(man,k as Who))
    if(this.phase==='throws')this.call()
    if(this.phase==='great')this.greatThrow()
    if(this.phase==='fall'&&men.every(m=>m.state==='heap')) {this.go('still');events.push({kind:'still'})}
    if(this.phase==='still'&&this.at>=times.still) {
      this.go('up')
      for(const man of men) {man.state='up';man.t=0}
      events.push({kind:'rise'})
    }
    if(this.phase==='up') {
      if(this.at-tick<times.rise&&this.at>=times.rise)events.push({kind:'laugh'})
      if(this.at>=times.page) {this.go('page');events.push({kind:'page'})}
    }
  }
  /** Straight to the page: they stand there with it. */
  finish() {
    for(const man of this.men) {man.state='up';man.t=9;man.trick=undefined;man.asks=0;man.thrown=3}
    this.events.length=0
    if(this.phase!=='page') {this.go('page');this.events.push({kind:'page'})}
  }
  private go(phase:Play['phase']) {this.phase=phase;this.at=0}
  private land(who:Who,speed:number) {
    const man=this.men[who]
    man.state='in'
    man.t=0
    man.y=0
    man.vy=-speed
    man.trick=undefined
    man.asks=0
    // The deeper he goes the harder it holds him: he never reaches the ground.
    man.spring=speed/(.46+.03*Math.min(4,man.thrown))
    this.events.push({kind:'land',who,n:man.thrown,power:clamp(speed/10,.3,1)})
  }
  /** On the wool: a spring that has seen heavier ones. */
  private swing(man:Flyer) {
    man.t+=tick
    if(man.vy>0&&man.spring>9)man.spring=9
    const w=man.spring, rest=-lies
    man.vy+=(-(man.y-rest)*w*w-2*.26*w*man.vy)*tick
    man.y+=man.vy*tick
    if(man.y>.12) {man.y=.12;man.vy=Math.min(0,man.vy)}
  }
  private fly(man:Flyer,who:Who) {
    if(man.state==='in')this.swing(man)
    else if(man.state==='heave') {
      // Down once more with everybody's weight behind it, and up.
      man.t+=tick
      const u=Math.max(0,man.t/times.heave), from=-lies, before=man.y
      const want=u<.55?mix(from,from-.24,Math.sin(u/.55*Math.PI/2)):mix(from-.24,.30,((u-.55)/.45)**1.7)
      man.y+=(want-man.y)*Math.min(1,tick*60)
      man.vy=(man.y-before)/tick
      if(u>=1) {
        man.state='air'
        man.t=0
        man.y=.30
        man.thrown++
        this.events.push({kind:'throw',who,n:man.thrown-1,power:man.top/this.topOf(man.thrown-1)})
      }
    } else if(man.state==='air') {
      man.t+=tick
      const before=man.y
      if(man.thrown<3) {
        // Quick away, a still moment at the top, and quick down again.
        const v=man.t/man.secs, u=v+.115*Math.sin(2*Math.PI*v)
        man.y=.30+(man.top-.30)*4*u*(1-u)-.30*u
        man.vy=(man.y-before)/tick
        if(man.level&&v>.36) {
          man.level=false
          man.asks=0
          this.begin(man,who,'five')
        }
        this.play(man,who)
        if(v>=1)this.land(who,Math.min(10.5,-man.vy))
        else if(before<man.y&&man.t+tick>=man.secs/2&&man.t<man.secs/2)this.events.push({kind:'top'})
      } else {
        const u=clamp(man.t/great.up)
        // The two stay within reach of each other: afi hangs a little behind on the way.
        man.y=.30+(man.top-.30)*(1-(1-u)**2.7)-who*.55*Math.sin(Math.PI*Math.min(1,u*1.15))
        man.vy=(man.y-before)/tick
        this.play(man,who)
        if(u>=1) {man.state='hang';man.t=0}
      }
    } else if(man.state==='hang') {
      man.t+=tick
      const before=man.y
      man.y=man.top+.35*Math.sin(man.t*1.15)*Math.min(1,man.t)
      man.vy=(man.y-before)/tick
      this.play(man,who)
    } else if(man.state==='down') {
      man.t+=tick
      this.play(man,who)
      if(man.t>=great.down+who*.16) {
        man.state='heap'
        man.t=0
        man.trick=undefined
        this.events.push({kind:'flump',who})
      }
    } else if(man.state==='heap'||man.state==='up')man.t+=tick
  }
  /** The next thing he does up there. */
  private play(man:Flyer,who:Who) {
    const {men}=this, {trick}=man
    // The ring has one clock for both of them: the boy's.
    if(trick&&!(trick.kind==='ring'&&who&&men[0].trick===trick)) {
      const pair=trick.kind==='ring', before=trick.t
      // Whoever has more waiting turns faster.
      trick.t+=tick*(1+.45*(pair?Math.max(men[0].asks,men[1].asks):man.asks))
      if(who&&trick.kind==='five'&&before<.36&&trick.t>=.36)this.events.push({kind:'five'})
      if(trick.t>=trick.secs)for(const m of men)if(m.trick===trick)m.trick=undefined
    }
    if(man.slow>0)man.slow-=tick
    // Up there the two of them have something to do together first.
    if(man.trick||!man.asks||man.slow>0||man.level&&man.state==='hang')return
    // Not in the last moment before the wool.
    if(man.state==='air'&&man.thrown<3&&man.secs-man.t<.5||man.state==='down'&&great.down-man.t<1.5) {man.asks=0;return}
    man.asks--
    const kind=this.draw(who,man), other=this.men[1-who]
    this.begin(man,who,kind)
    // A ring needs two.
    if(kind==='ring') {
      this.begin(other,1-who as Who,'ring')
      const a=man.trick!, b=other.trick!
      a.secs=Math.min(a.secs,b.secs)
      other.trick=a
    }
  }
  private begin(man:Flyer,who:Who,kind:Trick) {
    man.tricks++
    this.last[who]=kind
    const left=man.state==='air'&&man.thrown<3?man.secs-man.t-.25:man.state==='down'?great.down-man.t-.75:Infinity
    this.fresh[who]={kind,at:this.time}
    man.trick={kind,t:0,secs:Math.min(trickSeconds[kind],Math.max(.5,left)),way:man.tricks%2?1:-1}
    this.events.push({kind:'trick',who,trick:kind,times:man.tricks})
  }
  /** Out of a bag that holds every trick once, and never the same twice running. */
  private draw(who:Who,man:Flyer):Trick {
    const bag=this.bags[who], short=man.thrown<3, other=this.men[1-who], beside=this.fresh[1-who]
    // Both keys in the same moment: both of them do the same.
    if(this.pair&&beside&&other.trick&&this.time-beside.at<.2&&beside.kind!=='ring'&&beside.kind!==this.last[who])return beside.kind
    const dares=this.busy(man)?handsFull:who&&man.thrown<3?brave[man.thrown-1]:tricks
    if(!bag.length) {
      bag.push(...tricks)
      for(let i=bag.length-1;i>0;i--) {const j=Math.floor(this.random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}
    }
    // On the short flights the quick ones; what needs time and room waits for the great one.
    const fits=(t:Trick)=>t!==this.last[who]&&t!==other.trick?.kind&&dares.includes(t)&&(!short||trickSeconds[t]<(man.thrown===1?1.25:1.6))&&(t!=='ring'||!other.trick&&this.together())&&(!this.poses||!turning.includes(t))
    let i=bag.findIndex(fits)
    if(i<0) {bag.push(...tricks);i=bag.findIndex(fits)}
    const [kind]=bag.splice(i,1)
    return kind
  }
  /** They are up there and nobody has taken the picture yet: faces to the front. */
  private get poses() {return (!this.photographed||this.pending())&&this.men[0].state==='hang'&&this.men[0].t>.8}
  private together() {const [a,b]=this.men;return a.state===b.state&&a.thrown===b.thrown&&Math.abs(a.y-b.y)<1.2}

  /** Who is thrown now. */
  private call() {
    const {men,pair}=this, [a,b]=men, n=Math.min(a.thrown,b.thrown)
    const inside=(m:Flyer)=>m.state==='in'&&m.t>=times.least
    // The great one needs both of them in the wool, and takes both.
    if(n===2) {
      if(!inside(a)||!inside(b))return
      const asked=a.called||b.called, level=pair&&a.called&&b.called, late=Math.min(a.t,b.t)>=times.wait
      if(!asked&&!late)return
      // The other one has a moment to press too: then they clap their hands together up there.
      if(pair&&!level&&!late&&(a.waited+=tick)<.22)return
      a.waited=0
      for(const man of men)this.heave(man,2,asked?1:lazy[2],false,level)
      this.count(2)
      this.go('great')
      return
    }
    if(a.thrown===b.thrown) {
      if(!inside(a)||!inside(b))return
      const late=Math.min(a.t,b.t)>=times.wait
      if(!a.called&&!b.called&&!late)return
      // One alone in a pair: he goes up by himself, and coming down he throws the other. Both at once within a moment: side by side.
      const both=!pair||late||a.called&&b.called, first=a.called?a:b
      if(!both&&(first.waited+=tick)<.22)return
      a.waited=b.waited=0
      this.count(n as 0|1)
      const power=a.called||b.called?1:lazy[n]
      // Both keys at once: they go up side by side, to the same height.
      const level=pair&&a.called&&b.called
      for(const man of both?men:[first])this.heave(man,n,power,false,level)
    } else {
      // The see-saw: the one who comes down throws the other one up.
      const [up,sits]=a.thrown>b.thrown?[a,b]:[b,a]
      if(up.state==='in'&&up.t>.02&&sits.state==='in') {
        if(sits.thrown===n&&up.t>.08)this.heave(sits,n,1,true)
      }
    }
  }
  private topOf(n:number) {return n===2?this.high:n?this.second:throws[0].top}
  private count(n:0|1|2) {
    if(this.counted>n)return
    this.counted=n+1
    this.events.push({kind:'count',n})
  }
  private heave(man:Flyer,n:number,power:number,quick=false,level=false) {
    const own=temper[this.men.indexOf(man)], top=level||n===2?1:own.tops[n], late=level||n===2?0:own.late[n]
    man.state='heave'
    // Thrown by the weight of the other one it begins half way.
    man.t=quick?times.heave*.55:-late
    man.called=false
    man.level=level
    man.top=this.topOf(n)*power*top
    man.secs=throws[n].secs*Math.sqrt(man.top/throws[n].top)
  }

  private greatThrow() {
    const {men,events}=this
    if(men.some(m=>m.state!=='hang'))return
    if(!this.greeted) {this.greeted=true;events.push({kind:'top'})}
    const t=Math.min(men[0].t,men[1].t)
    if(t>.25&&men.every(m=>m.level&&!m.trick))for(const k of [0,1] as const) {
      const man=men[k]
      man.level=false
      man.asks=Math.min(1,man.asks)
      this.begin(man,k,'five')
    }
    // The picture is taken when both faces are seen and somebody is at the best of a trick, or a moment later without one, or when it is time.
    const good=this.sees()&&men.every(m=>!m.trick||!turning.includes(m.trick.kind)), best=men.some(m=>{const u=m.trick?m.trick.t/m.trick.secs:0;return u>.42&&u<.62})
    if(!this.photographed&&(good&&(t>1.2&&best||t>2)||t>4.4)) {
      this.photographed=true
      this.pose=(men[0].trick??men[1].trick)?.kind
      events.push({kind:'photo'})
    }
    if(t>=great.hang) {
      events.push({kind:'medal'})
      for(const man of men) {man.state='down';man.t=0;man.trick=undefined;man.asks=0;man.level=false}
      this.go('fall')
    }
  }
}
function fresh():Flyer {return {state:'away',t:0,y:0,vy:0,thrown:0,top:0,secs:1,asks:0,tricks:0,called:false,spring:9,waited:0,slow:0,level:false}}
