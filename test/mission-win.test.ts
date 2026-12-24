import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import type { FieldContext } from '../src/field'
import { MissionCut } from '../src/mission-cut'
import { flavours, MissionWin, type Flavour } from '../src/mission-win'
import { kitHouse } from '../src/mission-house'
import type { KitHouse } from '../src/mission-kit'
import type { LensTheatre } from '../src/mission-lens'
import { road624 } from '../src/road-624'
import { storyFloor } from '../src/story-floor'
import { storyRoute } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

Object.assign(globalThis,{Path2D:class {addPath() {}}})
const shade=()=>({addColorStop() {}})
const brush=new Proxy({createLinearGradient:shade,createRadialGradient:shade,createConicGradient:shade} as object,{get:(o,k)=>Reflect.get(o,k)??(()=>{})})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>brush})}})

/** The celebration of one kind of mission on a flat field, and how high each of the two stands in every picture of its first second. */
const heights=(flavour:Flavour)=>{
  const root=new T.Group(), ctx={root,ground:()=>0,light:'day',winter:true,track:{id:'none'}} as unknown as FieldContext
  const theatre={shelf:new T.Group(),camera:new T.PerspectiveCamera(50,1.6)} as unknown as LensTheatre
  const machine=new T.Group(), win=new MissionWin(ctx,{} as KitHouse,flavour,theatre,{} as MissionCut)
  win.start({summary:'',at:{x:0,z:0,yaw:0},machine},undefined,()=>{})
  const pair=['Aron Máni','Jói'].map(name=>root.getObjectByName(name)!), seen:number[]=[]
  let lift=0
  for(let i=0;i<40;i++) {
    seen.push(...pair.map(p=>p.getWorldPosition(new T.Vector3()).y))
    win.frame(1/60,false)
    lift=Math.max(lift,machine.position.y)
  }
  return {most:Math.max(...seen),lift}
}

