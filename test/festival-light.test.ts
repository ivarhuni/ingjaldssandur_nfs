import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { raceFestival } from '../src/race-festival'
import { festivalLight } from '../src/race-festival-light'
import { RoadLights } from '../src/road-reflections'
import { roadSurface } from '../src/road-surface'
import { applySeason } from '../src/season'
import { Shadows } from '../src/shadows'
import { racingTracks, tracks } from '../src/tracks'

test('warm spill follows the hanging models and dies away along the lane',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  for(const id of ['alfadalur','vonarland']){
    const track={...racingTracks.find(route=>route.id===id)!,laps:1}
    const row=raceFestival(track,'aurora',()=>0)!.root.children[0]
    const positions=new T.BufferAttribute(new Float32Array(9),3)
    const pendants=row.children.filter(item=>item instanceof T.Group)
    assert.equal(pendants.length,id==='alfadalur'?6:5)
    for(const item of pendants){
      const feet=item.position.clone()
      feet.y=0
      for(const [i,z] of [0,14,32].entries()){
        feet.z=z
        const p=row.localToWorld(feet.clone())
        positions.setXYZ(i,p.x,p.y,p.z)
      }
      const glow=festivalLight(track,'aurora',positions,new T.MeshStandardMaterial())!
      assert(glow.getX(0)>.3 && glow.getX(0)>glow.getX(1) && glow.getX(1)>0)
      assert.equal(glow.getX(2),0)
    }
    const lights=new RoadLights()
    const road=roadSurface(track,new T.Uniform(0),'aurora',lights)
    const glow=festivalLight(track,'aurora',road.geometry.getAttribute('position'),road.material)!
    assert(glow.array.some(value=>value>70))
    assert(glow.array[0]===0 && glow.normalized && glow.array instanceof Uint8Array)
    applySeason(road,'aurora',true)
    Shadows.prepare(road)
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    road.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.match(road.material.customProgramCacheKey(),/festival-light/)
    assert.equal(shader.uniforms.carRear.value,lights.rear)
    assert.equal(shader.defines?.WINTER,1)
    assert.match(shader.vertexShader,/vFestivalLight=festivalLight/)
    assert.match(shader.fragmentShader,/gl_FragColor.rgb \+= vFestivalLight/)
  }
})

test('no light or shader change away from the High aurora races with hanging ornaments',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const material=new T.MeshStandardMaterial(), original=material.onBeforeCompile
  const point=new T.BufferAttribute(new Float32Array(3),3)
  for(const track of [...tracks,...racingTracks.filter(r=>!['vonarland','alfadalur'].includes(r.id))])
    assert.equal(festivalLight(track,'aurora',point,material),undefined)
  const track=racingTracks.find(r=>r.id==='vonarland')!
  for(const sky of ['day','rain','sunset'] as const)
    assert.equal(festivalLight(track,sky,point,material),undefined)
  activateGraphics({quality:'medium'})
  assert.equal(festivalLight(track,'aurora',point,material),undefined)
  assert.equal(material.onBeforeCompile,original)
})
