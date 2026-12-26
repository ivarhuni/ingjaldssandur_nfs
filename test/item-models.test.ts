import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { deltaE, tapeYellow, tapeZone } from '../src/arena-signal'
import { build, createItemBatch, fit, modelKinds, MountBatch, mountKinds, panniers, type ItemModel, type Part } from '../src/item-models'
import { drawOnly } from '../src/frame-list'
import { activateGraphics } from '../src/graphics'
import { facets, triangleCount } from './facets'

const triangles=(part:Part)=>triangleCount(part.geometry)

function visible(model:ItemModel) {
  const parts:Part[]=[]
  model.root.updateMatrixWorld()
  model.root.traverseVisible(node=>{ if (node instanceof T.Mesh) parts.push(node) })
  return parts
}

test('the paint of a car mirrors its rack in the light copies, and the picture itself shows every rivet',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const model=build(mountKinds[0]), scene=new T.Scene().add(model.root), racks=new MountBatch([model]), lens=new T.PerspectiveCamera()
  t.after(()=>{ racks.leave(); model.dispose() })
  scene.updateMatrixWorld(true)
  lens.position.set(0,.5,3)
  lens.updateMatrixWorld()
  const draw=(width?:number)=>{
    const renderer={getRenderTarget:()=>width ? {width} : null} as unknown as T.WebGLRenderer
    racks.onBeforeRender(renderer,scene,lens,racks.geometry,racks.material as T.Material,undefined!)
    let sum=0
    for(let i=0;i<racks.instanceCount;i++)if(racks.getVisibleAt(i))sum+=racks.getGeometryRangeAt(racks.getGeometryIdAt(i))!.count/3
    return sum
  }
  const full=draw(), light=draw(256)
  assert.ok(light>0 && light<full*.7,light+' of '+full)
  assert.equal(draw(3024),full)
  assert.equal(draw(),full)
})

test('the paint shows a rack where its car is now, though nobody has walked the scene since it drove on',t=>{
  const model=build(mountKinds[0]), holder=new T.Group().add(model.root), scene=new T.Scene().add(holder), racks=new MountBatch([model]), lens=new T.PerspectiveCamera()
  t.after(()=>{ racks.leave(); model.dispose() })
  scene.add(racks)
  const renderer={getRenderTarget:()=>({width:256})} as unknown as T.WebGLRenderer
  const draw=()=>racks.onBeforeRender(renderer,scene,lens,racks.geometry,racks.material as T.Material,undefined!)
  const places=()=>{
    const at=new T.Matrix4(), spot=new T.Vector3(), all:number[]=[]
    for(let i=0;i<racks.instanceCount;i++)if(racks.getVisibleAt(i)){racks.getMatrixAt(i,at);all.push(spot.setFromMatrixPosition(at).z)}
    return all
  }
  scene.updateMatrixWorld(true)
  draw()
  const before=places()
  assert.ok(before.length>0)
  // Two metres in one picture, at 430 km/h.
  holder.position.z-=2
  drawOnly(scene,[racks],draw)
  places().forEach((z,i)=>assert.ok(Math.abs(z-before[i]+2)<1e-4,'it hangs '+(z-before[i]+2)+' m behind'))
})

test('every facet is finite and non-degenerate, and all arena tints leave the tape colour free',t=>{
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), tint=new T.Color()
  for (const kind of modelKinds) {
    const model=build(kind,'arena')
    t.after(model.dispose)
    for (const mesh of model.parts) {
      assert.equal(mesh.material.transparent,mesh===model.anchors.bubble)
      const {position,color}=mesh.geometry.attributes
      assert(position.array.every(Number.isFinite),kind)
      if (mesh===model.anchors.bubble) continue
      assert(position.count===color.count && position.count>0)
      facets(mesh.geometry,(i,j,k,face)=>{
        a.fromBufferAttribute(position,i)
        b.fromBufferAttribute(position,j).sub(a)
        c.fromBufferAttribute(position,k).sub(a)
        assert(b.cross(c).lengthSq()>1e-16,mesh.name+' triangle '+face)
      })
      for (let i=0;i<color.count;i++) {
        const hex=tint.fromBufferAttribute(color,i).getHex()
        assert(deltaE(hex,tapeYellow)>=tapeZone,kind+' '+mesh.name+' #'+hex.toString(16))
      }
    }
  }
})

