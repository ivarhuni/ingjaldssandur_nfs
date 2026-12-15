import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Mesh, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics, tiers } from '../src/graphics'
import { makeVehicle } from '../src/vehicle'

const truck = cars.find(c=>c.id==='toggi')!
const make = () => makeVehicle(truck,makeTune(truck))

test('Toggi keeps his face below the windscreen and the rear plate clear of the tackle',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const quality of tiers) {
    activateGraphics({quality})
    const {lamps,root,axles,update} = make()
    assert.equal(axles.front,-1.25)
    assert.equal(axles.rear,1.26)
    assert.equal(axles.rearTyre?.x,.832)
    const surfaces:Mesh[]=[]
    lamps.frame.traverse(node=>{ if(node instanceof Mesh)surfaces.push(node) })
    assert.ok(surfaces.length<=26)
    const hit=(x:number,y:number,z:number)=>new Raycaster(new Vector3(x,y,z),
      new Vector3(0,0,-Math.sign(z))).intersectObjects(surfaces,false)[0]
    root.updateMatrixWorld()
    for(const side of [-1,1]) {
      assert.equal(hit(side*lamps.front[0],lamps.front[1],-3).object.name,'Lamp enamel')
      assert.equal(hit(side*.31,1.79,-3).object.name,'Privacy glass')
      assert.equal(hit(side*lamps.rear[0],lamps.rear[1],3).object.name,'Stop lamps')
    }
    // Both ends sample the plate tile on the fleet's livery atlas.
    for(const end of [-3,3]) {
      const plate=hit(0,end<0?.543:.735,end)
      assert.equal(plate.object.name,'Lettering')
      assert.ok(Math.abs(plate.uv!.x-.125)<.001)
      assert.ok(Math.abs(plate.uv!.y-(1-840/1024))<.001)
    }
    const sling=root.getObjectByName('Toggi · lifting sling')!
    const bounds=new Box3()
    for(let i=0;i<80;i++) {
      update(.06,i<40 ? 0 : 31,Math.sin(i*.14),i>62,i>=40 && i<=60)
      root.updateMatrixWorld()
      bounds.setFromObject(sling,true)
      assert.ok(bounds.min.y>1 && bounds.max.z<2.18)
    }
  }
})

test('Toggi blinks, follows steering and winds in the sling through the actual road rig',()=>{
  const model=make()
  const part=(name:string)=>model.root.getObjectByName('Toggi · '+name) as Group
  const lamps=part('headlamps'), gaze=part('gaze')
  const boom=part('lifting boom'), drum=part('winch drum')
  const line=part('cable'), sling=part('lifting sling')
  const pose=()=>[lamps.scale.y,gaze.position.x,boom.rotation.x,drum.rotation.x,line.scale.y,sling.position.y]
  const start=pose()
  let blink=false
  for(let i=0;i<180;i++) {
    model.update(1/60,0,0,false,false)
    if(lamps.scale.y<.055 && !lamps.visible)blink=true
    assert.equal(sling.position.y,-line.scale.y)
  }
  assert.ok(blink && lamps.visible && lamps.scale.y===1)
  for(let i=0;i<40;i++) model.update(1/60,28,1,false,true)
  assert.ok(gaze.position.x>.02 && drum.rotation.x>0 && boom.rotation.x<0)
  assert.ok(line.scale.y<start[4])
  const moving=pose()
  model.update(0,28,-1,true,false)
  assert.deepEqual(pose(),moving)
  model.resetMotion!()
  assert.deepEqual(pose(),start)
  model.update(.1,25,1,true,true,false)
  assert.deepEqual(pose(),start)
})
