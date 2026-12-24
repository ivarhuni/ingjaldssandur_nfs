// The fight, without a picture of it: a fish with a will of its own on a line
// that never breaks. Holding W alone always lands it, and so does doing
// nothing, a little later. It lets go of line when it runs and when it leaps.
export interface Foe {
  /** 0 a tiddler to 1 the king of the river. */
  readonly power:number
  /** Seconds it lasts when somebody only reels. */
  readonly seconds:number
  readonly leaps:number
  readonly seed:number
}
export interface Hands { reel:boolean, /** -1 left to 1 right. */ steer:number, /** Somebody pulls with them. */ help?:boolean, /** There is nobody up there yet to see him: he does not leap. */ deep?:boolean }
export type Will='run'|'hold'|'shake'|'leap'
export type FightEvent='run'|'leap'|'splash'|'shake'|'landed'
export const nearest=2.3

export class Fight {
  /** Metres of line out. */
  dist:number
  /** Where the fish is across the water, -1 left to 1 right. */
  side=0
  stamina=1
  /** 0 slack to 1: the drag begins to slip. */
  tension=.4
  /** First he shakes his head: what is that in his mouth? */
  will:Will='shake'
  willAge=0
  /** Which way it runs: -1 left, 1 right. */
  way:-1|1=1
  /** Height over the water in a leap, 0 to 1. */
  height=0
  time=0
  done=false
  private readonly start:number
  private left:number
  private length=1.5
  private leaps:number
  private turn:number
  readonly events:FightEvent[]=[]
  constructor(readonly foe:Foe,dist:number) {
    this.dist=this.start=dist
    this.turn=foe.seed%2147483646+1
    this.leaps=foe.leaps
    this.left=foe.seconds
    this.way=this.lot()<.5?-1:1
  }
  private lot() { return (this.turn=this.turn*48271%2147483647)/2147483647 }
  private next(deep:boolean) {
    const r=this.lot(), tired=1-this.stamina
    const due=this.leaps>0&&!deep&&tired>(this.foe.leaps-this.leaps+.6)/(this.foe.leaps+1)
    const was=this.will
    this.willAge=0
    if(due) {
      this.leaps--
      this.will='leap'
      this.length=1.05+.25*this.foe.power
      this.events.push('leap')
    } else if(was==='run'||was==='leap') {
      this.will=r<.55?'hold':'shake'
      this.length=this.will==='hold'?1.5+1.3*r:1.1
      if(this.will==='shake')this.events.push('shake')
    } else {
      this.will='run'
      this.length=(1.3+1.7*this.foe.power)*(1.1-.5*tired)*(.8+.5*r)
      this.way=this.side>.55?-1:this.side<-.55?1:this.lot()<.5?-1:1
      this.events.push('run')
    }
  }
  update(dt:number,{reel,steer,help=false,deep=false}:Hands) {
    this.events.length=0
    if(this.done)return this.events
    const {foe}=this
    this.time+=dt
    this.willAge+=dt
    // Leaning against the run turns its head.
    const against=this.will==='run'?Math.max(0,-steer*this.way):0
    this.left-=dt*((reel?1:.6)+.5*against+(help?.5:0))
    this.stamina=Math.max(0,Math.min(this.stamina,this.left/foe.seconds))
    // Nobody fights for ever.
    if(this.time>foe.seconds*2.4)this.stamina=Math.max(0,this.stamina-dt*.4)
    const s=.35+.65*this.stamina, pull=(this.will==='run'?1:this.will==='shake'?.72+.25*Math.sin(this.time*34):this.will==='leap'?.25:.42)*s*(.45+.55*foe.power)
    const want=Math.min(1.12,pull*(reel?.8:.6)+(reel?.34:0)+.10*against)
    this.tension+=(want-this.tension)*(1-Math.exp(-dt*(want>this.tension?9:5)))
    const out=this.will==='run'?(1.1+3.1*foe.power)*s*(reel?.55:1)*(1-.75*against):0
    const back=reel?(this.will==='run'?.35:this.will==='leap'?.5:1)*(1.15+1.5*(1-this.stamina)):0
    this.dist=Math.max(nearest-.2,Math.min(17,this.dist+(out-back)*dt))
    if(this.stamina<=0)this.dist+=(nearest-.2-this.dist)*(1-Math.exp(-dt*1.5))
    // The more tired it is, the nearer it can be had: all the way in, and never at the stone before it is done.
    else this.dist=Math.max(this.dist,nearest+.8+Math.max(1.6,this.start-nearest-1.4)*this.stamina)
    const drift=this.will==='run'?this.way*(.42+.5*foe.power)*s:-this.side*.25
    this.side=Math.max(-1,Math.min(1,this.side+(drift+steer*(.16+.38*(1-this.stamina)))*dt))
    if(this.will==='run'&&Math.abs(this.side)>.96&&Math.sign(this.side)===this.way)this.willAge=this.length
    const before=this.height
    this.height=this.will==='leap'?Math.max(0,Math.sin(Math.PI*Math.min(1,this.willAge/(this.length*.86)))):0
    if(before>0&&this.height<=0)this.events.push('splash')
    if(this.willAge>=this.length)this.next(deep)
    if(this.stamina<=0&&this.dist<=nearest&&this.height<=0) {
      this.done=true
      this.events.push('landed')
    }
    return this.events
  }
}
