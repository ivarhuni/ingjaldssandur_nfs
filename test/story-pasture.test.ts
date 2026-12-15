import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, tiers } from '../src/graphics'
import { road624 } from '../src/road-624'
import { Shadows } from '../src/shadows'
import { makePasture } from '../src/story-pasture'
import { storyRoute } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

const land=terrainFor(road624)
const goals=storyRoute('sheep').flat()
test.afterEach(()=>activateGraphics({quality:'low'}))

function pasture(motion=true) {
  const root=new T.Group()
  const update=makePasture({root,winter:false,motion,light:'day'},land)
  assert.ok(update)
  const meshes:T.Mesh[]=[]
  root.traverse(node=>{if(node instanceof T.Mesh)meshes.push(node)})
  assert.equal(meshes.length,1)
  const [mesh]=meshes
  assert.ok(mesh instanceof T.InstancedMesh)
  assert.equal(mesh.name,'Heim · grazing meadow')
  return {root,mesh,update}
}

test('only High summer models add the grazing meadow, in one draw outside the shadow pass',()=>{
  for(const model of tiers)for(const winter of [false,true]) {
    if(model==='high'&&!winter)continue
    activateGraphics({quality:'high',graphics:{model}})
    const root=new T.Group()
    assert.equal(makePasture({root,winter,light:'day'},land),undefined)
    assert.equal(root.children.length,0)
  }
  activateGraphics({quality:'low',graphics:{model:'high'}})
  const {mesh,root}=pasture()
  Shadows.prepare(root)
  assert.equal(mesh.castShadow,false)
  assert.ok(!Array.isArray(mesh.material))
  assert.ok(mesh.count>0&&mesh.count<=mesh.instanceMatrix.count)
  const geometry:T.BufferGeometry=mesh.geometry
  const points=geometry.getAttribute('position')
  assert.ok(points.count>0)
  for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
  if(geometry.index)assert.ok(geometry.index.array.every(i=>i>=0&&i<points.count))
  const size=geometry.index?.count??points.count
  assert.ok(size>0&&size%3===0)
  assert.ok(size/3*mesh.count<=150_000)
})

test('the grazing meadow repeats on the 624 terrain, clear of water, yards and roads',()=>{
  activateGraphics({quality:'high'})
  const {mesh}=pasture(),retry=pasture().mesh
  assert.equal(mesh.count,retry.count)
  assert.deepEqual(mesh.instanceMatrix.array,retry.instanceMatrix.array)
  // Allow the fringe around the entire route, but keep it local to Brekka.
  const field=new T.Box2().setFromPoints(goals.map(({x,z})=>new T.Vector2(x,z)))
  field.expandByScalar(field.getSize(new T.Vector2()).length()/2)
  const uncovered=new Set(goals)
  const pose=new T.Matrix4(),point=new T.Vector2()
  let flatError=0,tiltedError=0
  for(let i=0;i<mesh.count;i++) {
    mesh.getMatrixAt(i,pose)
    const m=pose.elements
    assert.ok(m.every(Number.isFinite))
    const [x,y,z]=m.slice(12)
    assert.ok(field.containsPoint(point.set(x,z)))
    assert.ok(Math.abs(y-land.height(x,z))<.001)
    assert.ok(!land.wet(x,z)&&!land.inYard(x,z))
    assert.ok(land.roadEdge(x,z)>1&&land.stripOffset(x,z)>1)
    for(const g of uncovered)if(Math.hypot(g.x-x,g.z-z)<2*g.radius)uncovered.delete(g)
    // Compare both rotated axes to the real ground across the tuft.
    // A few straddle a terrain seam, so compare the accumulated error.
    for(const axis of [0,8]) {
      const dx=.2*m[axis],dz=.2*m[axis+2]
      const rise=land.height(x+dx,z+dz)-land.height(x-dx,z-dz)
      flatError+=Math.abs(rise)
      tiltedError+=Math.abs(rise-.4*m[axis+1])
    }
  }
  assert.equal(uncovered.size,0)
  assert.ok(tiltedError<flatError/2)
})

test('the meadow culls and returns without matrix uploads, with the breeze frozen in reduced motion',()=>{
  activateGraphics({quality:'high'})
  const far=road624.at(0).position
  for(const motion of [true,false]) {
    const {mesh,update}=pasture(motion)
    const shader={...T.ShaderLib.basic,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    const driver:unknown=shader.uniforms.driver.value
    assert.ok(driver instanceof T.Vector3)
    const matrix=mesh.instanceMatrix,version=matrix.version,roots=matrix.array.slice()
    for(const goal of goals) {
      const before:number=driver.y
      update(1/60,goal.x,goal.z)
      assert.equal(mesh.visible,true)
      assert.equal(driver.x,goal.x)
      assert.equal(driver.z,goal.z)
      if(motion)assert.ok(driver.y>before)
      else assert.equal(driver.y,before)
      update(1/60,far.x,far.z)
      assert.equal(mesh.visible,false)
    }
    assert.equal(mesh.instanceMatrix,matrix)
    assert.equal(matrix.version,version)
    assert.deepEqual(matrix.array,roots)
  }
})
