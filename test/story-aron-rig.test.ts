import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { makeStoryActors } from '../src/story-actors'
import { Figure } from '../src/story-figure'
import { chestPatch, jacketRings, patchCentre } from '../src/story-suits'
import { aronHead, FEATURES, headBand, noseBridge, skinColour, tiers } from '../src/story-aron-head'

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

test('Aron rests with his mouth closed and shows one mouth at a time, a grin with the bounce',()=>{
  const {aron,pose}=makeStoryActors()
  const mouths=named(aron,'Mouth · ')
  assert.deepEqual(mouths.map(m=>m.name).sort(),['Mouth · closed','Mouth · grin','Mouth · oh','Mouth · set','Mouth · smile'])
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
  // Teeth are for laughing, never for standing still.
  for(const t of [0,1.1]) {
    pose(t,true,true)
    assert.ok(aron.getObjectByName('Mouth · closed')!.visible,'closed at '+t)
  }
  pose(4.57,true,true)
  assert.ok(aron.getObjectByName('Mouth · grin')!.visible)
  // A cutscene can hold any one of them, and lets go again.
  for(const mouth of ['closed','smile','grin','set','oh'] as const) {
    pose(1.1,true,true,0,undefined,{mouth})
    assert.deepEqual(mouths.filter(shown).map(m=>m.name),['Mouth · '+mouth])
  }
  pose(1.1,true,true)
  assert.ok(aron.getObjectByName('Mouth · closed')!.visible)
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
  // Each surface carries its number to the shader: skin 1, hair 2, eyes and rubber 3.
  assert.ok(shader.vertexShader.includes('attribute float surf') && shader.vertexShader.includes('vSurf = surf'))
  for(const term of ['onSkin * edgeGlow','onHair * pow','onWet * .35 * sunGlint'])assert.ok(shader.fragmentShader.includes(term),term)
  const seen=(actor:T.Object3D)=>{
    const numbers=new Set<number>()
    actor.traverse(n=>{
      if(!(n instanceof T.Mesh)||n.material!==material)return
      const surf=n.geometry.attributes.surf
      assert.equal(surf?.count,n.geometry.attributes.position.count,n.name+' has no surface')
      for(let i=0;i<surf.count;i++)numbers.add(surf.getX(i))
    })
    return [...numbers].sort()
  }
  assert.deepEqual(seen(aron),[0,1,2,3])
  assert.deepEqual(seen(joi),[0,1,2,3])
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

test('the patch on his left chest is a rounded square seated proud of the jacket, never a disc or a slab',()=>{
  const cloth=new Figure(new T.MeshBasicMaterial()).loft(0,jacketRings)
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
    // Lifting along the cloth normal widens the 8.4 cm outline a little.
    assert.ok(box.max.x-box.min.x>=8.3 && box.max.x-box.min.x<=9,'width '+(box.max.x-box.min.x))
    let corner=0
    for(let i=0;i<face.attributes.position.count;i++) {
      v.fromBufferAttribute(face.attributes.position,i)
      corner=Math.max(corner,Math.hypot(v.x-patchCentre[0],v.y-patchCentre[1]))
    }
    assert.ok(box.min.x>0,'the patch crosses the zip at '+box.min.x)
    assert.ok(corner>4.2*1.15,'corner '+corner)
  }
})

test('the pilot headset band arches clear of Aron’s hair and wave',()=>{
  const holder=new T.Group()
  aronHead(new Figure(new T.MeshBasicMaterial()),holder,0,tiers.L2,['smile'])
  holder.updateMatrixWorld(true)
  const hair:T.Vector3[]=[]
  for(const mesh of holder.getObjectByName('Head')!.children)if(mesh instanceof T.Mesh) {
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++)hair.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
  }
  for(const side of [-1,1]) {
    const band=new T.CatmullRomCurve3(headBand(side,4.2).map(p=>new T.Vector3(...p)))
    for(let i=0;i<=40;i++) {
      const c=band.getPointAt(i/40)
      // The band tube is .95 cm thick.
      for(const p of hair)assert.ok(c.distanceTo(p)-.95>.3,'band touches hair at '+c.toArray())
    }
  }
})

