import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point=[number,number,number]
export const tau=2*Math.PI
export const red=0xd51c29, dark=0x172230, steel=0xa9bac4, rubber=0x131722, ivory=0xfff3d9, yellow=0xffb51c

export function pivot(parent:T.Group,name:string,x=0,y=0,z=0) {
  const group=new T.Group()
  group.name=name
  group.position.set(x,y,z)
  parent.add(group)
  return group
}

// One indexed mesh per moving assembly, including stripes, hubs and fasteners.
export class Parts {
  private shapes:T.BufferGeometry[]=[]
  add(hex:number,g:T.BufferGeometry) {
    const n=g.getAttribute('normal'),c=new T.Color(hex)
    if(!g.index)g.setIndex(Array.from({length:n.count},(_,i)=>i))
    const colors=new T.BufferAttribute(new Float32Array(n.count*3),3)
    for(let i=0;i<n.count;i++) {
      const light=.91+.09*n.getY(i)
      colors.setXYZ(i,c.r*light,c.g*light,c.b*light)
    }
    g.setAttribute('color',colors)
    this.shapes.push(g)
  }

  box(hex:number,size:Point,center:Point,r=0,pitch=0) {
    const g=r ? new RoundedBoxGeometry(...size,1,r) : new T.BoxGeometry(...size)
    this.add(hex,g.rotateX(pitch).translate(...center))
  }

  oval(hex:number,size:Point,center:Point,pitch=0) {
    this.add(hex,new T.SphereGeometry(1,16,10).scale(...size).rotateX(pitch).translate(...center))
  }

  bar(hex:number,r:number,a:Point,b:Point,segments=10,endRadius=r) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    const axis=end.clone().sub(start).normalize()
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis)
    const tube=new T.CylinderGeometry(endRadius,r,start.distanceTo(end),segments)
    this.add(hex,tube.applyQuaternion(rotation).translate(...start.lerp(end,.5).toArray()))
  }

  pipe(hex:number,r:number,points:Point[],steps=points.length*3) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    this.add(hex,new T.TubeGeometry(path,steps,r,7))
  }

  // Extrude a (Z,Y) side elevation across the vehicle.
  profile(hex:number,width:number,x:number,points:[number,number][],bevel=.01) {
    const shape=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)))
    const g=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1})
    this.add(hex,g.rotateY(Math.PI/2).translate(x-width/2,0,0))
  }

  finish(parent:T.Group,name:string,material:T.Material=new T.MeshStandardMaterial({
    vertexColors:true,metalness:.22,roughness:.43
  })) {
    const mesh=new T.Mesh(mergeGeometries(this.shapes),material)
    mesh.name=name
    parent.add(mesh)
    this.shapes=[]
    return mesh
  }
}
