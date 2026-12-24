import * as T from 'three'
import { plainCopies } from './coachwork'
import { plainWheel } from './forged-wheel'

// The very car somebody drives, as a toy of enamelled tin: every panel in its
// own colour, one mesh, one draw. The great signs swing it about.

export function toyCar(root:T.Object3D):T.BufferGeometry {
  const position:number[] = [], normal:number[] = [], colour:number[] = [], index:number[] = []
  const home = new T.Matrix4(), place = new T.Matrix4(), turn = new T.Matrix3(), v = new T.Vector3()
  root.updateMatrixWorld(true)
  home.copy(root.matrixWorld).invert()
  const shown:T.Mesh<T.BufferGeometry,T.Material>[] = []
  root.traverseVisible(node=>{
    const plain = plainWheel(node)
    if(plain) {
      node.matrixWorld.decompose(plain.position,plain.quaternion,plain.scale)
      plain.updateMatrixWorld()
      for(const part of plain.children) shown.push(part as typeof shown[number])
    }
    if(node instanceof T.Mesh && !node.userData.forged && !Array.isArray(node.material)) shown.push(node as T.Mesh<T.BufferGeometry,T.Material>)
  })
  for(const {geometry,material,matrixWorld} of shown) {
    if(!(material instanceof T.MeshStandardMaterial || material instanceof T.MeshBasicMaterial)) continue
    const glass = material.name.endsWith('glass')
    if(material.transparent && !glass || !geometry.attributes.position || !geometry.attributes.normal) continue
    place.multiplyMatrices(home,matrixWorld)
    turn.getNormalMatrix(place)
    const first = position.length/3, copy = plainCopies.get(geometry), sheet = copy?.far, flip = place.determinant()<0
    const at = sheet?.position ?? geometry.attributes.position.array, ns = sheet?.normal ?? geometry.attributes.normal.array
    const paint = !sheet && material.vertexColors ? geometry.attributes.color : undefined, tint = sheet && copy?.tint
    const c = glass ? new T.Color(0x0b1620) : material.color, n = sheet ? sheet.bake.length : geometry.attributes.position.count
    const from = geometry.attributes.position as T.BufferAttribute, face = geometry.attributes.normal as T.BufferAttribute
    for(let i=0;i<n;i++) {
      if(sheet) v.fromArray(at,3*i).setY(at[3*i+1]+copy!.rise); else v.fromBufferAttribute(from,i)
      v.applyMatrix4(place)
      position.push(v.x,v.y,v.z)
      if(sheet) v.fromArray(ns,3*i); else v.fromBufferAttribute(face,i)
      v.applyMatrix3(turn).normalize()
      normal.push(v.x,v.y,v.z)
      const shade = sheet ? .35+.65*sheet.bake[i] : 1
      const [r,g,b] = tint ? [tint[3*i],tint[3*i+1],tint[3*i+2]] : paint ? [c.r*paint.getX(i),c.g*paint.getY(i),c.b*paint.getZ(i)] : [c.r,c.g,c.b]
      colour.push(r*shade,g*shade,b*shade)
    }
    const order = sheet?.index ?? geometry.index?.array
    const corners = order ? order.length : n
    for(let i=0;i<corners;i+=3) {
      const a = first+(order ? order[i] : i), b = first+(order ? order[i+1] : i+1), d = first+(order ? order[i+2] : i+2)
      if(flip) index.push(a,d,b); else index.push(a,b,d)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  g.setIndex(position.length/3>65535 ? new T.Uint32BufferAttribute(index,1) : new T.Uint16BufferAttribute(index,1))
  g.computeBoundingSphere()
  return g
}
