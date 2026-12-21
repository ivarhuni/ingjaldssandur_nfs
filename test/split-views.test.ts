import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { GridDetail } from '../src/grid-detail'
import { applyDriverPlate, plateNames, plateStyle, setPlateSeed } from '../src/plates'
import { Race } from '../src/race'
import { SplitRace } from '../src/split-race'
import { Stage } from '../src/stage'
import { SplitViews } from '../src/split-views'
import type { SplitChoice } from '../src/split-layout'
import { makeJumpPose } from '../src/stunt-pose'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Drive, VehicleModel } from '../src/types'
import { impacts } from '../src/impact-events'

const track=racingTracks.find(t=>t.id==='hals')!
const car=cars[0]
const tune=makeTune(car)
const race=()=>new Race(track,car,tune,false,'rookie',0,true)

test('both split seats reserve their plate before the other ten are dealt', t=>{
  t.after(()=>setPlateSeed(0))
  const first=race()
  for(const seed of [0,12,624]) {
    setPlateSeed(seed)
    applyDriverPlate(car.id,'Edda','champion')
    for(const second of ['rAkUr','Sæból','EDDA']) {
      const grid=new GridDetail(first,second)
      assert.equal(grid.plates[0],'Edda')
      if(second!=='EDDA')assert.equal(grid.plates[1],second)
      assert.equal(new Set(grid.plates.map(v=>v.toLowerCase())).size,12)
    }
  }
})

