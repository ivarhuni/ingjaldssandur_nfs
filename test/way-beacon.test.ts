import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { WayBeacon } from '../src/way-beacon'
import { WayEdge } from '../src/way-edge'
import { wayPaint } from '../src/way-ribbon'

const ground=(x:number,z:number)=>x*.07-z*.05,eye=new T.Vector3(),dt=1/60
type Part=T.Mesh<T.BufferGeometry,T.ShaderMaterial>
const part=(beacon:WayBeacon,name:string)=>beacon.root.children.find(o=>(o as Part).material.name===name) as Part
const on={on:true,there:false,far:90,ring:true,column:true}

test('the ring of a goal lies on the ground, goal after goal, in one and the same geometry',()=>{
  const beacon=new WayBeacon(ground,wayPaint()),ring=part(beacon,'Ring of the goal'),{geometry}=ring
  for(const [x,z,radius] of [[40,-30,5],[-210,95,2.4],[0,0,9]]) {
    beacon.show(x,z,radius)
    for(let i=0;i<90;i++)beacon.update(dt,on,eye.set(x+60,4,z))
    assert.ok(ring.visible&&ring.geometry===geometry)
    const position=geometry.getAttribute('position'),y0=ring.position.y
    for(let i=0;i<position.count;i+=2) {
      const px=(position.getX(i)+position.getX(i+1))/2,pz=(position.getZ(i)+position.getZ(i+1))/2
      assert.ok(Math.abs(Math.hypot(px,pz)-radius)<1e-3)
      for(const k of [0,1])assert.ok(Math.abs(y0+position.getY(i+k)-ground(x+position.getX(i+k),z+position.getZ(i+k))-.08)<.01)
    }
  }
  for(const o of beacon.root.children)assert.ok(o.renderOrder>9000&&o.renderOrder<10000,'after the valley floor, before the sky')
})

test('the light over a goal comes and goes slowly, stands still in between, and a new goal waits for the old one',()=>{
  const beacon=new WayBeacon(ground,wayPaint()),column=part(beacon,'Light over the goal'),light=()=>beacon.root.visible?column.material.uniforms.on.value as number:0
  let last=0,steady=0,at=0
  eye.set(200,4,0)
  beacon.show(0,0,5)
  for(let i=0;i<400;i++) {
    if(i===200)beacon.show(80,0,5)
    beacon.update(dt,on,eye)
    assert.ok(Math.abs(light()-last)<.06,'a step of '+(light()-last)+' at '+i)
    // It never moves while it is lit.
    if(column.position.x!==at)assert.ok(light()<.06,'it moved, lit, at '+i)
    if(i>60&&i<200) {assert.equal(light(),1);steady++}
    last=light();at=column.position.x
  }
  assert.ok(steady>100&&light()===1&&column.position.x===80)
  for(let i=0;i<60;i++)beacon.update(dt,{...on,on:false},eye)
  assert.ok(!beacon.root.visible)
  // A film begins with a cut: no trace of it is left in the first picture.
  for(let i=0;i<60;i++)beacon.update(dt,on,eye)
  assert.ok(beacon.root.visible)
  beacon.hide()
  beacon.update(dt,{...on,on:false},eye)
  assert.ok(!beacon.root.visible)
  beacon.dispose()
})

test('whoever has arrived sees neither light nor picture, and the ring only while there is work in it',()=>{
  const beacon=new WayBeacon(ground,wayPaint()),column=part(beacon,'Light over the goal'),ring=part(beacon,'Ring of the goal')
  eye.set(12,4,0)
  beacon.show(0,0,5)
  for(let i=0;i<60;i++)beacon.update(dt,{...on,far:8},eye)
  for(let i=0;i<60;i++)beacon.update(dt,{...on,far:2,there:true,filled:.4},eye)
  assert.ok(!column.visible&&ring.visible&&ring.material.uniforms.filled.value===.4)
  for(let i=0;i<60;i++)beacon.update(dt,{...on,far:2,there:true},eye)
  assert.ok(!beacon.root.visible)
})

test('one arrowhead shows the side to turn to, and never changes sides while it stands',()=>{
  const shown=new Set<string>(),node={className:'',innerHTML:'',dataset:{} as Record<string,string>,setAttribute() {},remove() {},toggleAttribute(name:string,set:boolean) {if(set)shown.add(name);else shown.delete(name)}}
  const had=(globalThis as {document?:unknown}).document
  ;(globalThis as {document?:unknown}).document={createElement:()=>node}
  try {
    const edge=new WayEdge({append() {}} as never)
    edge.update(true,1.9)
    assert.ok(shown.size===1&&node.dataset.side==='right')
    for(const bearing of [2.5,3.1,-3.1,-2.4]) {edge.update(true,bearing);assert.equal(node.dataset.side,'right')}
    edge.update(false)
    assert.equal(shown.size,0)
    // Right behind there is no side of its own: it keeps the last one.
    edge.update(true,-3.1);assert.equal(node.dataset.side,'right')
    edge.update(false);edge.update(true,-1.7);assert.equal(node.dataset.side,'left')
  } finally {(globalThis as {document?:unknown}).document=had}
})
