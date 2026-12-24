import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { makeVehicle } from '../src/vehicle'
import { fitRoadDust } from '../src/road-dust'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'
import { applyRainFinish } from '../src/rain-paint'
import { valleyReflections } from '../src/valley-reflections'

test.afterEach(()=>activateGraphics({quality:'low'}))

function compile(mat:T.Material) {
  const base = mat instanceof T.MeshBasicMaterial ? T.ShaderLib.basic : mat instanceof T.MeshPhysicalMaterial ? T.ShaderLib.physical : T.ShaderLib.standard
  const shader = {...base, uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  mat.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}
const finishes=(root:T.Object3D)=>{
  const found=new Set<T.Material>()
  root.traverse(node=>{ if(node instanceof T.Mesh) found.add(node.material) })
  return [...found]
}

test('one layer of dirt covers every finish of all sixteen vehicles, and no driver, flame or glow',()=>{
  const loads=new Set<T.Vector4>()
  for(const spec of cars) {
    const car=makeVehicle(spec,makeTune(spec))
    assert.ok(car.axles.front<0 && car.axles.rear>0)
    assert.equal(car.axles.radius>.6,isTractor(spec))
    const dust=fitRoadDust(car,road624,false,false,'day')
    assert.equal(dust.film.value,0)
    assert.ok(!loads.has(dust.load))
    loads.add(dust.load)
    const seen=new Set<string>()
    for(const mat of finishes(car.root)) {
      const dirty=/-grime-/.test(mat.customProgramCacheKey())
      if(!dirty) continue
      const {uniforms,fragmentShader}=compile(mat)
      // The same objects everywhere: dirt arrives without a new program.
      assert.equal(uniforms.grimeLoad.value,dust.load,mat.name)
      assert.equal(uniforms.grimeAxles.value.z,car.axles.radius)
      assert.match(fragmentShader,/layGrime\(/)
      seen.add(mat.name)
    }
    if(spec.id!=='motorbike') for(const name of isTractor(spec) ? ['Coach enamel','Rolled guards','Polished steel'] : ['Bodywork','Motorsport wrap','Privacy glass','Lettering'])
      assert.ok(seen.has(name),spec.id+' '+name)
    for(const name of seen) assert.doesNotMatch(name,/driver|rider|skin|helmet|flame|glow/i)
    if(isTractor(spec)) assert.ok(car.lamps.paint.equals(new T.Color(spec.paint)))
    const keys=finishes(car.root).map(mat=>mat.customProgramCacheKey())
    dust.follow({distance:4000})
    assert.ok(dust.load.x>.5 && dust.film.value===dust.load.x)
    assert.deepEqual(finishes(car.root).map(mat=>mat.customProgramCacheKey()),keys)
    dust.follow({distance:-17})
    assert.deepEqual(dust.load.toArray(),[0,0,0,0])
  }
})

test('the paved airport leaves a car clean however far it goes',()=>{
  const spec=cars.find(c=>c.id==='cx30')!, car=makeVehicle(spec,makeTune(spec))
  const dust=fitRoadDust(car,tracks.find(t=>t.id==='airport')!,true,false,'rain')
  dust.follow({distance:9000})
  assert.deepEqual(dust.load.toArray(),[0,0,0,0])
  assert.equal(dust.air.x,1)
})

test('rain, dry gravel and snow differ in colour alone',()=>{
  activateGraphics({quality:'low',graphics:{particles:'high'}})
  const spec=cars.find(c=>c.id==='cx30')!
  const [dry,wet,snow]=[[false,false],[true,false],[false,true]].map(([rain,winter])=>{
    const car=makeVehicle(spec,makeTune(spec))
    fitRoadDust(car,road624,rain,winter,rain ? 'rain' : 'day')
    const mat=(car.root.getObjectByName('Bodywork') as T.Mesh<T.BufferGeometry,T.Material>).material
    return {key:mat.customProgramCacheKey(),tone:compile(mat).uniforms.grimeTone.value as T.Color}
  })
  assert.equal(dry.key,wet.key)
  assert.equal(dry.key,snow.key)
  assert.ok(dry.tone.r>dry.tone.b && dry.tone.r>wet.tone.r)
  assert.ok(snow.tone.b>snow.tone.r)
})

test('the number and the names are held back, and mud has relief on High only',()=>{
  const spec=cars.find(c=>c.id==='cx30')!
  for(const shader of ['high','medium','low'] as const) {
    activateGraphics({quality:'low',graphics:{shader}})
    const car=makeVehicle(spec,makeTune(spec))
    // No canvas draws here, so the wrap gets a sheet to stand for its own.
    const wrap=(car.root.getObjectByName('Motorsport wrap') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material
    wrap.map??=new T.Texture()
    fitRoadDust(car,road624,false,false,'day')
    const of=(name:string)=>compile((car.root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.Material>).material).fragmentShader
    assert.match(of('Motorsport wrap'),/grimeKeep\(vMapUv\)/)
    assert.match(of('Lettering'),/grimeKeep/)
    assert.doesNotMatch(of('Bodywork'),/grimeKeep\(vMapUv\)/)
    assert.equal(/#define GRIME_RELIEF/.test(of('Bodywork')),shader==='high')
    // The rear wiper keeps its own arc clean.
    assert.match(of('Privacy glass'),/grimeWiped\(\)/)
  }
})

test('the dirt goes over wet paint and its mirror image, last of all',()=>{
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
  const clean=compile(body.material)
  fitRoadDust(car,tracks[0],true,false,'rain')
  const {uniforms,fragmentShader}=compile(body.material)
  for(const name of ['beadMap','paintedSky','packLamp','ridgeAngles']) {
    assert.ok(uniforms[name])
    assert.equal(uniforms[name].value,clean.uniforms[name].value)
  }
  const opaque=fragmentShader.indexOf('#include <opaque_fragment>'), over=fragmentShader.indexOf('grimeColour * (sun + sky)')
  assert.ok(opaque>0 && over>opaque)
  probe.dispose()
})
