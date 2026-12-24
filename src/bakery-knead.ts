import { type Kitchen } from './bakery-kitchen'
import { table } from './bakery-room'
import { drop } from './bakery-dough'
import { close, home, knead } from './bakery-mix'
import { ease, mix, near, type Ask, type Station } from './bakery-station'

// Kneading. Hold, and both hands dig into the dough at its two sides, lift it a
// hand's breadth and bring it down; held on, it goes by itself, a blow every
// second and a bit. Let go early, and it comes down at once. Sixteen blows, and
// it lies there round and smooth.

export const blowsToEnd=16
/** Seconds of reaching, lifting, falling and lying: together one blow. */
const reach=.15,lift=.50,fall=.24,lie=.26
type Phase='hover'|'reach'|'lift'|'slam'|'rest'|'still'

export class Knead implements Station {
  readonly id='knead'
  blows=0
  done=false
  readonly ask:Ask='hold'
  phase:Phase='hover'
  private t=0
  private x=0
  private high=0
  private wide=.13
  private hit=false
  /** How long this lift takes: no blow comes exactly when the one before says it will. */
  private long=lift
  get far() { return this.blows }
  begin(k:Kitchen,far=0) {
    if(!k.dough.n||!k.shown)k.lump()
    this.blows=Math.min(blowsToEnd,Math.floor(far));this.done=false;this.go(this.blows<blowsToEnd?'hover':'still')
    k.still=false;k.dusting();k.look(close,.7)
    k.gummi.stand.x=home.x;k.gummi.stand.z=home.z;k.gummi.stand.yaw=home.yaw
  }
  end(k:Kitchen) { drop(k.blue.hold);drop(k.red.hold) }
  private go(phase:Phase) { this.phase=phase;this.t=0 }
  private grip(k:Kitchen) {
    // Each hand takes its own side of the dough, wherever that is.
    const {x,n,centre}=k.dough
    let lo=1e9,hi=-1e9
    for(let i=0;i<n;i++){const v=x[3*i];if(v<lo)lo=v;if(v>hi)hi=v}
    this.x=centre[0];this.wide=Math.max(.12,Math.min(.165,(hi-lo)*.5-.02))
  }
  update(dt:number,k:Kitchen) {
    const {dough,blue,red,pedal:{down,steer}}=k
    this.t+=dt
    const {t}=this,c=dough.centre,over=c[1]+.17,top=table.top,cx=c[0]
    k.gummi.look.set(c[0],c[1],c[2])
    for(const h of k.hands)h.pull=1
    if(dough.blow>1.1&&(this.phase==='slam'||this.phase==='rest')&&!this.hit)this.struck(k,Math.min(1,.45+(dough.blow-1.1)/4),dough.blowAt[0],dough.blowAt[2])
    dough.blow=0;dough.torn=0
    // It is one lump and wants to be round: loosely while it hangs, more and more as it lies.
    // After the last blow it draws itself together, round and smooth.
    if(this.phase==='still'&&t<1)dough.even(.74,5,dt)
    if(this.phase==='lift')dough.ball(90,.10,dt)
    else if(this.phase!=='slam'){dough.gather(150,.085,dt);dough.ball(60+6*this.blows,.095,dt)}
    switch(this.phase) {
      case 'hover': {
        this.x=near(this.x,cx,7,dt)
        blue.to(this.x-this.wide-.05,over,c[2]+.10,.22).aim(.10,-.30,-.18);red.to(this.x+this.wide+.05,over,c[2]+.10,.22).aim(.10,.30,.18)
        if(down&&t>.02){this.grip(k);this.go('reach')}
        break
      }
      case 'reach': {
        const y=mix(over,Math.max(top+.055,c[1]-.005),ease(t/.13))
        blue.pull=red.pull=2.6
        blue.to(cx-this.wide,y,c[2]+.055,.62).aim(-.25,-.55,-.45);red.to(cx+this.wide,y,c[2]+.055,.62).aim(-.25,.55,.45)
        // Not before both of them have come to their own side of it.
        if(t>reach&&(t>.9||Math.abs(blue.at.x-cx+this.wide)<.03&&Math.abs(red.at.x-cx-this.wide)<.03)) {
          dough.grab(blue.hold,blue.at.x+.01,blue.at.y-.03,blue.at.z-.06,.095);dough.grab(red.hold,red.at.x-.01,red.at.y-.03,red.at.z-.06,.095)
          this.high=0;this.long=lift+.09*Math.sin(this.blows*2.4+1);this.go('lift')
        }
        break
      }
      case 'lift': {
        this.high=ease(t/(this.long*.85))*.23
        // The pedals to the side shift it a little, never further than a third of a metre.
        this.x=near(this.x,Math.max(-.33,Math.min(.33,this.x+steer*.9*dt)),30,dt)
        const y=top+.085+this.high,w=this.wide+.035*ease(t/.5)
        blue.pull=red.pull=1.6
        blue.to(this.x-w,y,knead,.95).aim(.35,-.35,-.25);red.to(this.x+w,y,knead,.95).aim(.35,.35,.25)
        if(!down&&t>.12||t>this.long){this.hit=false;this.go('slam')}
        break
      }
      case 'slam': {
        const y=top+.075
        blue.pull=red.pull=4.5
        blue.to(this.x-this.wide,y,knead-.10,.55).aim(-.2,-.5,-.1);red.to(this.x+this.wide,y,knead-.10,.55).aim(-.2,.5,.1)
        if(t<=dt)dough.kick(0,-2.8-this.high*3.4,0)
        if(t>.085){drop(blue.hold);drop(red.hold)}
        if(t>fall){if(!this.hit)this.struck(k,.5,c[0],c[2]);this.go('rest')}
        break
      }
      case 'rest': {
        const y=c[1]+.12
        blue.to(this.x-this.wide-.02,y,c[2]+.11,.2).aim(.2,-.5,-.2);red.to(this.x+this.wide+.02,y,c[2]+.11,.2).aim(.2,.5,.2)
        if(t>lie)this.go(this.blows>=blowsToEnd?'still':'hover')
        break
      }
      case 'still': {
        // Round and smooth. The hands lie beside it.
        const e=ease(t/.5)
        blue.to(cx-.30,mix(over,top+.045,e),knead+.04,.15).aim(0,-.5,0);red.to(cx+.30,mix(over,top+.045,e),knead+.04,.15).aim(0,.5,0)
        if(t>1.5&&!this.done){this.done=true;k.gummi.act('thumb',1.4)}
      }
    }
    // Should it leave the table after all, it lies in the middle again.
    if(c[1]<top-.05||Math.abs(c[0])>table.half-.1){drop(blue.hold);drop(red.hold);dough.put(table.x,top+.13,table.z);this.go('hover')}
  }
  private struck(k:Kitchen,power:number,x:number,z:number) {
    const {dough:d}=k
    this.hit=true;this.blows++
    k.whump(power,x,z)
    // Folded and struck it gets smoother, and picks a little flour up from the table.
    for(let i=0;i<d.n;i++)if(d.touch[i])d.flour[i]=Math.min(.45,d.flour[i]+.08);else d.flour[i]*=.93
    k.flour.wipe(d.centre[0],d.centre[2],.18,.5)
    k.flour.print(k.blue.at.x,k.blue.at.z-.05,1);k.flour.print(k.red.at.x,k.red.at.z-.05,-1)
  }
}