import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, Raycaster, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { makeTractor } from '../src/tractor'
import type { Car } from '../src/types'

test.afterEach(()=>activateGraphics({quality:'low'}))

function rear(car:Car) {
  const rig=makeTractor(car,{...makeTune(car),kit:'turbo'})
  rig.root.updateMatrixWorld()
  const {frame}=rig.lamps
  const surfaces=frame.children.filter(node=>node instanceof Mesh && !node.material.transparent)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
  const at=(x:number,y:number)=>{
    ray.ray.origin.set(x,y,3)
    const hit=ray.intersectObjects(surfaces,false)[0]
    assert.ok(hit,car.id+' at '+[x,y])
    return {finish:hit.object.name,z:hit.point.z,uv:hit.uv}
  }
  return {at,rig}
}

test('the lift rams sit outside both turbo bores, with the badge recessed in its turned carrier',()=>{
  activateGraphics({quality:'high'})
  for (const car of cars.filter(isTractor)) {
    const {rig,at}=rear(car)
    const [x,y]=rig.lamps.exhaust
    const axle=rig.axles.radius
    const radius=car.id==='massey-max' ? .154 : .134
    const badge=at(0,axle-.049)
    assert.equal(badge.finish,'Enamel lettering')
    const loop=at(0,axle-.302-.088)
    assert.equal(loop.finish,'Pinstripes')
    assert.ok(loop.z>2.14 && loop.z<2.16,car.id+' lower towing eye')
    if (car.id==='massey-max') {
      // All three red edges should reach the top of the black base.
      for (const x of [-.516,0,.516]) assert.equal(at(x,.35).finish,'Pinstripes')
    }
    for (const side of [-1,1]) {
      const rim=at(.159*side,axle-.049)
      const piston=at(.236*side,axle-.14)
      assert.equal(rim.finish,'Polished steel',car.id)
      assert.equal(piston.finish,'Polished steel',car.id)
      assert.ok(badge.z+.01<rim.z && rim.z+.04<piston.z,car.id)
      // Trace the inside edge, where the new cylinders pass the throat.
      // The centre ray alone would miss a partially covered pipe.
      for (let i=-3;i<=3;i++) {
        const angle=i*Math.PI/10
        const throat=at(side*(x-radius*.84*Math.cos(angle)),y+radius*.84*Math.sin(angle))
        assert.equal(throat.finish,'Graphite',car.id)
        assert.ok(throat.z<2.075,car.id)
      }
    }
  }
})

test('the five 135 lamp signatures and both high stops are visible from the rear in the original brake batch',()=>{
  activateGraphics({quality:'high'})
  for (const car of cars.filter(isTractor)) {
    const {rig,at}=rear(car)
    const {frame,rear:[x,y]}=rig.lamps
    const lights=frame.getObjectsByProperty('name','Brake lights')
    assert.equal(lights.length,1)
    assert.equal(frame.getObjectsByProperty('name','Brake glow').length,1)
    const bank=lights[0]
    assert.ok(bank instanceof Mesh)
    assert.equal(bank.geometry.groups.length,0)
    const axle=rig.axles.rearTyre!
    for (const side of [-1,1]) {
      const signal=(dx:number,dy=0)=>at((axle.x+dx)*side,y+dy).finish
      switch(car.id) {
        case 'massey':
          assert.equal(signal(-.13),'Brake lights')
          assert.equal(signal(-.13,.119),'Brake lights')
          assert.equal(signal(.13),'Markers')
          break
        case 'massey-rod':
          for (const offset of [-.16,.16]) {
            assert.equal(signal(offset),'Polished steel')
            assert.equal(signal(offset,.082),'Brake lights')
          }
          assert.equal(signal(.16,.134),'Brake lights')
          break
        case 'massey-rally':
          assert.equal(signal(-.165),'Brake lights')
          assert.equal(signal(-.165,.055),'Brake lights')
          assert.equal(signal(.174),'Markers')
          break
        case 'massey-super':
          for (const i of [-1,0,1]) {
            assert.equal(signal(i*.23+.048,i*.064),'Brake lights')
            assert.equal(signal(i*.23+.08,i*.064),'Brake lights')
            assert.equal(signal(i*.23,i*.064),'Graphite')
            assert.equal(signal(i*.23,i*.064-.095),'Brake lights')
          }
          break
        case 'massey-max':
          for (const dy of [-.044,.044]) assert.equal(at(side*x,y+dy).finish,'Brake lights')
          assert.equal(signal(0,.078),'Brake lights')
          assert.equal(signal(0),'Graphite')
          assert.equal(signal(.329),'Brake lights')
          break
      }
      const stop=bank.geometry.attributes.position
      // Locate the luminous edge in the existing batch and check the
      // finished housing hasn't hidden it. Superstock has a centre divider.
      const edge=new Box3()
      for (let i=0;i<stop.count;i++) {
        if (stop.getX(i)*side>0 && stop.getZ(i)>2.31) edge.expandByPoint(new Vector3().fromBufferAttribute(stop,i))
      }
      assert.ok(!edge.isEmpty() && edge.min.y>y+.14,car.id+' wing light')
      const sample=edge.min.clone().lerp(edge.max,.14)
      assert.equal(at(sample.x,(edge.min.y+edge.max.y)/2).finish,'Brake lights',car.id)
    }
  }
})

