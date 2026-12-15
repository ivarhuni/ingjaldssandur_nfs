import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { compounds, finishes, rims } from '../src/parts'
import { bikeWheel } from '../src/motorbike-wheel'
import { bikeRider } from '../src/motorbike-rider'
import { BodyMesh } from '../src/body-mesh'
import { activateGraphics, activeGraphics, tiers } from '../src/graphics'
import type { Tune, Vehicle } from '../src/types'
import { fieldSpray } from '../src/field-spray'
import { grassTracks } from '../src/grass-tracks'
import { road624 } from '../src/road-624'

const spec=cars.find(c=>c.id==='motorbike')!
const tune=makeTune(spec)
const build=(patch:Partial<Tune>={})=>makeVehicle(spec,{...tune,...patch})
const part=(model:Vehicle,name:string)=>model.root.getObjectByName(name)!
function settle(model:Vehicle, steer:number, brake=false, boost=false, motion=true) {
  for(let i=0;i<45;i++) model.update(1/60,31,steer,brake,boost,motion)
  model.root.updateMatrixWorld(true)
}

test('the bike has two tyre patches and banks on their curved shoulders',()=>{
  const model=build()
  assert.equal(model.axles.rearTyre?.x,0)
  const tyres=model.root.getObjectsByProperty('name','Tire') as T.Mesh[]
  assert.equal(tyres.length,2)
  const pos=new T.Vector3()
  assert.deepEqual(tyres.map(t=>t.getWorldPosition(pos).toArray()),[
    [0,model.axles.radius,model.axles.front],[0,model.axles.radius,model.axles.rear]
  ])
  for(const steer of [-1,-.5,0,.5,1]){
    settle(model,steer)
    for(const t of tyres) {
      const vertices=t.geometry.getAttribute('position')
      let low=Infinity
      for(let i=0;i<vertices.count;i++) {
        const y=pos.fromBufferAttribute(vertices,i).applyMatrix4(t.matrixWorld).y
        low=Math.min(low,y)
      }
      assert.ok(Math.abs(low)<.003,'tyre contact error '+low+' m, steer '+steer)
    }
  }
})

test('fork, helmet, braking dive and acceleration react to input and reset on retry',()=>{
  const model=build()
  const lean=part(model,'Lean pivot'),head=part(model,'Rider helmet'),frame=part(model,'Sprung frame')
  const bars=part(model,'Steering stem'),front=part(model,'Front wheel'),rear=part(model,'Rear wheel')
  model.update(.2,1,1,false,false)
  assert.ok(bars.rotation.y<-.24 && lean.rotation.z===0)
  assert.ok(front.rotation.x<0 && front.rotation.x===rear.rotation.x)
  settle(model,1,true)
  assert.ok(frame.position.y<-.02 && frame.rotation.x<-.04 && model.lamps.brake)
  assert.ok(lean.rotation.z<-.59 && head.rotation.z>0 && head.rotation.y<0)
  assert.ok(Math.abs(bars.rotation.y)<.08)
  const before=[lean.rotation.z,front.rotation.x,frame.rotation.x,head.rotation.y]
  model.update(0,31,0,false,false)
  assert.deepEqual([lean.rotation.z,front.rotation.x,frame.rotation.x,head.rotation.y],before)
  settle(model,-1,false,true)
  assert.ok(frame.rotation.x>.02 && lean.rotation.z>.59 && model.lamps.boosting)
  settle(model,1,false,true,false)
  assert.ok(Math.abs(lean.rotation.z)<.34 && Math.abs(frame.rotation.x)<.001)
  model.resetMotion!()
  assert.ok(!model.lamps.boosting && !model.lamps.brake)
  for(const object of [head,frame,lean,bars,front,rear]){
    assert.ok(Math.abs(object.quaternion.w-1)<1e-7,object.name)
  }
})

test('the number plate faces the chase camera across its whole printed area',()=>{
  const model=build()
  model.root.updateMatrixWorld(true)
  const meshes=(model.root.getObjectsByProperty('isMesh',true) as T.Mesh[]).filter(m=>!Array.isArray(m.material) && m.material.side===T.DoubleSide)
  for(const x of [-.132,0,.132])for(const y of [.73,.77,.805]){
    const ray=new T.Raycaster(new T.Vector3(0,1.7,4.1),new T.Vector3(x,y-1.7,.976-4.1).normalize())
    const hit=ray.intersectObjects(meshes,false)[0]
    assert.equal(hit.object.name,'Lettering')
    assert.ok(hit.uv!.x<.5 && hit.uv!.y>.75)
  }
})

