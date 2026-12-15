// Síðasti hringurinn. The cameras use the same real-world metre coordinates
// as the viewer. Only the lens is scripted. The race runs at 120 Hz.
import { DirectionalLight, HemisphereLight, MathUtils, Vector3 } from 'three'
import type { Stage } from '../../src/stage'
import type { SkyLight } from '../../src/sky'
import { terrainFor } from '../../src/terrain-height'
import { skyDirection } from '../../src/sky'
import { updateWorld } from '../../src/world'
import { tracks } from '../../src/tracks'
import { setPlateSeed } from '../../src/plates'
import { makeDriver } from './drive'

export type Mic={tick:number, cars:{id:string,speed:number,d:number,pan:number}[]}
type Shot=(u:number,dt:number)=>void
type Point=[number,number,number]
type Lens=[lead:number,offset:number,rise:number,fov:number,roll:number]
type Follow=[car:string,from:Lens,to:Lens]
const {lerp,clamp}=MathUtils
const ease=(u:number)=>u*u*(3-2*u)
const up=new Vector3(0,1,0)
const views:Record<string,[string,SkyLight,Point,Point,Point,Point,number,number]>={
  brekka:['brekka','day',[-45,13.8,24],[-36,8.2,5],[1.2,4.35,-19.8],[-6.2,4.15,-18.6],28.6,28],
  saebol:['saebol','day',[95,15,27],[54,6.1,26],[38,6,-33],[48,4,-20],39,37],
  home:['brekka','sunset',[-34,8.2,-4],[-27,8.5,11],[-7,6.85,-18],[-6,6.5,-18],40,38]
}
function panorama(stage:Stage,id:string):Shot{
  const [site,light,from,to,a,b,f,g]=views[id]
  const track=tracks.find(t=>t.id===site)!
  stage.visit(track,light)
  if(id==='brekka') {
    for(const lamp of stage['scene'].children){
      if(lamp instanceof HemisphereLight)lamp.intensity*=1.22
    }
  }
  if(id==='home') {
    for(const lamp of stage['scene'].children){
      if(lamp instanceof DirectionalLight&&lamp.intensity>3)lamp.color.setHex(0xffd8b3)
      if(lamp instanceof HemisphereLight)lamp.color.setHex(0xfff6ed)
    }
  }
  const ground=terrainFor(track)
  const place=([x,y,z]:Point)=>new Vector3(x,y+Math.max(ground.height(x,z),ground.water),z)
  const path=[from,to,a,b].map(place),eye=new Vector3(),focus=new Vector3()
  return (u,dt)=>{
    const t=.72*u+.28*ease(u)
    eye.lerpVectors(path[0],path[1],t)
    focus.lerpVectors(path[2],path[3],ease(u))
    stage.drawTour(eye,focus,lerp(f,g,t),dt)
  }
}
function horizon(stage:Stage):Shot {
  const track=tracks.find(t=>t.id==='saebol')!
  stage.visit(track,'sunset')
  const sky=stage['sky']!,world=stage['world']!,view=stage.view
  for(let i=0;i<1420;i++){sky.update(.1,view);updateWorld(world,.1)}
  const ray=skyDirection(track,'sunset').setY(.034).applyAxisAngle(up,.29)
  const eye=new Vector3(),target=new Vector3()
  return (u,dt)=>{
    eye.set(-92-36*u,2.2+3.7*ease(u),-230-28*u)
    stage.drawTour(eye,target.addVectors(eye,ray),51-6*ease(u),dt)
  }
}

