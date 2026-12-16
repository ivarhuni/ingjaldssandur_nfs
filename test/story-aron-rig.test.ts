import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { makeStoryActors } from '../src/story-actors'
import { Figure } from '../src/story-figure'
import { chestPatch, overallRings } from '../src/story-suits'
import { aronHead, headBand, tiers } from '../src/story-aron-head'

const smooth=T.MathUtils.smoothstep
// Visible within the actor. The director hides and shows the whole family.
const shown=(node:T.Object3D)=>{
  for(let n:T.Object3D|null=node;n&&n.name!=='Aron Máni';n=n.parent)if(!n.visible)return false
  return true
}
const named=(actor:T.Object3D,prefix:string)=>{
  const found:T.Object3D[]=[]
  actor.traverse(n=>{if(n.name.startsWith(prefix)&&!n.name.endsWith(' · surface'))found.push(n)})
  return found
}
// Every vertex of the visible head, in the parked family's own space.
function headPoints(root:T.Object3D,actor:T.Object3D,step=1) {
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert(), points:T.Vector3[]=[]
  actor.getObjectByName('Head')!.traverse(n=>{
    if(!(n instanceof T.Mesh)||!shown(n))return
    const m=new T.Matrix4().multiplyMatrices(inverse,n.matrixWorld), p=n.geometry.attributes.position
    for(let i=0;i<p.count;i+=step)points.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m))
  })
  return points
}

test('Aron shows one mouth at a time and grins with the bounce and the wave',()=>{
  const {aron,pose}=makeStoryActors()
  const mouths=named(aron,'Mouth · ')
  assert.deepEqual(mouths.map(m=>m.name).sort(),['Mouth · grin','Mouth · smile'])
  let grinned=false
  for(let i=0;i<=64;i++) {
    const t=i/10
    for(const outro of [false,true])for(const motion of [false,true]) {
      pose(t,outro,motion)
      const open=mouths.filter(shown)
      assert.equal(open.length,1,'mouths at '+t)
      if(open[0].name==='Mouth · grin')grinned=true
    }
  }
  assert.ok(grinned)
  pose(1.1,true,true)
  assert.ok(aron.getObjectByName('Mouth · smile')!.visible)
  pose(4.57,true,true)
  assert.ok(aron.getObjectByName('Mouth · grin')!.visible)
})

test('a blink swaps both open eyes for drawn lids only while the director plays',()=>{
  const {aron,pose}=makeStoryActors()
  const eyes=aron.getObjectsByProperty('name','Eye'), lids=aron.getObjectsByProperty('name','Eye closed')
  assert.equal(eyes.length,2)
  assert.equal(lids.length,2)
  for(let i=0;i<=58;i++) {
    const t=i/10
    for(const motion of [false,true]) {
      pose(t,true,motion)
      eyes.forEach((eye,k)=>assert.equal(lids[k].visible,!eye.visible,'eye and lid at '+t))
      if(!motion)assert.ok(eyes.every(e=>e.visible),'blink without motion at '+t)
    }
  }
  for(const t of [.86,4.26]) {
    pose(t,true,true)
    assert.ok(eyes.every(e=>!e.visible) && lids.every(l=>l.visible),'closed at '+t)
    pose(t,true,false)
    assert.ok(eyes.every(e=>e.visible) && lids.every(l=>!l.visible),'open without motion at '+t)
  }
})

test('seeking away and back restores the face, not only the joint matrices',()=>{
  const {root,aron,pose}=makeStoryActors()
  function face(t:number,motion=true) {
    pose(t,true,motion)
    root.updateMatrixWorld(true)
    const state:(number|boolean)[]=[]
    aron.traverse(n=>state.push(n.visible,...n.rotation.toArray().slice(0,3) as number[],...n.position.toArray(),...n.scale.toArray()))
    return state
  }
  for(const t of [.86,1.1,4.26,4.57,5]) {
    const first=face(t)
    face(0)
    face(5.8)
    assert.deepEqual(face(t),first,'face at '+t)
  }
  assert.deepEqual(face(.15,false),face(.91,false))
})

test('the default kit keeps within the shipped draw calls and triangles',()=>{
  const {aron,root,pose}=makeStoryActors()
  pose(0,false,true)
  root.updateMatrixWorld(true)
  let calls=0,triangles=0
  aron.traverse(n=>{
    if(!(n instanceof T.Mesh)||!shown(n))return
    calls++
    triangles+=(n.geometry.index?n.geometry.index.count:n.geometry.attributes.position.count)/3
  })
  assert.ok(calls>=20 && calls<=21,calls+' draws')
  assert.ok(triangles<=30113,triangles+' triangles')
})

test('the shared actor material wraps the Lambert light and adds a cool rim',()=>{
  const line='float dotNL = saturate( dot( geometryNormal, directLight.direction ) );'
  // A three upgrade that rewrites this line would silently drop the wrap.
  assert.ok(T.ShaderChunk.lights_lambert_pars_fragment.includes(line))
  const {aron,joi}=makeStoryActors()
  const material=(aron.getObjectByName('Head · surface') as T.Mesh).material as T.MeshLambertMaterial
  assert.equal((joi.getObjectByName('Head · surface') as T.Mesh).material,material)
  assert.ok(material instanceof T.MeshLambertMaterial && material.vertexColors && material.side===T.DoubleSide)
  const shader={fragmentShader:T.ShaderLib.lambert.fragmentShader,vertexShader:T.ShaderLib.lambert.vertexShader,uniforms:{}}
  material.onBeforeCompile(shader as unknown as T.WebGLProgramParametersWithUniforms,undefined as unknown as T.WebGLRenderer)
  assert.ok(!shader.fragmentShader.includes('#include <lights_lambert_pars_fragment>'))
  assert.ok(!shader.fragmentShader.includes(line))
  assert.ok(shader.fragmentShader.includes('saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 )'))
  assert.ok(/pow\( 1\.0 - facing, 3\.0 \)/.test(shader.fragmentShader))
})

