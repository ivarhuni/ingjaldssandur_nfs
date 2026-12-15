import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { arenaFloor, arenaSkids } from '../src/arena-floor'
import { arenaRadius, ArenaRound } from '../src/arena-sim'
import { airstripFrame } from '../src/airstrip'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { tracks } from '../src/tracks'

test('Karmageddon fits the airfield slope, clears all starting cars and marks the real rim',t=>{
  // The browser scene exercises actual 2D paint and WebGL shaders.
  const context=new Proxy({},{get:()=>()=>{}})
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context})}})
  t.after(()=>{ Reflect.deleteProperty(globalThis,'document') })
  const track=tracks.find(t=>t.id==='airport')!
  const ground=drivingSurface(track)
  const game=new ArenaRound(Array(8).fill('massey-max'))
  const deck=arenaFloor({root:new T.Group(),track,ground,winter:false,light:'day'} as FieldContext,game.field.length)
  const {x,y,z}=deck.position
  const center=airstripFrame(track).at(274)
  assert.equal(x,center.x)
  assert.equal(z,center.z)
  const pad=deck.getObjectByName('Arena floor')
  assert.ok(pad instanceof T.Mesh && pad.geometry instanceof T.CircleGeometry)
  const skirt=deck.children.find(c=>c instanceof T.Mesh && c.geometry instanceof T.CylinderGeometry)
  assert.ok(skirt instanceof T.Mesh && skirt.geometry instanceof T.CylinderGeometry)
  assert.ok(arenaRadius>=70 && pad.geometry.parameters.radius>arenaRadius)
  for(const d of game.field) assert.ok(d.radial+3<arenaRadius)
  for(let i=0;i<180;i++) {
    const a=i*Math.PI/90
    const height=(r:number)=>ground(x+r*Math.sin(a),z+r*Math.cos(a))
    const radius=pad.geometry.parameters.radius
    assert.ok(y-skirt.geometry.parameters.height<height(radius),'the skirt must reach the lower field')
    for(let r=0;r<radius;r+=3) assert.ok(y>height(r)+1.35,'clear the race beacons and fences')
  }
  const pose=new T.Matrix4(),p=new T.Vector3(),scale=new T.Vector3()
  let rim=0,towers=0
  for(const mesh of deck.children) {
    if(!(mesh instanceof T.InstancedMesh)) continue
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose)
      p.setFromMatrixPosition(pose)
      scale.setFromMatrixScale(pose)
      const r=Math.hypot(p.x,p.z)
      if(p.y<.1 && scale.y<.1) {
        assert.ok(r>arenaRadius && r+scale.z/2<pad.geometry.parameters.radius)
        rim++
      } else {
        assert.ok(r>arenaRadius+12,'keep towers behind the chase camera')
        if(scale.y>4) {
          const base=y+p.y-scale.y/2
          assert.ok(base<ground(x+p.x,z+p.z))
          towers++
        }
      }
    }
  }
  assert.ok(rim>=80 && towers>=16)
})

test('all eight tyre trails share a bounded upload and break cleanly at a ring-out',()=>{
  const root=new T.Group()
  const trace=arenaSkids(root)
  const marks=root.getObjectByName('Arena tyre marks')
  assert.ok(marks instanceof T.Mesh && marks.geometry instanceof T.InstancedBufferGeometry)
  const geometry=marks.geometry
  const path=geometry.getAttribute('path')
  assert.ok(path instanceof T.InterleavedBufferAttribute)
  const budget=path.count
  for(let slot=0;slot<8;slot++) {
    trace(0,slot,slot*5,20,0,1,true,.5)
    trace(.02,slot,slot*5,19.4,0,1,true,.5)
    trace(.04,slot,slot*5,19,0,1,true,0)
    trace(.06,slot,slot*5,18,0,1,true,.5)
  }
  assert.equal(geometry.instanceCount,16)
  assert.deepEqual(path.data.updateRanges,[{start:0,count:16*8}])
  path.data.clearUpdateRanges()
  for(let i=1;i<=budget;i++) trace(.06+.02*i,0,0,18-Math.abs(i%60-30),0,1,true,.5)
  assert.equal(geometry.instanceCount,budget)
  assert.ok(path.data.updateRanges.length<=2)
  assert.ok(path.data.array.every(Number.isFinite))
})
