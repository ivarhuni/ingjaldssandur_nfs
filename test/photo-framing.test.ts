import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { DoubleSide, Group, Matrix4, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { cars, hasTallCab, makeTune } from '../src/cars'
import { Photo } from '../src/photo'
import { Race } from '../src/race'
import { makeRaceLoops } from '../src/race-loop-art'
import type { Stage } from '../src/stage'
import type { SceneState } from '../src/replay'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { ValleyTour } from '../src/tour'
import { racingTracks } from '../src/tracks'
import { Training } from '../src/training'
import type { Track, VehicleModel } from '../src/types'
import { viewpoints } from '../src/viewpoints'

const original = Object.getOwnPropertyDescriptor(globalThis,'window')
before(()=>Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()}))
after(()=>{
  if(original) Object.defineProperty(globalThis,'window',original)
  else Reflect.deleteProperty(globalThis,'window')
})

// The machines as Stage stands them, without its springs.
function park(track:Track,state:SceneState):VehicleModel[] {
  return state.racers.map(r=>{
    const frame=track.at(r.distance), root=new Group()
    stuntFrame(track,r.distance,r.lateral,r.speed,frame,makeJumpPose())
    const up=new Vector3().crossVectors(frame.right,frame.forward).normalize()
    root.position.copy(frame.position).addScaledVector(frame.right,r.lateral).addScaledVector(up,.013)
    root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(frame.right,up,frame.forward.clone().negate()))
    return {root} as unknown as VehicleModel
  })
}
function fixture(track?:Track) {
  const draws:{eye:Vector3,target:Vector3,fov:number,dt:number}[]=[]
  const saves:string[]=[], view=new PerspectiveCamera(40,16/9,.11,6500)
  function record(eye:Vector3,target:Vector3,fov:number,dt=0) {
    draws.push({eye:eye.clone(),target:target.clone(),fov,dt})
  }
  const stage={viewportRevision:1,*visitSteps(){},drawTour:record,view,director:undefined as Stage['director'],
    drawShow(state:SceneState,dt:number) {
      this.director!.pose!(park(track!,state),dt)
      this.director!.aim(view,dt)
      view.updateMatrixWorld()
      record(view.position,new Vector3(0,0,-5).applyMatrix4(view.matrixWorld),view.fov,dt)
    },
    develop(state:SceneState) {this.drawShow(state,0);return {}},
    savePhoto:async(name:string)=>saves.push(name)>0}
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
  const {stage,ui,draws,saves,counter}=fixture(race.track)
  const photo=new Photo(stage,race,ui)
  for(const step of [0,1,-1]){
    photo.select(step)
    photo.draw(0)
    assert.equal(counter.textContent,'1 / 1')
    assert.deepEqual(draws.at(-1),draws[0])
  }
  assert.equal(draws.length,3,'one picture each time somebody chooses')
  photo.draw(1)
  const still=draws.length
  for(let i=0;i<5;i++) photo.draw(1/60)
  assert.equal(draws.length,still,'a picture that stands still is not drawn again')
  photo.save()
  assert.equal(draws.length,still+1,'and one for the paper')
  assert.deepEqual({...draws.at(-1)!,dt:0},{...draws[still-1],dt:0})
  assert.match(saves[0],/^sandur-training-0-.*\.jpg$/)
  photo.dispose()
})

test('the shutter pressed while the light changes takes its picture when the light is there',()=>{
  const race=new Training(car,makeTune(car),false)
  const {stage,ui,saves}=fixture(race.track)
  const photo=new Photo(stage,race,ui), dark=photo as unknown as {lighting:boolean}
  photo.draw(0)
  dark.lighting=true
  photo.save()
  photo.draw(1/60)
  assert.equal(saves.length,0,'nobody gets a black picture')
  dark.lighting=false
  photo.draw(1/60)
  assert.equal(saves.length,1,'and nobody has to press twice')
  photo.draw(1/60)
  assert.equal(saves.length,1)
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
      const {stage,ui,draws}=fixture(track)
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
        // Under the crown of a loop the sticks work as anywhere else: out, and back to the car.
        for(let i=0;i<30;i++) photo.draw(1/60,{axes:[1,0,0,0],buttons:[]})
        const flown=draws.at(-1)!
        assert.ok(flown.eye.distanceTo(eye)>2)
        camera.position.copy(flown.eye);camera.lookAt(flown.target);camera.updateMatrixWorld()
        const held=centre.clone().project(camera)
        assert.ok(Math.hypot(held.x,held.y)<.06,'the car stays where it was in the picture')
      }
      photo.dispose()
      assert.equal(stage.director,undefined)
    }
  }
  deck.geometry.dispose()
  deck.material.dispose()
})

test('a photo asked for behind the veil of the tour is taken when the view stands',()=>{
  const {stage,ui,draws,saves}=fixture(brekka), tour=new ValleyTour(stage,ui,false)
  tour.save()
  assert.equal(saves.length,0,'nobody gets a black picture')
  while(!draws.length) tour.draw(.1)
  tour.draw(.1)
  assert.equal(saves.length,1)
  assert.match(saves[0],/^sandur-brekka-.*\.jpg$/)
  tour.dispose()
})

for(const mode of ['photo','paused tour'])test(mode+' repaints once per viewport revision without advancing',()=>{
  const {stage,ui,draws,resize}=fixture(brekka)
  const still=mode==='photo'?new Photo(stage,new Race(brekka,car,makeTune(car),false,'club'),ui)
    :new ValleyTour(stage,ui,false)
  // The valley of a tour is laid behind its veil, a slice with every picture.
  while(!draws.length) still.draw(.1)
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
