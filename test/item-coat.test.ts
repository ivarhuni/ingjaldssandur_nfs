import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { build, modelKinds, type ItemModel, type ModelPalette } from '../src/item-models'
import { coatOf } from '../src/item-models/coat'
import { facets, triangleCount } from './facets'

const palettes:ModelPalette[] = ['circuit','arena']
const size = (model:ItemModel) => {
  model.root.updateMatrixWorld(true)
  return new T.Box3().setFromObject(model.root,true)
}
const on = <R>(quality:'high'|'low', run:()=>R):R => {
  activateGraphics({quality})
  try { return run() } finally { activateGraphics({quality:'low'}) }
}

test('High builds every weapon from lit, rounded castings of the size the lower presets draw', () => {
  for (const palette of palettes) for (const kind of modelKinds) {
    const flat = on('low',()=>build(kind,palette)), fine = on('high',()=>build(kind,palette))
    const a=size(flat), b=size(fine)
    for (const end of ['min','max'] as const) for (const axis of ['x','y','z'] as const) {
      assert(Math.abs(a[end][axis]-b[end][axis])<.09,`${kind} ${palette}: ${end}.${axis} ${a[end][axis].toFixed(3)} against ${b[end][axis].toFixed(3)}`)
    }
    let triangles=0
    for (const part of fine.parts) {
      if (part.material.name!=='Item coat') continue
      const {position,color,normal,coat,grain}=part.geometry.attributes
      assert(position && color && normal && coat && grain,`${kind}: ${part.name} lacks an attribute`)
      triangles+=triangleCount(part.geometry)
      const n=new T.Vector3()
      for (let i=0;i<position.count;i++) {
        n.fromBufferAttribute(normal,i)
        assert(Math.abs(n.length()-1)<1e-3,`${kind}: ${part.name} has a normal of ${n.length()}`)
        for (const value of [position.getX(i),position.getY(i),position.getZ(i),coat.getX(i),coat.getY(i),coat.getZ(i),coat.getW(i),grain.getX(i),grain.getY(i),grain.getZ(i),grain.getW(i)]) assert(Number.isFinite(value),part.name)
      }
      // No facet may show its lit side to the inside of the casting.
      const [p,q,r]=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
      let turned=0, skin=0
      facets(part.geometry,(i,j,k)=>{
        p.fromBufferAttribute(position,i); q.fromBufferAttribute(position,j).sub(p); r.fromBufferAttribute(position,k).sub(p)
        const area=q.cross(r).length()
        if (area<1e-8) return
        skin+=area
        n.fromBufferAttribute(normal,i)
        for (const l of [j,k]) n.add(r.fromBufferAttribute(normal,l))
        if (n.dot(q)/area<.2) turned+=area
      })
      assert(turned/skin<.004,`${kind}: ${part.name} turns ${(100*turned/skin).toFixed(2)} % of its skin away`)
    }
    if (process.env.COUNT) console.log(palette,kind,triangles)
    // Only a machine within 13 m of a lens is drawn this fine (batch.ts).
    assert(triangles<25_000,`${kind} ${palette} draws ${triangles} triangles`)
    flat.dispose(); fine.dispose()
  }
})

test('arena weapons stay clear of the yellow that belongs to the tape', () => {
  const [brass]=coatOf(0xffb21a), yellow={h:0,s:0,l:0}
  new T.Color(brass).getHSL(yellow,T.SRGBColorSpace)
  assert(yellow.h>38/360 && yellow.h<62/360,'the circuit brass is a yellow, so this test would see it')
  on('high',()=>{
    for (const kind of modelKinds) {
      const model=build(kind,'arena'), tint=new T.Color(), hsl={h:0,s:0,l:0}
      for (const part of model.parts) {
        if (part.material.name!=='Item coat') continue
        const {color}=part.geometry.attributes
        for (let i=0;i<color.count;i++) {
          tint.fromBufferAttribute(color,i).getHSL(hsl,T.SRGBColorSpace)
          assert(!(hsl.s>.7 && hsl.l>.35 && hsl.l<.72 && hsl.h>38/360 && hsl.h<62/360),`${kind}: ${part.name} shows tape yellow #${tint.getHexString()}`)
        }
      }
      model.dispose()
    }
  })
})
