import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { applyRainFinish } from '../src/rain-paint'
import { fitRoadDust } from '../src/road-dust'
import { valleyReflections } from '../src/valley-reflections'
import { tracks } from '../src/tracks'

function compile(material: T.MeshStandardMaterial) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

test('wet coat composes with the valley probe and preserves the dry program and sky uniforms', () => {
  const renderer = {
    coordinateSystem:T.WebGLCoordinateSystem, xr:{enabled:false},
    getRenderTarget:()=>null, getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    setRenderTarget(){}, render(){}
  } as unknown as T.WebGLRenderer
  const probe = valleyReflections(renderer,new T.Group(),tracks[0])
  const root = new T.Group()
  const paint = new T.MeshPhysicalMaterial({name:'Bodywork',roughness:.27,clearcoat:.86,clearcoatRoughness:.17})
  root.add(new T.Mesh(new T.BoxGeometry(),paint))
  probe.apply(root)
  const dry = compile(paint), key = paint.customProgramCacheKey()
  applyRainFinish(root)
  const wet = compile(paint)
  assert.notEqual(paint.customProgramCacheKey(),key)
  assert.equal(dry.uniforms.beadMap,undefined)
  assert.ok(paint.clearcoatRoughness < .17)
  for(const name of ['paintedSky','ridgeAngles','roadStation','coatGlass']) {
    assert.equal(wet.uniforms[name].value,dry.uniforms[name].value)
  }
  assert.match(wet.fragmentShader,/textureCube\(paintedSky/)
  assert.match(wet.fragmentShader,/texture2D\(beadMap/)
  assert.equal(wet.fragmentShader.match(/#include <opaque_fragment>/g)?.length,1)
  wet.uniforms.beadMap.value.dispose()
  probe.dispose()
})

test('all builds keep their pigment, geometry and wheels and share one disposable rain map', () => {
  const maps = new Set<T.DataTexture>()
  for(const car of cars) {
    const { root } = makeVehicle(car,makeTune(car))
    const before = new Map<T.MeshStandardMaterial, {roughness:number, color:number, key:string}>()
    const collect = () => {
      const meshes:T.Mesh[] = []
      root.traverse(node=>{ if(node instanceof T.Mesh) meshes.push(node) })
      return meshes
    }
    const meshes = collect()
    for(const { material:mat } of meshes) {
      if(mat instanceof T.MeshStandardMaterial) {
        before.set(mat,{roughness:mat.roughness,color:mat.color.getHex(),key:mat.customProgramCacheKey()})
      }
    }
    applyRainFinish(root)
    applyRainFinish(root)
    const after = collect()
    assert.equal(after.length,meshes.length)
    assert.ok(after.every((mesh,i)=>mesh===meshes[i]))
    const wet = new Set<string>()
    for(const [mat,dry] of before) {
      assert.equal(mat.color.getHex(),dry.color)
      if(!('rainDrops' in mat)) {
        assert.equal(mat.roughness,dry.roughness)
        assert.equal(mat.customProgramCacheKey(),dry.key)
        continue
      }
      assert.notEqual(mat.customProgramCacheKey(),dry.key)
      assert.ok(mat.roughness < dry.roughness && mat.roughness > .6*dry.roughness)
      assert.ok(mat.rainDrops instanceof T.DataTexture)
      assert.ok(Object.values(mat).includes(mat.rainDrops))
      assert.equal(compile(mat).uniforms.beadMap.value,mat.rainDrops)
      maps.add(mat.rainDrops)
      wet.add(mat.name)
    }
    assert.ok(wet.has(isTractor(car) ? 'Coach enamel' : 'Bodywork'),car.id)
    if(isTractor(car)) assert.ok(wet.has('Rolled guards'))
    else assert.ok(wet.has('Motorsport wrap') && wet.has('Privacy glass'),car.id)
    assert.ok(!wet.has('Tire') && !wet.has('Wheel and hub'))
  }
  assert.equal(maps.size,1)
  const [map] = maps
  assert.ok(map.generateMipmaps && map.minFilter === T.LinearMipmapLinearFilter)
  map.dispose()
  const paint = new T.MeshStandardMaterial({name:'Bodywork'})
  applyRainFinish(new T.Group().add(new T.Mesh(new T.BoxGeometry(),paint)))
  const next = compile(paint).uniforms.beadMap.value as T.DataTexture
  assert.notEqual(map,next)
  assert.deepEqual(map.image.data,next.image.data)
  next.dispose()
})

test('the Sandur headlamp eyes, trim and lettering stay clear in wet gravel spray',()=>{
  for(const [id,eyes] of [['lundi','Lundi eyelids'],['toggi','Toggi · headlamps']]) {
    const spec=cars.find(c=>c.id===id)!
    const model=makeVehicle(spec,makeTune(spec))
    const frame=model.lamps.frame
    const protectedParts=new Map<T.Material,string>()
    const remember=(node:T.Object3D)=>{
      if(node instanceof T.Mesh) protectedParts.set(node.material,node.material.customProgramCacheKey())
    }
    frame.getObjectByName(eyes)!.traverse(remember)
    for(const name of ['Accent','Lettering','Polished alloy','Projectors','Stop lamps','Running lamps','Turn signals']) {
      const part=frame.getObjectByName(name)
      assert.ok(part instanceof T.Mesh,id+' '+name)
      remember(part)
    }
    applyRainFinish(model.root)
    fitRoadDust(model,tracks[0],new T.Texture(),true)
    for(const [mat,key] of protectedParts) {
      assert.equal(mat.customProgramCacheKey(),key,id+' '+mat.name)
      assert.ok(!('rainDrops' in mat))
    }
  }
})
