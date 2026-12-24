import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { storyBook } from '../src/story-book'
import { makeStoryVehicle } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { tiedSack } from '../src/story-sack'
import { StoryWorld } from '../src/story-world'

test('the shore bags keep their tie, folds and colours aboard and fit between the rails',()=>{
  const chapter=storyBook.find(c=>c.id==='rubbish')!
  const car=cars.find(c=>c.id===chapter.car)!
  const rig=makeStoryVehicle(car,makeTune(car),'haul')
  const story=new StoryPlay(chapter,true)
  const root=new T.Group()
  new StoryWorld({root,ground:()=>0,light:chapter.light,winter:false},story)
  const sacks=rig.root.getObjectsByProperty('name','Tied sack')
  const bags=root.getObjectsByProperty('name','Heim · tied bag')
  assert.equal(sacks.length,5)
  assert.equal(bags.length,5)
  const loaded:T.Box3[]=[]
  for(const [i,sack] of sacks.entries()){
    const bag=bags[i]
    assert.ok(sack instanceof T.Mesh && bag instanceof T.Mesh)
    assert.deepEqual(sack.geometry.index.array,bag.geometry.index.array)
    assert.deepEqual(sack.geometry.attributes.color.array,bag.geometry.attributes.color.array)
    assert.ok(!sack.children.length && !bag.children.length)
    assert.ok(!Array.isArray(sack.material)&&!Array.isArray(bag.material))
    const box=new T.Box3().setFromBufferAttribute(sack.geometry.attributes.position)
    assert.ok(box.min.x>-.86&&box.max.x<.86)
    assert.ok(box.min.z>.99&&box.max.z<3.016)
    // The last one lies in the hollow between the four.
    assert.ok(Math.abs(box.min.y-(i<4?.66:1.24))<1e-5 && box.max.y>1.78)
    if(i<4)assert.ok(loaded.every(other=>!other.intersectsBox(box)))
    loaded.push(box)
    const onShore=new T.Box3().setFromBufferAttribute(bag.geometry.attributes.position)
    assert.ok(onShore.min.y===0&&onShore.max.y>1.6)
    assert.ok(onShore.max.x-onShore.min.x<1.1)
  }
})

test('one closed, lightweight cloth shell per slot, with a split crown and a dark foot',()=>{
  for(let slot=0;slot<5;slot++){
    const mesh=tiedSack(slot)
    const {position,color,normal}=mesh.geometry.attributes
    const triangles=mesh.geometry.index!.array
    assert.ok(triangles.length<=3*360)
    const edges=new Set<number>()
    const vertex=(i:number)=>new T.Vector3().fromBufferAttribute(position,i)
    for(let i=0;i<triangles.length;i+=3){
      const [a,b,c]=triangles.subarray(i,i+3)
      assert.ok(new T.Triangle(vertex(a),vertex(b),vertex(c)).getArea()>1e-7)
      for(const [from,to] of [[a,b],[b,c],[c,a]]) {
        const n=from*position.count+to
        assert.ok(!edges.has(n))
        edges.add(n)
      }
    }
    for(const n of edges)assert.ok(edges.has(n%position.count*position.count+Math.floor(n/position.count)))
    let left=false,right=false
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
      const x=position.getX(i),y=position.getY(i)
      if(y>1.17){
        if(x<-.1)left=true
        if(x>.1)right=true
        assert.ok(Math.abs(x)>.09)
      }
      if(y<.13)assert.ok(color.getX(i)<.1)
      assert.ok(color.getX(i)>color.getZ(i)*1.25,'a cold tone looks violet in the shade')
      if(y>.45&&y<.7)assert.ok(color.getX(i)>.5)
    }
    assert.ok(left&&right)
  }
})