const intros:Record<string,[string,string,SkyLight,number]>={
  ignition:['brekka','cx30','day',120],
  joi:['brekka','cx30','day',510],
  diesel:['saebol','massey','day',126],
  gudni:['saebol','massey','day',617],
  visor:['airport','motorbike','rain',62],
  kristjan:['airport','motorbike','rain',680],
}
const dolly:Record<string,Follow>={
  ignition:['cx30',[4.14,1.75,.57,32,.03],[3.81,.29,.74,35,-.014]],
  joi:['cx30',[-5.75,2.87,1,38,.034],[-6.57,-2.57,1.77,34,-.025]],
  diesel:['massey',[4.7,-1.6,.86,24,-.04],[4.3,.58,1.43,26,.028]],
  gudni:['massey',[7.3,5.6,.67,33,.02],[5.82,6.1,2.75,34,-.042]],
  visor:['motorbike',[1.3,.65,1.57,20,-.035],[1.37,-.23,1.35,32,.02]],
  kristjan:['motorbike',[3.5,-3.2,.61,33,.032],[4.62,1.64,.88,34,-.044]],
  formation:['cx30',[-22,-16,5.3,42,-.024],[-14,-6,6.1,47,.018]],
  signal:['cx30',[-11,1.8,3.88,48,.01],[-7.4,.45,2.47,51,-.01]],
  launch:['cx30',[-5.3,2.6,.67,54,.05],[-7.15,2.95,1.13,46,-.018]],
  shoulder:['motorbike',[-2.72,1.62,1.15,47,-.017],[-3.34,1.11,1.78,46,.023]],
  inside:['massey',[10,3.6,1.04,44,.04],[11.1,-2.1,1.64,44,-.02]],
  pickup:['cx30',[-7.9,1.01,3.12,48,.014],[-6.58,3.43,1.43,49,-.024]],
  trigger:['cx30',[-6.82,-3.4,2.04,48,.04],[-7.17,-1.84,2.78,45,.017]],
  flight:['cx30',[-8,3.5,5,43,-.04],[-12,8,6.1,41,.014]],
  catch:['cx30',[-8.15,-2.6,4.36,41,-.05],[-7,-.76,1.66,48,.003]],
  evade:['motorbike',[-10.6,6.3,4.2,44,-.03],[-8.86,3.6,2.15,38,.01]],
  sweep:['cx30',[-22,-13.5,15,44,.07],[-13.1,4.72,9,40,-.05]],
  pad:['cx30',[-10,1.05,3.6,49,.012],[-9.82,-1.23,4.43,49,-.03]],
  sling:['cx30',[8,2.64,.81,41,-.01],[8.7,-2.47,1.9,42,.04]],
  view:['cx30',[-13,5.1,7.4,43,.04],[-22,19.7,14.23,39,.019]],
  rival:['cx30',[-8.68,-1.5,1.41,45,-.02],[-6.54,1.8,3.31,48,.02]],
  strike:['massey',[-10.7,-8.54,4.43,47,-.03],[-6.2,-6.63,2.6,37,.02]],
  lean:['motorbike',[-4.36,-2.13,.8,36,.03],[-3.9,-.94,1.2,45,-.06]],
  slide:['cx30',[-6.3,3.6,1.73,42,.04],[-6.75,-1.82,2.53,47,.034]],
  pull:['cx30',[7.5,-9.53,4.12,42,-.014],[3.82,-6.22,2.12,39,.031]],
  duel:['cx30',[-5.71,-3.1,1.24,42,.037],[-10.7,2.35,3.34,42,-.017]],
  dash:['motorbike',[6.48,3.05,1.57,31.4,0],[6.67,4.75,1.63,39,0]],
  light:['cx30',[-13.7,6.8,5.82,44,.032],[-7.21,1.33,2.11,47,-.03]],
}
function raceShot(stage:Stage,id:string,start:number,mic:Mic[]):Shot {
  const [target,from,to]=dolly[id]
  const chaseTick=id==='dash'?28268:id==='light'?29018:Math.max(0,Math.round((start-23.4)*120))
  const [site,hero,light,first]=intros[id]??['brekka','cx30','sunset',chaseTick]
  const sim=makeDriver(site,hero,id in intros)
  const {race}=sim, {track}=race
  const subject=race.racers.find(p=>p.car.id===target)!
  const land=terrainFor(track)
  stage.start(race,sim.tune,undefined,light)
  const view=stage.view
  const shutter=stage['shutter'], original=shutter?.draw, render=stage.renderView
  sim.advance(Math.max(0,first-120))
  land.time.value=sim.tick/120
  const focus=new Vector3(),eye=new Vector3(),pos=new Vector3()
  let next=first, frame=0
  return (u,dt)=>{
    // Keep suspension, weather, trails and item events current on every
    // step, even for the one-second run-in before the camera starts.
    try{
      stage.renderView=()=>{}
      if(shutter)shutter.draw=()=>{}
      if(sim.tick===next&&id!=='light')stage.drawRace(race,dt)
      while(sim.tick<next){
        sim.advance(Math.min(next,sim.tick+2))
        stage.drawRace(race,dt)
      }
    }finally{
      stage.renderView=render
      if(shutter)shutter.draw=original!
    }
    // Hold the grid, then resume exactly 72 ticks before the close-up.
    // Freeze the spray and orbit the last race state when Jói reaches the line.
    frame++
    if(id==='formation')next=Math.max(0,frame*2-216)
    else if(id==='light')next=Math.min(29234,next+2)
    else next+=2
    const t=.39*u+.61*ease(u),l=(i:number)=>lerp(from[i],to[i],t)
    const {position,right,forward}=track.at(subject.distance)
    focus.copy(position).addScaledVector(right,subject.lateral)
    eye.copy(focus).addScaledVector(forward,l(0)).addScaledVector(right,l(1))
    eye.y=Math.max(eye.y+l(2),land.height(eye.x,eye.z)+.31)
    focus.y+=target==='massey'?1.38:target==='motorbike'?.93:.87
    if(id==='visor'){
      const helmet=stage['vehicles'][0].root.getObjectByName('Rider helmet')
      if(helmet)helmet.getWorldPosition(focus)
      else focus.y+=.58
      focus.y-=.051*t
    }
    if(id==='ignition'){focus.addScaledVector(forward,2).addScaledVector(right,.65-.36*t); focus.y-=.265}
    if(id==='diesel')focus.addScaledVector(forward,1.47)
    if(id==='joi')focus.addScaledVector(right,-.61)
    if(id==='gudni')focus.addScaledVector(right,.83)
    if(id==='kristjan'){
      const head=stage['vehicles'][0].root.getObjectByName('Rider helmet')
      if(head)focus.lerp(head.getWorldPosition(pos),.35)
      focus.addScaledVector(right,.84)
      focus.y-=.18
    }
    if(id==='formation'||id==='signal')focus.addScaledVector(forward,id==='formation'?7:2.4)
    if(id==='signal')focus.y+=.59+.41*t
    if(id==='view'||id==='sweep')focus.addScaledVector(forward,6.7)
    if(id==='dash'){
      // Keep the stripe fixed in frame and let both leaders run through it.
      const line=track.at(0)
      eye.copy(line.position).addScaledVector(line.forward,l(0)).addScaledVector(line.right,l(1))
      eye.y+=l(2)
      focus.copy(line.position).addScaledVector(line.forward,-1.4).addScaledVector(line.right,.8-1.7*t)
      focus.y+=1.02
      // Pan with the second rider, leaving a clear view of the stripe
      // until the front wheels hit. Keep the red cab in the centre.
      const tractor=race.racers.find(p=>p.car.id==='massey')!
      const route=track.at(tractor.distance)
      pos.copy(route.position).addScaledVector(route.right,tractor.lateral)
      pos.y+=1.49
      focus.lerp(pos,ease(clamp((frame-103)/12,0,1)))
    }
    if(id==='light'){
      const q=clamp((frame-73)/71,0,1)
      const end=ease(q)
      eye.addScaledVector(right,3.48*end)
      eye.addScaledVector(forward,2.92*end)
      eye.y-=.72*end
      focus.addScaledVector(forward,3.7*(1-t))
      focus.y+=.28*(1-t)
    }
    if(id==='pull')focus.addScaledVector(forward,-2.43*(1-ease(t)))
    if(id==='pad')focus.addScaledVector(right,-2.4)
    if(id==='inside')focus.addScaledVector(right,2.04)
    if(id==='trigger')focus.y+=.62
    if(id==='shoulder')focus.y+=.21
    if(id==='evade'||id==='strike')focus.addScaledVector(forward,-1.78*(1-t))
    view.position.copy(eye)
    view.lookAt(focus)
    view.rotateZ(l(4))
    view.fov=l(3)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
    stage['shadows']!.follow(focus,Math.max(32,eye.distanceTo(focus)*.88))
    stage['sky']!.update(0,view)
    stage['rain']?.update(view,stage['vehicles'],stage['rainTime'],subject.speed,true,false)
    stage.renderView()
    mic.push({tick:sim.tick,cars:race.racers.map((r,i)=>{
      pos.copy(stage['vehicles'][i].root.position)
      const d=pos.distanceTo(eye)
      pos.project(view)
      const pan=clamp(pos.x*(pos.z>1?-1:1),-1,1)
      return {id:r.car.id,speed:r.speed,d,pan}
    })})
  }
}
export function setup(stage:Stage,id:string,start:number,_seconds:number,mic:Mic[]):Shot {
  stage['p'].winter=false
  stage['p'].camera=0
  setPlateSeed(0)
  if(id in views)return panorama(stage,id)
  if(id==='title')return horizon(stage)
  if(id in dolly)return raceShot(stage,id,start,mic)
  throw new Error('Missing camera '+id)
}
