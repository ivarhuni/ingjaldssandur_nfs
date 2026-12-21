import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeStoryActors } from '../src/story-actors'
import { aronHead, earAt, FEATURES, HEAD, headAt, palette, storyScale, tiers } from '../src/story-aron-head'
import { Figure } from '../src/story-figure'

// What makes Aron Máni a big, capable four-year-old instead of a round baby,
// measured on the shapes that are drawn. Head units times storyScale are cm.
const holder=new T.Group()
aronHead(new Figure(new T.MeshBasicMaterial()),holder,0,tiers.L0,['closed'])
holder.updateMatrixWorld(true)
const head=holder.getObjectByName('Head')!
const skull=head.children.find(n=>n instanceof T.Mesh) as T.Mesh
const points=skull.geometry.attributes.position, tints=skull.geometry.attributes.color

// The colour seen straight on at a point of the bare face and the hair.
function seen(x:number,y:number) {
  const hit=new T.Raycaster(new T.Vector3(x,y,60),new T.Vector3(0,0,-1)).intersectObject(skull,false)[0]
  if(!hit?.face)return null
  const c=new T.Color(0,0,0)
  for(const i of [hit.face.a,hit.face.b,hit.face.c])c.add(new T.Color(tints.getX(i),tints.getY(i),tints.getZ(i)))
  return c.multiplyScalar(1/3)
}
// Blond is yellower than any of his skin tones.
const blond=(c:T.Color)=>c.g/c.r>.64||c.b/c.r<.24
const luminance=(c:T.Color)=>.2126*c.r+.7152*c.g+.0722*c.b

test('his jaw has a chin and a corner: the face is a soft shield, not a ball',()=>{
  const profile=Array.from({length:400},(_,i)=>headAt(0,Math.PI*(i+1)/401).clone())
  const front=(low:number,high:number)=>Math.max(...profile.filter(p=>p.y>=low&&p.y<=high).map(p=>p.z))
  const behind=front(14,17)-front(-1.5,2.5)
  assert.ok(behind<=1.2,'chin '+behind.toFixed(2)+' behind the brow')
  const half=(y:number)=>{
    let wide=0
    for(let i=30;i<=90;i+=2)for(let j=1;j<200;j++) {
      const p=headAt(Math.PI*i/90,Math.PI*j/200)
      if(Math.abs(p.y-y)<.2)wide=Math.max(wide,p.x)
    }
    return wide
  }
  // How far the outline from the chin to the temples strays from its best-fit
  // circle. His first head, an ellipse, strayed 5.5%.
  const outline:[number,number][]=[]
  for(let i=0;i<=200;i++) {
    const {x,y}=headAt(Math.PI/2,Math.acos((19-HEAD.cy)/HEAD.ry)+(Math.PI-Math.acos((19-HEAD.cy)/HEAD.ry))*i/200)
    outline.push([x,y])
  }
  let best=Infinity, round=0
  for(let cy=4;cy<18;cy+=.1) {
    const reach=outline.map(([x,y])=>Math.hypot(x,y-cy)), mean=reach.reduce((sum,r)=>sum+r,0)/reach.length
    const error=reach.reduce((sum,r)=>sum+(r-mean)**2,0)/mean**2
    if(error<best){best=error;round=Math.max(...reach.map(r=>Math.abs(r-mean)))/mean}
  }
  assert.ok(round>=.085,'the face strays '+(100*round).toFixed(1)+'% from a circle')
  const jaw=half(FEATURES.mouth.y-1)/half(FEATURES.eye.y)
  assert.ok(jaw>=.78&&jaw<=.84,'jaw '+jaw.toFixed(3)+' of the width at the eyes')
})

test('the wave is high on his left over an open forehead, and reads as blond against his skin',()=>{
  const top=(x:number)=>{
    let y=0
    for(let i=0;i<points.count;i++)if(Math.abs(points.getX(i)-x)<.6)y=Math.max(y,points.getY(i))
    return y
  }
  const crest=storyScale*(Math.max(...Array.from({length:points.count},(_,i)=>points.getY(i)))-Math.max(...Array.from({length:60},(_,i)=>headAt(0,.01+i*.01).y)))
  assert.ok(crest>=1.5&&crest<=2.1,'the crest stands '+crest.toFixed(2)+' cm over the crown')
  const lift=top(7)-top(-7)
  assert.ok(lift>=2,'the sides differ by '+lift.toFixed(2))
  const brows=new T.Box3()
  for(const brow of holder.getObjectsByProperty('name','Brow'))brows.expandByObject(brow,true)
  let hairline=30
  for(;hairline>14;hairline-=.05) {
    const c=seen(0,hairline)
    if(c&&!blond(c))break
  }
  assert.ok(hairline-brows.max.y>=5,'forehead '+(hairline-brows.max.y).toFixed(2))
  // The cheeky lock is the only hair over the forehead, and it stops well above the brows.
  const c=new T.Color()
  for(let i=0;i<points.count;i++) {
    const y=points.getY(i)
    if(y<FEATURES.brow.y||y>=18||Math.abs(Math.atan2(points.getX(i),points.getZ(i)))>=.6)continue
    assert.ok(!blond(c.fromBufferAttribute(tints as T.BufferAttribute,i)),'hair on the forehead at '+y.toFixed(2))
  }
  const ratio=(luminance(new T.Color(palette.skin))+.05)/(luminance(new T.Color(palette.hair))+.05)
  assert.ok(ratio>=1.2,'hair against skin '+ratio.toFixed(2))
})

