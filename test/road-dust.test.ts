import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { dustLoad, fitRoadDust } from '../src/road-dust'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'
import { applyRainFinish } from '../src/rain-paint'
import { valleyReflections } from '../src/valley-reflections'

function compile(mat:T.Material) {
  const shader = {...T.ShaderLib.standard, uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}

test('the odometer keeps a clean start, an uninterrupted second lap and a clean retry',()=>{
  const lap=tracks[0].length
  assert.equal(dustLoad(-17),0)
  assert.equal(dustLoad(0),0)
  const probes=[68,lap-1,lap,lap+1,2*lap,road624.length].sort((a,b)=>a-b)
  const samples=probes.map(dustLoad)
  assert.ok(samples[0]>0 && samples[0]<.1)
  for(let i=1;i<samples.length;i++) assert.ok(samples[i]>samples[i-1])
  assert.ok(dustLoad(lap+1)-dustLoad(lap-1)<.001)
  assert.ok(samples.at(-1)!<1)
  assert.equal(dustLoad(lap),samples[probes.indexOf(lap)])
  assert.equal(dustLoad(-4),0)
})

test('the paved airport course leaves every vehicle finish intact',()=>{
  const track=tracks.find(t=>t.id==='airport')!
  for(const spec of cars) {
    const car=makeVehicle(spec,makeTune(spec))
    const keys=()=>car.root.getObjectsByProperty('isMesh',true).map(o=>(o as T.Mesh<T.BufferGeometry,T.Material>).material.customProgramCacheKey())
    const clean=keys()
    assert.equal(fitRoadDust(car,track,new T.Texture(),true),undefined)
    assert.deepEqual(keys(),clean)
  }
})

test('body, vinyl and rubber share one load per racer and do not coat glass, numbers or lamps',()=>{
  const grain=new T.Texture()
  const loads=new Set<T.Uniform<number>>()
  for(const spec of cars) {
    const car=makeVehicle(spec,makeTune(spec))
    assert.ok(car.axles.front<0 && car.axles.rear>0)
    assert.equal(car.axles.radius>.6,isTractor(spec))
    const amount=fitRoadDust(car,road624,grain,false)!
    assert.equal(amount.value,0)
    assert.ok(!loads.has(amount))
    loads.add(amount)
    const seen=new Set<string>()
    car.root.traverse(node=>{
      if(!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
      const mat=node.material
      if(node.name==='Tire') {
        assert.equal(compile(mat).uniforms.treadDust,amount)
      } else if(['Bodywork','Motorsport wrap','Lower trim','Clear-coated carbon','Coach enamel','Rolled guards'].includes(mat.name)) {
        const shader=compile(mat)
        assert.equal(shader.uniforms.dustAmount,amount)
        assert.equal(shader.uniforms.dustGrain.value,grain)
        assert.equal(shader.uniforms.dustAxles.value.z,car.axles.radius)
        assert.match(shader.vertexShader,/dustPosition=position/)
        assert.equal(shader.fragmentShader.match(/texture2D\(dustGrain/g)?.length,2)
        seen.add(mat.name)
      } else assert.doesNotMatch(mat.customProgramCacheKey(),/-dust-/)
    })
    assert.ok(seen.has(isTractor(spec)?'Rolled guards':'Motorsport wrap'),spec.id)
    assert.ok(seen.has(isTractor(spec)?'Coach enamel':'Bodywork'))
    if(isTractor(spec)) assert.ok(car.lamps.paint.equals(new T.Color(spec.paint)))
  }
})

test('wet grit reaches the exposed side vinyl of both Sandur cars without coating the windows',()=>{
  for(const id of ['lundi','toggi']) {
    const spec=cars.find(c=>c.id===id)!
    const tune={...makeTune(spec),accent:'#da6119'}
    const car=makeVehicle(spec,tune)
    const frame=car.lamps.frame
    frame.updateMatrixWorld()
    applyRainFinish(car.root)
    const load=fitRoadDust(car,road624,new T.Texture(),true)
    assert.ok(load)
    // The same ray crosses Lundi's flank and Toggi's side locker.
    const panels=frame.children.filter(node=>node instanceof T.Mesh)
    for(const s of [-1,1]) {
      const ray=new T.Raycaster(new T.Vector3(s*3,.637,.48),new T.Vector3(-s,0,0))
      const panel=ray.intersectObjects(panels,false)[0].object
      assert.ok(panel instanceof T.Mesh && panel.material instanceof T.MeshStandardMaterial)
      assert.equal(panel.name,'Motorsport wrap',id)
      if(id==='toggi') assert.ok(panel.material.color.equals(new T.Color(tune.accent)))
      const {uniforms}=compile(panel.material)
      assert.equal(uniforms.dustAmount,load)
      assert.ok(uniforms.beadMap.value instanceof T.DataTexture)
    }
    const pane=frame.getObjectByName('Privacy glass')
    assert.ok(pane instanceof T.Mesh)
    const glass=compile(pane.material)
    assert.ok(glass.uniforms.beadMap.value instanceof T.DataTexture)
    assert.equal(glass.uniforms.dustAmount,undefined)
  }
})

test('a damp film keeps the moving wiper, rain beads, headlights and valley reflections',()=>{
  const renderer = {
    coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},render(){}
  } as unknown as T.WebGLRenderer
  const spec=cars.find(c=>c.id==='cx30')!
  const car=makeVehicle(spec,makeTune(spec))
  const probe=valleyReflections(renderer,new T.Group(),tracks[0],'rain')
  probe.apply(car.root)
  applyRainFinish(car.root)
  const body=car.root.getObjectByName('Bodywork') as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
  const glass=car.root.getObjectByName('Privacy glass') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const clean=compile(body.material), window=compile(glass.material)
  fitRoadDust(car,tracks[0],new T.Texture(),true)
  const shader=compile(body.material)
  for(const name of ['beadMap','paintedSky','packLamp','ridgeAngles']) {
    assert.ok(shader.uniforms[name])
    assert.equal(shader.uniforms[name].value,clean.uniforms[name].value)
  }
  assert.equal(compile(glass.material).fragmentShader,window.fragmentShader)
  assert.doesNotMatch(window.fragmentShader,/dustAmount/)
  assert.ok(shader.uniforms.dustTone.value.w<1)
  probe.dispose()
})

test('every countryside course deposits the same mineral film on bodywork and tyres',()=>{
  const spec=cars.find(c=>c.id==='cx30')!
  const grain=new T.Texture()
  for(const track of [...tracks,road624]) {
    if(track.id==='airport') continue
    const car=makeVehicle(spec,makeTune(spec))
    const amount=fitRoadDust(car,track,grain,false)
    assert.ok(amount,track.id)
    const body=car.root.getObjectByName('Bodywork') as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
    const tyre=car.root.getObjectByName('Tire') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const shell=compile(body.material)
    assert.equal(shell.uniforms.dustAmount,amount,track.id)
    assert.equal(compile(tyre.material).uniforms.treadDust,amount,track.id)
    assert.ok(shell.uniforms.dustTone.value.x>shell.uniforms.dustTone.value.z)
  }
})
