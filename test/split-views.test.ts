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
import { makeJumpPose } from '../src/stunt-pose'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'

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
  const p={camera:0,motion:true,quality:'performance',winter:false}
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
