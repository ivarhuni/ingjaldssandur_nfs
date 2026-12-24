import { MathUtils, Vector3 } from 'three'
import type { FieldContext } from './field'
import { filmFocus, focusNext } from './focus'
import type { StoryId } from './story-book'
import type { StoryPlay } from './story-play'
import type { VehicleModel } from './types'
import type { makeStoryVehicle } from './story-machinery'
import { makeStoryActors } from './story-actors'
import { feedRack } from './story-racks'
import { storyCall } from './handset'
import { fieldRadio } from './field-radio'
import { logbook, startingFlag } from './story-cinema-props'

// Two marks per chapter in the same east / south frame as Road 624.
// These are staging choices. They sit outside the driving goals so a
// different approach to a parking space cannot put the car on the actors.
const lenses={
  level:{lift:1.06,range:4.12,side:-.23,focus:.21},
  low:{lift:.77,range:4.37,side:.46,focus:.52},
  high:{lift:1.64,range:4.54,side:-.62,focus:.42},
  near:{lift:1.21,range:3.98,side:.33,focus:.29},
  wide:{lift:1.19,range:4.93,side:.16,focus:.66},
} as const
// Leave room between the task badge and the dialogue panel. At Hraun
// Aron is downhill of Jói. Angle past the parked sled on their left.
const portrait={opening:.61,reaction:.97,range:3.27,aim:0}
// Gauja's flag is close first. Then one picture to the end: both whole, Aron with the flag at his side.
const snowFlag={opening:.81,reaction:.86,range:5.1,aim:.42}
// Long enough for Aron's mitten to close round the pole in full view.
const flagTime=3.1
// At the bridge both are whole beside the plate, and the flag has room on the right.
const rallyFlag={opening:.69,reaction:1,range:4.15,aim:-.25}
// Adda Langamma's second closing line at the rally is about the last page. That
// insert opens on the caption cue, not on the shot clock, so a slow or
// missing clip, voice off, a skip or a pause can't show it early or late.
const lastPage:Partial<Record<StoryId,number>>={rally:1}
type Mark = readonly [x:number,z:number,yaw:number,lens:keyof typeof lenses]
const marks:Record<StoryId,readonly [Mark,Mark]>={
  sheep:[[-4.2,5.9,.16,'level'],[19,-4.5,-1.58,'high']],
  mow:[[16,3.6,-.63,'low'],[54,10,-1.96,'wide']],
  rake:[[25.9,5.3,.85,'high'],[51,24,-1.3,'near']],
  bale:[[24.7,4.8,.97,'wide'],[84,47,-.16,'level']],
  wrap:[[17.1,3.5,-.07,'near'],[12.9,-4.1,-.28,'high']],
  rubbish:[[-1035,-2588,-.97,'high'],[-895,-2559,-.41,'low']],
  feed:[[13,-4,-.38,'wide'],[65.6,1.7,-Math.PI/2,'level']],
  bonfire:[[-628,-766,-.24,'low'],[-693.68,-705.78,.775,'near']],
  snowmobile:[[60.5,708.5,-1.87,'high'],[50,694,-.16,'low']],
  rally:[[108,251,.1,'level'],[-915.5,-2426,-.86,'wide']],
}

type Position = {x:number,z:number}
function offset(x:number,z:number,yaw:number,across:number,along:number) {
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return {x:x+across*c+along*s,z:z-across*s+along*c}
}