test('one scene draws two independent live seats without stepping the pack twice', t=>{
  t.after(()=>setPlateSeed(0))
  applyDriverPlate(car.id,'Ásta','champion')
  const first=race()
  const other=first.racers[1].car
  const secondTune={...makeTune(other),paint:'#228844'}
  const {second}=new SplitRace(first,secondTune)
  const scene=new T.Scene()
  const view=new T.PerspectiveCamera(60,1.6,.32,6500)
  const viewport=new T.Vector4(0,0,801,481),clip=new T.Vector4(4,5,24,99)
  const captures:{cam:T.PerspectiveCamera,viewport:number[],visible:boolean[],first:VehicleModel}[]=[]
  const skySteps:number[]=[]
  let clipped=false,fail=false
  const canvas={
    domElement:{width:1201,height:721}, getPixelRatio:()=>1.5,
    getSize:(v:T.Vector2)=>v.set(801,481),
    getViewport:(v:T.Vector4)=>v.copy(viewport),getScissor:(v:T.Vector4)=>v.copy(clip),
    setViewport:(x:T.Vector4|number,y:number,w:number,h:number)=>typeof x==='number'?viewport.set(x,y,w,h):viewport.copy(x),
    setScissor:(x:T.Vector4|number,y:number,w:number,h:number)=>typeof x==='number'?clip.set(x,y,w,h):clip.copy(x),
    getScissorTest:()=>clipped,setScissorTest:(value:boolean)=>{clipped=value},
    compile(){},getContext:()=>({flush(){}}),
    shadowMap:{enabled:true},renderLists:{dispose(){}},
    render(world:T.Scene,cam:T.PerspectiveCamera) {
      assert.equal(world,scene)
      assert(clipped)
      if(clip.z===1)return
      assert(clip.equals(viewport))
      if(fail&&cam!==view)throw Error('interrupted second view')
      captures.push({cam,viewport:viewport.clone().multiplyScalar(1.5).round().toArray(),
        visible:vehicles.slice(0,2).map(car=>car.root.visible),first:rig.grid.nearby[0]})
    },
  }
  const vehicles:VehicleModel[]=[]
  const p={camera:0,motion:true,quality:'performance',winter:false,split:'stack'}
  const rig=Object.assign(Object.create(Stage.prototype),{
    scene,canvas,p,view,vehicles,chase:new Chase(),obstructing:[],filtering:1,
    beams:[new T.SpotLight(),new T.SpotLight()],
    driving:makeTrackFrame(),rival:makeTrackFrame(),cameraLane:makeTrackFrame(),ahead:makeTrackFrame(),
    jump:makeJumpPose(),here:new T.Vector3(),aim:new T.Vector3(),world:new T.Group(),
    road:Object.assign(new T.Group(),{pavement:{markGrid(){},material:{map:new T.Texture()}}}),
    landscape:()=>new T.Group(),shadows:{prepare(){},follow(){}},sky:{update(dt:number){skySteps.push(dt)}},
    tourPrograms:new Set(),visited:new Set(),host:{hidden:false},mode:'race',
    environment:{texture:null},inspection:{lamp:new T.Group()},multisample:{dispose(){}},
  })
  const stage:Stage=rig
  stage.startSplit(first,second,tune,secondTune,'Elín','day')
  assert.deepEqual(rig.grid.plates.slice(0,2),['Ásta','Elín'])
  assert.equal(plateNames[car.id],'Ásta')
  assert.equal(plateStyle(car.id),'champion')
  assert.equal(vehicles.length,12)
  for(const model of vehicles.slice(0,2))assert.equal(model.root.getObjectByName('Distant rival'),undefined)
  assert(vehicles[2].root.getObjectByName('Distant rival'))
  let steps=0
  for(const model of vehicles){
    const update=model.update
    model.update=(...args)=>{steps++;update(...args)}
  }
  captures.length=skySteps.length=0
  first.countdown=second.countdown=0
  Object.assign(first.player,{distance:300,lateral:0,speed:42})
  Object.assign(second.player,{distance:700,lateral:0,speed:10})
  stage.drawSplit(first,second,1/60)
  assert.equal(steps,12)
  assert.deepEqual(skySteps,[1/60,0])
  assert.deepEqual(captures.map(c=>c.viewport),[[0,360,1201,361],[0,0,1201,360]])
  assert.equal(captures[0].cam,view)
  assert.notEqual(captures[0].cam,captures[1].cam)
  for(const [i,frame] of captures.entries()){
    assert.equal(frame.cam.aspect,1201/(361-i))
    assert.equal(frame.first,vehicles[i])
    assert(frame.cam.position.distanceTo(vehicles[i].root.position)<12)
  }
  assert.notEqual(rig.chase.zoom,rig.split.chase.zoom)
  second.player.distance=first.player.distance-4
  stage.drawSplit(first,second,1/60)
  assert.deepEqual(captures[2].visible,[true,false])
  assert.deepEqual(captures[3].visible,[true,true])
  p.camera=2
  stage.drawSplit(first,second,1/60)
  assert.deepEqual(captures[4].visible,[false,true])
  assert.deepEqual(captures[5].visible,[true,false])
  p.camera=0
  first.time=40
  first.player.finished=40
  second.time=44
  second.player.distance=500
  stage.drawSplit(first,second,1/60)
  assert.deepEqual(captures[6].visible,[true,true])
  assert.deepEqual(captures[7].visible,[false,true])
  fail=true
  assert.throws(()=>stage.drawSplit(first,second,0),/interrupted/)
  assert.deepEqual(viewport.toArray(),[0,0,801,481])
  assert.deepEqual(clip.toArray(),[4,5,24,99])
  assert.equal(clipped,false)
  stage.stop()
  assert.equal(view.aspect,801/481)
  assert.equal(rig.split,undefined)
  assert.equal(scene.children.length,0)
})

