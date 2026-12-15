import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeTractor } from '../src/tractor'
import { curvedGuard } from '../src/tractor-guards'

test('both rolled guards carry upright race numbers and a continuous outer crown',()=>{
  const g={width:.622,centre:.99,axle:1.18,height:.92,radius:1.032,start:-1.228}
  for (const side of [-1,1] as const) {
    const guard=new Mesh(curvedGuard(g,side))
    const hit=(offset:number,angle:number)=>{
      const outward=new Vector3(0,Math.cos(angle),Math.sin(angle))
      const axis=new Vector3(g.centre*side+offset,g.height,g.axle)
      const ray=new Raycaster(axis.clone().addScaledVector(outward,1.5),outward.clone().negate())
      const [intersection]=ray.intersectObject(guard)
      assert.ok(intersection?.uv && intersection.normal)
      assert.ok(intersection.normal.dot(outward)>.95)
      assert.ok(intersection.point.distanceTo(axis)>g.radius)
      return intersection.uv
    }
    let previous=1
    for (let i=0;i<37;i++) {
      const angle=-1.2+i*.058
      const left=hit(-.2,angle),right=hit(.2,angle)
      const min=side===-1 ? 0 : .5
      assert.ok(left.x>min && right.x<min+.5 && left.x<right.x)
      assert.ok(left.y<previous && left.y>0)
      previous=left.y
    }
  }
})

test('five factory-red chassis keep one shadow-casting guard batch through tuning',()=>{
  for(const car of cars.filter(isTractor)){
    const tune={...makeTune(car),paint:'#1247fd',accent:'#99abef'}
    const rig=makeTractor(car,tune)
    assert.ok(rig.lamps.paint.equals(new Color(car.paint)))
    const guards=rig.root.getObjectsByProperty('name','Rolled guards')
    assert.equal(guards.length,1)
    const [mesh]=guards
    assert.ok(mesh instanceof Mesh && mesh.receiveShadow && mesh.castShadow)
    assert.ok(mesh.material.color.equals(new Color(car.paint)))
    assert.equal(mesh.geometry.getAttribute('color').count,mesh.geometry.getAttribute('position').count)
    assert.ok(mesh.geometry.getAttribute('position').count<=2700)
  }
})

test('Fjall beacon and brake afterglow respect photo freeze, motion preference and Retry',()=>{
  const car=cars.find(c=>c.id==='massey-rally')!
  function sequence(hz:number) {
    const v=makeTractor(car,makeTune(car))
    const beacon=v.root.getObjectByName('Fjall beacon')!
    const lamp=v.root.getObjectByName('Brake lights') as Mesh
    const wheel=v.root.getObjectByName('Rear spindle')!.children[0]
    const material=lamp.material
    assert.ok(material instanceof MeshBasicMaterial)
    const intensity=()=>material.color.g
    const cold=intensity()
    for(let i=0;i<hz/4;i++) v.update(1/hz,24,.12,true,false)
    const hot=intensity(), angle=beacon.rotation.y
    assert.ok(angle>0 && hot>cold && wheel.rotation.x!==0)
    v.update(0,24,.12,false,false)
    assert.equal(beacon.rotation.y,angle)
    assert.equal(intensity(),hot)
    for(let i=0;i<hz/15;i++) v.update(1/hz,24,.12,false,false)
    const fade=intensity()
    assert.ok(fade>cold && fade<hot)
    v.update(1/hz,24,.12,false,false,false)
    assert.equal(intensity(),cold)
    assert.equal(beacon.rotation.y,0)
    v.update(1/hz,24,.12,true,false)
    v.resetMotion!()
    v.update(0,0,0,false,false)
    assert.equal(intensity(),cold)
    assert.equal(beacon.rotation.y,0)
    assert.equal(wheel.rotation.x,0)
    return {fade,angle}
  }
  const at60=sequence(60), at120=sequence(120)
  assert.ok(Math.abs(at60.fade-at120.fade)<1e-8 && Math.abs(at60.angle-at120.angle)<1e-8)
})

test('the turbo colour band leaves both exhaust bores open behind the chrome lip',()=>{
  for(const car of cars.filter(isTractor)){
    const v=makeTractor(car,{...makeTune(car),kit:'turbo',accent:'#475cdf'})
    v.root.updateMatrixWorld()
    const [x,y]=v.lamps.exhaust
    for(const side of [-1,1]) {
      const ray=new Raycaster(new Vector3(side*x,y,3),new Vector3(0,0,-1))
      const [hit]=ray.intersectObject(v.lamps.frame)
      assert.equal(hit.object.name,'Graphite')
      assert.ok(hit.point.z<2.075)
    }
  }
})
