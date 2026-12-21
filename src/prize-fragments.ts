import { fastNormals } from './fast-normals'
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial } from 'three'

// A tapered tooth with a bright chamfer around both faces. Stretch the
// same solid into thin enamel flakes or thicker chips of road material.
// Flat normals let each bevel catch the moving sky and key separately.
export function prizeFragments(capacity:number) {
  const outline = [[-.78,-1],[-.56,1],[.56,1],[.78,-1]]
  const corners:number[][]=[]
  for (const y of [-.42,0,.42]) {
    const inset = y ? .77 : 1
    for (const [x,z] of outline) corners.push([x*inset,y,z*inset])
  }
  const faces:number[]=[]
  function quad(a:number,b:number,c:number,d:number) {
    faces.push(...corners[a],...corners[b],...corners[c],...corners[a],...corners[c],...corners[d])
  }
  quad(3,2,1,0)
  quad(8,9,10,11)
  for (let i=0;i<8;i++) {
    const next=i%4===3 ? i-3 : i+1
    quad(i,next,next+4,i+4)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(faces,3))
  fastNormals(geometry)
  const material=new MeshStandardMaterial({roughness:.29,metalness:.34})
  return new InstancedMesh(geometry,material,capacity)
}
