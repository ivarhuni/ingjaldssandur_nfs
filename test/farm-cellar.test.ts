import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { parcels } from '../src/farm-parcels'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { viewpoints } from '../src/viewpoints'
import { verge } from '../src/terrain-verge'

const course=tracks.find(t=>t.id==='alfadalur')!
const land=terrainFor(course)
const [,la,lo]=parcels.find(([type])=>type==='cellar')!
const siteX=(lo-course.lon)*45400, siteZ=(course.lat-la)*111500

function mesh(scene:T.Object3D,part:string) {
  const object=scene.getObjectByName('Álfadalur | '+part)
  assert.ok(object instanceof T.Mesh, part)
  return object
}

test('the cellar remains at Bolaflöt and the access track sits flush on the rendered triangles',()=>{
  const root=makeScenery(course,'day')
  root.updateMatrixWorld(true)
  const site=root.getObjectByName('Álfadalur | Bolaflöt')!
  assert.equal(site.position.x,siteX)
  assert.equal(site.position.z,siteZ)
  assert.ok(Math.abs(site.rotation.y-Math.PI/2)<1e-8)
  const trail=mesh(root,'field track')
  const pos=trail.geometry.attributes.position, index=trail.geometry.index!
  const sample=(i:number)=>new T.Vector3().fromBufferAttribute(pos,index.getX(i)).applyMatrix4(trail.matrixWorld)
  assert.ok(index.count>300)
  for(let i=0;i<index.count;i+=3) {
    const a=sample(i), b=sample(i+1), c=sample(i+2)
    assert.ok(new T.Triangle(a,b,c).getNormal(new T.Vector3()).y>.8)
    const centre=a.add(b).add(c).multiplyScalar(1/3)
    assert.ok(Math.abs(centre.y-land.height(centre.x,centre.z))<.00001)
    assert.ok(land.distance(centre.x,centre.z)>course.width/2+3)
  }
  const pose=new T.Matrix4()
  for(const patch of verge(land,land.time,'day')) patch.traverse(child=>{
    if(!(child instanceof T.InstancedMesh)||child.name!=='Sedge and meadow grasses') return
    for(let i=0;i<child.count;i++) {
      child.getMatrixAt(i,pose)
      const {x,z}=new T.Vector3().setFromMatrixPosition(pose)
      assert.ok(Math.abs(x-siteX-3)>=2.79 || Math.abs(z-siteZ)>=3.39,'grass at the threshold')
    }
  })
})

test('the turf covers the bank in each sky and clears the threshold and racing line',()=>{
  let reference:Float32Array|undefined
  for(const light of ['day','sunset','aurora','rain'] as const) {
    const root=makeScenery(course,light)
    root.updateMatrixWorld(true)
    const {position,target}=viewpoints(course)[0]
    const close=mesh(root,'turf and stonework'), far=mesh(root,'bank')
    const blades=mesh(root,'bent grass')
    const grass=blades.geometry.attributes
    assert.equal(grass.position.count,grass.tip.count)
    assert.ok(grass.tip.count>9000 && grass.tip.count<20000)
    for(let i=0;i<grass.tip.count;i+=3) {
      assert.equal(grass.tip.getX(i),0)
      assert.equal(grass.tip.getX(i+1),0)
      assert.ok(grass.tip.getX(i+2)>0)
    }
    const index=close.geometry.index!, attributes=close.geometry.attributes
    if(!reference) reference=attributes.position.array
    assert.deepEqual(attributes.position.array,reference)
    assert.ok(index.count+grass.position.count<45000)
    assert.ok(far.geometry.index!.count<1200)
    const camera=new T.PerspectiveCamera()
    for(const [offset,parts] of [[0, [close,blades]], [250, [far]]] as const){
      camera.position.copy(position).addScalar(offset)
      camera.lookAt(target)
      camera.updateMatrixWorld()
      const visible:T.Object3D[]=[]
      root.traverseVisible(o=>{
        if(o instanceof T.LOD)o.update(camera)
        visible.push(o)
      })
      for(const part of [close,blades,far])assert.equal(visible.includes(part),parts.some(m=>m===part))
    }
    const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(attributes.position,index.getX(i))
      b.fromBufferAttribute(attributes.position,index.getX(i+1))
      c.fromBufferAttribute(attributes.position,index.getX(i+2))
      assert.ok(new T.Triangle(a,b,c).getArea()>1e-10)
    }
    let buried=0
    for(let i=0;i<attributes.position.count;i++){
      const n=a.fromBufferAttribute(attributes.normal,i)
      assert.ok(n.lengthSq()>.99 && n.lengthSq()<1.01)
      const v=b.fromBufferAttribute(attributes.position,i)
      if(attributes.chipped.getX(i)) assert.ok(Math.abs(v.x)>.58 || v.z<2.54)
      v.applyMatrix4(close.matrixWorld)
      assert.ok(land.distance(v.x,v.z)>course.width/2+5)
      if(v.y<land.height(v.x,v.z)-.05) buried++
    }
    assert.ok(buried>150)
  }
})

test('distant circuits omit the close cellar, grass and yard shader',()=>{
  const root=makeScenery(tracks.find(t=>t.id==='vonarland')!,'sunset')
  assert.ok(mesh(root,'bank'))
  for(const detail of ['turf and stonework','bent grass','field track']){
    assert.equal(root.getObjectByName('Álfadalur | '+detail),undefined)
  }
})

test('the Brekka flock stays in the frame between Brekkufjall and the Valley tour',()=>{
  const track=tracks.find(t=>t.id==='brekka')!
  const views=viewpoints(track)
  assert.deepEqual(views.slice(-3).map(v=>v.name),['Brekkufjall','The flock','Brekka · Valley tour'])
  const {position,target,fov}=views.at(-2)!
  const herd=makeScenery(track,'day').getObjectByName('Farms · sheep')
  assert.ok(herd instanceof T.InstancedMesh)
  const pose=new T.Matrix4(), camera=new T.PerspectiveCamera(fov,16/9,.05,20)
  camera.position.copy(position)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  let framed=0
  for(let i=0;i<herd.count;i++) {
    herd.getMatrixAt(i,pose)
    const v=new T.Vector3(0,.54,0).applyMatrix4(pose).project(camera)
    if(Math.abs(v.x)<.85 && Math.abs(v.y)<.72 && Math.abs(v.z)<1) framed++
  }
  assert.ok(framed>=3)
})