// Aron is a big four-year-old: 117 cm beside Jói's 175, with a head under a
// quarter of his height (Jói is five heads tall) and eyes clearly smaller
// than the 6.28 x 7.50 cm opening the first Sandur Aron had.
test('Aron reads as a big four beside Jói: height, head ratio and eye size',()=>{
  const {root,aron,joi,pose}=makeStoryActors()
  pose(1.67,true,true)
  root.updateMatrixWorld(true)
  const tall=(actor:T.Object3D)=>{const b=new T.Box3().setFromObject(actor,true);return b.max.y-b.min.y}
  const height=tall(aron)
  assert.ok(height>=1.165 && height<=1.175,'height '+height)
  assert.ok(Math.abs(tall(joi)-1.75)<.02)
  // Measure in each head's own frame, so the turn of the head does not count.
  function headBox(actor:T.Object3D,filter=(_:T.Mesh)=>true) {
    const head=actor.getObjectByName('Head')!, inverse=new T.Matrix4().copy(head.matrixWorld).invert(), box=new T.Box3()
    head.traverse(n=>{
      if(!(n instanceof T.Mesh)||!shown(n)||!filter(n))return
      const m=new T.Matrix4().multiplyMatrices(inverse,n.matrixWorld), p=n.geometry.attributes.position
      for(let i=0;i<p.count;i++)box.expandByPoint(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m))
    })
    return box.applyMatrix4(new T.Matrix4().makeScale(head.scale.x*.01,head.scale.y*.01,head.scale.z*.01))
  }
  const head=headBox(aron), size=head.getSize(new T.Vector3())
  const heads=height/size.y, joiHeads=tall(joi)/headBox(joi).getSize(new T.Vector3()).y
  assert.ok(heads>=4.1 && heads<=4.6,'heads tall '+heads)
  assert.ok(joiHeads>heads+.3,'Jói '+joiHeads+' heads, Aron '+heads)
  // Both eyeballs together, then one: was 7.3 x 8.3 cm each on the first Sandur Aron.
  const pair=headBox(aron,m=>m.name==='Eye white · surface').getSize(new T.Vector3())
  assert.ok(pair.x<.115,'eye span '+pair.x)
  const one=headBox(aron,m=>m.name==='Eye white · surface'&&m.parent!.parent!.parent!.position.x>0).getSize(new T.Vector3())
  assert.ok(one.x<=.042 && one.y<=.038,'eyeball '+one.x+' x '+one.y)
  assert.ok(one.y<one.x,'eyes wider than tall')
  assert.ok(one.x/size.x<=.16,'eye width share '+one.x/size.x)
})

test('the nose bridge starts below the lower lids, fades in from a point and is never lighter than his skin',()=>{
  const E=FEATURES.eye
  // The eye white is a squashed sphere sunk E.inset into the face, so the
  // opening ends this far below the eye line.
  const lowerLid=E.y-E.R*E.sy*Math.sqrt(1-(E.inset/(E.R*E.sz))**2)
  const luminance=(c:T.Color)=>.2126*c.r+.7152*c.g+.0722*c.b
  for(const tier of ['L0','L1','L2'] as const) {
    const g=noseBridge(new Figure(new T.MeshBasicMaterial()),tiers[tier])
    const p=g.attributes.position, colour=g.attributes.color, v=new T.Vector3(), c=new T.Color(), skin=new T.Color()
    const box=new T.Box3().setFromBufferAttribute(p as T.BufferAttribute)
    assert.ok(box.max.y<=lowerLid,tier+' bridge top '+box.max.y.toFixed(2)+' above the lower lid '+lowerLid.toFixed(2))
    // No blunt top end: the top fifth of the ridge is a fraction of its widest.
    let topWidth=0
    for(let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i)
      if(v.y>box.max.y-.2*(box.max.y-box.min.y))topWidth=Math.max(topWidth,Math.abs(v.x))
      c.fromBufferAttribute(colour as T.BufferAttribute,i)
      skinColour(v.x,v.y,v.z,skin)
      assert.ok(luminance(c)<=luminance(skin)+1e-6,tier+' bridge lighter than the skin at '+v.toArray().map(n=>n.toFixed(2)))
    }
    assert.ok(2*topWidth<=.35*(box.max.x-box.min.x),tier+' blunt top '+(2*topWidth).toFixed(2)+' of '+(box.max.x-box.min.x).toFixed(2))
  }
})

