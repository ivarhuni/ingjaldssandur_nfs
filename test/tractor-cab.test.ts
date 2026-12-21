import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeTractor } from '../src/tractor'
import { applyRainFinish } from '../src/rain-paint'
import { valleyReflections } from '../src/valley-reflections'
import { fitRoadDust } from '../src/road-dust'
import { road624 } from '../src/road-624'

const cabs = [
  {id:'massey', eye:2.073, roof:2.61, divider:.572, level:1.998},
  {id:'massey-rod', eye:1.785, roof:2.19, divider:.5435, level:1.685},
  {id:'massey-super', eye:2.073, roof:2.57, divider:.542, level:2.005}
] as const

test('every 135 can swap glazing for weathered red steel without losing its roof, pillars or driver', () => {
  for (const car of cars.filter(isTractor)) {
    const bodies = (['glazed','retro'] as const).map(cab => {
      const model=makeTractor(car,{...makeTune(car),cab,paint:'#127459',wing:false})
      const body=model.lamps.frame
      const panes=body.getObjectsByProperty('name','Polarized glass')
      const paint=body.getObjectByName('Coach enamel') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
      assert.equal(paint.material.color.getHexString(),car.paint.slice(1),car.id)
      assert.equal(paint.material.map?.name,cab==='retro'?'Worn enamel':undefined,car.id)
      assert.equal(panes.length,cab==='glazed'?1:0,car.id)
      if (cab==='retro') {
        const driver=body.getObjectByName('Driver and steering wheel')
        assert.ok(driver instanceof T.Mesh,car.id)
        model.update(1/30,35,1,true,false)
        driver.geometry.computeBoundingBox()
        const roof=new T.Raycaster(new T.Vector3(0,3,.82),new T.Vector3(0,-1,0))
        const panels=body.children.filter(o=>o instanceof T.Mesh && !o.material.transparent)
        const top=roof.intersectObjects(panels,false)[0]
        assert.ok(top && top.point.y>driver.geometry.boundingBox.max.y+.06,car.id)
      }
      // The same metal shell remains. Only glass, the paint treatment
      // and the interior behind the racing tint may change.
      return paint.geometry.attributes.position
    })
    assert.deepEqual(bodies[0].array,bodies[1].array,car.id)
  }
})

test('the selectable glazing covers four openings on each racing tractor', () => {
  for (const car of cars.filter(isTractor)) {
    const eye=car.id==='massey-max'?1.886:car.id==='massey-rod'?1.785:2.073
    const open=makeTractor(car,{...makeTune(car),cab:'retro'})
    assert.equal(open.root.getObjectByName('Polarized glass'),undefined)
    assert.ok(open.root.getObjectByName('Driver and steering wheel'))
    const closed=makeTractor(car,{...makeTune(car),cab:'glazed'})
    const glass=closed.root.getObjectByName('Polarized glass')
    assert.ok(glass instanceof T.Mesh,car.id)
    const centre=new T.Vector3(0,eye,.82)
    for (const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const direction=new T.Vector3(x,0,z)
      const ray=new T.Raycaster(centre.clone().add(direction),direction.negate(),0,1)
      assert.ok(ray.intersectObject(glass,false).length,car.id+' '+[x,z])
    }
  }
})

test('the cab roofs sit at the designed heights and the metal window bars reach both door sills', () => {
  for (const {id,eye,roof,divider,level} of cabs) {
    const car = cars.find(c => c.id === id)!
    const model = makeTractor(car,{...makeTune(car),wing:false})
    const body = model.lamps.frame
    model.root.updateMatrixWorld()
    const physical = body.children.filter(o => o instanceof T.Mesh && !o.material.transparent)
    const ray = new T.Raycaster()
    ray.set(new T.Vector3(.06,3,.82),new T.Vector3(0,-1,0))
    const above = ray.intersectObjects(physical,false)[0]
    assert.ok(Math.abs(above.point.y-roof) < .06,id)
    assert.ok(above.point.y-eye > .35,id)
    for (const side of [-1,1]) {
      for (const u of [-.17,0,.17]) {
        const rake = id==='massey' ? .018 : .091
        ray.set(new T.Vector3(side*.63,level+u,divider+rake*u),new T.Vector3(-side,0,0))
        const steel = ray.intersectObjects(physical,false)[0]
        assert.ok(steel && Math.abs(steel.point.x)>.46,id)
        assert.match(steel.object.name,/Polished steel|Cast iron/,id)
      }
    }
  }
})

