import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { landMaterial } from '../src/ground/land'
import { makeTool } from '../src/hands-tools'
import { Worker } from '../src/hands-worker'
import { loadMaterials } from '../src/material-library'
import { MeadowPlan } from '../src/meadow-plan'
import { makeRoad } from '../src/road'
import { road624 } from '../src/road-624'
import { dispose } from '../src/scene-assets'
import { makeHeroes } from '../src/story-acting-rig'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { valleyLight } from '../src/valley-light'
import { wayFinder } from '../src/way'

// What a mission left on the graphics card each time somebody went home
// (scripts/check-missions.mjs found it, 25 December 2026).

const brekka=tracks.find(t=>t.id==='brekka')!
const freed=(one:{addEventListener(type:'dispose',f:()=>void):void})=>{const count={times:0};one.addEventListener('dispose',()=>{count.times++});return count}

test('the ground and the maps of its grass read one picture of the hay and one of the lanes, visit after visit',()=>{
  const link=(track:typeof brekka)=>{
    const shader={vertexShader:'',fragmentShader:'',uniforms:{} as Record<string,T.IUniform<T.Texture>>,defines:{}}
    landMaterial(new T.Vector3(0,1,0),new T.Vector2(),new T.Uniform(0),terrainFor(track).runway,'day').onBeforeCompile(shader as never,undefined as never)
    return shader.uniforms
  }
  const [first,again,pass]=[link(brekka),link(brekka),link(road624)]
  assert.equal(first.hay.value,again.hay.value)
  assert.equal(first.farms.value,again.farms.value)
  assert.equal(first.hay.value,pass.hay.value)
  // The road over the heath has its own lanes.
  assert.notEqual(first.farms.value,pass.farms.value)
  assert.equal(pass.farms.value,link(road624).farms.value)
})

test('the map of the mountain shadows goes with its scene',()=>{
  const field=valleyLight(road624,'day')!,map=freed(field.uniforms.valleyCeiling.value)
  field.dispose()
  assert.equal(map.times,1)
})

test('the way-finder goes with its scene: its shapes, its paints and the picture on its sign, each once',()=>{
  const world=globalThis as {document?:unknown},had=world.document,root=new T.Group(),scene=new T.Scene()
  scene.add(root)
  world.document={createElement:()=>({dataset:{},setAttribute() {},toggleAttribute() {},remove() {}})}
  try {
    const way=wayFinder({track:brekka,ground:()=>0,light:'day',root,hud:{append() {}}} as never,{line:false})
    const meshes:T.Mesh<T.BufferGeometry,T.ShaderMaterial>[]=[]
    way.root.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o)})
    const sign=meshes.find(m=>m.material.name==='Picture of the goal')!
    sign.material.uniforms.face.value=new T.Texture()
    const counts=[...meshes.map(m=>freed(m.geometry)),...meshes.map(m=>freed(m.material)),freed(sign.material.uniforms.face.value)]
    assert.equal(counts.length,9)
    // The mission lets go of it first. Then nothing of it is seen, and the stage still finds all of it.
    way.dispose()
    assert.equal(way.root.visible,false)
    dispose(scene)
    assert.deepEqual(counts.map(c=>c.times),counts.map(()=>1))
  } finally {world.document=had}
})

test('the paint of a shadow goes with whoever throws it',()=>{
  const scene=new T.Scene(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  mesh.customDepthMaterial=new T.MeshDepthMaterial();mesh.customDistanceMaterial=new T.MeshDistanceMaterial()
  scene.add(mesh)
  const counts=[mesh.customDepthMaterial,mesh.customDistanceMaterial].map(freed)
  dispose(scene)
  assert.deepEqual(counts.map(c=>c.times),[1,1])
})

test('where earth is dug the meadow gives back the copies it drew',()=>{
  const flat=()=>new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),ground=new T.Mesh(flat(),new T.ShaderMaterial()),bald=new T.InstancedMesh(flat(),new T.MeshBasicMaterial(),4)
  ground.geometry.computeBoundingSphere()
  const plan=new MeadowPlan([ground],[]),{blocks}=plan as unknown as {blocks:{mesh:T.InstancedMesh}[]}
  plan.clear(bald);plan.clear(bald)
  assert.equal(blocks.length,1,'one copy, however often the grass is asked')
  const [{mesh}]=blocks,count=freed(mesh)
  assert.notEqual(mesh,bald)
  assert.equal(mesh.instanceMatrix,bald.instanceMatrix)
  plan.dispose()
  assert.equal(count.times,1)
})

