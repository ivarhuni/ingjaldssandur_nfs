import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Color, Group, Mesh } from 'three'
import { makeStoryActors } from '../src/story-actors'
import { storyBook } from '../src/story-book'
import { red } from '../src/story-figure'
import { suits, type SuitId } from '../src/story-suits'

const surface=(actor:Group,joint:string)=>actor.getObjectByName(joint+' · surface') as Mesh
function hasColour(mesh:Mesh,tint:number) {
  const color=mesh.geometry.attributes.color
  const swatch=new Color()
  for(let i=0;i<color.count;i++)if(swatch.fromBufferAttribute(color,i).getHex()===tint)return true
  return false
}

test('Aron wears a different racing kit for each story and kubb, with one surface per joint',()=>{
  const events:SuitId[]=[...storyBook.map(c=>c.id),'kubb']
  const bodyColours=new Set<number>()
  for(const id of events){
    const {aron,joi,pose,root}=makeStoryActors(undefined,id)
    const body=surface(aron,'Body')
    assert.ok(hasColour(body,suits[id].body),id)
    assert.ok(hasColour(body,suits[id].badge),id)
    assert.ok(hasColour(surface(aron,'Boots'),suits[id].trim),id)
    assert.ok(hasColour(surface(aron,'Shoulder'),suits[id].sleeve),id)
    assert.ok(hasColour(surface(joi,'Body'),red),id)
    bodyColours.add(suits[id].body)
    for(const name of ['Boots','Body','Shoulder','Elbow']){
      const joints=aron.getObjectsByProperty('name',name)
      assert.equal(joints.length,name==='Shoulder'||name==='Elbow'?2:1,id)
      for(const joint of joints){
        const surfaces=joint.children.filter(node=>node instanceof Mesh)
        assert.equal(surfaces.length,1,id)
        const [mesh]=surfaces
        assert.equal(mesh.material,body.material,id)
        assert.equal(mesh.geometry.groups.length,0,id)
        assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite),id)
      }
    }
    pose(1.67,true,true)
    root.updateMatrixWorld(true)
    const {min,max}=new Box3().setFromObject(aron,true)
    assert.equal(min.y,0,id)
    assert.ok(Math.abs(max.y-1.06)<.02,id)
  }
  assert.equal(bodyColours.size,events.length)
})