test('the animated helmet stays below the roof lining under braking and boost at full lock', () => {
  for (const {id,eye} of cabs) {
    const car = cars.find(c => c.id === id)!
    const model = makeTractor(car,makeTune(car))
    const body = model.lamps.frame
    model.root.updateMatrixWorld()
    const driver = body.getObjectByName('Driver and steering wheel') as T.Mesh
    const physical = body.children.filter(o => o!==driver && o instanceof T.Mesh && !o.material.transparent)
    // Measure from the seat up to the first solid surface. Driver vertices
    // and roof both use the sprung body frame, independent of chassis roll.
    const headroom = Math.min(...[.65,.81,.97].map(z => {
      const ray = new T.Raycaster(new T.Vector3(0,eye,z),new T.Vector3(0,1,0))
      return ray.intersectObjects(physical,false)[0].point.y
    }))
    for (const lock of [-1,1]) {
      for (const brake of [true,false]) {
        for (let i=0;i<12;i++) model.update(1/30,38,lock,brake,!brake)
        // The driver takes his pose with the matrices of the next picture.
        driver.updateMatrixWorld()
        driver.geometry.computeBoundingBox()
        assert.ok(driver.geometry.boundingBox!.max.y + .01 < headroom,id)
      }
    }
  }
})

test('the Heritage and Lowboy windows are open on all four sides while the Superstock panes are transparent', () => {
  for (const {id,eye} of cabs) {
    const car = cars.find(c => c.id === id)!
    const model = makeTractor(car,{...makeTune(car),wing:false})
    const body = model.lamps.frame
    model.root.updateMatrixWorld()
    const glass = body.getObjectsByProperty('name','Polarized glass')
    assert.equal(glass.length,id==='massey-super'?1:0)
    const shell = body.children.filter(o => o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial)
    for (const [x,z,dx,dz] of [[-.658,.83,1,0],[.658,.83,-1,0],[0,-.06,0,1],[0,1.562,0,-1]]) {
      const ray = new T.Raycaster(new T.Vector3(x,eye,z),new T.Vector3(dx,0,dz),0,.337)
      const hits = ray.intersectObjects(shell,false)
      if (id==='massey-super') {
        assert.ok(hits.length>0)
        for (const hit of hits) {
          assert.equal(hit.object.name,'Polarized glass')
          assert.equal(hit.object.castShadow,false,'transparent panes must let light reach the driver')
          const mat = (hit.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material
          assert.ok(mat.transparent && mat.forceSinglePass && !mat.depthWrite)
          assert.ok(mat.opacity>0 && mat.opacity<.5)
        }
      } else assert.equal(hits.length,0,id)
    }
  }
})

test('the retro paint lives on the original red material beneath the rain, valley reflections and road dust', () => {
  const renderer = {
    coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},render(){}
  } as unknown as T.WebGLRenderer
  const probe = valleyReflections(renderer,new T.Group(),road624,'rain')
  const grain = new T.Texture()
  for (const {id} of cabs) {
    const car = cars.find(c => c.id === id)!
    const model = makeTractor(car,makeTune(car))
    const body = model.lamps.frame
    const mesh = body.getObjectByName('Coach enamel') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    assert.equal(mesh.material.color.getHexString(),car.paint.slice(1))
    assert.equal(mesh.material.map?.name,id==='massey-super'?undefined:'Worn enamel')
    probe.apply(model.root)
    applyRainFinish(model.root)
    fitRoadDust(model,road624,grain,true)
    const shader = {...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
    mesh.material.onBeforeCompile(shader,renderer)
    for (const key of ['paintedSky','ridgeAngles','packLamp','beadMap','dustGrain']) assert.ok(shader.uniforms[key],key)
    if (id==='massey-super') assert.equal(shader.uniforms.wearProfile,undefined)
    else {
      assert.ok(shader.uniforms.wearProfile)
      assert.match(shader.fragmentShader,/float weathering=/)
      assert.ok(shader.fragmentShader.indexOf('float weathering=') < shader.fragmentShader.indexOf('if (dustAmount > 0.)'))
    }
  }
  probe.dispose()
  grain.dispose()
})
