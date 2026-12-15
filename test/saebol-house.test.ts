import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import { saebolHouse } from '../src/saebol-house'
import type { SkyLight } from '../src/sky'

function build(light:SkyLight) {
  const [, , , bearing, w, d]=parcels.find(([key])=>key==='saebol')!
  const kit=new FarmKit(()=>16,light)
  const house=kit.world.ground(121,43,(180-bearing)*Math.PI/180)
  saebolHouse(house,w,d)
  const root=kit.finish()
  const skin=root.getObjectByName('Sæból · church-side house')
  assert.ok(skin instanceof T.Mesh)
  const {position,finish}=skin.geometry.attributes
  const faces:T.Box3[][]=[]
  for(let i=0;i<position.count;i+=4) {
    const box=new T.Box3()
    for(let j=0;j<4;j++) {
      const p=new T.Vector3().fromBufferAttribute(position,i+j).sub(house.origin)
      box.expandByPoint(p.applyAxisAngle(new T.Vector3(0,1,0),-house.yaw))
    }
    const kind=finish.getX(i)
    ;(faces[kind]??=[]).push(box)
  }
  return {root,faces,w,d}
}

test('church-side Sæból has one low ridge and the sea room under a continuous roof',()=>{
  const {root,faces,w,d}=build('day')
  assert.equal(root.getObjectByName('Farms · hip'),undefined)
  assert.equal((root.getObjectByName('Farms · gable') as T.InstancedMesh).count,1)
  assert.equal(faces[6].length,6)
  assert.equal(faces[7].length,4)
  const roofs=faces[7]
  for(const roof of roofs) assert.ok(Math.abs(roof.max.y-4.648)<.002)
  const extension=roofs.find(b=>b.max.x>8)!
  assert.ok(Math.abs(extension.max.x-w/2-3.8)<.001)
  assert.ok(Math.abs(extension.min.z+7.596)<.001 && Math.abs(extension.max.z-.686)<.001)
  const glass=faces[2]
  assert.equal(glass.filter(g=>g.min.z>d/2).length,1)
  assert.equal(glass.filter(g=>g.max.z< -d/2).length,1)
  assert.equal(glass.filter(g=>g.min.x>w/2 && g.max.x<w/2+.25).length,4)
  assert.equal(glass.filter(g=>g.min.x>8.78).length,7)
  for(const z of [-7.457,.547]){
    const bays=glass.filter(g=>Math.abs(g.min.z-z)<.001).sort((a,b)=>a.min.x-b.min.x)
    assert.equal(bays.length,3)
    assert.ok(bays[0].max.y>bays[1].max.y && bays[1].max.y>bays[2].max.y)
  }
})

test('the house shares the farm batches and adds just one close surface in each sky',()=>{
  for(const light of ['day','sunset','rain','aurora'] as const) {
    const {root}=build(light)
    let faces=0,skins=0
    root.traverse(node=>{
      if(!(node instanceof T.Mesh))return
      if(node.geometry.hasAttribute('finish'))skins++
      faces+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*
        (node instanceof T.InstancedMesh?node.count:1)
    })
    assert.equal(skins,1)
    assert.equal(!!root.getObjectByName('Farms · pane'),light!=='day')
    assert.ok(faces<=3000,light+' '+faces)
  }
})
