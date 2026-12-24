import { fastNormals } from './fast-normals'
import * as T from 'three'
import { makeTune } from './cars'
import { castMaterial } from './cast-kit'
import { grip } from './cast-props'
import { blocking, CastFigure, perform, seats, steering } from './cutscene-cast'
import { makeView, blendViews } from './cutscene-camera'
import { settle } from './cutscene-set'
import { readSeen } from './cutscene-seen'
import { bittenTurnip, sceneVehicle } from './cutscenes/airstrip-set'
import { Glows } from './cutscenes/night-lights'
import { marksA4 } from './cutscenes/marks-a4'
import { chaseView, framing } from './story-chase'
import { bridge } from './descent'
import { duvetMaterial } from './duvet-cover'
import type { FieldContext } from './field'
import { fieldSpray } from './field-spray'
import { runway, runwayYaw } from './flight-routes'
import { flightClues, ovalReveal } from './ghost-oval'
import { tr } from './i18n'
import { readLadder, rivalCar } from './kappalisti'
import { makeMotorbike } from './motorbike'
import { neon } from './neon-save'
import { road624 } from './road-624'
import type { RoamDrive } from './roam-drive'
import { courtesyStar, makeRoamTreasures } from './roam-treasures'
import type { BeatContext } from './saga-beats'
import type { StoryInput } from './story-controls'
import { dark, ivory, Parts, pivot, steel, yellow } from './story-machinery-parts'
import { storyPortrait } from './story-portraits'
import type { StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { clueNote, cluePicture, droneGlass, suspectsPage, type Clue } from './suspects-page'
import { terrainFor } from './terrain-height'

type Leg='haywing'|'heli'
type Place={x:number,z:number,yaw:number}
const bookKey='sandur.story.sporin.v1'
const sm=T.MathUtils.smoothstep
const running=()=>readSeen().includes('s06-open')&&!neon.isLit('airstrip')
const trail=(m:number):Place=>{
  const {position,forward}=road624.at(m)
  return {x:position.x,z:position.z,yaw:Math.atan2(forward.x,-forward.z)}
}
export const clueStops=[
  {id:1,at:5980},{id:2,at:bridge},{id:3,at:6230},{id:4,at:70},{id:5,at:100},
] as const
// The hall clue faces the car on the safe side of an empty display cabinet.
export function clueRoad(n:Clue,metre:number):Place {
  if(n===4)return {...runway.at(metre),yaw:runwayYaw}
  if(n===5)return {x:-589-metre,z:-769,yaw:-Math.PI/2}
  return trail(metre)
}

export class ClueBook {
  private readonly found=new Set<Clue>()
  private readonly finished=new Set<Leg>()
  constructor(private store:()=>Pick<Storage,'getItem'|'setItem'>=()=>localStorage) {
    try {
      const saved=JSON.parse(store().getItem(bookKey)??'{}')
      for(const {id} of clueStops)if(Array.isArray(saved?.found)&&saved.found.includes(id))this.found.add(id)
      for(const id of ['haywing','heli'] as const)if(Array.isArray(saved?.done)&&saved.done.includes(id))this.finished.add(id)
    } catch { /* A broken or unavailable store still allows a whole play. */ }
  }
  private save() {
    try {this.store().setItem(bookKey,JSON.stringify({found:[...this.found],done:[...this.finished]}))}catch{}
  }
  has(n:Clue){return this.found.has(n)}
  done(leg:Leg){return this.finished.has(leg)}
  take(n:Clue) {
    if(this.has(n))return false
    this.found.add(n);this.save();return true
  }
  finish(leg:Leg){this.finished.add(leg);this.save()}
}

const lines:Record<string,string>={
  'utkall-answer-gummi':'Loud and clear!',
  's06-mid-1':'There is something hanging on the fence! Drive through it.',
  's06-mid-2':'My bell! How did it get out onto the bridge?',
  's06-mid-3':'That is my turnip! And somebody has taken a bite out of it.',
  's06-mid-4':'A bulb from the lights on the hall! It runs on sunshine.',
  's06-mid-5':'A cup, an arrow and a little door in a hill. Who draws like this?',
  's06-mid-6':'I can see one light in the fog on Háls. A ghost with one eye?',
  's06-mid-7':'Well! The only ghost on Háls was Kristján Guðmunds with the milk.',
  's06-mid-8':'Those are only my eider ducks. And now they are offended!',
  's06-mid-9':'Blue flashes at Álfadalur! What is your great-grandad up to?',
  's06-mid-10':'Hold on now! Is the ghost practising laps on the runway?',
  's06-mid-11':'Sound the horn at the rock, Aron. It is good manners.',
  'visa-ghost-arelia':'Softly dusk goes round the field, notes are drifting lightly. Something silent parts the fog: does it need some knitting?',
  'visa-ghost-kristjan':'Lights go drifting in the mist, a little bell is ringing. Something glides across the sand: and all the soup bowls empty!',
}

// Radio fragments outside the search already have a live driving HUD.
function transmission(ctx:FieldContext,say:BeatContext['say'],id:string) {
  say(id)
  const clip=storyVoiceClips[id]
  if(!clip||typeof document==='undefined')return
  const line=document.createElement('div')
  line.style.cssText='position:absolute;left:50%;bottom:19%;transform:translateX(-50%);display:flex;align-items:center;gap:.6em;z-index:5;max-width:55%;color:white;font:700 clamp(12px,1.6vw,24px)/1.19 Barlow,sans-serif;background:#0a2034ed;border-radius:.4em;padding:.44em .74em;pointer-events:none'
  line.innerHTML='<span style="display:block;flex:none;width:2.5em">'+storyPortrait(clip.speaker as StorySpeaker)+'</span><span>'+tr(lines[id],clip.text)+'</span>'
  ctx.hud.append(line)
  line.animate([{opacity:0},{opacity:1,offset:.04},{opacity:1,offset:.94},{opacity:0}],{duration:clip.duration*1000+450}).onfinish=()=>line.remove()
  // On a drive the game's own seconds count: half a second after the voice it is gone.
  let left=Math.min(clip.duration+.5,4.5)
  return (dt:number)=>{if(left>0&&(left-=dt)<=0)line.remove()}
}

export function headlamp({ctx,say}:BeatContext) {
  if(ctx&&running())transmission(ctx,say,'s06-mid-6')
}

function notebook(ctx:FieldContext,book:ClueBook,skip:()=>void) {
  const page=document.createElement('div')
  page.className='sporin'
  page.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:4;font:700 clamp(11px,1.64vw,24px)/1.14 Barlow,sans-serif;color:#fff'
  page.innerHTML='<div data-page style="position:absolute;left:2%;top:5%;display:flex;align-items:center;gap:.44em;padding:.55em .75em;background:#ead8af;box-shadow:0 .26em 0 #673e39,0 .45em .6em #101b2b55;transform:rotate(-1deg);border-radius:.19em">'+
    clueStops.map(({id})=>'<div style="flex:none;width:3.02em;height:3.02em;background:#b4a588;border:.19em solid #fff9eb;box-shadow:0 .09em .17em #79524870;transform:rotate('+(id%2?-4:3)+'deg)">'+cluePicture(id)+'</div>').join('')+'</div>'+
    '<div data-line style="position:absolute;bottom:3.4%;left:50%;transform:translateX(-50%);width:58%;display:flex;align-items:center;gap:.75em;font-size:1.2em;border-radius:.33em;padding:.45em .88em;background:#0a2034ee;box-shadow:0 .18em .58em #101d2c55"></div>'+
    '<div data-suspects style="position:absolute;left:2%;top:20%"></div>'+
    '<div data-press style="position:absolute;right:3%;bottom:5%;text-align:center;border-radius:.45em;padding:.42em .64em;background:#12253ed9;border:2px solid #fff"></div>'+
    '<button type="button" style="position:absolute;right:2.4%;top:5%;pointer-events:auto;background:#12253ed9;color:white;border-radius:.5em;padding:.5em .75em;border:2px solid #fff;font:inherit">▶▶ '+tr('Skip','Sleppa')+'</button>'
  page.querySelector('button')!.onclick=skip
  ctx.hud.append(page)
  const row=page.querySelector<HTMLElement>('[data-page]')!
  const line=page.querySelector<HTMLElement>('[data-line]')!
  const press=page.querySelector<HTMLElement>('[data-press]')!
  const suspects=page.querySelector<HTMLElement>('[data-suspects]')!
  const icons=[...row.querySelectorAll('svg')]
  const refresh=()=>clueStops.forEach(({id},i)=>{
    icons[i].style.visibility=book.has(id)?'visible':'hidden'
    icons[i].style.background=book.has(id)?'#fff4d5':''
  })
  let flying:HTMLDivElement|undefined,start=0,id=0
  let last='',suspectState=''
  refresh()
  return {page,land(n:Clue,t:number){
    flying?.remove();id=n;start=t
    flying=document.createElement('div')
    flying.innerHTML=cluePicture(n)
    flying.style.cssText='position:absolute;left:0;top:0;visibility:visible;background:#fff4d5;border:solid .22em white;width:3em;height:3em;transform-origin:0 0;box-shadow:0 .2em .5em #14172c55'
    page.append(flying)
  },frame(t:number,cue:string,age:number,phase:string,pedal:boolean) {
    page.dataset.beat=phase
    if(flying) {
      const f=sm(t-start,.5,1.32)
      const box=icons[id-1].getBoundingClientRect()
      const w=page.clientWidth,h=page.clientHeight
      const x=.45*w*(1-f)+box.left*f,y=h*.31*(1-f)+box.top*f-.16*h*Math.sin(f*Math.PI)
      flying.style.transform='translate('+x+'px,'+y+'px) scale('+(2.3-f*1.3)+') rotate('+(f-1)*11+'deg)'
      if(f===1){flying.remove();flying=undefined;refresh()}
    }
    const clip=storyVoiceClips[cue]
    const spoken=clip&&age<clip.duration+.24?tr(lines[cue],clip.text):''
    const verse=cue.startsWith('visa-')
    const half=verse?spoken.indexOf('. ')+1:0
    const text=half?(age<clip.duration*.5?spoken.slice(0,half):spoken.slice(half).trim()):spoken
    if(text!==last) {
      last=text
      line.innerHTML=text?'<span style="display:block;flex:none;width:2.55em">'+storyPortrait(clip.speaker as StorySpeaker)+'</span><span>'+text+'</span>':''
    }
    line.style.display=text?'flex':'none'
    const show=['milk','ducks','flashes','oval'].includes(phase)
    const state=show?phase:''
    if(state!==suspectState) {
      suspects.innerHTML=show?suspectsPage(!!readLadder()[4],phase==='flashes'||phase==='oval'):''
      suspectState=state
    }
    press.style.display=pedal?'':'none'
    if(pedal)press.textContent='➜ '+(ctx.hint?.('throttle')??'↑')
  }}
}

function prize(n:Clue) {
  const root=new T.Group(),p=new Parts()
  if(n===1) {
    const cloth=new T.Mesh(new T.PlaneGeometry(1.15,1.24,12,10),duvetMaterial().material)
    const pos=cloth.geometry.getAttribute('position')
    const weave=new T.BufferAttribute(new Float32Array(pos.count*2),2)
    for(let i=0;i<pos.count;i++) {
      pos.setZ(i,.072*Math.sin(pos.getX(i)*14+pos.getY(i)))
      weave.setXY(i,.135+.22*pos.getX(i),.135+.22*pos.getY(i))
    }
    cloth.geometry.setAttribute('cloth',weave)
    cloth.geometry.setAttribute('lamp',new T.BufferAttribute(new Float32Array(pos.count*3),3))
    fastNormals(cloth.geometry);root.add(cloth)
  } else if(n===2) {
    p.bar(yellow,.49,[0,-.32,0],[0,.36,0],22,.23)
    p.add(0xffed84,new T.TorusGeometry(.48,.055,7,26).rotateX(Math.PI/2).translate(0,-.31,0))
    p.add(0xf8a533,new T.TorusGeometry(.143,.042,6,18).translate(0,.43,0))
    p.oval(0xffb920,[.137,.14,.137],[0,-.4,0]);p.finish(root,'Bjalla')
  } else if(n===3) {
    const bite=bittenTurnip();bite.scale.setScalar(3.36);root.add(bite)
  } else if(n===4) {
    p.oval(0xffe478,[.38,.41,.38],[0,.11,0])
    for(let i=0;i<4;i++)p.bar(steel,.17,[0,-.25-i*.068,0],[0,-.3-i*.068,0])
    p.finish(root,'Pera')
    const spark=new Glows(1);spark.add(0xffce49,1.32,0,0,.17,.25,.75,.13);root.add(spark.mesh)
  } else {
    const note=clueNote();note.scale.setScalar(6.4);root.add(note)
  }
  return root
}

function witness(ctx:FieldContext,root:T.Group) {
  const rider=new CastFigure('kristjanG',castMaterial())
  const mark={x:0,z:.25,yaw:Math.PI},home=blocking(mark,[],rider)
  const p=new Parts()
  p.box(ivory,[.105,.18,.105],[0,0,0],.009)
  p.box(0x3baadc,[.108,.071,.108],[0,-.031,0])
  p.box(0x3baadc,[.109,.028,.112],[0,.073,0])
  p.box(ivory,[.103,.013,.103],[0,.09,0])
  p.oval(0xe03d3d,[.022,.021,.023],[.026,.1,0])
  const carton=p.finish(new T.Group(),'Mjólk')
  grip(rider,carton,'raise',{side:'L',at:[0,.057,0]})
  const bike=rivalCar('kristjan')
  const m=makeMotorbike(bike,makeTune(bike),rider.root)
  const where=trail(5893)
  const place=settle(m,ctx.ground,where.x,where.z,where.yaw)
  root.add(m.root)
  return {root:m.root,draw(t:number,dt:number) {
    rider.pose(perform(rider,[steering(mark,.3,1.005,.6),{do:'visor',t:.1,arm:'L',dur:.77},
      {do:'raise',arm:'L',t:1.01,dur:3.42},{do:'shrug',t:2.94,dur:1},{do:'smile',t:.65}],
    t,{blocking:home,seat:{...seats.quad,reach:.01,drop:.54,wide:.24}}))
    const x=place.x+Math.sin(place.yaw+.38)*4.8,z=place.z-Math.cos(place.yaw+.38)*4.8
    ctx.draw(new T.Vector3(x,place.y+1.1,z),new T.Vector3(place.x,place.y+1.16,place.z),32,dt)
  }}
}

function treasureDrive(ctx:FieldContext,root:T.Group) {
  const model=sceneVehicle(ctx,'cx30',true),{ground}=ctx
  const spray=fieldSpray({...ctx,root},terrainFor(ctx.track))
  const finds=clueStops.map(({id,at})=>({...clueRoad(id,at),id,at,kind:'treasure'}))
  const available=new Set(finds.map(f=>f.id))
  const treasures=makeRoamTreasures({...ctx,root},finds,{available:f=>available.has(f.id)},f=>prize(f.id))
  root.add(model.root)
  const props=finds.map(f=>{
    const mesh=prize(f.id),anchor=pivot(root,'Vísbending',f.x,ground(f.x,f.z),f.z)
    anchor.rotation.y=-f.yaw
    const kit=new Parts()
    if(f.id===1) {
      for(const x of [-1,1])kit.box(0x63422c,[.11,1.56,.11],[x,.73,0])
      for(const y of [.52,1.22])kit.box(0xbc996f,[2.1,.122,.11],[0,y,0])
      kit.finish(anchor,'Fence')
    }
    if(f.id===5) {
      for(const x of [-1,1])kit.box(0x68462a,[.112,2.12,.7],[x,1.06,0])
      for(const y of [.14,1.24,2.21])kit.box(0x895232,[2.2,.12,.77],[0,y,0])
      kit.add(yellow,new T.TorusGeometry(.38,.024,6,32).rotateX(-Math.PI/2).translate(0,1.32,0))
      kit.finish(anchor,'Empty cup cabinet')
    }
    const side=f.id===5?3.15:f.id===4?0:f.id===2?1.74:2.54
    anchor.translateX(side)
    mesh.position.set(0,f.id===5?1.75:f.id===3?.39:1.31,.42);anchor.add(mesh)
    return {mesh,anchor,id:f.id}
  })
  const eye=new T.Vector3(),aim=new T.Vector3()
  const sunset=new T.HemisphereLight(0xffefc8,0xffcf8a,1.35)
  root.add(sunset)
  let steer=0,pickedAt=-10
  return (n:Clue,m:number,speed:number,t:number,dt:number,input:StoryInput,got:(id:Clue)=>void)=>{
    const p=clueRoad(n,m),dirX=Math.sin(p.yaw),dirZ=-Math.cos(p.yaw)
    steer+=(input.steer-steer)*-Math.expm1(-dt*5)
    p.x-=dirZ*steer*1.55;p.z+=dirX*steer*1.55
    const pose=settle(model,ground,p.x,p.z,p.yaw)
    model.update(dt,speed,steer,false,false)
    spray?.(dt,model,speed)
    const f=finds[n-1]
    if(available.has(n)&&Math.hypot(f.x-p.x,f.z-p.z)<7.5) {
      available.delete(n);pickedAt=t;got(n)
    }
    for(const {mesh,anchor,id} of props) {
      mesh.visible=available.has(id)
      if(id===4)anchor.visible=mesh.visible
      if(mesh.visible)mesh.rotation.z=.074*Math.sin(t*3)
    }
    treasures.update(dt,{...p,recovered:false})
    // Approach the cloth from the fence, look down the rail at the
    // bridge, then dip toward the turnip. Lift for the flying picture.
    const approach=sm(m,f.at-45,f.at-16)*(1-sm(m,f.at-15,f.at-6))
    const rise=Math.sin(Math.PI*sm(t-pickedAt,0,1.78))
    const side=[1.65,-.78,1.14,-1.2,1.7][n-1]*approach
    const angle=n===5&&!available.has(5)?sm(t-pickedAt,1.04,3.53):0
    const high=[-.91,1.09,-1.25,-.75,-.69][n-1]*approach+.58*rise
    eye.set(p.x-dirX*8.34-dirZ*side,pose.y+3.94+high,p.z-dirZ*8.34+dirX*side)
    aim.set(p.x+dirX*8,pose.y+.56+.26*rise,p.z+dirZ*8)
    sunset.visible=n===5
    if(n===5) {
      // Stop by the cabinet and swing back towards the lit hall instead
      // of letting the car drive into dark grass under the radio line.
      eye.x=p.x+8.34*Math.cos(angle*1.16)
      eye.z+=8.34*Math.sin(angle*1.16)
      eye.y-=1.35*angle
      aim.x=p.x-8*Math.cos(angle*1.16)
      aim.z=p.z-8*Math.sin(angle*1.16)
      aim.y+=.55*angle
    }
    ctx.draw(eye,aim,55-5*approach,dt,model,speed)
  }
}

type Phase='milk'|'road'|'runway'|'hall'|'ducks'|'flashes'|'oval'
const lengths={milk:5.48,ducks:5.33,flashes:4.42,oval:6}
const pickupLines=['visa-ghost-arelia','s06-mid-2','s06-mid-3','s06-mid-4','s06-mid-5']
export function searchLeg({field,ctx,mission}:BeatContext) {
  if(!field||!ctx||!running()||field.phase==='drive'||(mission!=='haywing'&&mission!=='heli'))return
  const book=new ClueBook()
  if(book.done(mission))return
  const play=field.update.bind(field),dispose=field.dispose.bind(field),advance=field.advance.bind(field)
  const hud=([...ctx.hud.children] as HTMLElement[]).map(e=>({e,display:e.style.display}))
  const normal=ctx.root.children.map(o=>({o,visible:o.visible}))
  const root=new T.Group(),driving=new T.Group()
  root.name='Draugurinn I · Sporin'
  root.add(driving);ctx.root.add(root)
  const drive=treasureDrive(ctx,driving)
  const bike=mission==='haywing'&&readLadder()[4]?witness(ctx,root):undefined
  const flight=mission==='heli'?flightClues(ctx):undefined
  if(flight)root.add(flight.root)
  const panel=notebook(ctx,book,()=>finish(true))
  const audio=ctx.film?.([],undefined,180,'valley')
  const queue:string[]=[]
  // The parent activity's motor belongs to a plane or helicopter. Only use
  // the Mazda and the gravel wind on this leg. Stop loops on every exit.
  const wind=ctx.sceneCue?.('wind',{gain:.13,hold:true})
  let rotor:ReturnType<NonNullable<FieldContext['sceneCue']>>
  let cue='',age=0,seconds=0,time=0,metre=mission==='haywing'?5900:0,speed=0,brake=0
  let phase:Phase=mission==='haywing'?(bike?'milk':'road'):'runway'
  let ended=false,next:Clue=mission==='haywing'?1:4
  const note=(id:string)=>queue.push(id)
  const start=(q:Phase)=>{
    phase=q;seconds=0
    if(q==='milk')note('s06-mid-7')
    if(q==='road'||q==='runway')ctx.sceneCue?.('start',{car:'cx30',gain:.51})
    if(q==='road')note('s06-mid-1')
    if(q==='ducks') {ctx.sceneCue?.('ghost',{gain:.15});note('s06-mid-8')}
    if(q==='flashes')note('s06-mid-9')
    if(q==='oval')rotor=ctx.sceneCue?.('rotor',{pitch:.7,gain:.78,hold:true})
    if(q==='hall'){metre=30;next=5}
  }
  const finish=(skip:boolean)=>{
    if(ended)return
    ended=true
    if(!skip)book.finish(mission as Leg)
    wind?.stop();rotor?.stop();audio?.voice?.clear();audio?.stop()
    root.visible=false;panel.page.remove()
    for(const {e,display} of hud)e.style.display=display
    for(const {o,visible} of normal)o.visible=visible
    field!.sagaBusy=false
    field!.update=play;field!.advance=advance;field!.dispose=dispose
  }
  start(phase)
  for(const {e} of hud)e.style.display='none'
  for(const {o} of normal)o.visible=false
  field.sagaBusy=true
  field.advance=()=>finish(true)
  field.dispose=()=>{finish(true);dispose()}
  ctx.prepareCue?.('clue')
  field.update=(dt,input:StoryInput)=>{
    brake=input.brake>.4?brake+dt:0
    if(brake>1.15){finish(true);return}
    time+=dt;seconds+=dt;age+=dt
    if(cue&&age>=(storyVoiceClips[cue]?.duration??3)+.31)cue=''
    if(phase==='oval'&&seconds>=ovalReveal&&seconds-dt<ovalReveal)note('s06-mid-10')
    if(!cue&&queue.length) {
      cue=queue.shift()!;age=0
      audio?.voice?.play(cue,undefined,cue!=='s06-mid-5')
    }
    const busy=!!cue||!!queue.length
    driving.visible=phase==='road'||phase==='runway'||phase==='hall'
    if(bike)bike.root.visible=phase==='milk'
    if(flight)flight.root.visible=!driving.visible
    const at=phase
    if(phase==='milk') {
      bike?.draw(seconds,dt)
      if(seconds>=4.74&&seconds-dt<4.74)ctx.sceneCue?.('launch',{car:'motorbike',gain:.32})
      if(seconds>=lengths.milk&&!busy)start('road')
    } else if(phase==='road'||phase==='runway'||phase==='hall') {
      const pedals=ctx.heroPedals?.()
      const target=Math.max(input.throttle,pedals?.aron??0,pedals?.joi??0)*11.5
      speed+=(target-speed)*-Math.expm1(-dt*3.3)
      wind?.move({gain:.11+speed*.029})
      const end=phase==='road'?6369:phase==='runway'?129:102
      metre=Math.min(end,metre+speed*dt)
      drive(next,metre,speed*sm(end-metre,0,4),time,dt,input,n=>{
        if(book.take(n))panel.land(n,time)
        ctx.sceneCue?.('clue',{gain:.66});note(pickupLines[n-1])
        if(n===3)note('visa-ghost-kristjan')
        if(n===1||n===2)next=n===1?2:3
      })
      if(metre>=end&&!cue&&!queue.length) {
        if(phase==='road')finish(false)
        else if(phase==='runway')start('hall')
        else start('ducks')
      }
    } else {
      if(phase==='ducks'&&seconds>=1.01&&seconds-dt<1.01)ctx.sceneCue?.('button',{gain:.55})
      flight!.frame(phase,seconds,dt)
      if(seconds>=lengths[phase]&&!busy) {
        if(phase==='ducks')start('flashes')
        else if(phase==='flashes')start('oval')
        else finish(false)
      }
    }
    // Restore the live flight image on the same frame as its HUD.
    if(ended){
      const rest={...input,item:false,go:false}
      play(0,rest)
      return
    }
    audio?.frame(time,{x:0,y:0,z:0},1,0)
    panel.frame(time,cue,age,at,driving.visible&&speed<1.1)
  }
}

export function firstLight({field,ctx,say}:BeatContext) {
  if(!field||!ctx||!running())return
  const fog=(ctx.root.parent as T.Scene|null)?.fog
  const initial=fog instanceof T.FogExp2?fog.density:0
  const play=field.update.bind(field),dispose=field.dispose.bind(field)
  let time=0,answered=false
  // Start the live drone on the exact lens and sight line where the
  // tablet left it. Ease onto Shepherd's own camera, even on an early Go.
  const glass=droneGlass(ctx.hud)
  const draw=ctx.draw,{x,z,yaw}=marksA4['brekka.air']
  const from=chaseView({x,z,h:ctx.ground(x,z)+5,bearing:yaw,speed:6,motion:ctx.motion},
    framing('sheep'),ctx.ground,makeView())
  const view=makeView()
  const match:FieldContext['draw']=(eye,aim,fov,dt,...rest)=>{
    const u=sm(time,.12,1.5)
    if(u>=1){ctx.draw=draw;draw(eye,aim,fov,dt,...rest);return}
    blendViews(from,{eye,aim,fov},u,view)
    draw(view.eye,view.aim,view.fov,dt,...rest)
  }
  ctx.draw=match
  const clear=()=>{
    glass?.dispose()
    if(ctx.draw===match)ctx.draw=draw
    if(fog instanceof T.FogExp2)fog.density=initial
  }
  field.update=(dt,input)=>{
    time+=dt
    glass?.frame(time)
    if(!answered&&time>=2){answered=true;transmission(ctx,say,'utkall-answer-gummi')}
    if(fog instanceof T.FogExp2)fog.density=T.MathUtils.lerp(.033,initial,sm(time,0,10))
    if(time>=10){clear();field.update=play;field.dispose=dispose}
    play(dt,input)
  }
  field.dispose=()=>{clear();dispose()}
}

// Álfasteinninn is a fictional roadside neighbour near the Álfadalur lane.
// It is the child's horn that does the trick. The rock never answers.
export const stone=trail(6930)
export function courtesy({field,ctx,say}:BeatContext) {
  if(!field||!ctx||!('drive' in field))return
  const drive=field.drive as {run:RoamDrive}
  if(!drive.run)return
  const rock=new T.Mesh(new T.DodecahedronGeometry(1.55,1),new T.MeshLambertMaterial({color:0x575358,flatShading:true}))
  const x=stone.x+Math.cos(stone.yaw)*5.9,z=stone.z+Math.sin(stone.yaw)*5.9
  rock.position.set(x,ctx.ground(x,z)+.86,z);rock.scale.set(1.24,1.21,.93)
  rock.name='Álfasteinninn';ctx.root.add(rock)
  let called=false,won=false,time=0,plate:ReturnType<typeof transmission>
  const route='route' in field?field.route as {remaining:number}:undefined
  const update=field.update.bind(field)
  field.update=(dt,input:StoryInput)=>{
    update(dt,input)
    time+=dt
    plate?.(dt)
    const {run}=drive
    const near=Math.hypot(x-run.x,z-run.z)
    // Not as they set off, and not over the last metres to the visit.
    if(!called&&near<84&&time>3&&(route?.remaining??1e3)>40){plate=transmission(ctx,say,'s06-mid-11');called=true}
    if(!won&&near<49&&input.kvitta) {
      won=true;courtesyStar(run)
      ctx.chime?.(784)
      const star=document.createElement('div')
      star.style.cssText='position:absolute;left:46%;top:18%;font-size:10vh;color:#ffd341;text-shadow:0 .04em #922d14;pointer-events:none'
      star.textContent='★';ctx.hud.append(star)
      star.animate([{transform:'translateY(3em) scale(.5)'},{transform:'none',offset:.28},{transform:'translateY(-1em) scale(.9)',opacity:0}],
        {duration:1600}).onfinish=()=>star.remove()
    }
  }
}