// The subjects are already in the live chapter. Track a point on the
// parked model for machinery, and use the original goal for work sites.
function subject(story:StoryPlay,model:VehicleModel,outro:boolean) {
  const first=story.route[0][0], destination=story.route.at(-1)![0]
  const car=model.root.position, a=model.root.rotation.y
  const [x,z,yaw]=marks[story.chapter.id][outro?1:0]
  const hitch=(distance:number)=>offset(car.x,car.z,a,0,distance)
  function shot(point:Position,focus:number,yaw:number,range:number,height:number,fov:number,travel:number) {
    return {point,focus,yaw,range,height,fov,travel}
  }
  const site=(x:number,z:number)=>({x,z})
  switch(story.chapter.id) {
    case 'sheep':return outro
      ? shot(site(destination.x-2.25,destination.z-6.4),.15,.28,8.5,2.65,37,1.6)
      : shot(site(first.x,first.z+3.75),.36,-.72,3.8,1.08,38,.79)
    case 'mow':return outro
      ? shot(site(77,24),-5,-1.22,49,42,38,6)
      : shot(site(first.x+3,first.z),.23,-1.05,5.7,.96,37,1.48)
    case 'rake':return outro
      ? shot(site(first.x+5,first.z),-.17,-1.45,10,2.2,37,1.83)
      : shot(hitch(3.05),.12,a+.57,6.5,2.08,38,-1.65)
    case 'bale':return outro
      ? shot(first,.41,.58,3.94,1.05,36,-1.17)
      : shot(hitch(4.32),.66,a+.56,6.49,1.61,41,1.16)
    case 'wrap':return outro
      ? shot(site(17,-6),1.66,1.19,3.95,2.46,38,-1.29)
      : shot(hitch(4),.58,a-.72,5.78,2.18,41,-1.36)
    case 'rubbish':return outro
      ? shot(site(destination.x,destination.z+4.3),.95,.97,7.33,4.45,36,1.62)
      : shot(hitch(1.93),.92,a-.46,3.44,2.32,32,.82)
    case 'feed':{
      if(!outro)return shot(site(first.x-7,first.z-6),1.19,.66,5.43,2.16,39,1.05)
      // One picture to the end: Kolla at the hay on the left, the two of them whole on the right.
      const rack=feedRack(story.route[1][0],0)
      return shot(site(rack.x,rack.z+1.9),.93,yaw,6.7,1.7,36,.7)
    }
    case 'bonfire':return outro
      ? shot(site(destination.x-17,destination.z-12),1.43,.96,15.75,2.7,37,-2.57)
      : shot(first,.27,-.55,3.9,1.37,37,.91)
    case 'snowmobile':return outro
      ? shot(offset(x,z,yaw,1,.12),1.31,yaw,2.43,1.42,35,.58)
      : shot(car,.23,a-2.26,4.96,1.11,36,1.52)
    case 'rally':return outro
      ? shot(offset(x,z,yaw,1.54,.11),.645,yaw,.78,2.04,35,.13)
      : shot(car,.3,a-2.32,6.7,1.06,38,-1.67)
  }
}

// A cut on Aron's point, a moving detail shot, then the shared reaction.
// The parent passes simulation time only. Holding a line, pausing, skipping
// or changing speaker never restarts the gesture or advances the story.
export class StoryCinema {
  private readonly actors
  private listen=0
  private readonly riders
  private readonly flag
  private readonly book
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private time=0
  private page=0
  private turned=false
  private closeRig=false
  private insert?:ReturnType<typeof subject>
  private phase?:'intro'|'outro'

  constructor(private ctx:FieldContext,private story:StoryPlay,private model:ReturnType<typeof makeStoryVehicle>) {
    const id=story.chapter.id
    this.actors=makeStoryActors(id==='rally'?fieldRadio():undefined,id)
    ctx.root.add(this.actors.root)
    if(id==='snowmobile'||id==='rally') {
      this.flag={...startingFlag(),grip:{x:.83,y:0,z:.12,lean:0,hold:0}}
      this.actors.root.add(this.flag.root)
    }
    if(id==='sheep'||id==='rally') {
      this.book=logbook(id==='rally')
      this.actors.root.add(this.book.root)
    }
    this.riders=story.chapter.id==='snowmobile'?
      ['Jói','Aron Máni'].map(name=>model.root.getObjectByName(name)!):[]
  }

  hide() {
    this.actors.root.visible=false
    if(this.closeRig)this.model.root.visible=true
    this.closeRig=false
    if(this.phase==='intro')this.model.setLoad(0)
    for(const rider of this.riders)rider.visible=true
    this.phase=undefined
    this.turned=false
  }

