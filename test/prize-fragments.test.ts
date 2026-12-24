import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ItemBlasts } from '../src/item-blasts'
import { blastBudgets } from '../src/particle-detail'
import { prizeFragments } from '../src/prize-fragments'
import { prizeFinish, prizeThrow } from '../src/prize-models'

test('each enamel tooth is a closed outward-facing solid, with both bevels lit',()=>{
  const kit = prizeFragments(144)
  const { position,normal } = kit.geometry.attributes
  const edges = new Map<string,number>()
  const point = (i:number)=>new T.Vector3().fromBufferAttribute(position,i)
  for(let i=0;i<position.count;i+=3) {
    const n = new T.Vector3().fromBufferAttribute(normal,i)
    assert.ok(point(i).dot(n)>0)
    for(let j=0;j<3;j++) {
      const a=point(i+j).toArray().join(','), b=point(i+(j+1)%3).toArray().join(',')
      const pair = [a,b].sort().join('|')
      edges.set(pair,(edges.get(pair)??0)+1)
    }
  }
  assert.ok(edges.size>12)
  for(const count of edges.values()) assert.equal(count,2)
  assert.equal(kit.count,144)
})

test('a pickup breaks at its own height, tumbles and comes to rest on either bank',()=>{
  const b = new ItemBlasts(blastBudgets.high)
  const matrix=new T.Matrix4(), p=new T.Vector3(), q=new T.Quaternion(), s=new T.Vector3()
  const surface = new T.Vector3(5,365,-14)
  for(const side of [-1,1]){
    b.reset()
    const n = new T.Vector3(.32*side,1,.12).normalize()
    const centre=surface.clone().addScaledVector(n,1.3)
    b.smash(321,centre.x,centre.y,centre.z,0x15c2ef,0,n)
    b.update(10,undefined,true)
    assert.equal(b.debris.count,42)
    for(let i=0;i<b.debris.count;i++) {
      b.debris.getMatrixAt(i,matrix)
      assert.ok(p.setFromMatrixPosition(matrix).distanceTo(centre)<.00005)
    }
    const depths=new Set<number>()
    for(const seconds of [.17,.45,.72,1.05,1.6]){
      b.update(10+seconds,undefined,true)
      for(let i=0;i<b.debris.count;i++){
        b.debris.getMatrixAt(i,matrix)
        matrix.decompose(p,q,s)
        const h=p.sub(surface).dot(n)
        assert.ok(h>=0 && h<3)
        if(seconds===.17) assert.ok(h>1.3)
        if(seconds===1.6) {
          assert.ok(Math.abs(h-.42*s.y-.006)<.00004)
          assert.ok(new T.Vector3(0,1,0).applyQuaternion(q).dot(n)>.9999)
          depths.add(Math.round(100*s.y/s.x))
        }
      }
    }
    assert.equal(depths.size,2)
    b.update(12.01,undefined,true)
    assert.equal(b.debris.count,0)
  }
})

test('passing through a pickup eases out fragments for just that seat',()=>{
  const b=new ItemBlasts(blastBudgets.low)
  b.smash(81,0,1.3,0,0xfdb20c,0)
  const camera=new T.PerspectiveCamera(), m=new T.Matrix4()
  const sample=(z:number,seat:number)=>{
    camera.position.set(0,1.3,z)
    camera.updateMatrixWorld()
    b.update(5,camera,true,seat)
    if (!b.debris.count) return 0
    b.debris.getMatrixAt(0,m)
    return m.getMaxScaleOnAxis()
  }
  const full=sample(8,0), half=sample(4.35,1)
  assert.ok(full>0 && Math.abs(half/full-.5)<.0001)
  assert.equal(sample(2.5,1),0)
  assert.equal(sample(8,0),full)
})

test('no part of a broken prize comes back over the bonnet of the car that took it, or into its lens',()=>{
  const {side,ahead,far}=prizeThrow
  // At the slowest and the fastest a prize is taken, until the part lands.
  for(const speed of [12,40,75]) for(const q of [0,.5,1]) for(let t=.05;t<=.85;t+=.05){
    const lead=speed*(ahead+far*q)*t-speed*t
    assert(lead>=0 || side*t>1.1,`${lead.toFixed(1)} m behind the bumper at ${t.toFixed(2)} s`)
  }
  const shader={uniforms:{},defines:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>',fragmentShader:''}
  const finish=prizeFinish('sunset',true)
  finish.onBeforeCompile(shader as never,undefined as never)
  assert.match(shader.vertexShader,/distance\(there,cameraPosition\)/)
  assert.doesNotMatch(shader.vertexShader,/undefined|NaN/)
})