test('the larger head stays clear of the planted flag staff in both flag chapters',()=>{
  const terrain=drivingSurface(road624)
  for(const {id,x,z,yaw,outro} of [{id:'snowmobile',x:60,z:706,yaw:-.16,outro:true},{id:'rally',x:108,z:251,yaw:.1,outro:false}] as const) {
    const {root,aron,pose}=makeStoryActors(undefined,id)
    const floor=(u:number,v:number)=>terrain(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw))-terrain(x,z)
    aron.position.y=floor(aron.position.x,0)+.005
    root.position.set(x,terrain(x,z),z)
    root.rotation.y=yaw
    const grip={x:.83,y:floor(.83,.12),z:.12,hold:0,lean:0}
    const foot=new T.Vector3(grip.x,grip.y,grip.z), axis=new T.Vector3(), v=new T.Vector3()
    let nearest=Infinity
    for(let i=0;i<385;i++) {
      const t=i/60
      grip.hold=outro?smooth(t,1.1,1.5):1-smooth(t,1.62,2.08)
      grip.lean=Math.PI/18*(outro?smooth(t,4.2,5.34):1-smooth(t,1.11,1.6))
      pose(t,outro,true,0,grip)
      root.updateMatrixWorld(true)
      axis.set(-Math.sin(grip.lean),Math.cos(grip.lean),0)
      const head=headPoints(root,aron,2)
      assert.ok(head.length>1000)
      for(const p of head)nearest=Math.min(nearest,v.copy(p).sub(foot).cross(axis).length()-.026)
    }
    assert.ok(nearest>=.03,id+' staff clearance '+nearest)
  }
})

test('both hands stay clear of the head through the wave',()=>{
  const {root,aron,pose}=makeStoryActors(undefined,'rake')
  let nearest=Infinity
  for(let t=4.1;t<=5.5;t+=1/30) {
    pose(t,true,true)
    root.updateMatrixWorld(true)
    const head=headPoints(root,aron,2), inverse=new T.Matrix4().copy(root.matrixWorld).invert()
    assert.ok(head.length>1000)
    for(const hand of aron.getObjectsByProperty('name','Hand')) {
      const points:T.Vector3[]=[]
      hand.traverse(n=>{
        if(!(n instanceof T.Mesh))return
        const m=new T.Matrix4().multiplyMatrices(inverse,n.matrixWorld), p=n.geometry.attributes.position
        for(let i=0;i<p.count;i++)points.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m))
      })
      const box=new T.Box3().setFromPoints(points).expandByScalar(.05)
      for(const q of head)if(box.containsPoint(q))for(const p of points)nearest=Math.min(nearest,p.distanceTo(q))
    }
  }
  assert.ok(nearest>=.025,'hand clearance '+nearest)
})

test('the chest patch is a rounded square seated proud of the overall, never a disc or a slab',()=>{
  const cloth=new Figure(new T.MeshBasicMaterial()).loft(0,overallRings)
  const mesh=new T.Mesh(cloth), triangle=new T.Triangle(), closest=new T.Vector3()
  const p=cloth.attributes.position, index=cloth.index!
  function gap(point:T.Vector3) {
    let best=Infinity
    for(let i=0;i<index.count;i+=3) {
      triangle.setFromAttributeAndIndices(p,index.getX(i),index.getX(i+1),index.getX(i+2))
      triangle.closestPointToPoint(point,closest)
      best=Math.min(best,closest.distanceTo(point))
    }
    return best
  }
  void mesh
  for(const id of ['rake','rally','sheep'] as const) {
    const {face,plate}=chestPatch(id)
    const v=new T.Vector3()
    for(const [shape,low,high] of [[face,.5,.6],[plate,.57,.67]] as const) {
      const q=shape.attributes.position
      for(let i=0;i<q.count;i++)assert.ok((g=>g>=low&&g<=high)(gap(v.fromBufferAttribute(q,i))),id+' '+gap(v))
    }
    // Squircle outline: as wide on the diagonal as a rounded square, wider than a disc.
    const box=new T.Box3().setFromBufferAttribute(face.attributes.position as T.BufferAttribute)
    // Lifting along the cloth normal widens the 14.4 cm outline a little.
    assert.ok(box.max.x-box.min.x>14.4 && box.max.x-box.min.x<15.2,'width '+(box.max.x-box.min.x))
    let corner=0
    for(let i=0;i<face.attributes.position.count;i++) {
      v.fromBufferAttribute(face.attributes.position,i)
      corner=Math.max(corner,Math.hypot(v.x,v.y-13.6))
    }
    assert.ok(corner>7.2*1.15,'corner '+corner)
  }
})

test('the pilot headset band arches clear of Aron’s hair and fringe',()=>{
  const holder=new T.Group()
  aronHead(new Figure(new T.MeshBasicMaterial()),holder,0,tiers.L2,['smile'])
  holder.updateMatrixWorld(true)
  const hair:T.Vector3[]=[]
  for(const mesh of holder.getObjectByName('Head')!.children)if(mesh instanceof T.Mesh) {
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)hair.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
  }
  for(const side of [-1,1]) {
    const band=new T.CatmullRomCurve3(headBand(side,3.3).map(p=>new T.Vector3(...p)))
    for(let i=0;i<=40;i++) {
      const c=band.getPointAt(i/40)
      // The band tube is .95 cm thick.
      for(const p of hair)assert.ok(c.distanceTo(p)-.95>.3,'band touches hair at '+c.toArray())
    }
  }
})
