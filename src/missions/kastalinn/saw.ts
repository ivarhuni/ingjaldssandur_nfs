import { SawBench } from '../../joiner-saw'
import { ease, mix, smooth, type Step, type Yard } from './yard'

// Saga: a beam on two trestles and a long saw, Aron Máni at one end and Jói afi at
// the other. Four cuts, four pieces, and a heap of sawdust under each.

export const bench={x:66.6,z:-19.4} as const
export class SawStep implements Step {
  readonly saw:SawBench
  private end=0
  private close=0
  /** The saw is put down: each goes to his next place. */
  leave?:(dt:number)=>void
  constructor(private readonly y:Yard) {
    const floor=y.ground(bench.x,bench.z)
    this.saw=new SawBench(y.hut.timber,y.shelf,{...bench,floor,yaw:0,marks:[1.86,1.42,.98,.54],kind:'pine',seed:5},(b,hard)=>{y.noise?.board(b.size.x,hard,y.pan(b.at))})
    this.saw.dust=(x,yy,z,vx,vy,vz,much)=>{
      if(Math.random()<much*5)y.fx.puff(x,yy,z,vx,vy,vz,.07+.06*Math.random(),.7,0xf0d3a2,.35)
      for(let i=0;i<3;i++)if(Math.random()<much*20)y.fx.grain(5,x,yy,z,vx*(.4+Math.random()*.9)+(Math.random()-.5)*.4,vy-Math.random()*.3,vz*(.4+Math.random()*.9)+(Math.random()-.5)*.3,.007,0xf0cf98,6)
    }
    y.hut.root.add(this.saw.root)
  }
  enter() {this.end=0;this.y.hut.bare();this.y.ask('saga')}
  update(dt:number) {
    const {y,saw}=this
    saw.pull(dt,this.end?0:y.hold*.84)
    saw.update(dt,y.noise)
    if(saw.done&&!this.end){this.end=.001;y.rest();y.noise?.done()}
    if(this.end)this.end+=dt
    // Aron stands on the far side of the beam and looks into the lens.
    if(this.end>.8)this.leave?.(dt);else {saw.man(1,y.aron,dt);saw.man(0,y.joi,dt)}
    this.close+=((saw.cutting?smooth(saw.depth,.1,.8):0)-this.close)*ease(1.2,dt)
    const p=saw.world(saw.at,0,0), k=this.close, floor=saw.place.floor
    y.view(p.x+mix(4.3,3.9,k),floor+1.65,p.z+mix(2.5,2.2,k),p.x-.15,floor+.70,p.z-.05,mix(46,43,k),dt,2.4)
    return this.end>2
  }
  whole() {for(const b of this.saw.finish())b.moved()}
  dispose() {this.saw.dispose()}
}