// A fake renderer that records what each layout asks of it: viewports,
// clears, the stencil state and the camera's view offset at every render.
type Shot={cam:T.PerspectiveCamera,viewport:number[],aspect:number,offset:boolean,stencil:string,mask:boolean}
export function splitRig(split:SplitChoice,{width=1201,height=721,ratio=1.5,stencil=true}={}) {
  applyDriverPlate(car.id,'Ásta','champion')
  const first=race()
  const secondTune={...makeTune(first.racers[1].car),paint:'#228844'}
  const pair=new SplitRace(first,secondTune)
  const {second}=pair
  const scene=new T.Scene()
  const view=new T.PerspectiveCamera(60,1.6,.32,6500)
  const css=[width/ratio,height/ratio]
  const viewport=new T.Vector4(0,0,css[0],css[1]),clip=new T.Vector4(0,0,css[0],css[1])
  const shots:Shot[]=[], log:string[]=[]
  const test={on:false,func:'',op:'',locked:false}
  let clipped=false
  const buffer={
    setTest(on:boolean){ if(!test.locked)test.on=on },
    setFunc(func:number,ref:number){ test.func=func+':'+ref },
    setOp(a:number,b:number,c:number){ test.op=[a,b,c].join(',') },
    setLocked(lock:boolean){ test.locked=lock; log.push(lock?'lock':'unlock') },
    setMask(){}, setClear(){}, reset(){},
  }
  const canvas={
    domElement:{width,height}, getPixelRatio:()=>ratio, autoClear:true,
    getSize:(v:T.Vector2)=>v.set(css[0],css[1]),
    getViewport:(v:T.Vector4)=>v.copy(viewport),getScissor:(v:T.Vector4)=>v.copy(clip),
    setViewport:(x:T.Vector4|number,y:number,w:number,h:number)=>typeof x==='number'?viewport.set(x,y,w,h):viewport.copy(x),
    setScissor:(x:T.Vector4|number,y:number,w:number,h:number)=>typeof x==='number'?clip.set(x,y,w,h):clip.copy(x),
    getScissorTest:()=>clipped,setScissorTest:(value:boolean)=>{clipped=value},
    clear(c:boolean,d:boolean,s:boolean){ log.push('clear:'+[c,d,s].join(',')+':'+(clipped?'clipped':'whole')) },
    state:{buffers:{stencil:buffer}},
    compile(){},getContext:()=>({flush(){},getContextAttributes:()=>({stencil})}),
    shadowMap:{enabled:true},renderLists:{dispose(){}},
    render(world:T.Scene,cam:T.PerspectiveCamera) {
      if(clip.z===1&&clipped)return
      const mask=world!==scene
      if(mask) {
        // The stencil fan: three sets the test from its material.
        const m=(world.children[0] as T.Mesh).material as T.Material
        log.push('mask:'+[m.stencilWrite,m.stencilFunc,m.stencilRef,m.stencilZPass,m.colorWrite,m.depthTest].join(','))
        return
      }
      log.push('render:'+(canvas.autoClear?'auto':'manual'))
      shots.push({cam,viewport:viewport.clone().multiplyScalar(ratio).round().toArray(),aspect:cam.aspect,
        offset:!!cam.view?.enabled,stencil:test.on?test.func+'/'+test.op+(test.locked?'/locked':''):'off',mask})
    },
  }
  const vehicles:VehicleModel[]=[]
  const p={camera:0,motion:true,quality:'performance',winter:false,split}
  const rig=Object.assign(Object.create(Stage.prototype),{
    scene,canvas,p,view,vehicles,chase:new Chase(),obstructing:[],filtering:1,
    beams:[new T.SpotLight(),new T.SpotLight()],
    driving:makeTrackFrame(),rival:makeTrackFrame(),cameraLane:makeTrackFrame(),ahead:makeTrackFrame(),
    jump:makeJumpPose(),here:new T.Vector3(),aim:new T.Vector3(),world:new T.Group(),
    road:Object.assign(new T.Group(),{pavement:{markGrid(){},material:{map:new T.Texture()}}}),
    landscape:()=>new T.Group(),shadows:{prepare(){},follow(){}},sky:{update(){}},
    tourPrograms:new Set(),visited:new Set(),host:{hidden:false},mode:'race',
    environment:{texture:null},inspection:{lamp:new T.Group()},multisample:{dispose(){}},
  })
  const stage:Stage=rig
  stage.startSplit(first,second,tune,secondTune,'Elín','day')
  // The prime drew the grid; each test starts the planner from its own first frame.
  rig.split.reset()
  const primed=[...log]
  shots.length=log.length=0
  first.countdown=second.countdown=0
  return {stage,rig,first,second,pair,shots,log,canvas,test,css,p,primed}
}

