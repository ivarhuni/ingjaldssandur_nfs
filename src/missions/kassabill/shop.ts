import * as T from 'three'
import type { FieldContext } from '../../field'
import type { HeroAct } from '../../story-acting'
import { drawPart, mounts } from './art-cart'
import { clamp, mix } from './course'
import { stepOf, type FingerPaint } from './fingers'
import { bone, dice, empty, ink, leaf, Make, redPaint, sky, sun } from './kit'
import type { Place } from './place'
import type { Show } from './scene'
import { inSlot, keepShed, paints, partOf, slots, smears, type PartId, type Shed, type Slot } from './parts'

// The workshop on the tower. Finds hang on ropes from the roof and come to the
// front one after the other: take one, grandfather nails it on, give the car a
// colour, and then both hands in the paint. Whoever only waits gets there too.

type Step=Slot|'paint'|'hands'
export interface Press {go:boolean,item:boolean,left:boolean,right:boolean,held:boolean,steer:number,other:boolean}
const carZ=-6.4
const v0=new T.Vector3(), v1=new T.Vector3(), v2=new T.Vector3()
/** Seconds a find stays in front, and until the one in front is taken for whoever does nothing. */
const each=1.6, patience=15

export class Shop {
  /** What it takes to go: the steps of this visit. */
  private steps:Step[]=[]
  private at=0
  private choice=0
  private task:'pick'|'fly'|'nail'='pick'
  private taskAt=0
  private nails=0
  private struck=-9
  private still=0
  private readonly swing:T.Group
  private readonly finds=new Map<PartId,T.Group>()
  private readonly pots:T.Group[]=[]
  readonly eye=new T.Vector3()
  readonly gaze=new T.Vector3()
  fov=52
  rate=3
  constructor(private readonly show:Show,private readonly shed:Shed,readonly paint:FingerPaint,place:Place) {
    this.swing=empty('Finds on ropes',place.built.shed)
    this.hang()
    this.ribbons(place)
  }
  private get ctx():FieldContext {return this.show.ctx}
  private get step() {return this.steps[this.at]}
  /** How much of the car is built, and the name of the find that hangs in front, for the strip. */
  get done() {return this.at}
  get total() {return this.steps.length}
  get find() {const {step}=this;return step&&step!=='paint'&&step!=='hands'&&this.task==='pick'?partOf(inSlot(step)[this.choice].id)!.name():undefined}

