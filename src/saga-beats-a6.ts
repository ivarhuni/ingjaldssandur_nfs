import * as T from 'three'
import { cars, makeTune } from './cars'
import { guitar } from './cast-props'
import type { Christmas } from './christmas'
import { Company, leanOut, seats } from './cutscene-cast'
import { HoldToSkip } from './cutscene-seen'
import { settle } from './cutscene-set'
import { hash } from './cutscenes/hall-day-set'
import { Glows, Puffs } from './cutscenes/night-lights'
import type { FieldContext } from './field'
import { helicopter } from './flight-heli'
import { tr } from './i18n'
import { routeAt } from './plough-play'
import { storyCast, type StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { Kolla, kollaAt, track } from './kolla-ghost'
import type { Plough } from './plough'
import type { BeatContext, SagaUnit } from './saga-beats'
import { pursuit } from './sheep-pursuit'
import { tracks } from './snow-tracks'
import type { Story } from './story'
import { Parts, dark, ivory, pivot, red, steel, yellow } from './story-machinery-parts'
import { makeSnowmobile } from './story-machinery-snowmobile'
import type { Trailride } from './trailride'
import type { ValleyDrive } from './valley-drive'
import { makeVehicle } from './vehicle'

const smooth=T.MathUtils.smoothstep
const car=(id:'rover'|'corolla'|'massey'|'massey-rod')=>{
  const spec=cars.find(c=>c.id===id)!
  return makeVehicle(spec,makeTune(spec))
}
// On-road lines are queued by id. Give the room lines and sung answer
// the same bilingual lower third while the normal mission HUD rests.
const translations:Record<string,string>={
  's08-mid-1':'At Hraun we drive even when it snows. Do you dare?',
  's08-mid-2':'The missing bulbs! Kolla had them the whole time.',
  's09-mid-1':'Now Kolla may have my spare wheel.',
  's09-mid-2':'Fálki is taking the sled up to the pass. Hold on tight!',
  's09-mid-3':'I wrote three songs while I waited!',
  's09-mid-4':'Gauja and I will light your way down. Follow the torches!',
  'visa-ghost-sigurvins':'Evening walks the ancient dale, my guitar is ringing. Cold the glow around the hall: maybe it wants cream!',
}
function subtitle(ctx:FieldContext,id:string,onRoad=false){
  const clip=storyVoiceClips[id],host=ctx.hud.parentElement
  if(!clip||!host)return
  const box=document.createElement('div'),name=document.createElement('strong'),words=document.createElement('span')
  box.style.cssText='position:absolute;bottom:2.6%;left:50%;transform:translateX(-50%);background:#091624ed;border-radius:.6em;padding:.42em 1.4em;color:white;text-align:center;pointer-events:none;z-index:4;font:600 min(2.75vh,2.1vw)/1.18 Barlow,sans-serif;width:max-content;max-width:66%'
  // The valley hints and the trail fuel gauge stay live during the two radio calls.
  if(onRoad)box.style.bottom='max(13vh, calc(3vh + 44px))'
  name.style.cssText='display:block;color:#ffdda1;font-size:.78em;letter-spacing:.04em'
  name.textContent=storyCast[clip.speaker as StorySpeaker].name
  box.append(name,words)
  box.hidden=true
  host.append(box)
  const lyrics=tr(translations[id],clip.text).split(/(?<=\.) (?=Köld|Cold)/)
  return {frame(age:number){
    box.hidden=age<0||age>clip.duration+.14
    const next=lyrics[lyrics.length>1&&age>clip.duration*.52?1:0]
    if(words.textContent!==next)words.textContent=next
  },remove:()=>box.remove()}
}

type Draw=(t:number,eye:T.Vector3,aim:T.Vector3)=>number
type Unit=Required<Pick<BeatContext,'field'|'ctx'|'say'>>

// A beat borrows the mission's field. It neither replaces its camera after
// the cut nor advances its physics while the cast have the floor.
function interlude({ctx,field,say}:Unit,ready:()=>boolean,length:number,cue:string,make:(root:T.Group)=>Draw,delay=0,onEnter?:()=>()=>void) {
  const root=pivot(ctx.root,cue),eye=new T.Vector3(),aim=new T.Vector3()
  root.visible=false
  const show=make(root),line=subtitle(ctx,cue)
  const update=field.update.bind(field),advance=field.advance.bind(field),dispose=field.dispose.bind(field)
  const aron=new HoldToSkip(false),joi=new HoldToSkip(false)
  let elapsed=0,done=false,hidden=false,started=false
  let restore:(()=>void)|undefined
  const release=()=>{
    done=true
    line?.remove()
    if(!started||!root.visible)return
    restore?.()
    field.sagaBusy=root.visible=false
    ctx.hud.hidden=hidden
  }
  field.dispose=()=>{release();dispose()}
  field.advance=()=>started&&!done?release():advance()
  field.update=(dt,input)=>{
    if(done||!started&&!ready()){update(dt,input);return}
    if(!started){
      started=true
      restore=onEnter?.()
      hidden=ctx.hud.hidden
      field.sagaBusy=root.visible=ctx.hud.hidden=true
    }
    if(elapsed<=delay&&elapsed+dt>delay)say(cue)
    elapsed+=dt
    const pedals=ctx.heroPedals?.()
    // Driving straight into a cut with the accelerator down cannot skip it.
    if(elapsed>=length||input.item||aron.update(dt,pedals?.aron??input.throttle,elapsed)||
      joi.update(dt,pedals?.joi??0,elapsed)){release();return}
    line?.frame(elapsed-delay)
    const fov=show(elapsed,eye,aim)
    ctx.draw(eye,aim,fov,dt)
  }
}

function challenge(unit:Unit) {
  const {ctx,field}=unit,{run,story}=field as Story
  const {ground}=ctx
  let waiting=0
  const update=field.update.bind(field)
  field.update=(dt,input)=>{
    if(story.phase==='outro'&&story.lineIndex===story.chapter.outro.length-1)waiting+=dt
    update(dt,input)
  }
  interlude(unit,()=>waiting>=2.3,5.2,'s08-mid-1',root=>{
    const view=car('corolla'),cast=new Company(['halli'],ground)
    const halli=leanOut(view.root,'halli',cast.material,{side:.86,sill:1.03,ahead:.17})
    ctx.prepareVehicle?.(view)
    root.add(view.root)
    // The tangent at the end points straight at the arriving sled, even
    // when a player has taken a different line through the last flag.
    const r=4.7,span=2*Math.PI*r,powder=new Puffs(64,0xd7e8fa,'Kappi · lausamjöll')
    root.add(powder.mesh)
    const route=(s:number)=>{
      const angle=s/r+run.yaw,dx=Math.sin(run.yaw),dz=-Math.cos(run.yaw)
      return {x:run.x+dx*4.51+dz*r+Math.cos(angle)*r,z:run.z+dz*4.51-dx*r+Math.sin(angle)*r,yaw:angle+Math.PI}
    }
    const fraction=(t:number)=>{const u=Math.min(1,t/3.8);return u*(1.7-.7*u)}
    let ring:ReturnType<typeof tracks>|undefined,last=0
    return (t,eye,aim)=>{
      if(!ring){
        ring=tracks(ground,route,span)
        root.add(ring.root)
      }
      const f=fraction(t),u=smooth(t,1.75,4.14),at=route(f*span)
      settle(view,ground,at.x,at.z,at.yaw)
      view.update(t-last,9*(1-smooth(t,3.36,3.8)),.56*(1-u),f>=1,false,true)
      last=t
      halli.play(t,[{do:'wave',t:3.7,dur:1.18}])
      ring.draw(f)
      let count=0
      for(let i=0;i<powder.capacity;i++){
        const age=(t+hash(i)*.68)%.68,born=t-age
        if(born<0||born>3.78)continue
        const a=route(fraction(born)*span),right=(i%2?1:-1)*.74-age*1.23,back=1.18+age*(.9+hash(i+6))
        const x=a.x-back*Math.sin(a.yaw)+right*Math.cos(a.yaw),z=a.z+back*Math.cos(a.yaw)+right*Math.sin(a.yaw)
        const h=.08+age*(1.2+2.1*hash(i+2))-3.2*age*age
        if(h>0)powder.set(count++,x,ground(x,z)+h,z,.081+age*.46,.41*(1-age/.68))
      }
      powder.commit(count)
      const dx=Math.sin(run.yaw),dz=-Math.cos(run.yaw),ahead=4.4-1.48*u,side=-r+5.2*u
      const targetX=run.x+dx*ahead-dz*side,targetZ=run.z+dz*ahead+dx*side
      aim.set(targetX,ground(targetX,targetZ)+.67+.28*u,targetZ)
      eye.set(targetX-dx*(6.2-2.9*u)-dz*(10.7-4.6*u),aim.y+6.47-5.3*u,targetZ-dz*(6.2-2.9*u)+dx*(10.7-4.6*u))
      return 54-11*u
    }
  },1.4,()=>{
    // The preceding flag scene parked the family beside the sled. Sit
    // them back on their own machine while Halli draws his challenge.
    const body=ctx.root.getObjectByName('Snowmobile body')
    const parked=ctx.root.getObjectByName('Heim · parked family')
    const cast=[body?.parent,body?.getObjectByName('Aron Máni'),body?.getObjectByName('Jói'),parked]
    const visible=cast.map(actor=>actor?.visible)
    cast.forEach(actor=>{if(actor)actor.visible=actor!==parked})
    return ()=>cast.forEach((actor,i)=>{if(actor)actor.visible=visible[i]!})
  })
}

function missingBulbs(unit:Unit) {
  const {ctx,field}=unit,{drive}=field as Christmas
  const {ground}=ctx
  interlude(unit,()=>drive.leg===0&&drive.phase==='game',4.8,'s08-mid-2',root=>{
    const kolla=new Kolla(),glow=new Glows(15)
    kolla.dress({bells:1,lights:true})
    root.add(kolla.root,glow.mesh)
    const path=track([[57,695],[58,692],[60,691]])
    const bulbs=new T.InstancedMesh(new T.SphereGeometry(.069,8,6),new T.MeshBasicMaterial(),15)
    const cord=new T.InstancedMesh(new T.CylinderGeometry(.012,.012,1,5),new T.MeshLambertMaterial({color:dark}),14)
    bulbs.name='Perurnar'
    bulbs.frustumCulled=cord.frustumCulled=false
    root.add(bulbs,cord)
    for(let i=0;i<15;i++){
      const hex=[0xffcd45,0xfa5044,0x76f6ac,0xbab7ff][i%4]
      bulbs.setColorAt(i,new T.Color(hex))
      glow.add(hex,.41)
    }
    const prev=new T.Vector3(),here=new T.Vector3(),segment=new T.Vector3(),centre=new T.Vector3()
    const q=new T.Quaternion(),m=new T.Matrix4(),scale=new T.Vector3()
    return (t,eye,aim)=>{
      const u=smooth(t,0,4.19)
      kolla.pose(kollaAt([{do:'headUp',t:3.38,dur:1.37}],t,{track:path,distance:age=>path.length*smooth(age,0,4.19)}),ground,t)
      // The string drags along her actual footprints. On the Hraun slope
      // hanging it straight off the rump would put the last bulbs under snow.
      for(let i=0;i<15;i++){
        const foot=path.at(u*path.length-.47-.21*i),sway=Math.sin(t*2.1-i*.67)*Math.min(.19,i*.055)
        const x=foot.x+sway*Math.cos(foot.yaw),z=foot.z-sway*Math.sin(foot.yaw)
        here.set(x,ground(x,z)+.08+.59*Math.exp(-i*.67),z)
        bulbs.setMatrixAt(i,m.makeTranslation(here.x,here.y,here.z))
        glow.move(i,here)
        if(i){
          segment.subVectors(here,prev)
          scale.set(1,segment.length(),1)
          q.setFromUnitVectors(T.Object3D.DEFAULT_UP,segment.normalize())
          cord.setMatrixAt(i-1,m.compose(centre.lerpVectors(here,prev,.5),q,scale))
        }
        prev.copy(here)
      }
      bulbs.instanceMatrix.needsUpdate=cord.instanceMatrix.needsUpdate=true
      eye.set(62.7,ground(62.7,696)+.89,696-u*2.1)
      aim.copy(kolla.root.position).add(new T.Vector3(-.56,.61,.42))
      return 44
    }
  },.42)
}

const verseAt=3.84
function host(parent:T.Group,ground:FieldContext['ground'],x:number,z:number) {
  const cast=new Company(['sigurvins'],ground)
  const at=cast.path('sigurvins',{x,z,yaw:.1})
  guitar(cast.figure('sigurvins'),cast.material)
  parent.add(cast.root)
  const bale=new Parts()
  bale.box(0xc3974e,[1.12,.56,.58],[x,ground(x,z)+.28,z-.11],.07)
  bale.finish(parent,'Sæti')
  return (t:number,from:number)=>cast.play('sigurvins',t,[{do:'strum',t:from,dur:9}],{blocking:at,seat:seats.bale,voice:t>from?.72:0})
}

function threeNotes(unit:Unit) {
  const {ctx,field}=unit,{story}=field as Story
  const {ground}=ctx
  interlude(unit,()=>story.phase==='outro'&&story.lineIndex>0,12.35,'visa-ghost-sigurvins',root=>{
    const x=-687,z=-710,y=ground(x,z),sing=host(root,ground,x,z)
    const logi=new Company(['logi'],ground)
    const bales=new Parts()
    for(const offset of [-3.9,-2.4])bales.box(0xbd894f,[1.25,.58,.58],[x+offset,ground(x+offset,z)+.29,z-.11],.067)
    bales.finish(root,'Hálmbaggar')
    const light=new T.PointLight(0xff792d,25,10)
    light.position.set(x-1.6,y+1.24,z+2.2)
    root.add(logi.root,light)
    let next=0,echo=false
    return (t,eye,aim)=>{
      if(!echo){ctx.sceneCue?.('ghost',{gain:.21,pan:-.66});echo=true}
      if(t>=verseAt+next*.99&&next<9){
        const note=[50,55,57,50][next++%4]
        ctx.sceneCue?.('strum',{gain:.39,notes:[note,note+7,note+16]})
      }
      sing(t,verseAt)
      const shift=smooth(t,2.03,3.65),lx=x-3.9+1.5*shift
      const path=logi.path('logi',{x:lx,z,yaw:.66})
      logi.play('logi',t,[{do:'shrug',t:2.21,dur:.78}],{blocking:path,seat:seats.bale})
      light.intensity=28+3*Math.sin(t*11)+2*Math.cos(t*18)
      // Frame both listeners by the left firelight. Leave room for
      // Logi to scoot along the bales without panning away from them.
      eye.set(x-1.5,y+1.46,z+8.1-.43*smooth(t,2.2,11.6))
      aim.set(x-2.85,y+1.14,z+.42)
      return 45
    }
  },verseAt)
}

function spare(unit:Unit) {
  const {ctx,field,say}=unit,{play}=field as Plough
  const {ground}=ctx
  const last=play.drifts[play.drifts.length-1]
  const crew=(['massey','massey-rod'] as const).map((id,i)=>{
    const model=car(id),attachment=new Parts()
    for(const side of [-1,1])attachment.bar(steel,.041,[side*.47,.6,-.46],[side*.82,.25,-2.13])
    attachment.box(i?red:yellow,[3.24,.81,.18],[0,.43,-2.16],.069,-.21)
    attachment.finish(model.root,'Tönn')
    ctx.prepareVehicle?.(model)
    ctx.root.add(model.root)
    model.root.visible=false
    return (dt:number)=>{
      const range=last.s-play.s
      model.root.visible=range<190&&range> -44&&play.phase==='drive'
      if(!model.root.visible)return
      const side=i?-1:1,at=routeAt(play.route,last.s+9*i+8*smooth(range,0,170))
      const off=side*(6.48+smooth(range,0,150)*2)
      settle(model,ground,at.x+Math.cos(at.yaw)*off,at.z+Math.sin(at.yaw)*off,at.yaw+Math.PI+.32*side)
      model.update(dt,1.7,0,false,false)
    }
  })
  let acknowledged=false
  const drive=field.update.bind(field)
  field.update=(dt,input)=>{
    for(const clear of crew)clear(dt)
    drive(dt,input)
    if(!acknowledged&&play.time>=2){acknowledged=true;say('utkall-answer-gummi')}
  }
  interlude(unit,()=>play.ready,6,'s09-mid-1',root=>{
    const rover=car('rover')
    ctx.prepareVehicle?.(rover)
    const cast=new Company(['betty'],ground),p=new Parts()
    root.add(rover.root,cast.root)
    const spare=pivot(root,'Varadekk')
    p.add(dark,new T.TorusGeometry(.318,.107,10,28))
    p.bar(steel,.231,[0,0,-.08],[0,0,.08],20)
    p.bar(red,.099,[0,0,-.096],[0,0,.096],12)
    p.finish(spare,'Kolla · fjórða hjól')
    const cables=pivot(root,'Startkaplar')
    for(const j of [-1,1]){
      p.pipe(j<0?red:dark,.031,[[-1.6,1.34+j*.09,0],[-1.17,.14,j*.33],[1,.045,j*.29],[3,.074,j*.21],[4,.81,j*.21]])
      p.box(yellow,[.16,.066,.12],[4,.81,j*.21])
    }
    p.box(0x39455b,[.44,1.04,.75],[4.25,.52,0],.04)
    p.box(yellow,[.47,.11,.8],[4.25,1.09,0],.017)
    for(const j of [-1,1])p.bar(steel,.053,[3.98,.81,j*.21],[4.09,.81,j*.21])
    p.bar(0x60727b,.054,[4.25,1.11,0],[4.25,2.52,0])
    p.oval(ivory,[.13,.17,.13],[4.25,2.54,0])
    p.finish(cables,'Rafmagn')
    const lamp=new Glows(1)
    lamp.add(0xffefaf,1.54,0,4.25,2.53,.11,.76)
    cables.add(lamp.mesh)
    return (t,eye,aim)=>{
      const existing=ctx.root.getObjectByName('Ljósin · Bettý')
      const x=existing?.position.x??play.run.x,z=existing?.position.z??play.run.z,y=ground(x,z)
      const u=smooth(t,.84,4.75)
      settle(rover,ground,x-3.3,z-.73,Math.PI/2)
      cables.position.set(x,y,z-.6)
      spare.position.set(x+.52+u*2.16,y+.42,z+.46)
      spare.rotation.z=-u*5.13
      const path=cast.path('betty',{x:x+.34,z:z-.3,yaw:.42})
      cast.play('betty',t,[{do:'push',t:.37,dur:1.29},{do:'wave',t:4.19,dur:1.3}],{blocking:path})
      if(existing)existing.visible=false
      eye.set(x+.99,y+1.24,z+8.58-.84*u)
      aim.set(x-.63+u*.55,y+1.02,z)
      return 47
    }
  },1.77)
}

function airlift({ctx,field,say}:BeatContext) {
  if(!ctx||!field||!('drive' in field))return
  const {drive:{run}}=field as ValleyDrive
  const root=pivot(ctx.root,'Fálki · flutningur')
  const craft=pivot(root,'Fálki')
  const heli=helicopter(craft,'FÁLKI')
  heli.finish()
  const deck=craft.getObjectByName('Flight deck')
  if(deck)deck.visible=false
  const pilot=new Company(['gummi'],()=>0)
  pilot.root.position.set(-.36,.98,-.98)
  pilot.root.rotation.y=Math.PI
  pilot.play('gummi',0,[],{seat:seats.wheel})
  craft.add(pilot.root)
  heli.hoist(true)
  heli.rotor(1)
  const tune=makeTune(cars.find(c=>c.id==='motorbike')!)
  const sled=makeSnowmobile(tune)
  for(const part of ['Aron Máni','Jói','Tyre shadows and sill light']){
    const hidden=sled.root.getObjectByName(part)
    if(hidden)hidden.visible=false
  }
  sled.root.position.y=-3.1
  root.add(sled.root)
  const p=new Parts()
  for(const side of [-1,1])p.bar(yellow,.027,[0,.28,0],[0,-2.26,side*1.04])
  p.finish(root,'Burðarlínur')
  const line=subtitle(ctx,'s09-mid-2',true)
  say('s09-mid-2')
  const update=field.update.bind(field)
  let t=0
  const rotor=ctx.sceneCue?.('rotor',{gain:.36,pan:.21})
  const end=()=>{
    if(!root.visible)return
    root.visible=false
    line?.remove()
    rotor?.stop(.2)
    field.update=update
  }
  const dispose=field.dispose.bind(field)
  field.dispose=()=>{end();dispose()}
  field.update=(dt,input)=>{
    t+=dt
    if(t>=4||input.item){end();update(dt,input);return}
    heli.pose(t,19,1,'aron')
    line?.frame(t)
    const side=t*9-18,dx=Math.sin(run.yaw),dz=-Math.cos(run.yaw)
    root.position.set(run.x+dx*17-dz*side,ctx.ground(run.x,run.z)+6.6,run.z+dz*17+dx*side)
    root.rotation.y=-run.yaw-Math.PI/2
    root.rotation.z=.08*Math.cos(t*1.6)
    update(dt,input)
  }
}

function shelter(unit:Unit) {
  const {ctx,field}=unit,{run,play}=field as Trailride
  const {ground}=ctx
  const box=new Parts()
  box.box(0x946234,[.63,.47,.42],[0,.226,0],.027)
  box.box(dark,[.53,.32,.07],[0,.257,.214],.014)
  box.box(0xffce50,[.24,.063,.073],[0,.32,.222])
  for(const s of [-1,1])box.box(steel,[.047,.51,.45],[s*.21,.244,0])
  box.bar(steel,.009,[.18,.49,0],[.26,.93,0])
  const crate=box.finish(ctx.root,'Útvarp · sendir')
  const fires=pivot(ctx.root,'Halli og Gauja')
  const road=play.route.path,gate=road[play.route.stops[1]],next=road[play.route.stops[1]+1]
  const dir=Math.atan2(next.x-gate.x,gate.z-next.z),glow=new Glows(2)
  const company=new Company(['halli','gauja'],ground)
  fires.add(company.root,glow.mesh)
  for(const side of [-1,1]){
    const id=side<0?'halli':'gauja'
    const x=gate.x+side*6.24*Math.cos(dir),z=gate.z+side*6.24*Math.sin(dir),y=ground(x,z)
    company.play(id,0,[{do:'raise',t:-1,dur:12}],{blocking:company.path(id,{x,z,yaw:-dir})})
    box.bar(dark,.05,[x,y,z],[x,y+2.31,z])
    glow.add(0xffbb49,2.71,.024,x,y+2.39,z)
  }
  box.finish(fires,'Blys')
  const line=subtitle(ctx,'s09-mid-4',true),dispose=field.dispose.bind(field)
  field.dispose=()=>{line?.remove();dispose()}
  let speech=0
  const update=field.update.bind(field)
  field.update=(dt,input)=>{
    if(play.target===1)line?.frame(speech+=dt)
    crate.position.set(run.x-1.12*Math.sin(run.yaw),ground(run.x,run.z)+.76+play.altitude,run.z+1.12*Math.cos(run.yaw))
    crate.rotation.y=-run.yaw
    update(dt,input)
  }
  interlude(unit,()=>true,6,'s09-mid-3',root=>{
    // Use a level cutaway high enough to clear the mountainside at
    // every corner. The host and radio then share the same floor.
    const x=run.x+8,z=run.z-5,y=ground(x,z)+14,play=host(root,()=>y,x,z)
    const candle=new T.PointLight(0xffab4b,9,5.4)
    candle.position.set(x-.66,y+1.03,z+.76)
    root.add(candle)
    // Close enough to see the candle and the transmitter. All four
    // edges of the shot stay inside the plank room above the pass.
    for(let i=0;i<16;i++)box.box(i%2?0x633d2c:0x805437,[14,.248,.18],[x,y+i*.24,z-1.385])
    for(let i=-14;i<=14;i++)box.box(i%2?0x966543:0x85573b,[.421,.1,8.1],[x+i*.42,y-.046,z+2.52])
    for(const side of [-1,1]){
      for(let i=0;i<16;i++)box.box(i%2?0x693c28:0x734531,[.18,.248,8.1],[x+side*3.45,y+i*.24,z+2.54])
      box.box(0xaa754a,[.21,4,.21],[x+side*2.65,y+1.9,z-1.2])
      box.box(0xa87d51,[.08,1.35,.19],[x-1.66+side*.71,y+1.78,z-1.16])
      box.box(0xbf905f,[1.49,.084,.19],[x-1.66,y+1.78+side*.67,z-1.15])
    }
    box.box(0x10223c,[1.34,1.28,.12],[x-1.66,y+1.78,z-1.21])
    box.box(0x9b7046,[.052,1.32,.1],[x-1.66,y+1.78,z-1.09])
    box.box(0x9b7046,[1.44,.052,.1],[x-1.66,y+1.78,z-1.09])
    box.box(0xaa7846,[1.2,.63,.66],[x-.81,y+.318,z+.86])
    box.bar(ivory,.071,[x-.67,y+.63,z+.73],[x-.67,y+.99,z+.73])
    const flame=new Glows(1)
    flame.add(0xffc65a,.39,0,x-.67,y+1.06,z+.73,.89)
    root.add(flame.mesh)
    box.oval(0xffc341,[.039,.077,.039],[x-.67,y+1.06,z+.73])
    box.bar(0x8ad1db,.091,[x-1.02,y+.63,z+.95],[x-1.02,y+.79,z+.95])
    box.finish(root,'Guðnabúð · kakó')
    return (t,eye,aim)=>{
      candle.intensity=11+Math.sin(t*13)
      play(t,.46)
      crate.position.set(x+1.01,y+.04,z+.31)
      eye.set(x-.46,y+1.17,z+5.9-.53*smooth(t,0,6))
      aim.set(x,y+.89,z)
      return 37
    }
  },1.4)
}

function loaded(build:(unit:Unit)=>void) {
  return ({ctx,field,say}:BeatContext)=>{if(ctx&&field)build({ctx,field,say})}
}
export const beatsA6:SagaUnit={
  events:{'rung-3':'duel'},
  beats:[
    {mission:'feed',moment:'intro',run:pursuit},
    {mission:'snowmobile',moment:'intro',run:loaded(challenge)},
    {mission:'christmas',moment:'intro',run:loaded(missingBulbs)},
    {mission:'bonfire',moment:'intro',run:loaded(threeNotes)},
    {mission:'plough',moment:'intro',run:loaded(spare)},
    {mission:'sled',moment:'drive',step:18,run:airlift},
    {mission:'sled',moment:'intro',run:loaded(shelter)},
    {mission:'sled',moment:'step',step:1,cue:'s09-mid-4'},
    {mission:'gudnabud',moment:'ready',cue:'s09-mid-5'},
  ],
  relief:[{scene:'bonfire',at:0,relief:verseAt},{scene:'s08-end',at:10.4,relief:10.9}],
}