test('9: side by side draws two columns at their own aspect',t=>{
  t.after(()=>setPlateSeed(0))
  const {stage,first,second,shots}=splitRig('side')
  Object.assign(first.player,{distance:300,lateral:0,speed:42})
  Object.assign(second.player,{distance:700,lateral:0,speed:10})
  stage.drawSplit(first,second,1/60)
  assert.deepEqual(shots.map(s=>s.viewport),[[0,0,601,721],[601,0,600,721]])
  assert.deepEqual(shots.map(s=>s.aspect),[601/721,600/721])
  // The lens rule widens the narrow half by (1.27 - 0.83) * 19 = 8.3 degrees.
  assert.ok(shots[0].cam.fov>59+(1.27-601/721)*19-1,String(shots[0].cam.fov))
  assert.deepEqual(shots.map(s=>s.offset),[false,false])
})

test('13: side and stack never plan, mask, blend or draw the merged pair',t=>{
  t.after(()=>setPlateSeed(0))
  const spied:string[]=[]
  const methods=SplitViews.prototype as unknown as Record<string,(...args:unknown[])=>unknown>
  for(const name of ['plan','mask','blend','aim']) {
    const original=methods[name]
    methods[name]=function(this:SplitViews,...args:unknown[]){spied.push(name);return original?.apply(this,args)}
    t.after(()=>{methods[name]=original})
  }
  for(const layout of ['side','stack'] as const) {
    const {stage,rig,first,second,shots,log,primed}=splitRig(layout)
    // The prime warms the stencil path once for every layout (design 5.6), then never again.
    assert.equal(primed.filter(l=>l.startsWith('mask')).length,1)
    assert.deepEqual(spied.filter(n=>n!=='aim'),['plan','mask'])
    spied.length=0
    const modes:string[]=[]
    const draw=rig.drawDriver
    rig.drawDriver=function(...args:unknown[]){modes.push(String(args[5] ?? 'own'));return draw.apply(this,args)}
    Object.assign(first.player,{distance:300,lateral:0,speed:42})
    Object.assign(second.player,{distance:303,lateral:1,speed:42})
    for(let i=0;i<3;i++)stage.drawSplit(first,second,1/60)
    assert.deepEqual(modes,Array(6).fill('own'))
    assert.ok(log.every(l=>!l.startsWith('clear')&&!l.startsWith('mask')&&l!=='lock'))
    assert.ok(shots.every(s=>s.stencil==='off'&&!s.offset))
  }
  assert.deepEqual(spied.filter(n=>n!=='aim'),[])
})

test('10: dynamic merged draws one full-screen picture with no stencil and no manual clear',t=>{
  t.after(()=>setPlateSeed(0))
  const {stage,rig,first,second,shots,log}=splitRig('dynamic')
  const modes:string[]=[]
  const draw=rig.drawDriver
  rig.drawDriver=function(...args:unknown[]){modes.push(String(args[5] ?? 'own'));return draw.apply(this,args)}
  Object.assign(first.player,{distance:300,lateral:-1.5,speed:30})
  Object.assign(second.player,{distance:304,lateral:1.5,speed:30})
  for(let i=0;i<3;i++)stage.drawSplit(first,second,1/60)
  assert.equal(rig.split.planner.state,'merged')
  assert.deepEqual(modes,['quiet','pair','quiet','pair','quiet','pair'])
  assert.deepEqual(shots.map(s=>s.viewport),Array(3).fill([0,0,1201,721]))
  assert.deepEqual(shots.map(s=>[s.stencil,s.offset,s.aspect]),Array(3).fill(['off',false,1201/721]))
  assert.deepEqual(log,Array(3).fill('render:auto'))
  // Both cars are in the one picture, and neither is hidden for blocking the other.
  assert.equal(shots[0].cam,rig.split.camera)
  for(const car of rig.vehicles.slice(0,2)) {
    const p=car.root.position.clone().project(rig.split.camera)
    assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1)
    assert.equal(car.root.visible,true)
  }
})

