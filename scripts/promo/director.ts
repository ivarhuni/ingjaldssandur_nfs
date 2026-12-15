// Sandur. The cut runs at 60 fps, the cars at a fixed 120 Hz.
// All cameras move in game metres and observe the live rig and weather.
import { DirectionalLight, HemisphereLight, MathUtils, Vector3 } from 'three'
import type { Stage } from '../../src/stage'
import type { SkyLight } from '../../src/sky'
import { terrainFor } from '../../src/terrain-height'
import { skyDirection } from '../../src/sky'
import { updateWorld } from '../../src/world'
import { tracks } from '../../src/tracks'
import { setPlateSeed } from '../../src/plates'
import { makeDriver } from '../trailer/fjord-film/drive'
import { action } from './action'
import { five } from './five'
import { portrait } from './portraits'
import { plateShot } from './plates'
export { graphics } from './titles'
export { default as timeline } from './cuts.json'

type Take=(u:number,dt:number)=>void
type Point=[number,number,number]
const {lerp}=MathUtils
const ease=(u:number)=>u*u*(3-2*u)
const axis=new Vector3(0,1,0)
const seed=0 // The original eleven inscriptions, including Siggi on the Volvo.
const aerial:Record<string,[string,SkyLight,Point,Point,Point,Point,number,number]>={
  // The approach from the valley road reveals the working L-shaped
  // fjárhús, two lower roofs and the farmhouse across the grass.
  homestead:['brekka','day',[83,32,138],[51,15,58],[8,12,-23],[14,5,-22],31,26],
  headland:['hals','aurora',[2,296,1012],[155,305,908],[432,58,1169],[432,56,1169],49,39],
  roof:['brekka','sunset',[-32,8.9,3],[-25,8.4,11.75],[-7.4,7.2,-18],[-7.4,6.5,-18],43,39],
}
function vista(stage:Stage,id:string):Take {
  const [site,light,from,to,a,b,f,g]=aerial[id]
  const track=tracks.find(x=>x.id===site)!
  stage.visit(track,light)
  if (id==='roof') {
    // Balance the sunset key against skylight. Keep a soft highlight on
    // the white plaster and green roof without losing the warm horizon.
    for (const light of stage['scene'].children) {
      if(light instanceof DirectionalLight && light.intensity>3) light.color.setHex(0xffd8b3)
      if(light instanceof HemisphereLight) light.color.setHex(0xfff6ed)
    }
  }
  const ground=terrainFor(track)
  const anchor=([x,y,z]:Point)=>new Vector3(x,Math.max(ground.water,ground.height(x,z))+y,z)
  const path=[from,to,a,b].map(anchor), eye=new Vector3(),focus=new Vector3()
  return (u,dt)=>{
    const v=.62*u+.38*ease(u)
    eye.lerpVectors(path[0],path[1],v)
    focus.lerpVectors(path[2],path[3],ease(u))
    stage.drawTour(eye,focus,lerp(f,g,v),dt)
  }
}

function sunset(stage:Stage):Take {
  const track=tracks.find(t=>t.id==='saebol')!
  stage.visit(track,'sunset')
  const sky=stage['sky']!,world=stage['world']!,view=stage.view
  for(let i=0;i<1540;i++){sky.update(.1,view);updateWorld(world,.1)}
  const ray=skyDirection(track,'sunset').setY(.024).applyAxisAngle(axis,.25)
  const eye=new Vector3(),target=new Vector3()
  return (u,dt)=>{
    eye.set(-154-23*u,3.6+2.8*u,-266-26*u)
    target.addVectors(eye,ray)
    stage.drawTour(eye,target,49-7*ease(u),dt)
  }
}

