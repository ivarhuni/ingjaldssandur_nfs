import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { makeStoryVehicle } from '../src/story-machinery'
import { noteColors } from '../src/story-song'

const car=cars.find(c=>c.id==='legacy03')!
const tune=makeTune(car)
const zigzag=[0,3,0,3,0,3,0,3]
const flat=[1,1,1,1,1,1,1,1]

function trailer() {
  const rig=makeStoryVehicle(car,tune,'wood')
  assert.ok(rig.song)
  const frame=rig.root.getObjectByName('Equipment frame')
  assert.ok(frame instanceof T.Mesh)
  const g=frame.geometry as T.BufferGeometry
  const pos=g.getAttribute('position') as T.BufferAttribute
  const tint=g.getAttribute('color') as T.BufferAttribute
  const glow=g.getAttribute('glow') as T.BufferAttribute
  const point=(j:number)=>new T.Vector3().fromBufferAttribute(pos,j)
  const centre=(i:number)=>pos.count-88+i*11
  return {rig,show:rig.song,g,pos,tint,glow,point,centre,frame}
}

test('the wood string shares the frame draw and only appears for an actual song',()=>{
  const {rig,show,g}=trailer()
  for(const tool of ['feed','haul','baler'] as const)
    assert.equal(makeStoryVehicle(car,tune,tool).song,undefined)
  const meshes=()=>rig.root.getObjectsByProperty('isMesh',true)
  const before=meshes()
  const hidden=g.drawRange.count
  assert.equal(g.index!.count-hidden,102*3)
  assert.ok(g.index!.count/3<=2628,'stay within the original wood frame triangle count')
  show(zigzag,-1)
  assert.equal(g.drawRange.count,g.index!.count)
  assert.deepEqual(meshes(),before)
  show(undefined,-1)
  assert.equal(g.drawRange.count,hidden)
})

test('each fret sits on the bowed string and only the sounding star grows',()=>{
  const {show,g,point,centre,tint,glow}=trailer()
  for(const keys of [flat,zigzag,[3,2,1,0,1,2,3,0]])for(let beat=-1;beat<=8;beat++) {
    show(keys,beat)
    for(const [i,k] of keys.entries()) {
      const j=centre(i),origin=point(j),u=(i-3.5)/3.5
      const expected=new T.Vector3(.35*(i-3.5),.605+.30*k+.04*u*u,3.475+.09*(1-u*u)+.145*(3-k))
      assert.ok(origin.distanceTo(expected)<1e-6)
      const colour=new T.Color(noteColors[k])
      const hue=new T.Vector3(colour.r,colour.g,colour.b).normalize()
      for(let v=j;v<j+11;v++) {
        const rgb=new T.Vector3().fromBufferAttribute(tint,v)
        assert.ok(Math.max(rgb.x,rgb.y,rgb.z)<=1)
        assert.ok(rgb.normalize().distanceTo(hue)<1e-6)
        assert.ok(Math.abs(glow.getX(v)-(i===beat?1:i<beat?.65:.2))<1/255)
      }
      for(let tip=0;tip<5;tip++) {
        const v=point(j+1+tip*2)
        const radius=beat===i?.2:.071
        const a=tip*2*Math.PI/5
        assert.ok(g.boundingSphere!.containsPoint(v) && g.boundingBox!.containsPoint(v))
        assert.ok(v.sub(origin).distanceTo(new T.Vector3(Math.sin(a),.811*Math.cos(a),-.585*Math.cos(a)).multiplyScalar(radius))<1e-6)
      }
    }
  }
})

test('the string and stars face the chase camera, even on adjacent fret changes',()=>{
  const {show,g,point}=trailer()
  const index=g.index!
  const facing=new T.Vector3(0,.585,.811)
  for(const keys of [flat,zigzag,[2,3,2,1,0,1,0,2]]) {
    show(keys,2)
    for(let i=index.count-306;i<index.count;i+=3) {
      const a=point(index.getX(i)),b=point(index.getX(i+1)),c=point(index.getX(i+2))
      assert.ok(b.sub(a).cross(c.sub(a)).dot(facing)>0)
    }
  }
})

test('the stars emit their fret colour in shadow and leave frame and cord unlit',()=>{
  const {show,frame,glow,centre}=trailer()
  show(zigzag,2)
  assert.ok(glow.array instanceof Uint8Array && glow.normalized)
  assert.ok(glow.array.subarray(0,centre(0)).every(v=>v===0))
  assert.ok(frame.material instanceof T.MeshStandardMaterial && frame.material.vertexColors)
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms
  frame.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  assert.match(shader.vertexShader,/vSongGlow=glow;/)
  assert.match(shader.fragmentShader,/totalEmissiveRadiance\+=vColor.rgb\*vSongGlow;/)
})

test('a beat only updates two stars and a repeated pose sends no geometry',()=>{
  const {show,pos,tint,glow,centre}=trailer()
  show(zigzag,0)
  pos.clearUpdateRanges()
  tint.clearUpdateRanges()
  glow.clearUpdateRanges()
  show(zigzag,1)
  assert.deepEqual(pos.updateRanges,[{start:3*centre(0),count:2*11*3}])
  assert.deepEqual(glow.updateRanges,[{start:centre(0),count:2*11}])
  assert.deepEqual(tint.updateRanges,[])
  const v=pos.version
  show(zigzag,1)
  assert.equal(pos.version,v)
  show(zigzag,8)
  assert.equal(pos.version,v+1)
})
