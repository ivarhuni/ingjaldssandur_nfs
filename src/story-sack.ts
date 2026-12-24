import { fastNormals } from './fast-normals'
import * as T from 'three'

// Reuse the same folded silhouette on the strand, in the trailer and
// above the skip. These are what lay on the beach, not the three sorting bins.
// A dark foot reads on sand, a light shoulder against grass and the rail. Every tone is warm: the sky makes violet of a cold one on the side away from the sun.
const profile=[
  // height, half width, depth, colour
  [0,    .23, .23, 0x3d2a30],
  [.07,  .32, .31, 0x57383b],
  [.23,  .36, .35, 0x9c6660],
  [.29,  .37, .36, 0xd08d80],
  [.49,  .36, .36, 0xe9ae9e],
  [.65,  .31, .31, 0xf9cfbd],
  [.79,  .21, .22, 0xdf9d8e],
  [.88,  .094,.092,0x7d4044],
  [.895, .113,.11, 0xef8e32],
  [.956, .116,.11, 0xffca52],
  [.97,  .083,.083,0x6f3a40],
  [1.04, .189,.089,0xdb8d84],
  [1.10, .212,.063,0xfde0d0],
] as const

export function tiedSack(slot:number) {
  const position:number[]=[],color:number[]=[],index:number[]=[]
  const sides=14,tilt=[-.054,.064,.018,-.036,.047][slot]
  const dye=new T.Color()
  for(const [y,rx,rz,hex] of profile) {
    const row=position.length/3
    dye.setHex(hex)
    for(let j=0;j<sides;j++) {
      const angle=j*2*Math.PI/sides
      const x=Math.cos(angle),z=Math.sin(angle)
      const fold=Math.cos(5*angle+.8*y+slot)
      const pleat=1+fold*(y>.56&&y<.89?.13:.042)
      // A high pair of cloth corners with a V between them.
      const ears=Math.max(0,(y-.97)/.13)
      position.push(rx*x*pleat+tilt*y,y+ears*(.2*Math.abs(x)-.098),rz*z*pleat)
      const light=.92+.08*fold
      color.push(dye.r*light,dye.g*light,dye.b*light)
      if(!row)continue
      const a=row+j,b=row+(j+1)%sides
      index.push(a-sides,a,b,b,b-sides,a-sides)
    }
  }
  // Close the base and bridge the lips across the narrow fold.
  const top=position.length/3-sides
  for(let i=1;i<sides-1;i++)index.push(0,i,i+1)
  for(let i=0;i<sides/2;i++){
    const a=top+i,b=top+(sides-i)%sides
    if(i)index.push(a,b,a+1)
    if(i+1<sides/2)index.push(b,b===top?top+sides-1:b-1,a+1)
  }
  const cloth=new T.BufferGeometry()
  cloth.setAttribute('position',new T.Float32BufferAttribute(position,3))
  cloth.setAttribute('color',new T.Float32BufferAttribute(color,3))
  cloth.setIndex(index)
  fastNormals(cloth)
  return new T.Mesh(cloth,new T.MeshLambertMaterial({vertexColors:true}))
}
