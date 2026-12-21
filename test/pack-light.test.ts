import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { PackLights } from '../src/pack-light'
import { valleyReflections } from '../src/valley-reflections'
import { applyRainFinish } from '../src/rain-paint'
import { tracks } from '../src/tracks'
import type { Vehicle } from '../src/types'

function rig(z=0): Vehicle {
  const root = new T.Group(), frame = new T.Group()
  root.add(frame)
  root.position.z = z
  return {root, update(){}, lamps:{
    frame, front:[.68,.75,-2], rear:[.72,.71,2], exhaust:[.49,.32,2.23],
    emission:new T.Vector4(0,0,0,0), halfWidth:.94, paint:new T.Color('#ab0116'), brake:false, boosting:false,
  }}
}

test('the closest aligned rival casts its own two lenses from the sprung pose',()=>{
  const pack = new PackLights('aurora')
  const player=rig(), near=rig(7), far=rig(11)
  const {packLamp,packBeam,packSpan} = pack.fit(player.root)
  pack.fit(near.root)
  pack.fit(far.root)
  near.lamps.emission=new T.Vector4(.4,1,0,.7)
  near.root.rotation.set(.1,.18,.025)
  near.lamps.frame.position.set(.04,-.027,.01)
  near.lamps.frame.rotation.set(-.032,.06,.027)
  const field = [player,far,near]
  pack.update(field)
  assert.ok(packLamp.value.w > 0)
  assert.equal(packBeam.value.w,1)
  const point = (v:T.Vector4)=>new T.Vector3(v.x,v.y,v.z)
  const {frame,front} = near.lamps
  for(const side of [-1,1]) {
    const position=point(packLamp.value).addScaledVector(point(packSpan.value),side * packSpan.value.w)
    const lens=frame.localToWorld(new T.Vector3(side*front[0],front[1],front[2]))
    assert.ok(position.distanceTo(lens)<1e-9)
  }
  const aim=new T.Vector3(0,0,-1).transformDirection(frame.matrixWorld)
  assert.ok(point(packBeam.value).distanceTo(aim)<1e-9)
  near.root.rotation.y=Math.PI
  pack.update(field)
  assert.equal(packLamp.value.z,9)
  assert.equal(packBeam.value.w,0)
  far.root.visible=false
  pack.update(field)
  assert.equal(packLamp.value.w,0)
})

test('no self, ghost, expired, passed, distant or off-axis spill, even after retry',()=>{
  const pack = new PackLights('rain')
  const player=rig(), rival=rig(8), ghost=rig(5)
  const {packLamp}=pack.fit(player.root)
  pack.fit(rival.root)
  const field=[player,rival,ghost]
  for(const [x,z] of [[0,-1],[12,6],[0,29]]) {
    rival.root.position.set(x,0,z)
    pack.update(field)
    assert.equal(packLamp.value.w,0)
  }
  rival.root.position.set(-2.55,0,4)
  pack.update(field)
  assert.ok(packLamp.value.w>0)
  rival.root.visible=false
  pack.update(field)
  assert.equal(packLamp.value.w,0)
  rival.root.visible=true
  pack.update(field)
  assert.ok(packLamp.value.w>0)
  pack.update([player])
  assert.equal(packLamp.value.w,0)
})

test('the hidden bumper driver remains a specular-only source',()=>{
  const pack=new PackLights('aurora'), player=rig(8), rival=rig()
  pack.fit(player.root)
  const {packLamp,packSpan}=pack.fit(rival.root)
  const field=[player,rival]
  pack.update(field)
  const intensity=packLamp.value.w
  assert.ok(intensity>0 && intensity<1)
  assert.equal(packSpan.value.w,-player.lamps.front[0])
  player.root.visible=false
  pack.update(field)
  assert.equal(packLamp.value.w,intensity)
  rival.root.visible=false
  pack.update(field)
  assert.equal(packLamp.value.w,0)
})

test('close lacquer catches a broadside pass outside the beams, in the sprung world frame',()=>{
  const pack=new PackLights('day',true), player=rig(), rival=rig(), ghost=rig()
  const u=pack.fit(player.root)
  pack.fit(rival.root)
  const {frame,front,rear,paint,halfWidth} = rival.lamps
  rival.root.position.x=2.65
  rival.root.rotation.set(.12,-.36,.02)
  frame.position.set(.1,.15,-.064)
  frame.rotation.set(.09,.04,.016)
  const offset=new T.Vector3(8,119,-32)
  pack.update([player,rival,ghost],offset)
  const point=(v:T.Vector4)=>new T.Vector3(v.x,v.y,v.z)
  const lens=(at:typeof front)=>frame.localToWorld(new T.Vector3(0,at[1],at[2]))
  const target=lens(front).lerp(lens(rear),.5).add(offset)
  assert.ok(u.nearBody && u.nearAxis && u.nearColour && u.nearBody2)
  assert.ok(point(u.nearBody.value).distanceTo(target)<1e-9)
  assert.equal(u.nearBody.value.w,1)
  assert.equal(u.nearBody2.value.w,0)
  assert.ok(point(u.nearAxis.value).distanceTo(new T.Vector3(0,0,-1).transformDirection(frame.matrixWorld))<1e-9)
  assert.deepEqual(u.nearColour.value.toArray(),[paint.r,paint.g,paint.b,halfWidth])
  assert.equal(u.packLamp.value.w,0)
  paint.set('#fda110')
  pack.update([player,rival])
  assert.deepEqual(u.nearColour.value.toArray(),[paint.r,paint.g,paint.b,halfWidth])
  rival.root.visible=false
  pack.update([player,rival])
  assert.equal(u.nearBody.value.w,0)
  rival.root.visible=true
  pack.update([player,rival])
  pack.update([player])
  assert.equal(u.nearBody.value.w,0)
  assert.equal(new PackLights('day').fit(player.root).nearBody,undefined)
})