test('his brows are straight, close over the eyes and never angry',()=>{
  const at:T.Vector3[]=[]
  for(const brow of holder.getObjectsByProperty('name','Brow'))brow.traverse(n=>{
    if(!(n instanceof T.Mesh))return
    const p=n.geometry.attributes.position
    for(let i=0;i<p.count;i++)at.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(n.matrixWorld))
  })
  const span=(x:number)=>{
    const ys=at.filter(p=>Math.abs(p.x-x)<.35).map(p=>p.y)
    return {low:Math.min(...ys),mid:(Math.min(...ys)+Math.max(...ys))/2}
  }
  const {x,y}=FEATURES.eye, inner=x-FEATURES.brow.half+.3, peak=x+.2*FEATURES.brow.half
  const gap=storyScale*(span(x).low-y-FEATURES.lids.top)
  assert.ok(gap>=.7&&gap<=1.1,'brow to lid '+gap.toFixed(2)+' cm')
  const rise=Math.atan2(span(peak).mid-span(inner).mid,peak-inner)*180/Math.PI
  assert.ok(rise>=5&&rise<=10,'the brow rises '+rise.toFixed(1)+' degrees')
})

test('his eyes are almonds and his ears sit behind the middle of the head',()=>{
  const {top,bottom,half}=FEATURES.lids
  assert.ok((top-bottom)/(2*half)<=.7,'opening '+((top-bottom)/(2*half)).toFixed(2))
  // The upper lid covers the top of the iris, so he never stares.
  assert.ok(top<FEATURES.eye.iris)
  for(const side of [-1,1])assert.ok(earAt(side).z<0)
  let wide=0
  for(let i=0;i<points.count;i++)if(Math.abs(points.getY(i)-FEATURES.ear.y)<FEATURES.ear.halfHeight)wide=Math.max(wide,points.getX(i))
  const proud=storyScale*(wide-earAt(1).x)
  assert.ok(proud>.3&&proud<=.9,'ears '+proud.toFixed(2)+' cm proud')
})

test('he stands with his shoulders wider than his head and his arms by his sides',()=>{
  const {root,aron,pose}=makeStoryActors(undefined,'rake')
  pose(0,false,false)
  root.updateMatrixWorld(true)
  const inverse=new T.Matrix4().copy(aron.matrixWorld).invert(), v=new T.Vector3()
  const span=(names:string[],from=-Infinity)=>{
    const box=new T.Box3()
    for(const name of names)for(const node of aron.getObjectsByProperty('name',name)) {
      const {geometry,matrixWorld}=node as T.Mesh, m=new T.Matrix4().multiplyMatrices(inverse,matrixWorld), p=geometry.attributes.position
      for(let i=0;i<p.count;i++)if(v.fromBufferAttribute(p,i).y>=from)box.expandByPoint(v.applyMatrix4(m))
    }
    return box.max.x-box.min.x
  }
  // The head in its own frame, so the way he looks does not count, against the
  // caps of the shoulders that carry the yoke.
  let half=0
  for(let i=0;i<points.count;i++)half=Math.max(half,Math.abs(points.getX(i)))
  const ratio=2*half*storyScale*.01/span(['Shoulder · surface'],-4)
  assert.ok(ratio>=.57&&ratio<=.61,'head '+ratio.toFixed(3)+' of the shoulders')
  for(const shoulder of aron.getObjectsByProperty('name','Shoulder'))
    assert.ok(Math.abs(shoulder.rotation.z)<=T.MathUtils.degToRad(8),'arm '+T.MathUtils.radToDeg(shoulder.rotation.z).toFixed(1))
  // At rest the index folds beside the other fingertips. Compare their ends
  // in the hand's frame so a turn of the wrist cannot hide an extended finger.
  for(const hand of aron.getObjectsByProperty('name','Hand')) {
    const tip=(joint:string,length:number)=>hand.worldToLocal(hand.getObjectByName(joint)!.localToWorld(new T.Vector3(0,-length,0)))
    const index=tip('Index',8), middle=tip('Fingers',7.8)
    assert.ok(Math.abs(index.y-middle.y)<.75 && index.y>-6,'loose fist at rest')
  }
})

test('the hero stance puts both fists on his hips and lets go again',()=>{
  const {root,aron,pose}=makeStoryActors(undefined,'rake')
  const state=()=>{
    root.updateMatrixWorld(true)
    const all:number[]=[]
    aron.traverse(n=>all.push(...n.matrixWorld.elements))
    return all
  }
  pose(2,false,true)
  const before=state()
  pose(2,false,true,0,undefined,{hero:1})
  root.updateMatrixWorld(true)
  const inverse=new T.Matrix4().copy(aron.matrixWorld).invert()
  const unit=aron.getWorldScale(new T.Vector3()).x
  for(const hand of aron.getObjectsByProperty('name','Hand')) {
    const p=new T.Vector3().setFromMatrixPosition(hand.matrixWorld).applyMatrix4(inverse).multiplyScalar(unit)
    const metres=Math.abs(p.x)>2?.01:1
    assert.ok(Math.abs(p.x)*metres>.1&&Math.abs(p.x)*metres<.24,'hand at '+p.x*metres)
    assert.ok(p.y*metres>.46&&p.y*metres<.66,'hand height '+p.y*metres)
  }
  pose(2,false,true)
  assert.deepEqual(state(),before)
})