test('the bike uses paired nose winglets and keeps all eight garage castings',()=>{
  function breadth(patch:Partial<Tune>) {
    const stripe=part(build(patch),'Accent') as T.Mesh
    const positions=stripe.geometry.getAttribute('position')
    const extents=new T.Box3()
    const p=new T.Vector3()
    for(let i=0;i<positions.count;i++)if(positions.getZ(i)<-.59)extents.expandByPoint(p.fromBufferAttribute(positions,i))
    if(extents.isEmpty()) return 0
    assert.ok(Math.abs(extents.min.x+extents.max.x)<1e-5)
    return extents.max.x
  }
  const off=breadth({wing:false}), lip=breadth({spoiler:'lip'}), blade=breadth({spoiler:'blade'}), gt=breadth({spoiler:'gt'})
  assert.ok(off<lip && lip<blade && blade<gt)
  const wheel=(patch:Partial<Tune>,name='Wheel and hub')=>bikeWheel(true,{...tune,...patch})
    .getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const patterns=rims.slice(1).map(rim=>createHash('sha256').update(
    Buffer.from(wheel({rim}).geometry.attributes.position.array.buffer as ArrayBuffer)).digest('hex'))
  assert.equal(new Set(patterns).size,8)
  const color=finishes.map(finish=>wheel({finish}).material.color.getHex())
  assert.equal(new Set(color).size,finishes.length)
  const tread=compounds.map(tyres=>createHash('sha256').update(
    wheel({tyres},'Tire').material.map!.image.data as Uint8Array).digest('hex'))
  assert.equal(new Set(tread).size,compounds.length)
})

test('one centred motorcycle tyre prints one path through grass and one plume in the rain',()=>{
  const model=build(), root=new T.Group()
  const ground=()=>12
  const land={nearbyRoad:()=>Infinity,nearbyRiver:()=>Infinity,wet:()=>false,inYard:()=>false,
    stripOffset:()=>Infinity,shoreline:()=>-3000,roadEdge:()=>-2.6}
  const grass=grassTracks({root,ground,light:'day',winter:false},land)!
  const spray=fieldSpray({root,track:road624,ground,light:'rain',winter:false},land)!
  grass(0,model,0)
  spray(0,model,0)
  model.root.position.z=-2
  grass(.05,model,40)
  spray(.05,model,40)
  const [trail,,drops]=root.children as T.Mesh<T.InstancedBufferGeometry>[]
  assert.ok(trail.visible && drops.visible)
  const {index,drawRange}=trail.geometry
  assert.ok(drawRange.count>=12)
  for(let i=drawRange.start;i<drawRange.start+drawRange.count;i+=12) {
    const ids=Array.from({length:12},(_,j)=>index!.getX(i+j))
    assert.equal(new Set(ids.slice(0,6)).size,4)
    assert.equal(new Set(ids.slice(6)).size,1)
  }
  const {birth}=drops.geometry.attributes
  const halfWidth=model.axles.rearTyre!.width*.5
  assert.ok(drops.geometry.instanceCount>0)
  for(let i=0;i<drops.geometry.instanceCount;i++)assert.ok(Math.abs(birth.getX(i))<=halfWidth)
})

test('street, rally and turbo fittings preserve the wheelbase and keep their hardware in the same draw batches',()=>{
  const sizes=(['street','rally','turbo'] as const).map(kit=>{
    const model=build({kit})
    const batches=model.root.getObjectsByProperty('isMesh',true) as T.Mesh[]
    const triangles=batches.reduce((n,mesh)=>n+mesh.geometry.index!.count/3,0)
    return {axles:model.axles,batches:batches.length,triangles}
  })
  const [street,rally,turbo]=sizes
  for(const kit of [rally,turbo]) {
    assert.deepEqual(kit.axles,street.axles)
    assert.equal(kit.batches,street.batches)
    assert.ok(kit.triangles>street.triangles)
  }
  assert.notEqual(rally.triangles,turbo.triangles)
})

test('the rider keeps the helmet pivot, visible armour and clear race number within the old mesh budget',t=>{
  const previous=activeGraphics()
  t.after(()=>activateGraphics({quality:previous.model,graphics:previous}))
  const budget={low:14860,medium:18336,high:22576}
  const mat=(name:string)=>new T.MeshStandardMaterial({name,side:T.DoubleSide})
  for(const quality of tiers){
    activateGraphics({quality})
    const frame=new T.Group(),body=new BodyMesh()
    bikeRider(body,frame,mat('Privacy glass'),mat('Brushed titanium'),mat('Lower trim'))
    body.finish(frame)
    frame.updateMatrixWorld(true)
    const meshes=frame.getObjectsByProperty('isMesh',true) as T.Mesh[]
    assert.ok(meshes.length<=12)
    assert.ok(meshes.reduce((n,m)=>n+m.geometry.index!.count/3,0)<=budget[quality])
    for(const mesh of meshes)for(const attribute of ['position','normal','uv']){
      assert.ok(mesh.geometry.getAttribute(attribute).array.every(Number.isFinite),mesh.name+' '+attribute)
    }
    assert.deepEqual(frame.getObjectByName('Rider helmet')!.position.toArray(),[0,1.513,-.182])
    const probe=(x:number,y:number,side=1)=>new T.Raycaster(
      new T.Vector3(x,y,2*side),new T.Vector3(0,0,-side)).intersectObjects(meshes,false)[0]
    assert.equal(probe(0,1.517,-1).object.name,'Privacy glass')
    for(const sign of [-1,1]){
      assert.equal(probe(sign*.34,1.05).object.name,'Rider armour','elbow slider')
      assert.equal(probe(sign*.29,1.045,-1).object.name,'Rider armour','glove knuckle')
    }
    // Read the middle of 624 from the chase side, with no flipped or covered digits.
    let lastU=0
    for(const x of [-.064,0,.064]){
      const hit=probe(x,1.189)
      assert.equal(hit.object.name,'Graphite leathers')
      const uv=hit.uv!
      assert.ok(uv.x>lastU && uv.x>.42 && uv.x<.58 && uv.y>.55 && uv.y<.67)
      lastU=uv.x
    }
  }
})
