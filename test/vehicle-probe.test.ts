import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { applyRainFinish } from '../src/rain-paint'
import { activateGraphics } from '../src/graphics'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { tracks } from '../src/tracks'
import { valleyReflections } from '../src/valley-reflections'

// Run the installed Three cube camera and PMREM generator with a recording
// renderer. Track the outputs and lifetimes without depending on WebGL in CI.
function capture() {
  const targets = new Map<T.WebGLRenderTarget,number>()
  let active:T.WebGLRenderTarget|null = null
  const hemisphere:T.ShaderMaterial[] = []
  let draws = 0
  const renderer = {
    autoClear:true, toneMapping:T.NeutralToneMapping, coordinateSystem:T.WebGLCoordinateSystem,
    xr:{enabled:true}, state:{buffers:{depth:{getReversed:()=>false}}},
    getRenderTarget:()=>active, getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    getClearColor:(c:T.Color)=>c.set(0), compile(){},
    setRenderTarget(t:T.WebGLRenderTarget|null) {
      active=t
      if(t && !targets.has(t)) {
        targets.set(t,0)
        t.addEventListener('dispose',()=>targets.set(t,targets.get(t)!+1))
      }
    },
    render(obj:T.Object3D) {
      draws++
      const mat = (obj.children[0] as T.Mesh|undefined)?.material
      if(mat instanceof T.ShaderMaterial && mat.name==='Valley vehicle lighting') hemisphere.push(mat)
    },
  } as unknown as T.WebGLRenderer
  return { renderer, targets, hemisphere, draws:()=>draws }
}

function material(name:string, envMapIntensity=1) {
  return new T.MeshStandardMaterial({name,color:'#ac0922',envMapIntensity})
}

function compile(mat:T.MeshStandardMaterial, renderer:T.WebGLRenderer) {
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  mat.onBeforeCompile(shader,renderer)
  return shader
}

test('a High probe keeps its own finish through preset changes, rain and a second application', t=>{
  t.after(()=>activateGraphics({ quality:'low' }))
  const {renderer,draws}=capture()
  const shape=new T.BoxGeometry()
  const programs=new Set<string>()
  for(const quality of ['medium','high'] as const) {
    activateGraphics({quality})
    const probe=valleyReflections(renderer,new T.Group(),tracks[0],'rain',.63)
    const initial=draws()
    const glass=material('Privacy glass')
    const root=new T.Group().add(new T.Mesh(shape,glass))
    activateGraphics({quality:'low'})
    probe.apply(root)
    probe.apply(root)
    programs.add(glass.customProgramCacheKey())
    applyRainFinish(root)
    const shader=compile(glass,renderer)
    assert.equal(shader.vertexShader.includes('#define USE_UV'),quality==='high')
    assert.equal(shader.fragmentShader.includes('#define FINISH_HIGH'),quality==='high')
    assert.equal(shader.uniforms.coatGlass.value,1)
    assert.equal(shader.uniforms.paintedSky.value,probe.sky)
    assert.ok(shader.uniforms.packLamp && shader.uniforms.beadMap)
    assert.equal(draws(),initial)
    shader.uniforms.beadMap.value.dispose()
    glass.dispose()
    probe.dispose()
  }
  assert.equal(programs.size,2)
  shape.dispose()
})

test('one filtered vehicle environment reuses all six sky faces, survives retry and releases with the race',()=>{
  const {renderer,targets,hemisphere,draws}=capture()
  const probe=valleyReflections(renderer,new T.Group(),tracks[0],undefined,.89)
  const initial=draws()
  assert.equal(renderer.getRenderTarget(),null)
  assert.equal(renderer.toneMapping,T.NeutralToneMapping)
  assert.equal(renderer.xr.enabled,true)
  assert.equal(renderer.autoClear,true)
  assert.equal(hemisphere.length,6)
  assert.ok(hemisphere.every(m=>m.uniforms.sky.value===probe.sky))
  assert.equal(probe.sky.mapping,T.CubeReflectionMapping)
  const paint=material('Bodywork'),glass=material('Privacy glass',.71)
  const chrome=material('Polished alloy'),rubber=material('Tire')
  const root=new T.Group()
  const materials=[paint,glass,chrome,rubber]
  const shape=new T.BoxGeometry()
  for(const m of materials) root.add(new T.Mesh(shape,m))
  probe.apply(root)
  probe.apply(root)
  assert.ok(paint.envMap?.isRenderTargetTexture)
  assert.equal(paint.envMap.mapping,T.CubeUVReflectionMapping)
  assert.equal(paint.envMap,glass.envMap)
  assert.equal(chrome.envMap,paint.envMap)
  assert.notEqual(paint.envMap,probe.sky)
  assert.equal(rubber.envMap,null)
  assert.equal(paint.envMapIntensity,.89*.85)
  assert.ok(Math.abs(glass.envMapIntensity-.89*.71*.49)<1e-9)
  assert.equal(chrome.envMapIntensity,.89*1.12)
  assert.equal(paint.color.getHex(),0xac0922)
  const shader=compile(paint,renderer)
  assert.equal(shader.uniforms.paintedSky.value,probe.sky)
  assert.equal(shader.uniforms.packLamp,undefined)
  const start=probe.station.value
  probe.update(88)
  assert.notEqual(probe.station.value,start)
  probe.update(0)
  assert.equal(probe.station.value,start)
  assert.equal(draws(),initial)
  assert.equal(targets.size,3)
  // The scratch blur surface is gone. The cube and final filtered target remain.
  for(const [target,n] of targets)
    assert.equal(n,Number(target.texture!==paint.envMap && target.texture!==probe.sky))
  probe.dispose()
  assert.ok([...targets.values()].every(n=>n===1))
  materials.forEach(m=>m.dispose())
  shape.dispose()
})