  draw(dt:number,speed:number) {
    const {story,ctx,model,actors}=this
    const phase=story.phase
    if((phase!=='intro' && phase!=='outro')||speed!==0) {
      if(this.phase)this.hide()
      return false
    }
    const outro=phase==='outro'
    const [x,z,yaw,lens]=marks[story.chapter.id][outro?1:0]
    if(this.phase!==phase) {
      this.phase=phase
      this.time=0
      this.insert=subject(story,model,outro)
      actors.root.visible=true
      // A driver can reach the edge of a bay in reverse. Keep the long
      // trailer out of the shot if that would put it across the pair.
      const car=model.root.position
      this.closeRig=outro && model.root.visible && Math.hypot(car.x-x,car.z-z)<8.5
      if(this.closeRig)model.root.visible=false
      const y=ctx.ground(x,z)
      actors.root.position.set(x,y,z)
      actors.root.rotation.y=yaw
      for(const actor of [actors.joi,actors.aron]) {
        const foot=offset(x,z,yaw,actor.position.x,0)
        actor.position.y=ctx.ground(foot.x,foot.z)-y+.005
      }
      actors.ground(ctx.ground)
      if(this.flag) {
        const {grip}=this.flag
        const foot=offset(x,z,yaw,grip.x,grip.z)
        grip.y=ctx.ground(foot.x,foot.z)-y
        this.flag.root.position.set(grip.x,grip.y,grip.z)
        this.flag.root.visible=outro===(story.chapter.id==='snowmobile')
      }
      if(this.book) {
        const foot=offset(x,z,yaw,1.54,.11)
        this.book.root.position.set(1.54,ctx.ground(foot.x,foot.z)-y,.11)
        this.book.root.visible=outro
      }
      for(const rider of this.riders)rider.visible=false
    } else this.time=Math.min(6.4,this.time+dt)
    const id=story.chapter.id
    const line=outro?lastPage[id]:undefined
    const cue=story.cue
    const turned=line!==undefined && cue.phase==='outro' && cue.index>=line
    this.page=turned && this.turned?Math.min(2.1,this.page+dt):0
    this.turned=turned
    this.book?.turn(turned)
    // Without a timed insert the gesture cuts straight to the reaction,
    // so the cheer lands inside the first line.
    const t=line!==undefined && this.time>=2.1?Math.min(6.4,this.time+2.1):this.time
    if(story.chapter.id==='rally') {
      const toEar=storyCall(story)
      this.listen=MathUtils.clamp(this.listen+dt*(toEar?1.95:-1.75),0,1)
    }
    // Aron takes the planted flag at Hraun, then sets it upright at the
    // rally. Sample the same pivot for the hand and pole, even after a skip.
    const flag=this.flag?.root.visible?this.flag:undefined
    if(flag) {
      const {grip}=flag
      grip.hold=outro?MathUtils.smoothstep(t,1.1,1.5):1-MathUtils.smoothstep(t,1.62,2.08)
      grip.lean=Math.PI/18*(outro?MathUtils.smoothstep(t,4.2,5.34):1-MathUtils.smoothstep(t,1.11,1.6))
      flag.root.rotation.z=grip.lean
      flag.pose(Math.min(5.8,t))
    }
    actors.pose(t,outro,true,MathUtils.smoothstep(this.listen,0,1),flag?.grip)
    const together=outro && id==='feed'
    const handed=outro && id==='snowmobile'
    const detail=together||(handed?t<flagTime:line===undefined?t>=2.1&&t<4.2:turned)
    // Demonstrate the implement without changing cargo or completing
    // work. Leave the finished roll on display through their reaction.
    if(!outro && (id==='rake'||id==='bale'||id==='wrap'))model.setLoad(MathUtils.smoothstep(t,2.1,4.2))
    actors.joi.visible=actors.aron.visible=!detail||together
    if(detail) {
      const {point,focus,yaw,range,height,fov,travel}=this.insert!
      // The last page holds until the family turns it.
      const u=together?MathUtils.smoothstep(t,0,5.8):handed?MathUtils.smoothstep(t,0,flagTime):line===undefined?MathUtils.smoothstep(t,2.1,4.2):MathUtils.smoothstep(this.page,0,2.1)
      const view=offset(point.x,point.z,yaw,travel*(u-.5),range*(1-.13*u))
      const h=ctx.ground(point.x,point.z)
      this.eye.set(view.x,Math.max(ctx.ground(view.x,view.z)+.48,h+height),view.z)
      this.aim.set(point.x,h+focus,point.z)
      focusNext(filmFocus(this.eye,this.aim,fov))
      ctx.draw(this.eye,this.aim,fov,dt,model)
    } else {
      const close=t>=4.2||handed
      const u=close?MathUtils.smoothstep(t,handed?flagTime:4.2,5.8):MathUtils.smoothstep(t,0,2.1)
      const {lift,range,side,focus}=lenses[lens]
      // Keep the eyeline, and let the first camera move make a little
      // space on the side of the frame that Aron points towards.
      const framing=flag?(outro?snowFlag:rallyFlag):portrait
      let across=close?-.93*side*(1-u)+.23:side*(1-.97*u)
      if(framing===snowFlag)across=.72-.3*u
      if(framing===rallyFlag&&!close)across-=.27
      const view=offset(x,z,yaw,across,close?framing.range-.18*u:range-.31*u)
      const look=offset(x,z,yaw,close?(handed?0:focus*.32)+framing.aim:focus+.17*u,0)
      const y=actors.root.position.y
      const height=close?1.14+.21*(lift-1):lift+(1.18-lift)*u*.54
      this.eye.set(view.x,Math.max(ctx.ground(view.x,view.z)+.49,y+height),view.z)
      this.aim.set(look.x,y+(close?framing.reaction:framing.opening+.08*u),look.z)
      focusNext(filmFocus(this.eye,this.aim,close?37:43))
      ctx.draw(this.eye,this.aim,close?37:43,dt,model)
    }
    return true
  }
}