// Each lens has a start and end pose relative to the racing line. Values are
// longitudinal, transverse, height, vertical field of view, and roll.
type Lens=[number,number,number,number,number]
const driving:Record<string,[string,string,SkyLight,number,Lens,Lens]>={
  departure:['brekka','cx30','day',670,[-4.8,1.8,.6,49,.012],[-16.1,-4.1,6.8,36,-.024]],
  meeting:['vonarland','lancer','day',6744,[5.8,18.9,4.84,32,.005],[9.4,1.1,1.2,29,-.032]],
  estate:['astun','volvo','day',1060,[6.9,-7.1,3.9,31,-.032],[-7.1,-6.9,2.5,39,.016]],
  switchback:['road-624','rover','day',4920,[-11,-3,4,42,-.025],[-19,12,21,47,.06]],
  crossing:['road-624','cx30','rain',19520,[-7.8,2.2,2,46,.02],[-26,16,20,51,-.07]],
  squall:['villingadalur','legacy03','rain',1010,[-6.8,3,.78,46,0],[-5.35,1.7,1.95,39,.037]],
  saloon:['hals','legacy01','rain',1498,[7.5,-1.1,1.56,35,.045],[9.4,2.2,3.4,31,-.056]],
  straight:['saebol-3','cx3','sunset',1132,[-13.2,-1.35,2.56,37,-.025],[-7.77,-1.3,1.54,40,.024]],
  storm:['alfadalur','lancer','aurora',1914,[-11.9,-5.3,4.1,36,-.019],[-5.7,2.2,.83,43,.03]],
  highland:['hraun','rover','sunset',1332,[8.5,5,2.83,38,-.04],[7.1,-3,1.05,35,.021]],
  ridge:['saebol-1','legacy03','day',1760,[-17,-2.6,9.9,37,.041],[-26,-9,21,39,-.06]],
  whiteout:['road-624','cx30','day',408,[-12,2.8,4.8,47,.022],[-6.8,2.1,1.12,44,-.018]],
  // One fixed simulation at Hraun. At tick 1116 the Superstock is
  // level with the Mazda. Resume at that instant from a tail camera.
  stalk:['hraun','cx30','day',900,[5.35,-1.36,1.26,49,.025],[6.1,-2.2,1.8,47,-.016]],
  slingshot:['hraun','cx30','day',1116,[-7.1,-1.6,2.37,43,-.023],[-8.3,.3,3.35,46,.028]],
  heritage:['brekka','massey','day',985,[8.4,2.2,1.36,33,-.024],[3.4,6.9,1.75,38,.032]],
  fell:['hraun','massey-rally','day',1440,[-9.2,-3.8,3.45,39,.012],[-6.5,3.1,.94,46,.017]],
  low:['alfadalur','massey-rod','sunset',2040,[6.8,5.7,1.04,40,.015],[8,-2,1.88,35,-.037]],
  pull:['airport','massey-super','sunset',1200,[4.7,7.8,1.17,37,.02],[-5.9,7.2,1.61,43,-.042]],
  red:['airport','massey-max','sunset',756,[-6.8,.6,2.3,40,.024],[-9.8,-4.2,2.09,44,-.049]],
  grid:['brekka','cx30','sunset',0,[-17.5,-4.1,5.2,44,.015],[-13.1,3,4.4,45,-.025]],
  start:['brekka','cx30','sunset',216,[-9.7,1.2,1.02,47,-.025],[-8.3,-1.4,1.79,46,.027]],
  chase:['brekka','cx30','sunset',432,[-11,-4.9,6.1,36,.027],[-14,-5.6,5,36,-.072]],
  fender:['brekka','cx30','sunset',576,[-1.18,2.46,.52,37,.012],[-.84,2.33,.53,35,.024]],
  surge:['brekka','cx30','sunset',648,[4.3,3.6,1.33,36,.018],[3.41,4.14,1.83,36,.002]],
  beach:['saebol','corolla','sunset',6010,[-7.4,2.6,1.2,43,.013],[-14.2,7.1,3.46,44,-.019]],
  pass:['saebol','cx30','sunset',2090,[7.8,-2.3,1.1,32,.034],[5.3,5.9,4.2,42,-.017]],
  duel:['saebol','cx30','sunset',2306,[-6.7,2.4,3.8,44,-.02],[-7.1,2,6.7,51,.02]],
  'race-home':['brekka','cx30','sunset',1690,[-5.8,-2.1,.84,45,-.025],[-16,7.9,4.66,40,.039]]
}