test('polished steel stays separate from lacquer, wheel and body shader hooks survive the weather stack',()=>{
  const {renderer,draws}=capture()
  const probe=valleyReflections(renderer,new T.Group(),tracks[0],'rain',.59)
  const initial=draws()
  const shape=new T.BoxGeometry()
  const paint=material('Coach enamel'),chrome=material('Polished steel'),rim=material('Wheel and hub')
  const player=new T.Group(),opponent=new T.Group()
  const steel=material('Polished steel')
  for(const m of [paint,chrome,rim]) {
    m.onBeforeCompile=shader=>{ shader.uniforms.previous={value:m.name} }
    m.customProgramCacheKey=()=>'prior-'+m.name
    player.add(new T.Mesh(shape,m))
  }
  opponent.add(new T.Mesh(shape,steel))
  probe.apply(player)
  probe.apply(opponent)
  applyRainFinish(player)
  const body=compile(paint,renderer)
  assert.equal(body.uniforms.previous.value,paint.name)
  assert.ok(body.uniforms.packLamp && body.uniforms.beadMap)
  assert.ok(paint.customProgramCacheKey().startsWith('prior-Coach enamel-valley-clearcoat-pack'))
  assert.equal(body.fragmentShader.match(/#include <opaque_fragment>/g)?.length,1)
  assert.ok(paint.envMap && steel.envMap===paint.envMap)
  for(const mat of [chrome,rim]) {
    assert.equal(mat.envMap,paint.envMap)
    assert.equal(mat.customProgramCacheKey(),'prior-'+mat.name)
    const shader=compile(mat,renderer)
    assert.equal(shader.uniforms.previous.value,mat.name)
    assert.equal(shader.uniforms.beadMap,undefined)
    assert.equal(shader.uniforms.paintedSky,undefined)
  }
  assert.equal(draws(),initial)
  body.uniforms.beadMap.value.dispose()
  probe.dispose()
  for(const mat of [paint,steel,chrome,rim]) mat.dispose()
  shape.dispose()
})

test('the mirrored CX-30 hatch uses the visible normal for the same lacquer fold on both halves', t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  activateGraphics({quality:'high'})
  const cx=cars.find(c=>c.id==='cx30')!
  const car=makeVehicle(cx,makeTune(cx))
  const panel=car.lamps.frame.getObjectByName('Bodywork')
  assert.ok(panel instanceof T.Mesh && panel.material instanceof T.MeshPhysicalMaterial)
  const [left,right]=[-.28,.28].map(x=>{
    const ray=new T.Raycaster(new T.Vector3(x,.94,2.6),new T.Vector3(0,0,-1),0,.7)
    return ray.intersectObject(panel)[0]
  })
  // The pressed lip has mirrored winding. Three's raycaster already
  // flips the interpolated normals on back faces, like the fragment shader.
  assert.ok(left.face!.normal.z*right.face!.normal.z<0)
  assert.ok(Math.abs(left.normal!.y-right.normal!.y)<.001)
  assert.ok(left.normal!.y>.5)
  const {renderer}=capture()
  const probe=valleyReflections(renderer,new T.Group(),tracks[0])
  probe.apply(car.root)
  const shader=compile(panel.material,renderer)
  assert.match(shader.fragmentShader,/panelProfile\.y\s*\*\s*faceDirection/)
  assert.equal(panel.material.color.getHex(),0xac0922)
  probe.dispose()
})