// Low, split halves and everything more than 13 m from a lens draw these. A
// machine is a real machine now (22 times twelve hundred was the old limit).
test('all live pools of the light copies fit 80k including moving parts, dome shells and the five effects pools',t=>{
  const models=modelKinds.map(k=>build(k))
  t.after(()=>models.forEach(m=>m.dispose()))
  let mount=0, rocket=0, mine=0, ball=0, shell=0
  for (const m of models) {
    const kind=m.root.name
    if (mountKinds.some(k=>kind===k)) {
      fit(m,panniers)
      for (const fire of [0,1]) {
        m.animate(.173,fire)
        const tris=visible(m).reduce((n,p)=>n+(p===m.anchors.bubble?0:triangles(p)),0)
        assert(tris>0 && tris<=(kind==='mine'?1400:2700),kind+' '+tris)
        mount=Math.max(mount,tris)
      }
      if (m.anchors.bubble) shell=triangles(m.anchors.bubble)
    } else {
      const tris=m.parts.reduce((n,p)=>n+triangles(p),0)
      if (kind==='mineDrop') mine=tris
      else if (kind.endsWith('ball')) {
        assert(tris<=80,kind+' '+tris)
        ball=Math.max(ball,tris)
      } else rocket=Math.max(rocket,tris)
    }
  }
  const meshes=12*mount+24*rocket+16*mine+96*ball+8*shell
  const effects=(480+320+72+6+8+16+2)*2+144*12
  assert(meshes+effects<=80000,'meshes '+meshes+' plus effects '+effects)
  // scripts/item-models-stills.mjs asserts WebGLRenderer.info.render for
  // empty, mixed, active and full pools under the shared GPU lock.
})

test('rail geometry leaves the centre open and the 20 m rival clear at speed',t=>{
  const notch=new T.Box3(new T.Vector3(-.299,.151,-3),new T.Vector3(.299,1,3))
  const tri=new T.Triangle()
  const eye=new T.Vector3(0,2.09,5.78), ray=new T.Raycaster()
  for (const kind of mountKinds) {
    const m=build(kind)
    t.after(m.dispose)
    for (const seconds of [0,.19,.51]) {
      m.animate(seconds)
      const parts=visible(m)
      if (kind!=='mine' && kind!=='shockwave') {
        for (const p of parts) {
          const a=p.geometry.attributes.position
          facets(p.geometry,(i,j,k)=>{
            tri.setFromAttributeAndIndices(a,i,j,k)
            tri.a.applyMatrix4(p.matrixWorld)
            tri.b.applyMatrix4(p.matrixWorld)
            tri.c.applyMatrix4(p.matrixWorld)
            assert(!notch.intersectsTriangle(tri),kind+' '+p.name)
          })
        }
      }
    }
    fit(m,{height:1.467,z:.533,halfSpan:.64,tail:[0,.39,2.57]})
    m.animate(.146)
    const parts=visible(m)
    for (let x=-.96;x<=.96;x+=.08) for (let y=.115;y<1.51;y+=.075) {
      ray.set(eye,new T.Vector3(x,y,-17.8).sub(eye).normalize())
      assert.equal(ray.intersectObjects(parts,false).length,0,kind+' at '+x+', '+y)
    }
  }
})

test('raked rail units have level sockets, forward and clear of the Surtur rider',t=>{
  for (const kind of ['bazooka','homing','gatling'] as const) {
    const m=build(kind)
    t.after(m.dispose)
    const {left,right,muzzle}=m.anchors
    assert(left && right && muzzle)
    assert.equal(left.position.x,-.64)
    assert.equal(right.position.x,.64)
    for (const rail of [left,right]) {
      const box=new T.Box3()
      rail.traverseVisible(o=>{ if (o instanceof T.Mesh) box.expandByObject(o,true) })
      assert(box.max.x-box.min.x<=.681,kind)
    }
    fit(m,panniers)
    m.animate(.23)
    const at=muzzle.getWorldPosition(new T.Vector3())
    // On the real bike it is ahead of the rider's helmet (test/item-mounts.test.ts).
    assert(at.z<-.24 && Math.abs(at.x)>.41+.35,kind+' muzzle at '+at.z)
    assert(muzzle.getWorldDirection(new T.Vector3()).distanceTo(new T.Vector3(0,0,-1))<1e-6)
    for (const p of visible(m)) {
      const box=new T.Box3().expandByObject(p,true)
      if (box.max.y>.55 && box.min.z<.55) assert(box.max.x<-.41 || box.min.x>.41,p.name)
    }
  }
})