function raceShot(stage:Stage,id:string):Take {
  const [site,car,light,first,from,to]=driving[id]
  const sim=makeDriver(site,car), {race}=sim
  const {track,player}=race, land=terrainFor(track)
  const view=stage.view
  stage.start(race,sim.tune,undefined,light)
  const shutter=stage['shutter'], original=shutter?.draw, render=stage.renderView
  sim.advance(Math.max(0,first-120))
  land.time.value=sim.tick/120
  const focus=new Vector3(),eye=new Vector3()
  let next=first
  return (u,dt)=>{
    // Advance suspension, lamps, wheels, wake and weather on their real
    // ticks. Render once with the dolly camera once the world has caught up.
    try {
      stage.renderView=()=>{}
      if(shutter)shutter.draw=()=>{}
      while(sim.tick<next) {
        sim.advance(sim.tick+2)
        stage.drawRace(race,dt)
      }
    } finally {
      stage.renderView=render
      if(shutter)shutter.draw=original!
    }
    next+=2
    const s=.32*u+.68*ease(u)
    const l=(i:number)=>lerp(from[i],to[i],s)
    const pose=track.at(player.distance)
    focus.copy(pose.position).addScaledVector(pose.right,player.lateral)
    eye.copy(focus).addScaledVector(pose.forward,l(0)).addScaledVector(pose.right,l(1))
    eye.y+=l(2)
    eye.y=Math.max(eye.y,land.height(eye.x,eye.z)+.5)
    const tractor=car.startsWith('massey')
    focus.y+=tractor?1.38:car==='rover'?1.15:.87
    // Allow the eye to overtake rather than looking straight down at the roof.
    focus.addScaledVector(pose.forward,Math.max(0,-l(0)-8)*.34)
    if(id==='fender') {
      focus.y-=.42
      focus.addScaledVector(pose.forward,1.18+.15*s)
      focus.addScaledVector(pose.right,.81)
    }
    if(id==='grid')focus.y+=.51+.49*s
    if(id==='start')focus.y+=.36+.64*s
    if(id==='slingshot')focus.addScaledVector(pose.forward,.82*s)
    if(id==='meeting'){
      // Hold Vorblóm above the road, falling away from the Lancer
      // as it sweeps past the hall and turns back into the valley.
      const hall=new Vector3(5,land.height(5,15)+3.1,15)
      focus.lerp(hall,.15*(1-ease(u)))
      focus.y+=.91*(1-ease(u))
    }
    if(id==='whiteout'){
      // Track the launch past Guðnabúð. Keep the orange timber on the
      // left in frame until the car draws level, then follow the car away.
      const edge=track.at(37)
      const hut=edge.position.addScaledVector(edge.right,-8.3)
      hut.y=land.height(hut.x,hut.z)+1.48
      const approach=1-ease(Math.min(1,Math.max(0,(player.distance-28)/24)))
      focus.lerp(hut,.48*approach)
      eye.addScaledVector(pose.forward,-6*approach)
    }
    if(id==='switchback'){
      // Climb above the outside of the bend. The road turns under a camera
      // whose bearing stays independent of the Rover's steering.
      const turn=track.at(1589)
      const boom=12+15*s
      eye.copy(focus).addScaledVector(turn.forward,-boom).addScaledVector(turn.right,6+4*s)
      eye.y=Math.max(focus.y+3+23*s,land.height(eye.x,eye.z)+1.2)
      focus.lerp(turn.position,.22*s)
    }
    if(id==='crossing'){
      // Hold the bridge as the Mazda runs away from us, letting Áin carry
      // the eye across the cut to the wet mountain stretch.
      const span=track.at(6105)
      eye.copy(span.position).addScaledVector(span.forward,4+22*s).addScaledVector(span.right,-15-64*s)
      eye.y+=4+26*s
      focus.lerp(span.position,.22+.73*s)
    }
    view.position.copy(eye)
    view.lookAt(focus);view.rotateZ(l(4))
    view.fov=l(3)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
    stage['shadows']!.follow(focus,Math.max(32,eye.distanceTo(focus)*.88))
    stage['sky']!.update(0,view)
    stage['rain']?.update(view,stage['vehicles'],stage['rainTime'],player.speed,true,false)
    stage.renderView()
  }
}

// Frame a second take of existing live stunt simulations. Orbit the focus in
// world space, keeping the incoming and outgoing flight paths independent.
function alternate(stage:Stage,draw:Take,angle:number,rise:number,push:number):Take {
  const render=stage.drawField
  const eye=new Vector3()
  return (u,dt)=>{
    stage.drawField=(from,target,fov,step,driver,speed)=>{
      eye.subVectors(from,target).applyAxisAngle(axis,angle*(1-.64*ease(u)))
      eye.multiplyScalar(lerp(push,1.03,ease(u))).add(target)
      eye.y+=rise*(1-u)
      render.call(stage,eye,target,fov,step,driver,speed)
    }
    try {draw(u,dt)} finally {stage.drawField=render}
  }
}

export function setup(stage:Stage,id:string,seconds:number):Take {
  stage['p'].winter=['whiteout','switchback','runway'].includes(id)
  stage['p'].camera=0
  setPlateSeed(seed)
  if(id in aerial)return vista(stage,id)
  if(id in driving)return raceShot(stage,id)
  if(id==='last-light')return sunset(stage)
  if(id.startsWith('plate-')) return plateShot(stage,Number(id.slice(6)),seconds,seed)
  if(id==='ignition')return alternate(stage,portrait(stage,'rim'),.24,.09,1.19)
  if(id==='light-up')return alternate(stage,five(stage,'lights',seconds),-.18,1.1,1.02)
  if(id==='line')return alternate(stage,five(stage,'lineup',seconds),-.45,5.3,1.05)
  if(id==='runway')return alternate(stage,action(stage,id,seconds),.94,.75,1.09)
  if(id==='sea-drift')return alternate(stage,action(stage,'fjaran',seconds),-.31,.85,1.22)
  if(id==='arena')return alternate(stage,action(stage,id,seconds),2.17,1.65,.99)
  if(id==='ring')return alternate(stage,action(stage,id,seconds),-.74,-12,.87)
  throw new Error('Unknown camera '+id)
}