test('the reflection budget keeps the closest three and fades the last slot across ties',()=>{
  const pack=new PackLights('aurora',true), player=rig()
  const cars=[player,rig(6),rig(2),rig(4),rig(3)]
  for (const car of cars) pack.fit(car.root)
  const u=pack.fit(player.root)
  assert.ok(u.nearBody && u.nearBody2 && u.nearBody3)
  pack.update(cars)
  assert.deepEqual([u.nearBody.value.z,u.nearBody2.value.z,u.nearBody3.value.z],[2,3,4])
  const full=u.nearBody3.value.w
  cars[1].root.position.z=4.1
  pack.update(cars)
  assert.ok(u.nearBody3.value.w>0 && u.nearBody3.value.w<full)
  cars[1].root.position.z=4
  pack.update(cars)
  assert.equal(u.nearBody3.value.w,0)
  player.root.visible=false
  pack.update([player,cars[1]])
  assert.equal(pack.fit(cars[1].root).nearBody?.value.w,0)
  assert.equal(u.nearBody.value.w,0)
})

test('wet paint and glass share the same sources, solo races keep the lighter shader',()=>{
  const renderer = {
    coordinateSystem:T.WebGLCoordinateSystem, xr:{enabled:false},
    getRenderTarget:()=>null, getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    setRenderTarget(){}, render(){}
  } as unknown as T.WebGLRenderer
  const probe=valleyReflections(renderer,new T.Group(),tracks[0],'rain')
  const solo=valleyReflections(renderer,new T.Group(),tracks[0])
  const paint = (owner:typeof probe,car:Vehicle) => {
    const materials=['Bodywork','Privacy glass'].map(name=>new T.MeshStandardMaterial({name}))
    for(const mat of materials) car.root.add(new T.Mesh(new T.BoxGeometry(),mat))
    owner.apply(car.root)
    applyRainFinish(car.root)
    return materials.map(mat=>{
      const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
      mat.onBeforeCompile(shader,renderer)
      return shader
    })
  }
  const player=rig(), rival=rig(8)
  const [body,glass]=paint(probe,player), [other]=paint(probe,rival), [alone]=paint(solo,rig())
  probe.updatePack([player,rival])
  for (const name of ['packLamp','packLamp2','packLamp3']) {
    assert.equal(body.uniforms[name],glass.uniforms[name])
    assert.equal(alone.uniforms[name],undefined)
  }
  assert.ok(body.uniforms.packLamp.value.w>0)
  assert.equal(other.uniforms.packLamp.value.w,0)
  assert.equal(body.fragmentShader.match(/#include <opaque_fragment>/g)?.length,1)
  assert.equal(body.fragmentShader.match(/texture\w*\(/g)?.length,alone.fragmentShader.match(/texture\w*\(/g)?.length)
  body.uniforms.beadMap.value.dispose()
  probe.dispose()
  solo.dispose()
})

test('two overtaking sources keep their own positions, gains and lens colours as their ranking crosses',()=>{
  const pack = new PackLights('rain')
  const receiver=rig(), cold=rig(8), warm=rig(8)
  const u=pack.fit(receiver.root)
  pack.fit(cold.root)
  pack.fit(warm.root)
  cold.root.position.x=-1
  warm.root.position.x=1
  warm.lamps.emission.y=1
  warm.lamps.front[0]=.54
  const field=[receiver,cold,warm]
  for (const offset of [-.1,0,.1,-.1]) {
    cold.root.position.z=8+offset
    pack.update(field)
    const pairs=[
      [u.packLamp.value, u.packBeam.value, u.packSpan.value],
      [u.packLamp2.value, u.packBeam2.value, u.packSpan2.value],
    ]
    assert.equal(pairs[0][0].x,offset>0?1:-1)
    for(const [lamp,beam,span] of pairs) {
      const source=lamp.x<0?cold:warm
      assert.equal(lamp.z,source.root.position.z-2)
      assert.equal(lamp.w,.87)
      assert.equal(beam.w,source.lamps.emission.y)
      assert.equal(span.w,source.lamps.front[0])
    }
    assert.equal(u.packLamp3.value.w,0)
  }
})

test('three contributors work together and stale sources disappear immediately on camera changes and retry',()=>{
  const pack = new PackLights('aurora')
  const player=rig(8), receiver=rig(), near=rig(5), other=rig(6), ghost=rig(4)
  const field=[player,receiver,near,other]
  for (const car of field) pack.fit(car.root)
  const u=pack.fit(receiver.root)
  const powers=()=>[u.packLamp.value.w,u.packLamp2.value.w,u.packLamp3.value.w]
  player.root.visible=false
  pack.update([...field,ghost])
  assert.deepEqual(powers(),[1,1,.31])
  assert.equal(u.packSpan3.value.w,-player.lamps.front[0])
  near.root.visible=false
  pack.update(field)
  assert.deepEqual(powers(),[1,.31,0])
  assert.equal(u.packLamp.value.z,4)
  assert.equal(u.packSpan2.value.w,-player.lamps.front[0])
  receiver.root.visible=false
  pack.update(field)
  assert.deepEqual(powers(),[0,0,0])
  near.root.visible=receiver.root.visible=true
  pack.update(field)
  assert.deepEqual(powers(),[1,1,.31])
  pack.update([player,receiver])
  assert.deepEqual(powers(),[.31,0,0])
  pack.update([player])
  assert.deepEqual(powers(),[0,0,0])
})
