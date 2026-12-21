import { fastNormals } from './fast-normals'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Local figure dimensions are in centimetres. Keep one indexed mesh per
// moving joint, with colours baked into the vertices of the static pieces.
export type Point = [number,number,number]
export type Ring = [y:number, halfWidth:number, depth:number, z?:number]
export const ink=0x192239, cream=0xfff3d8, red=0xe53234, sky=0x23cbf2, blue=0x0754ae, gold=0xffd543

// What a piece is made of. A shader that reads the surf attribute gives each its own light.
export type Surface='cloth'|'skin'|'hair'|'wet'
const surfaces:Record<Surface,number>={cloth:0,skin:1,hair:2,wet:3}

export class Figure {
  private parts:T.BufferGeometry[]=[]
  private surface:Surface='cloth'
  // surfaced adds the surf attribute, for a material whose shader uses it.
  constructor(readonly material:T.Material,private readonly surfaced=false) {}

  // Everything drawn inside make is of this surface.
  of<R>(surface:Surface,make:()=>R):R {
    const before=this.surface
    this.surface=surface
    const made=make()
    this.surface=before
    return made
  }

  add(tint:number, shape:T.BufferGeometry) {
    const color=new T.Color(tint), count=shape.attributes.position.count
    const colors=new T.BufferAttribute(new Float32Array(count*3),3)
    for(let i=0;i<count;i++) colors.setXYZ(i,color.r,color.g,color.b)
    if(!shape.index) shape.setIndex(Array.from({length:count},(_,i)=>i))
    shape.deleteAttribute('uv')
    shape.setAttribute('color',colors)
    if(this.surfaced)shape.setAttribute('surf',new T.BufferAttribute(new Float32Array(count).fill(surfaces[this.surface]),1))
    this.parts.push(shape)
    return shape
  }

  oval(tint:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,tilt=0,steps=14) {
    return this.add(tint,new T.SphereGeometry(1,steps,Math.ceil(steps*.65))
      .scale(rx,ry,rz).rotateZ(tilt).translate(x,y,z))
  }

  line(tint:number,r:number,...points:Point[]) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    this.add(tint,new T.TubeGeometry(path,points.length*3,r,7))
  }

  // Contoured cross sections for clothing, cheeks, boots and chin.
  loft(tint:number, rings:Ring[], x=0, n=16) {
    const position:number[]=[], index:number[]=[]
    for (const [y,rx,rz,z=0] of rings) {
      const start=position.length/3
      for(let i=0;i<n;i++) {
        const a=i*Math.PI*2/n
        position.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a))
        if(start) {
          const left=start+i, right=start+(i+1)%n
          index.push(left-n,right-n,left,right-n,right,left)
        }
      }
    }
    const top=position.length/3-n
    for(let i=1;i<n-1;i++) index.push(0,i+1,i,top,top+i,top+i+1)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3))
    g.setIndex(index)
    fastNormals(g)
    return this.add(tint,g)
  }

  patch(tint:number, z:number, ...xy:[number,number][]) {
    this.add(tint,new T.ShapeGeometry(new T.Shape(xy.map(([x,y])=>new T.Vector2(x,y)))).translate(0,0,z))
  }

  joint(parent:T.Group,name:string,x=0,y=0,z=0) {
    const pivot=new T.Group()
    pivot.position.set(x,y,z)
    pivot.name=name
    const mesh=new T.Mesh(mergeGeometries(this.parts),this.material)
    mesh.name=name+' · surface'
    pivot.add(mesh)
    parent.add(pivot)
    this.parts=[]
    return pivot
  }
}
