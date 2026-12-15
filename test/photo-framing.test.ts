import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { DoubleSide, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { cars, hasTallCab, makeTune } from '../src/cars'
import { Photo } from '../src/photo'
import { Race } from '../src/race'
import { makeRaceLoops } from '../src/race-loop-art'
import type { Stage } from '../src/stage'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { ValleyTour } from '../src/tour'
import { racingTracks } from '../src/tracks'
import { Training } from '../src/training'
import { viewpoints } from '../src/viewpoints'

const original = Object.getOwnPropertyDescriptor(globalThis,'window')
before(()=>Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()}))
after(()=>{
  if(original) Object.defineProperty(globalThis,'window',original)
  else Reflect.deleteProperty(globalThis,'window')
})

function fixture() {
  const draws:{eye:Vector3,target:Vector3,fov:number,dt:number}[]=[]
  const saves:string[]=[]
  function record(eye:Vector3,target:Vector3,fov:number,dt=0) {
    draws.push({eye:eye.clone(),target:target.clone(),fov,dt})
  }
  const stage={viewportRevision:1,visit(){},drawPhoto:record,drawTour:record,
    savePhoto(name:string){saves.push(name)}}
  const counter={textContent:''}
  const element={classList:{toggle(){},remove(){}},style:{setProperty(){}},setAttribute(){}}
  const ui=Object.assign(new EventTarget(),element,{
    querySelector:(selector:string)=>selector==='[data-shot]'?counter:element,
    querySelectorAll:()=>[],
  })
  return {stage:stage as unknown as Stage,ui:ui as unknown as HTMLElement,
    resize:()=>stage.viewportRevision++,draws,saves,counter}
}

const car=cars[0]
const brekka=racingTracks.find(t=>t.id==='brekka')!

test('Training Ground keeps the car shot, cycles both ways and exports a fresh frame',()=>{
  const race=new Training(car,makeTune(car),false)
  assert.deepEqual(viewpoints(race.track),[])
  const {stage,ui,draws,saves,counter}=fixture()
  const photo=new Photo(stage,race,ui)
  for(const step of [0,1,-1]){
    photo.select(step)
    photo.draw(0)
    assert.equal(counter.textContent,'1 / 1')
    assert.deepEqual(draws.at(-1),draws[0])
  }
  photo.save()
  assert.equal(draws.length,4)
  assert.match(saves[0],/^sandur-training-0-.*\.jpg$/)
  photo.dispose()
})

test('the first shot frames the chassis on the road, ramp, jump and both sides of a loop',()=>{
  const airport=racingTracks.find(t=>t.id==='airport')!
  const tall=cars.find(c=>c.id==='massey')!
  const deck=makeRaceLoops(airport).children[0]
  assert.ok(deck instanceof Mesh)
  deck.material.side=DoubleSide
  for(const [track,vehicle,stations] of [
    [brekka,car,[400,438,476,1089]], [airport,tall,[490,516,542]],
  ] as const){
    const race=new Race(track,vehicle,makeTune(vehicle),false,'club')
    for(const distance of stations){
      const lateral=distance===516?0:3
      Object.assign(race.player,{distance,lateral,speed:45})
      const {stage,ui,draws}=fixture()
      const photo=new Photo(stage,race,ui)
      photo.draw(0)
      const {eye,target,fov}=draws[0]
      const frame=track.at(distance)
      stuntFrame(track,distance,lateral,45,frame,makeJumpPose())
      const up=new Vector3().crossVectors(frame.right,frame.forward).normalize()
      const centre=frame.position.addScaledVector(frame.right,lateral)
        .addScaledVector(up,(hasTallCab(vehicle)?1.19:.78)+.013)
      const camera=new PerspectiveCamera(fov,16/9,.11,6500)
      camera.position.copy(eye)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      const point=centre.clone().project(camera)
      assert.ok(Math.hypot(point.x,point.y)<.05 && Math.abs(point.z)<1,track.id+' '+distance)
      if(track===airport){
        const sight=centre.clone().sub(eye)
        const ray=new Raycaster(eye,sight.clone().normalize(),0,sight.length())
        assert.equal(ray.intersectObject(deck).length,0,'deck blocks camera at '+distance)
      }
      if(distance===516){
        photo.draw(.05,[0,0,1,-1])
        photo.draw(.05,[0,0,-1,1])
        assert.ok(draws[2].eye.distanceTo(eye)<1e-6,'orbit can return below the inverted roof')
      }
      photo.dispose()
    }
  }
  deck.geometry.dispose()
  deck.material.dispose()
})

for(const mode of ['photo','paused tour'])test(mode+' repaints once per viewport revision without advancing',()=>{
  const {stage,ui,draws,resize}=fixture()
  const still=mode==='photo'?new Photo(stage,new Race(brekka,car,makeTune(car),false,'club'),ui)
    :new ValleyTour(stage,ui,false)
  for(let i=1;i<=3;i++){
    still.draw(.1)
    still.draw(.1)
    assert.equal(draws.length,i)
    assert.deepEqual(draws.at(-1),draws[0])
    assert.equal(draws[0].dt,0)
    resize()
  }
  still.dispose()
})