  // ---------- what hangs on the ropes ----------
  private rope(into:T.Group,from:number) {const rope=new Make(this.show.shelf);rope.bar('cloth',.012,[0,from,0],[0,1.6,0],0xf2e2b4);rope.done('Rope',into,false)}
  private hang() {
    const {show:{shelf},swing}=this
    for(const slot of slots)for(const part of inSlot(slot)) {
      const g=empty('Find '+part.id,swing), model=drawPart(shelf,part.id,paints[this.shed.paint]), box=new T.Box3().setFromObject(model), c=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3())
      const k=.74/Math.max(size.x,size.y*1.05,size.z*.8)
      model.position.copy(c).multiplyScalar(-k);model.scale.setScalar(k)
      this.rope(g,size.y*k/2)
      g.add(model);g.visible=false
      this.finds.set(part.id,g)
    }
    paints.forEach((tint,i)=>{
      const g=empty('Paint '+i,swing), m=new Make(shelf)
      m.turned('metal',[[0,0],[.2,0],[.2,.36],[.18,.37]],{at:[0,-.18,0],tint:0xb9c3c9},22);m.turned('paint',[[.195,.27],[.19,.33],[0,.33]],{at:[0,-.18,0],tint},22);m.ring('paint',.2,.018,[0,.18,0],tint,[Math.PI/2,0,0],24)
      m.pipe('metal',.009,[[-.2,.16,0],[-.14,.42,0],[0,.5,0],[.14,.42,0],[.2,.16,0]],0x8d979d,20)
      for(let k=0;k<4;k++)m.ball('paint',[.03,.09+.03*(k%2),.02],[.2*Math.sin(k*1.4),.09-.03*(k%2),.2*Math.cos(k*1.4)],tint)
      m.done('Pot',g);g.visible=false;this.pots.push(g)
    })
  }
  /** Every win hangs a rosette over the bench. */
  private ribbons(place:Place) {
    const {shed}=this, roll=dice(19), n=Math.min(12,shed.wins)
    if(!n)return
    const m=new Make(this.show.shelf)
    for(let i=0;i<n;i++) {
      const z=-1.6-i*.46-.06*roll(), y=2.2+.16*(i%2), x=-4.56, tint=[redPaint,sky,sun,leaf][i%4]
      for(let k=0;k<12;k++) {const a=k/12*Math.PI*2;m.ball('cloth',[.02,.045,.045],[x,y+.09*Math.sin(a),z+.09*Math.cos(a)],tint)}
      m.ball('cloth',[.03,.075,.075],[x+.02,y,z],bone);m.box('paint',[.012,.07,.02],[x+.052,y,z],ink)
      for(const s of [-1,1])m.sheet('cloth',1,3,(u,v)=>[x+.01,y-.08-v*.26,z+s*(.03+.05*v)+(u-.5)*.05],tint)
    }
    m.done('Rosettes',place.built.shed)
  }

  // ---------- the visit ----------
  open() {
    this.steps=[...slots,'paint','hands']
    this.at=0;this.still=0;this.waits=true
    this.start()
  }
  close() {
    for(const list of [this.finds.values(),this.pots])for(const g of list)g.visible=false
    this.steps=[]
  }
  private held=0
  /** Seconds since the find in front changed, and whether he has yet to press for the first time. */
  private shown=0
  private waits=true
  private start() {
    const {shed,step}=this
    this.task='pick';this.taskAt=0;this.nails=0;this.shown=0
    this.choice=step==='paint'?shed.paint:step==='hands'||!step?0:Math.max(0,inSlot(step).findIndex(p=>p.id===shed.build[step]))
    if(step==='body')this.show.say('pick')
    if(step==='hands')this.show.say('hands')
    this.touch=undefined;this.slaps=0
  }
  private get list() {
    const {step}=this
    return !step||step==='hands'?[]:step==='paint'?this.pots:inSlot(step).map(p=>this.finds.get(p.id)!)
  }
  private place(x:number,y:number,z:number,out:T.Vector3) {return this.swing.parent!.localToWorld(out.set(x,y,z))}

  /** The two of them beside the car, in the film and at the bench. */
  crew(dt:number,joy:number) {
    const {crew,built:{shed},model}=this.show, t=this.show.t, hands=this.step==='hands'
    if(crew.aron.parent!==shed)crew.leave(shed)
    shed.updateMatrixWorld()
    const hit=this.task==='nail'&&!!this.step&&this.step!=='paint'&&!hands
    crew.hammer.visible=hit
    if(hands)this.paintingCrew(dt)
    else {
      // Behind the car, one on either side: nobody stands before it.
      crew.aron.position.set(-1.7,0,-5.6);crew.aron.rotation.set(0,Math.PI*1.04,0)
      crew.afi.position.set(1.15,0,-5.2);crew.afi.rotation.set(0,-Math.PI*.73,0)
      const glad:HeroAct[]=joy>0?[{who:'aron',t:t-(1.1-joy),do:'hop',face:'grin'}]:[]
      crew.act(crew.pair.aron,[{who:'aron',t:-3,do:'glance',face:'grin'},...glad],t,undefined,p=>{p.pitch-=.12;p.eyePitch-=.1})
      crew.act(crew.pair.joi,[{who:'joi',t:-3,do:'glance',face:'smile'}],t,undefined,p=>{
        if(!hit)return
        const k=clamp(1-(t-this.struck)*5,0,1)
        p.lean+=.3+.16*k;p.hands[0].layers.push({shape:{of:'chest',at:[-14,mix(26,-10,k),40],by:'fist',fingers:[.3,.3,1],palm:[1,-.2,0],elbow:[-1,-.6,-.2],curl:[.8,1,1,1,1]},w:1});p.hands[0].curl=[.8,1,1,1,1]
      })
    }
    model.root.position.copy(this.place(0,0,carZ,v2));model.root.rotation.set(0,shed.rotation.y,0)
  }

  /** One frame at the bench. True when the car is ready. */
  update(dt:number,press:Press,joy:number):boolean {
    const {show}=this, {hud,noise,model}=show
    this.taskAt+=dt
    this.still=press.go||press.item||press.left||press.right||press.held||press.other?0:this.still+dt
    if(press.go||press.item||press.other)this.waits=false
    // Whoever keeps the key down builds along too, in a steady beat.
    const was=this.held;this.held=press.held?was+dt:0
    const again=press.held&&Math.floor(this.held/1.3)>Math.floor(was/1.3)
    this.crew(dt,joy)
    model.shake(dt,{v:0,lean:0,rattle:0,air:false,open:0,psi:0,brake:0,snow:false,hold:false},0)
    const {step,list}=this, n=list.length, take=press.go||press.item||press.other||again
    if(!step)return true
    if(step==='hands')return this.paintWithHands(dt,press)
    if(this.task==='pick') {
      // The next one comes to the front by itself; whoever steers brings it sooner.
      this.shown+=dt
      const turn=press.left?-1:press.right||this.shown>each?1:0
      if(turn){this.choice=(this.choice+n+turn)%n;this.shown=0}
      if(this.waits||this.still>6)hud.hint(this.still>6)
      if(this.taskAt>.35&&take||this.still>patience&&this.taskAt>each*1.2) {
        this.task='fly';this.taskAt=0
        this.choose()
        show.cheer(1.1)
      }
    } else if(this.task==='fly') {
      if(this.taskAt>.6)this.arrive()
    } else {
      // Three nails, one every half second: grandfather drives them himself.
      const nailed=step!=='paint'
      if(nailed&&this.nails<3&&this.taskAt>.5) {
        this.taskAt=0;this.nails++;this.struck=show.t
        noise.play('thunk',.8,{gap:.01,pitch:1});model.jolt(2.2)
        const p=model.slot[step].getWorldPosition(v0);for(let i=0;i<5;i++)show.fx.puff(p.x,p.y+.2,p.z,Math.random()-.5,.6,Math.random()-.5,.09,.4,0xffe2a0,.8)
      }
      if(nailed?this.nails>=3&&this.taskAt>.3:this.taskAt>1) {
        this.at++
        this.start()
      }
    }
    this.arrange(dt,list,step)
    this.look()
    return false
  }
  /** Where the lens stands before the bench: the car fills a third of the picture. */
  look() {this.place(1.5,1.5,-9.4,this.eye);this.place(-.55,.92,-6.5,this.gaze);this.fov=52;this.rate=3}
  private choose() {
    const {shed,step}=this
    if(step==='paint')shed.paint=this.choice
    else if(step&&step!=='hands'){
      const {id}=inSlot(step)[this.choice]
      shed.build={...shed.build,[step]:id}
      this.ctx.say?.('kassabill-part-'+id)
    }
  }
  private arrive() {
    const {show:{model,fx,noise},shed,step}=this, from=model.root.position, tint=paints[shed.paint]
    if(step==='paint') {
      model.dress(shed.build,tint)
      for(let i=0;i<26;i++){const a=i*2.4;fx.puff(from.x+Math.cos(a)*.7,from.y+.6+.5*Math.random(),from.z+Math.sin(a)*.9,Math.cos(a)*1.6,1+Math.random(),Math.sin(a)*1.6,.32,.8,tint,.8)}
      noise.play('thump',.8,{gap:.01});model.jolt(3)
    }
    else if(step&&step!=='hands') {
      model.wear(step,shed.build[step],tint);model.jolt(4)
      noise.play('thump',.8,{gap:.01})
      fx.burst('planks',from.x,from.y+.05,from.z,2,0,0,10)
    }
    this.task='nail';this.nails=0;this.taskAt=0
  }
  /** The find in front hangs beside the car, as high as it is; the others wait small behind. */
  private arrange(dt:number,list:readonly T.Group[],step:Step) {
    const n=list.length, k=1-Math.exp(-dt*9)
    for(const all of [this.finds.values(),this.pots])for(const g of all)if(g.visible&&!list.includes(g))g.visible=false
    const target:readonly [number,number,number]=step==='paint'?[0,1.6,-6.5]:[mounts[step as Slot][0],mounts[step as Slot][1]+.25,carZ+mounts[step as Slot][2]]
    list.forEach((g,i)=>{
      const on=i===this.choice, away=this.task!=='pick', u=((i-this.choice+n)%n-1)/Math.max(1,n-2)
      const goal=on?v0.set(-1.35,1,-7.2):v0.set(mix(-1.75,-3.5,u),1.95,mix(-4.2,-5.4,u))
      if(!g.visible){g.visible=!away;g.position.set(goal.x,3.4,goal.z);g.scale.setScalar(1)}
      if(away&&on&&this.task==='fly') {
        const u=clamp(this.taskAt/.6,0,1)
        g.position.set(mix(goal.x,target[0],u),mix(goal.y,target[1],u)+.7*Math.sin(Math.PI*u),mix(goal.z,target[2],u));g.rotation.z=step==='paint'?-u*2.2:0
      } else if(away&&on)g.visible=false
      else {g.position.x+=(goal.x-g.position.x)*k;g.position.y+=((away?3.6:goal.y)-g.position.y)*k*(away?.5:1);g.position.z+=(goal.z-g.position.z)*k;g.rotation.z=0;if(away&&g.position.y>3.4)g.visible=false}
      const s=on&&!away?1.12:.6;g.scale.setScalar(g.scale.x+(s-g.scale.x)*k)
      g.rotation.y=.6
    })
  }

  // ---------- both hands in the paint ----------
  private hand={z:-.4,y:.3}
  private touch?:{since:number,line:boolean,z:number,y:number,tint:number}
  private slaps=0
  private tint=0
  private afiAt=0
  private afiHand={z:.3,y:.3}
  private reachOut=0
  private nextTint() {
    // Never the colour of the car itself.
    this.tint=(this.tint+1)%smears.length
    if(this.tint===this.shed.paint)this.tint=(this.tint+1)%smears.length
    return this.tint
  }
  private paintWithHands(dt:number,press:Press) {
    const {show,hand}=this, {hud}=show
    const helped=this.still>5, wants=press.held||helped&&(this.still%1.1)<.3, fresh=press.go||press.item||press.held||helped&&Math.floor(this.still/1.1)!==Math.floor((this.still-dt)/1.1)
    // The hand wanders by itself; whoever steers takes it along.
    const away=Math.abs(press.steer)>.15
    hand.z=clamp(hand.z+(away?press.steer*1.25:.42*Math.cos(show.t*.9))*dt,-.62,.66)
    hand.y=.27+.15*Math.sin(show.t*(this.touch?3.1:1.7))
    if(fresh&&!this.touch) {
      const tint=this.nextTint(), at=stepOf(hand.z,hand.y)
      this.touch={since:show.t,line:false,z:hand.z,y:hand.y,tint}
      this.paint.add([0,1,tint,...at]);this.slaps++;this.reachOut=1
      this.splash(-1,hand.z,hand.y,tint)
    }
    if(this.touch) {
      const {touch}=this
      if(!wants&&show.t-touch.since>.12)this.touch=undefined
      else if(show.t-touch.since>.26&&Math.hypot(hand.z-touch.z,hand.y-touch.y)>.035) {
        const at=stepOf(hand.z,hand.y)
        if(!touch.line){touch.line=true;this.paint.add([0,0,touch.tint,...stepOf(touch.z,touch.y),...at])}
        else this.paint.stretch(at)
        touch.z=hand.z;touch.y=hand.y
      }
    }
    // Grandfather paints the other side: with his own button, or when he cannot help it.
    this.afiAt+=dt
    if(press.other||this.afiAt>1.9) {
      this.afiAt=0
      this.afiHand={z:-.6+1.2*((this.slaps*.37+show.t*.21)%1),y:.2+.18*((this.slaps*.61)%1)}
      const tint=(this.tint+3)%smears.length
      this.paint.add([1,2,tint===this.shed.paint?6:tint,...stepOf(this.afiHand.z,this.afiHand.y)])
      this.splash(1,this.afiHand.z,this.afiHand.y,tint,press.other)
    }
    this.reachOut=Math.max(this.touch?1:0,this.reachOut-dt*2.2)
    if(!this.slaps)hud.hint(this.still>4)
    // Out on the side of the car, low, with the paint wet in the sun.
    this.place(-3.2,1.34,carZ-1.75+hand.z*.35,this.eye);this.place(-.3,.72,carZ+.05+hand.z*.3,this.gaze);this.fov=44;this.rate=4
    const all=this.taskAt>13||this.slaps>=9&&!this.touch
    if(!all)return false
    keepShed(this.shed);show.cheer(1.3)
    return true
  }
  private splash(side:number,z:number,y:number,tint:number,heard=true) {
    const {show}=this, p=show.model.root.localToWorld(v1.set(side*.46,.45+y,z-.12)), c=smears[tint]
    if(heard)show.noise.play('plip',.5,{gap:.02,pitch:1})
    show.model.jolt(1.2)
    for(let i=0;i<9;i++)show.fx.puff(p.x,p.y,p.z,(Math.random()-.5)*1.6,Math.random()*1.4,(Math.random()-.5)*1.6,.05+.04*Math.random(),.4,c,.95)
  }
  private paintingCrew(dt:number) {
    const {show:{crew,t},hand,afiHand}=this, slap=this.reachOut
    void dt
    // Each walks along beside his own side of the car with one hand on it.
    crew.aron.position.set(-.86,0,carZ+hand.z+.1);crew.aron.rotation.set(0,Math.PI/2+.34,0)
    crew.afi.position.set(1.12,0,carZ+afiHand.z+.12);crew.afi.rotation.set(0,-Math.PI/2-.1,0)
    const lift=(hand.y-.27)*60
    crew.act(crew.pair.aron,[{who:'aron',t:-3,do:'glance',face:'grin'}],t,undefined,p=>{
      p.lean+=.13+.08*slap;p.pitch-=.05;p.yaw+=.12
      // The hand nearest to the lens does the work, flat on the tin.
      const near=mix(24,38,slap)
      p.hands[1].layers.push({shape:{of:'chest',at:[14,30+lift*.6,near],by:'palm',fingers:[0,1,.25],palm:[0,.1,1],elbow:[1,-.7,-.2],curl:[.05,.02,.02,.02,.05]},w:1});p.hands[1].curl=[.05,.02,.02,.02,.05]
      p.hands[0].layers.push({shape:{of:'chest',at:[-15,12,17],by:'palm',fingers:[-.2,1,.2],palm:[0,0,1],elbow:[-1,-.6,-.2],curl:[.1,.05,.05,.05,.1]},w:1});p.hands[0].curl=[.1,.05,.05,.05,.1]
    })
    const push=clamp(1-this.afiAt*2.2,0,1)
    crew.act(crew.pair.joi,[{who:'joi',t:-3,do:'glance',face:'grin'}],t,undefined,p=>{
      p.lean+=.34+.12*push
      p.hands[0].layers.push({shape:{of:'chest',at:[-6,-20,mix(26,42,push)],by:'palm',fingers:[0,.9,.4],palm:[0,.2,1],elbow:[-1,-.5,-.2],curl:[.05,.02,.02,.02,.05]},w:1});p.hands[0].curl=[.05,.02,.02,.02,.05]
    })
  }
}