test('a batch in a scene that ends frees its tables on the card, and can still be moved by its owner',()=>{
  const box=new T.BoxGeometry(),batch=new T.BatchedMesh(4,64,64,new T.MeshBasicMaterial()),root=new T.Group()
  const slot=batch.addInstance(batch.addGeometry(box))
  batch.setColorAt(slot,new T.Color(1,0,0))
  root.add(batch)
  const own=batch as unknown as Record<string,T.Texture>,tables=['_matricesTexture','_indirectTexture','_colorsTexture'].map(name=>freed(own[name]))
  dispose(root,new Set())
  assert.deepEqual(tables.map(t=>t.times),[1,1,1])
  batch.setMatrixAt(slot,new T.Matrix4().makeTranslation(1,2,3))
  assert.equal(batch.getMatrixAt(slot,new T.Matrix4()).elements[13],2)
  batch.dispose()
  dispose(root)
})

test('a tool that somebody has laid down goes with the scene, and can be taken up again',()=>{
  const worker=new Worker(makeHeroes('bale').aron),lance=makeTool('lance'),wiper=makeTool('wiper'),here=new T.Vector3(),there=new T.Vector3(0,1,3)
  const shapes:ReturnType<typeof freed>[]=[]
  for(const tool of [lance,wiper])tool.root.traverse(o=>{if(o instanceof T.Mesh)shapes.push(freed(o.geometry))})
  const change=(tool:typeof lance)=>{worker.hold(tool);for(let i=0;i<60;i++)worker.step(1/60,here,there,0);assert.equal(worker.tool,tool)}
  const seen=(o:T.Object3D|null):boolean=>!o||o.visible&&seen(o.parent)
  change(lance);change(wiper)
  assert.deepEqual([seen(lance.root),seen(wiper.root)],[false,true])
  change(lance)
  assert.deepEqual([seen(lance.root),seen(wiper.root)],[true,false])
  dispose(worker.root,new Set())
  assert.ok(shapes.length>=5)
  assert.ok(shapes.every(s=>s.times===1))
})

test('the centreline that the loose stones lie along goes with them',async()=>{
  const world=globalThis as {document?:unknown,Path2D?:unknown,fetch:unknown},{fetch}=world,scene=new T.Scene()
  // A canvas for the painters of the signs, who do not matter here.
  const pen=new Proxy({createRadialGradient:()=>({addColorStop() {}})},{get:(own,key)=>Reflect.get(own,key)??(()=>{})})
  Object.assign(world,{document:{createElement:()=>({getContext:()=>pen}),getElementById:()=>null},Path2D:class {},fetch:async()=>({ok:true,blob:async()=>new Blob(['        WEBP'])})})
  // Only High lays loose stones, and only when it has the pictures of the gravel.
  activateGraphics({quality:'high'})
  try {await loadMaterials();scene.add(makeRoad(brekka,'day'))} finally {activateGraphics({quality:'low'});delete world.document;delete world.Path2D;world.fetch=fetch}
  const found:T.Material[]=[]
  scene.traverse(o=>{if(o instanceof T.Mesh&&!Array.isArray(o.material)&&o.material.customProgramCacheKey().startsWith('loose-stones'))found.push(o.material)})
  assert.equal(found.length,1)
  const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader:'',fragmentShader:''}
  found[0].onBeforeCompile(shader as never,undefined as never)
  const count=freed(shader.uniforms.spine.value)
  dispose(scene)
  assert.equal(count.times,1)
})
