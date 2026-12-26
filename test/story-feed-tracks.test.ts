import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { brekkaLane, descentDrives } from '../src/descent-drives'
import { feedTracks } from '../src/story-feed-tracks'
import { makeStoryVehicle } from '../src/story-machinery'

const car=cars.find(c=>c.id==='massey')!
const ground=(x:number,z:number)=>12+.013*x-.02*z
const snow={wet:()=>false,inYard:()=>false,roadEdge:()=>Infinity,stripOffset:()=>Infinity}
const name='Heim · compacted snow'

function field(patch:Partial<Parameters<typeof feedTracks>[1]>={}) {
  const root=new T.Group(),model=makeStoryVehicle(car,makeTune(car),'feed',ground)
  root.position.set(83,21,-51)
  root.rotation.y=-.72
  root.add(model.root)
  const update=feedTracks({root,winter:true,ground,light:'day'},{...snow,...patch},model)!
  const mark=root.getObjectByName(name)
  assert.ok(mark instanceof T.Mesh)
  const geometry:T.BufferGeometry=mark.geometry
  const {position,stamp}=geometry.attributes
  assert.ok(position instanceof T.BufferAttribute)
  const point=(i:number)=>new T.Vector3().fromBufferAttribute(position,i)
  function move(n:number,speed=10,steer=0) {
    for(let i=0;i<n;i++){
      model.root.rotateY(-steer*.035)
      model.root.translateZ(-speed*.05)
      const {x,z}=model.root.position
      model.root.position.y=ground(x,z)+.023
      model.update(.05,speed,steer,false,false)
      update(.05,speed)
    }
  }
  function indices() {
    const {start,count}=geometry.drawRange
    return Array.from(geometry.index!.array.slice(start,start+count))
  }
  move(1,0)
  return {root,model,mark,update,move,indices,geometry,point,position,stamp}
}

test('the four snow strips stay under their own tyres through a turn and history wrap',()=>{
  const {root,model,mark,move,indices,point,position,stamp,geometry}=field()
  const allocation=position.array
  move(70)
  move(25,10,1)
  assert.ok(mark.visible && mark.material.forceSinglePass && !mark.material.depthWrite)
  assert.equal(position.array,allocation)
  assert.equal(position.count,61*8)
  assert.equal(geometry.drawRange.count,480*3)
  const tail=indices().slice(-24)
  const rear=model.axles.rearTyre!,cart=model.feedAxle!
  assert.ok(model.root.getObjectByName('Drawbar')!.rotation.y>.3)
  const travel:number[]=[]
  for(let lane=0;lane<4;lane++){
    const side=lane%2?1:-1,v=tail[lane*6+2]
    const wheel=lane<2?model.root.localToWorld(new T.Vector3(side*rear.x,0,model.axles.rear)):
      cart.pivot.localToWorld(new T.Vector3(side*cart.x,-cart.radius,0))
    const a=point(v),b=point(v+1)
    for(const p of [a,b])assert.ok(Math.abs(p.y-ground(p.x,p.z)-.012)<.001)
    const center=a.lerp(b,.5).setY(0)
    assert.ok(center.distanceTo(root.worldToLocal(wheel).setY(0))<.361,'lane '+lane)
    travel.push(stamp.getY(v))
  }
  assert.ok(Math.abs(travel[0]-travel[1])>1)
  assert.ok(Math.abs(travel[2]-travel[3])>1)
})

test('snow holds on pause, fades at rest and restarts cleanly after reversing and recovery',()=>{
  const {model,mark,move,indices,point,position,stamp,update}=field()
  move(8)
  const version=position.version,age=mark.material.uniforms.age
  const parked=age.value
  for(let i=0;i<600;i++)update(0,0)
  assert.equal(age.value,parked)
  assert.ok(mark.visible)
  move(200,0)
  assert.ok(!mark.visible)
  assert.equal(position.version,version)
  move(5,-8)
  assert.ok(mark.visible)
  const strip=indices().slice(-24)
  assert.ok(stamp.getY(strip[0])>stamp.getY(strip[2]))
  for(const reset of [true,false]) {
    model.root.position.z+=reset?.2:90
    const z=model.root.position.z
    update(.05,0,reset)
    assert.ok(!mark.visible)
    move(3)
    assert.ok(mark.visible)
    assert.ok(indices().every(v=>Math.abs(point(v).z-z)<6))
    assert.ok(indices().length<=5*24)
  }
})

test('a wet outer edge breaks just its strip and bare surfaces get no imprint',()=>{
  // Both left tyres have dry centres. Only their outer edges touch water.
  const {move,indices,point}=field({wet:(x,z)=>x< -1.2 && Math.abs(z+4)<1})
  move(26)
  const ids=indices()
  const before=new Set<number>(),after=new Set<number>(),crossing=new Set<number>()
  for(let i=0;i<ids.length;i+=6){
    if(ids[i]===ids[i+1])continue
    const a=point(ids[i]),b=point(ids[i+2])
    const lane=(i/6)%4
    if(a.z>=-3&&b.z>=-3)before.add(lane)
    else if(a.z<=-5&&b.z<=-5)after.add(lane)
    else crossing.add(lane)
  }
  assert.equal(before.size,4)
  assert.equal(after.size,4)
  assert.deepEqual(crossing,new Set([1,3]))
  for(const patch of [{roadEdge:()=>0},{stripOffset:()=>0},{inYard:()=>true}]) {
    const f=field(patch)
    f.move(12)
    assert.ok(!f.mark.visible)
  }
  const [x,z]=descentDrives[0].points[0]
  const f=field()
  f.model.root.position.set(x,ground(x,z),z+10)
  f.move(10)
  assert.ok(!f.mark.visible)
  // Nor on the lane to Brekka, which the plough keeps open as well: down its long straight.
  const [[ax,az],[bx,bz]]=[brekkaLane.points[6],brekkaLane.points[7]], lane=field()
  lane.model.root.rotation.y=Math.atan2(bx-ax,bz-az)
  lane.model.root.position.set(bx+(ax-bx)*.3,ground(bx,bz),bz+(az-bz)*.3)
  lane.move(10)
  assert.ok(!lane.mark.visible)
})

test('only a winter feed rig with motion enabled allocates the snow mesh',()=>{
  const root=new T.Group()
  for(const tool of ['haul','wood','wrapper','feed'] as const){
    const model=makeStoryVehicle(car,makeTune(car),tool,ground)
    for(const winter of [true,false])for(const motion of [true,false]){
      if(tool==='feed'&&motion&&winter)continue
      assert.equal(feedTracks({root,ground,light:'day',motion,winter},snow,model),undefined)
    }
  }
  assert.equal(root.children.length,0)
  const feed=makeStoryVehicle(car,makeTune(car),'feed',ground)
  const tints=new Set<number>()
  for(const light of ['day','sunset','rain','aurora'] as const) {
    const field=new T.Group()
    assert.ok(feedTracks({root:field,ground,light,winter:true},snow,feed))
    const trail=field.getObjectByName(name)
    assert.ok(trail instanceof T.Mesh)
    const {blue,rim}=trail.material.uniforms
    assert.ok(blue.value.b<rim.value.b)
    tints.add(blue.value.getHex())
  }
  assert.equal(tints.size,4)
})
