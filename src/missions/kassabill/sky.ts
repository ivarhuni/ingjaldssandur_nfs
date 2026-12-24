import * as T from 'three'
import { smooth } from './course'
import { bone, empty, leaf, Make, redPaint, sky, sun } from './kit'
import type { Show } from './scene'

// Over the river: three hoops of hay rope that hang from balloons, and the
// seeds of the cotton grass on the warm wind.

interface Hoop {s:number,d:number,y:number,root:T.Group,balloons:T.Group,done:number}
const v0=new T.Vector3()

export class Sky {
  private readonly hoops:Hoop[]=[]
  private readonly group:T.Group
  private t=0
  private was=0
  constructor(private readonly show:Show) {
    this.group=empty('Hoops in the sky',show.ctx.root)
    const {course,shelf}=show, g=course.flight, n=Math.max(3,Math.round((g.to-g.from-90)/62))
    for(let i=0;i<n;i++) {
      const s=g.from+46+i*(g.to-g.from-100)/Math.max(1,n-1)
      // None while the lens is on its way round.
      if(this.turn(s)>0||this.turn(s-12)>0)continue
      const d=i===0||i===n-1?0:5.4*Math.sin(i*2.1), y=course.glide(s)+.9+(i%2?1.1:0), p=course.spot(s,d), w=course.way(s)
      const root=empty('Hoop',this.group,p.x,y,p.z), m=new Make(shelf), b=empty('Balloons',root), k=new Make(shelf)
      root.rotation.y=-Math.atan2(w.x,-w.z)
      m.ring('hay',2.5,.13,[0,0,0],0xffe9a8,[0,0,0],40)
      for(let j=0;j<18;j++) {const a=j/18*Math.PI*2, tint=[redPaint,sun,sky,leaf,bone][j%5];m.sheet('cloth',1,2,(u,v)=>[Math.sin(a+(u-.5)*.13)*(2.62+v*.42*(1-Math.abs(u-.5))),Math.cos(a+(u-.5)*.13)*(2.62+v*.42*(1-Math.abs(u-.5))),.05*Math.sin(v*4)],tint)}
      ;[[-.95,redPaint],[0,sun],[.95,sky]].forEach(([x,tint],j)=>{const y0=4.5+(j===1?.7:0);k.ball('paint',[.52,.64,.52],[x as number,y0,0],tint as number);k.ball('paint',[.07,.05,.07],[x as number,y0-.66,0],tint as number);k.bar('cloth',.012,[x as number,y0-.68,0],[(x as number)*.6,2.5,0],0xf2e2b4,.012,5)})
      m.done('Hay hoop',root,false);k.done('Three balloons',b,false)
      this.hoops.push({s,d,y,root,balloons:b,done:0})
    }
  }
  reset() {for(const h of this.hoops){h.done=0;h.balloons.position.set(0,0,0);h.root.visible=true}}
  /** Metres to the right where the next hoop hangs, for a helping wind. */
  next(s:number) {return this.hoops.find(h=>h.s>s+2)?.d}

  update(dt:number,flying:boolean) {
    const {show}=this, {cart,course,noise,fx}=show
    this.t+=dt
    const near=cart.s>course.flight.from-260&&cart.s<course.flight.to+140
    this.group.visible=near
    if(near)for(const h of this.hoops) {
      const i=this.hoops.indexOf(h)
      h.root.rotation.z=.07*Math.sin(this.t*1.1+i*2);h.root.position.y=h.y+.25*Math.sin(this.t*.9+i)
      if(h.done){h.done+=dt;h.balloons.position.y+=dt*(3+h.done*2);h.balloons.rotation.y+=dt;h.root.position.y-=Math.max(0,h.done-.6)**2*4;h.root.scale.setScalar(1+.35*Math.max(0,1-Math.abs(h.done-.18)*6));if(h.done>3)h.root.visible=false}
      else if(flying&&this.was<h.s&&cart.s>=h.s) {
        if(Math.hypot(cart.d-h.d,cart.y+.8-h.root.position.y)<2.75) {
          h.done=.001;cart.v=Math.min(36,cart.v+2.5)
          noise.play('gust',.6,{gap:0,pitch:1});show.cheer(.9)
          for(let k=0;k<20;k++){const a=k/20*6.283;h.root.localToWorld(v0.set(Math.sin(a)*2.5,Math.cos(a)*2.5,0));fx.puff(v0.x,v0.y,v0.z,(Math.random()-.5)*3,(Math.random()-.5)*3,(Math.random()-.5)*3,.2,.8,[0xffffff,0xfff6df,0xffe9a8][k%3],.9)}
        }
      }
    }
    this.was=cart.s
    // Seeds of cotton grass drift by on the warm wind.
    if(flying)for(let k=0;k<2;k++) {const w=course.way(cart.s), p=show.model.root.position, side=(Math.random()-.5)*16;fx.puff(p.x+w.x*(9+Math.random()*14)-w.z*side,p.y+(Math.random()-.4)*8,p.z+w.z*(9+Math.random()*14)+w.x*side,w.x*3,.7,w.z*3,.045,2.2,0xffffff,.95)}
  }
  /** The lens goes round to look into the faces: 0 behind, 1 in front. */
  turn(s:number) {
    const g=this.show.course.flight, long=g.to-g.from, u=(s-g.from)/long, a=.4, b=a+Math.min(.3,96/long)
    return smooth(u,a,a+.1)*(1-smooth(u,b-.06,b+.06))
  }
}
