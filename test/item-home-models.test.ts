import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { fit, type ItemModel, type Part } from '../src/item-models'
import { homeModel } from '../src/item-home-models'
import { facets } from './facets'

// The rule the shared rail mounts keep (test/item-models.test.ts): the roof
// leaves the centre of the screen to the road ahead (DESIGN.md).
const notch=new T.Box3(new T.Vector3(-.299,.151,-3),new T.Vector3(.299,1,3))
const cx30={height:1.467,z:.533,halfSpan:.64,tail:[0,.39,2.57] as [number,number,number]}
// The chase lens at speed, in the vehicle's frame.
const eye=new T.Vector3(0,2.09,5.78)

function visible(root:T.Object3D) {
  const parts:Part[]=[]
  root.updateMatrixWorld()
  root.traverseVisible(node=>{ if (node instanceof T.Mesh) parts.push(node) })
  return parts
}
// What rides on the rails; the crest and the wash hang round the car at road level.
const roof=(m:ItemModel)=>[m.anchors.left,m.anchors.right,m.anchors.bridge].flatMap(unit=>unit ? visible(unit) : [])

test('the home mounts leave the centre open and the rival ahead in sight, held and running',t=>{
  const tri=new T.Triangle(), ray=new T.Raycaster()
  for (const kind of ['balebomb','wave','jet'] as const) for (const fire of [0,1]) {
    const m=homeModel(kind)
    t.after(m.dispose)
    for (const seconds of [0,.19,.51]) {
      m.animate(seconds,fire)
      m.root.updateMatrixWorld()
      for (const p of roof(m)) {
        const a=p.geometry.attributes.position
        facets(p.geometry,(i,j,k)=>{
          tri.setFromAttributeAndIndices(a,i,j,k)
          tri.a.applyMatrix4(p.matrixWorld)
          tri.b.applyMatrix4(p.matrixWorld)
          tri.c.applyMatrix4(p.matrixWorld)
          assert(!notch.intersectsTriangle(tri),kind+' fire '+fire+' '+p.name)
        })
      }
    }
    fit(m,cx30)
    m.animate(.146,fire)
    const parts=visible(m.root)
    // A rival's rear face 20, 35 and 60 m ahead.
    for (const gap of [20,35,60]) for (let x=-.96;x<=.96;x+=.08) for (let y=.115;y<1.51;y+=.075) {
      ray.set(eye,new T.Vector3(x,y,2.2-gap).sub(eye).normalize())
      assert.equal(ray.intersectObjects(parts,false).length,0,kind+' fire '+fire+' at '+gap+' m, '+x.toFixed(2)+', '+y.toFixed(2))
    }
  }
})

test('fusing widens the wave and lengthens the jet independently of heat',t=>{
  for(const kind of ['wave','jet'] as const){
    const model=homeModel(kind)
    t.after(model.dispose)
    const wake=model.root.getObjectByName(kind==='wave'?'Wave crest':'Jet wash chevrons')!
    for(const level of [3,2,1]){
      model.animate(.2,1.4,level)
      const reach=1.4*(1+.5*(level-1))
      assert.equal(wake.scale.x,kind==='wave'?reach:1.4)
      assert.equal(wake.scale.z,kind==='jet'?reach:1.4)
    }
  }
})