test('loaded rounds and road drops reuse their flight shapes and disappear in order',t=>{
  const launcher=build('bazooka'), homing=build('homing'), mine=build('mine')
  const rocket=build('rocket'), seeker=build('seeker'), drop=build('mineDrop')
  for (const m of [launcher,homing,mine,rocket,seeker,drop]) t.after(m.dispose)
  const rounds=launcher.anchors.charges!
  assert.equal(rounds.length,3)
  assert(rounds.every(r=>r.geometry===rocket.parts[0].geometry))
  assert(rounds[0].position.x<rounds[1].position.x && rounds[1].position.x<rounds[2].position.x)
  for (let count=3;count>=0;count--) {
    launcher.animate(.12,1,count)
    assert.deepEqual(rounds.map(r=>r.visible),rounds.map((_,i)=>i<count))
  }
  const charge=homing.anchors.charges![0]
  assert.equal(charge.geometry,seeker.parts[0].geometry)
  homing.animate(.33,1,0,-.73)
  assert(!charge.visible)
  assert.equal(homing.anchors.dish!.rotation.y,-.73)
  assert(drop.parts.every(p=>mine.parts.some(q=>p.geometry===q.geometry)))
  // The mine sits in its spoon on the roof: nothing hangs over plate or lamps.
  assert(mine.anchors.left && !mine.anchors.tail)
  assert.equal(drop.parts[0].position.y,.32)
  const flight=build('fireworkRocket')
  t.after(flight.dispose)
  const {geometry,rotation}=flight.parts[0]
  assert.equal(rotation.x,0)
  geometry.computeBoundingBox()
  assert(geometry.boundingBox!.min.z<-.96 && geometry.boundingBox!.max.z>.81)
})

test('paint and snow are round balls of one size, light above and dark below',t=>{
  for (const kind of ['paintball','snowball'] as const) {
    const model=build(kind)
    t.after(model.dispose)
    const {position,color}=model.parts[0].geometry.attributes
    const v=new T.Vector3(), c=new T.Color(), side=[0,0], light=[0,0]
    for (let i=0;i<position.count;i++) {
      assert(Math.abs(v.fromBufferAttribute(position,i).length()-.18)<.002,kind+' '+v.length())
      if (Math.abs(v.y)<.06) continue
      const half=v.y>0 ? 1 : 0
      c.fromBufferAttribute(color,i)
      side[half]++
      light[half]+=.2126*c.r+.7152*c.g+.0722*c.b
    }
    assert(light[1]/side[1]>1.4*light[0]/side[0],kind+' '+light[1]/side[1]+' over '+light[0]/side[0])
  }
})

test('all mounts idle, fire, freeze and reset without changing meshes or buffers',t=>{
  for (const kind of mountKinds) {
    const model=build(kind)
    t.after(model.dispose)
    const original=model.parts.map(p=>[p,p.geometry,p.material,p.geometry.attributes.position.array])
    const pose=(seconds:number,fire=0)=>{
      model.animate(seconds,fire)
      return visible(model).map(p=>[p.name,...p.matrixWorld.elements])
    }
    const start=pose(0), idle=pose(.137), active=pose(.137,1)
    assert.notDeepEqual(idle,start,kind+' idle')
    assert.notDeepEqual(active,idle,kind+' fired')
    assert.deepEqual(pose(.137,1),active,kind+' freeze')
    for (let frame=0;frame<600;frame++) model.animate(frame/120,frame%2)
    assert.deepEqual(pose(0),start,kind+' reset')
    model.parts.forEach((p,i)=>{
      const [mesh,g,material,buffer]=original[i]
      assert.equal(p,mesh)
      assert.equal(p.geometry,g)
      assert.equal(p.material,material)
      assert.equal(p.geometry.attributes.position.array,buffer)
    })
  }
})