test('11: dynamic split clears once, stamps seat two, then draws each seat at EQUAL with KEEP, locked',t=>{
  t.after(()=>setPlateSeed(0))
  const {stage,rig,first,second,shots,log,canvas,test}=splitRig('dynamic')
  Object.assign(first.player,{distance:300,lateral:0,speed:30})
  Object.assign(second.player,{distance:360,lateral:0,speed:30})
  stage.drawSplit(first,second,1/60)
  assert.equal(rig.split.planner.state,'split')
  assert.deepEqual(log,['clear:true,true,true:whole','mask:true,519,1,7681,false,false',
    'lock','render:manual','unlock','lock','render:manual','unlock'])
  assert.deepEqual(shots.map(s=>s.stencil),['514:0/7680,7680,7680/locked','514:1/7680,7680,7680/locked'])
  assert.deepEqual([test.on,test.locked,canvas.autoClear],[false,false,true])
  // The second seat's render throws: the lock, the test and autoClear still come back.
  const render=canvas.render
  canvas.render=function(world:T.Scene,cam:T.PerspectiveCamera){
    if(cam===rig.split.camera)throw Error('interrupted second view')
    return render.call(this,world,cam)
  }
  assert.throws(()=>stage.drawSplit(first,second,1/60),/interrupted/)
  assert.deepEqual([test.on,test.locked,canvas.autoClear],[false,false,true])
})

test('12: the region view offset is on only for the render it frames',t=>{
  t.after(()=>setPlateSeed(0))
  const {stage,rig,first,second,shots}=splitRig('dynamic')
  Object.assign(first.player,{distance:300,lateral:0,speed:30})
  Object.assign(second.player,{distance:360,lateral:0,speed:30})
  const aims:boolean[]=[]
  for(const cam of [rig.view,rig.split.camera] as T.PerspectiveCamera[]) {
    const lookAt=cam.lookAt.bind(cam) as (...args:unknown[])=>void
    cam.lookAt=((...args:unknown[])=>{aims.push(!!cam.view?.enabled);return lookAt(...args)}) as typeof cam.lookAt
  }
  stage.drawSplit(first,second,1/60)
  assert.equal(rig.split.planner.angle,35)
  assert.deepEqual(shots.map(s=>s.offset),[true,true])
  assert.ok(aims.length>0 && aims.every(on=>!on))
  assert.equal(rig.view.view?.enabled ?? false,false)
  assert.equal(rig.split.camera.view?.enabled ?? false,false)
})

// Test 21: the layout changes pixels only. One seeded race, the same recorded
// drives, all three layouts through the real drawSplit, compared every tick.
const idle=():Drive=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false})
function recorded(tick:number):[Drive,Drive] {
  const t=tick/120
  const a={...idle(),throttle:t>7&&t<10?0:1,brake:t>7&&t<10?1:0,steer:Math.sin(t*.7)*.2,item:tick%240===100}
  const b={...idle(),throttle:t<2.5?0:1,steer:Math.sin(t*.9+1)*.25,boost:t>4&&t<5,item:tick%300===150}
  return [a,b]
}
test('21: one seeded race steps identically under side, stack and dynamic',t=>{
  t.after(()=>setPlateSeed(0))
  const runs:Record<string,string[]>={}
  let states=new Set<string>()
  for(const layout of ['side','stack','dynamic'] as const) {
    const heard:string[]=[]
    const stop=impacts.subscribe(e=>heard.push([e.kind,e.seat,e.intensity.toFixed(5),e.cause].join(':')))
    try {
      const {stage,rig,first,second,pair}=splitRig(layout)
      first.items.setSeed(624)
      first.seedGrid(624)
      const trace:string[]=[]
      for(let tick=0;tick<14*120;tick++) {
        const [a,b]=recorded(tick)
        pair.step(1/120,a,b)
        if(tick%2)stage.drawSplit(first,second,1/60)
        if(layout==='dynamic')states.add(rig.split.planner.state)
        trace.push([first,second].map(r=>r.racers.slice(0,12).map(c=>[c.distance,c.lateral,c.speed,c.yaw,c.finished].map(v=>v===null?'-':(+v).toFixed(6)).join(',')).join('|')
          +'#'+r.items.events.length+'#'+r.player.finished).join('/')+'!'+heard.length)
      }
      runs[layout]=[...trace,heard.join(';')]
    } finally { stop() }
  }
  assert.deepEqual(states,new Set(['merged','split']))
  for(const layout of ['stack','dynamic']) {
    const differs=runs.side.findIndex((line,i)=>line!==runs[layout][i])
    assert.equal(differs,-1,layout+' differs at tick '+differs)
  }
})