// Normal child teeth: one row of small upper teeth that touch, with no big
// front pair, hanging about half a centimetre from under the upper lip. The
// gap between the two in front is a hairline of well under a millimetre that
// only the close story face has. Seen straight on, on every tier.
test('Aron shows one neat row of small upper teeth with a gap you barely notice',()=>{
  for(const [id,L] of Object.entries(tiers)) {
    const holder=new T.Group()
    aronHead(new Figure(new T.MeshBasicMaterial()),holder,0,L,['smile','grin'])
    holder.updateMatrixWorld(true)
    for(const kind of ['smile','grin']) {
      const meshes:T.Mesh[]=[]
      holder.getObjectByName('Mouth · '+kind)!.traverse(n=>{if(n instanceof T.Mesh)meshes.push(n)})
      assert.ok(meshes.length)
      const white=(x:number,y:number)=>{
        const hit=new T.Raycaster(new T.Vector3(x,y,40),new T.Vector3(0,0,-1)).intersectObjects(meshes,false)[0]
        if(!hit?.face)return false
        const tint=(hit.object as T.Mesh).geometry.attributes.color, c=new T.Color(0,0,0)
        for(const i of [hit.face.a,hit.face.b,hit.face.c])c.add(new T.Color(tint.getX(i),tint.getY(i),tint.getZ(i)))
        c.multiplyScalar(1/3)
        // Linear colour: the shaded tooth under the lip is still far paler than skin.
        return c.r>.75 && c.g>.68 && c.b>.55
      }
      const y0=FEATURES.mouth.y, columns:number[]=[]
      let reach=0
      for(let x=0;x<=4&&x<=reach+.3;x+=.05) {
        let tall=0
        for(let y=y0+1.5;y>y0-1;y-=.02)if(white(x,y)&&white(-x,y))tall+=.02
        columns.push(tall)
        if(tall>0)reach=x
      }
      const where=id+' '+kind
      // The hairline at the centre of the story face, and nothing on the others.
      const tooth:number[]=[]
      for(let y=y0+1.5;y>y0-1;y-=.02)if(white(.3,y))tooth.push(y)
      const middle=tooth[Math.floor(tooth.length/2)]
      let gap=0
      for(let x=-.2;x<=.2;x+=.002)if(!white(x,middle))gap+=.002
      if(id==='L0')assert.ok(gap>=.05 && gap<=.09,where+' front gap '+gap.toFixed(3))
      else assert.ok(gap===0&&columns[0]>=.3,where+' centre tooth '+columns[0].toFixed(2)+', gap '+gap.toFixed(3))
      // No other column without white across the row. The ends of the row are rounded off, so look inside them.
      const row=columns.slice(1,Math.round(reach*.9/.05))
      assert.ok(row.every(t=>t>=.15),where+' a gap in the row: '+row.map(t=>t.toFixed(2)).join(' '))
      // A row across the smile, not two front teeth; each column about half a centimetre.
      assert.ok(reach>=2,where+' row reaches '+reach.toFixed(2))
      assert.ok(Math.max(...columns)<=.56,where+' teeth '+Math.max(...columns).toFixed(2)+' tall')
    }
  }
})