test('the idle booster has only pilots, the dome needs activation, the ride goes below the floor',t=>{
  const turbo=build('turbo'), guard=build('shield'), ride=build('ride')
  for (const m of [turbo,guard,ride]) t.after(m.dispose)
  const flames=turbo.anchors.flames!
  assert.equal(flames.length,2)
  assert(flames.every(f=>!f.visible))
  assert(!guard.anchors.bubble!.visible)
  guard.anchors.bubble!.scale.set(2,3,4)
  guard.animate(.1,1)
  assert(guard.anchors.bubble!.visible)
  assert.deepEqual(guard.anchors.bubble!.scale.toArray(),[2,3,4])
  turbo.animate(.13,1)
  assert(flames.every(f=>f.visible && f.scale.z>=.85 && f.scale.z<=1.15))
  const {left,saddle,underbody}=ride.anchors
  assert(left?.visible && saddle && underbody && !underbody.visible)
  ride.animate(.27,1)
  assert(!left.visible && underbody.visible)
  assert.equal(saddle.getWorldPosition(new T.Vector3()).y,0)
  for (const m of visible(ride)) assert(new T.Box3().expandByObject(m,true).max.y<.001)
})

test('the batch honours nested poses, hidden parents, moving charges and the last material lease',()=>{
  const a=build('bazooka'), b=build('bazooka'), guard=build('shield')
  assert.notEqual(a.root,b.root)
  assert.equal(a.parts[0].geometry,b.parts[0].geometry)
  const batch=createItemBatch([a,b,guard])
  const {root,domes}=batch
  assert(batch.batch.isBatchedMesh && !batch.batch.sortObjects && domes)
  assert(!domes.visible)
  const scene=new T.Scene()
  scene.add(root)
  const geo=a.parts[0].geometry, enamel=a.parts[0].material, bubble=guard.anchors.bubble!
  const assets=[geo,enamel,bubble.material,bubble.geometry]
  const freed:number[]=[]
  assets.forEach((asset,i)=>asset.addEventListener('dispose',()=>freed.push(i)))
  a.root.position.set(3,4,5)
  a.root.rotation.y=.321
  a.animate(.17,1,2)
  b.root.visible=false
  guard.animate(.2,1)
  batch.sync()
  const matrix=new T.Matrix4()
  const parts=[...a.parts,...b.parts,...guard.parts].filter(p=>p!==bubble)
  assert.equal(batch.batch.instanceCount,parts.length)
  const live=visible(a).concat(visible(guard))
  for (const [i,p] of parts.entries()) {
    assert.equal(batch.batch.getVisibleAt(i),live.includes(p),p.name)
    if (!live.includes(p)) continue
    batch.batch.getMatrixAt(i,matrix)
    assert.deepEqual(matrix.elements,p.matrixWorld.elements.map(Math.fround),p.name)
  }
  assert(domes.visible && domes.count===1)
  domes.getMatrixAt(0,matrix)
  assert.deepEqual(matrix.elements,bubble.matrixWorld.elements.map(Math.fround))
  const phase=domes.instanceColor!.getX(0)
  guard.animate(.35,1)
  batch.sync()
  assert.notEqual(domes.instanceColor!.getX(0),phase)
  domes.getMatrixAt(0,matrix)
  assert.deepEqual(matrix.elements,bubble.matrixWorld.elements.map(Math.fround))
  a.root.visible=guard.root.visible=false
  batch.sync()
  assert(!batch.batch.visible && !domes.visible)
  a.dispose()
  a.dispose()
  assert.deepEqual(freed,[])
  b.dispose()
  guard.dispose()
  assert.deepEqual(freed,[0])
  batch.dispose()
  batch.dispose()
  assert.equal(scene.children.length,0)
  assert.deepEqual(freed.sort(),[0,1,2,3])
})