test('whoever stood on the ground at the end of a page stands on it as the dance begins',()=>{
  const winter=heights({...flavours.winter,dissolve:true,parked:true})
  assert.ok(winter.most<.02,'highest '+winter.most)
  assert.equal(winter.lift,0,'and the machine beside them keeps its wheels on the ground')
  assert.ok(heights(flavours.winter).most>.5,'out of a machine they leap, as before')
})
test('on the last picture nobody stands behind another, and everybody is whole beside the medal',()=>{
  for(const yaw of [0,Math.PI])for(const aspect of [1.6,16/9]) {
    const root=new T.Group(), ctx={root,ground:()=>0,light:'day',winter:true,track:{id:'none'}} as unknown as FieldContext
    const camera=new T.PerspectiveCamera(50,aspect), theatre={shelf:new T.Group(),camera} as unknown as LensTheatre
    const win=new MissionWin(ctx,{} as KitHouse,{...flavours.sea,dissolve:true,parked:true},theatre,{} as MissionCut)
    win.start({summary:'',at:{x:0,z:0,yaw},machine:new T.Group()},undefined,()=>{})
    const view=()=>win.view({eye:new T.Vector3(0,2,9),aim:new T.Vector3(),fov:50},1/60)
    for(let i=0;i<60*16;i++) {win.frame(1/60,false);view()}
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect), names=['Aron Máni','Jói']
    lens.position.copy(eye)
    lens.lookAt(aim)
    lens.updateMatrixWorld()
    const people=[...names.map(name=>root.getObjectByName(name)!),...root.getObjectByName('Cast')!.children.filter(o=>o instanceof T.Group)]
    assert.equal(people.length,5)
    // Across the picture, from -1 to 1.
    const at=people.map(p=>p.getWorldPosition(new T.Vector3()).setY(1).project(lens).x).sort((a,b)=>a-b)
    for(const [i,x] of at.entries()) {
      assert.ok(x>-.3&&x<.93,'whole beside the medal: '+at.map(x=>x.toFixed(2)))
      if(i)assert.ok(x-at[i-1]>.13,'side by side: '+at.map(x=>x.toFixed(2)))
    }
  }
})
test('the bonfire burns beside them on its last picture, not behind anybody nor behind a pole, and the lens never flies off',()=>{
  const land=terrainFor(road624), ground=(x:number,z:number)=>land.height(x,z), goal=storyRoute('bonfire').at(-1)![0]
  // Where the W key alone leaves the car, and where the second place is needed.
  for(const car of [{x:-681.3,z:-711.6,yaw:-.82},{x:-690,z:-711,yaw:.4}])for(const aspect of [1.6,16/9]) {
    const root=new T.Group(), ctx={root,ground,light:'aurora',winter:true,track:road624} as unknown as FieldContext
    const camera=new T.PerspectiveCamera(50,aspect), theatre={shelf:new T.Group(),camera} as unknown as LensTheatre
    const win=new MissionWin(ctx,{} as KitHouse,{...flavours.surprise,dissolve:true,parked:true,cocoa:true},theatre,{} as MissionCut), at=storyFloor('bonfire',car,goal)!
    win.start({summary:'',at,machine:new T.Group()},undefined,()=>{})
    const start={eye:new T.Vector3(at.x,ground(at.x,at.z)+2,at.z),aim:new T.Vector3(goal.x,40,goal.z),fov:50}, view=()=>win.view(start,1/60)
    let far=0
    for(let i=0;i<60*12;i++) {
      win.frame(1/60,false)
      const {eye}=view()
      far=Math.max(far,Math.hypot(eye.x-at.x,eye.z-at.z))
    }
    assert.ok(far<8,'the lens is '+far.toFixed(1)+' m away')
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect)
    lens.position.copy(eye)
    lens.lookAt(aim)
    lens.updateMatrixWorld()
    const across=(p:T.Vector3)=>p.clone().project(lens).x, over=(x:number,z:number)=>new T.Vector3(x,ground(x,z)+1.2,z)
    const people=[...['Aron Máni','Jói'].map(name=>root.getObjectByName(name)!),...root.getObjectByName('Cast')!.children.filter(o=>o instanceof T.Group)].map(p=>across(p.getWorldPosition(new T.Vector3())))
    const fire=across(over(goal.x-17,goal.z-12)), rope=new FarmKit(ground,'aurora').world.ground(goal.x,goal.z,Math.atan2(-17,-12)).ground(0,4.5).ground(-3,1.2)
    assert.ok(fire>-.35&&fire<.95,'the fire is in the picture: '+fire.toFixed(2))
    for(const x of people)assert.ok(Math.abs(x-fire)>.1,'nobody hides it: '+fire.toFixed(2)+' '+people.map(x=>x.toFixed(2)))
    for(const s of [-1,1]) {
      const pole=across(rope.ground(9*s,0).origin.clone().setY(ground(goal.x,goal.z)+3))
      assert.ok(Math.abs(pole-fire)>.1)
      for(const x of people)assert.ok(Math.abs(x-pole)>.08,'no pole behind a head: '+pole.toFixed(2)+' '+people.map(x=>x.toFixed(2)))
    }
    // The word on the ridge of the hall, from its first letter to its last.
    const [,lat,lon,bearing,,long]=parcels.find(([id])=>id==='vonarland')!, hall=over((lon-road624.lon)*45400,(road624.lat-lat)*111500)
    const ridge=new FarmKit(ground,'aurora').world.at(hall.x,hall.y,hall.z,(180-bearing)*Math.PI/180).at(0,5.2,long/2)
    const word=[-4.9,4.9].map(x=>across(ridge.at(x,0,0).origin.clone())).sort((a,b)=>a-b)
    for(const x of people)assert.ok(x+.037<word[0]||x-.037>word[1],'no letters out of a head: '+word.map(x=>x.toFixed(2))+' '+people.map(x=>x.toFixed(2)))
  }
})
test('they keep the clothes of their page for the dance',()=>{
  for(const page of ['snowmobile','feed','rally','bonfire','rubbish'] as const) {
    const {flavour}=kitHouse({card:undefined,id:page,page,winter:true,title:'',stage:{},audio:{}} as unknown as Parameters<typeof kitHouse>[0])
    assert.equal(flavour?.suit,page)
    assert.equal(!!flavour?.cocoa,page==='bonfire','cocoa in their hands under the stars, and only there')
  }
})
test('nothing sweeps over the frame of the pages from the rubbish to the rally: one picture goes over into the next',()=>{
  for(const page of ['snowmobile','feed','rally','bonfire','rubbish'] as const) {
    const {flavour}=kitHouse({card:undefined,id:page,page,winter:true,title:'',stage:{},audio:{}} as unknown as Parameters<typeof kitHouse>[0])
    assert.deepEqual(flavour?.wipes,['fade'])
    assert.ok(flavour?.dissolve)
  }
})