test('the filament runs along both upright and horizontal guides without crossing a dark lens edge',()=>{
  for (const id of ['massey-rally','massey-max']) {
    const {at,rig}=rear(cars.find(car=>car.id===id)!)
    const x=rig.axles.rearTyre!.x, y=rig.lamps.rear[1]
    const line=(cx:number,cy:number,dx:number,dy:number)=>{
      const a=at(cx-dx,cy-dy), b=at(cx+dx,cy+dy)
      assert.ok(a.finish==='Brake lights' && b.finish==='Brake lights' && a.uv && b.uv)
      // The bright strip on the right half of the shared lens atlas is
      // centred just above v = .5. Its horizontal flutes remain distinct.
      assert.ok(Math.abs(a.uv.y-.52)<.02 && Math.abs(b.uv.y-.52)<.02,id)
      assert.ok(b.uv.x>a.uv.x && a.uv.x>.5 && b.uv.x<1,id)
    }
    if (id==='massey-rally') line(x-.165,y,0,.036)
    else {
      line(x+.329,y,0,.035)
      line(x,y+.049,.09,0)
    }
  }
})

test('Redline air brake clears the tall side fences on both standard and GT wings',()=>{
  const car=cars.find(c=>c.id==='massey-max')!
  for (const spoiler of ['blade','gt'] as const) {
    const rig=makeTractor(car,{...makeTune(car),spoiler})
    const blade=rig.root.getObjectByName('Redline air brake')!
    const paint=rig.lamps.frame.children.find(o=>o.name==='Coach enamel') as Mesh
    const p=paint.geometry.attributes.position
    let clearance=Infinity
    for (let i=0;i<p.count;i++) {
      if (p.getZ(i)>2.4) clearance=Math.min(clearance,Math.abs(p.getX(i)))
    }
    assert.ok(Number.isFinite(clearance))
    for (const braking of [false,true]) {
      rig.update(.5,40,0,braking,false)
      // Work in the sprung frame, independent of ride height and body roll.
      const bounds=new Box3().setFromObject(blade.clone())
      assert.ok(bounds.max.x<clearance-.01 && bounds.min.x>-clearance+.01,spoiler)
    }
  }
})

test('rear fittings clear the swept tips of the lugs with all three body kits',()=>{
  activateGraphics({quality:'high'})
  for (const car of cars.filter(isTractor)) for (const kit of ['street','rally','turbo'] as const) {
    const rig=makeTractor(car,{...makeTune(car),kit})
    const {rear,radius,rearTyre}=rig.axles
    assert.ok(rearTyre)
    // Use the full width even at the shoulder. The axle itself belongs
    // inside the wheel so only inspect hardware aft of its 133 mm tube.
    for (const part of rig.lamps.frame.children) {
      if (!(part instanceof Mesh) || part.material.transparent) continue
      const p=part.geometry.attributes.position
      let nearest=Infinity
      for (let i=0;i<p.count;i++) {
        const dz=p.getZ(i)-rear, dx=Math.abs(p.getX(i))-rearTyre.x
        if (dz<.14 || Math.abs(dx)>rearTyre.width/2) continue
        nearest=Math.min(nearest,Math.hypot(p.getY(i)-radius,dz))
      }
      assert.ok(nearest>radius+.01,car.id+' '+kit+' '+part.name)
    }
  }
})
