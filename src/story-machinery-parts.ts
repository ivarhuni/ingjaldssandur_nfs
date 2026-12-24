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

  // The knitted yoke of Aron's jacket: a band round an oval body with a row
  // of diamonds. from and to are angles down from the top of the oval.
  yoke(band:number,trim:number,edge:number,size:Point,center:Point,from:number,to:number,count=12,pitch=0) {
    const ring=(hex:number,a:number,b:number,k:number)=>this.add(hex,new T.SphereGeometry(1,20,2,0,tau,a,b-a)
      .scale(size[0]*k,size[1]*k,size[2]*k).rotateX(pitch).translate(...center))
    ring(edge,from-.05,to+.05,1.012)
    ring(band,from,to,1.03)
    const middle=(from+to)/2, tall=size[1]*(to-from)*.4, wide=tall*.8
    for(let i=0;i<count;i++) {
      const a=tau*(i+.5)/count, s=Math.sin(middle)
      // The sleeves cover both sides. A diamond there leaves a sliver of
      // gold at the shoulder when the camera turns around the rider.
      if(Math.abs(Math.cos(a))<.35)continue
      const at=new T.Vector3(size[0]*Math.sin(a)*s,size[1]*Math.cos(middle),size[2]*Math.cos(a)*s)
      const normal=new T.Vector3(at.x/size[0]**2,at.y/size[1]**2,at.z/size[2]**2).normalize()
      const g=new T.CircleGeometry(1,4).scale(wide,tall,1)
        .applyMatrix4(new T.Matrix4().lookAt(normal,new T.Vector3(),new T.Vector3(0,1,0))).translate(...at.toArray())
      // Bent to the oval, so no corner stands off the jacket.
      const p=g.attributes.position, n=g.attributes.normal, v=new T.Vector3()
      for(let j=0;j<p.count;j++) {
        v.fromBufferAttribute(p,j)
        v.multiplyScalar(1.042/Math.hypot(v.x/size[0],v.y/size[1],v.z/size[2]))
        p.setXYZ(j,v.x,v.y,v.z)
        v.set(v.x/size[0]**2,v.y/size[1]**2,v.z/size[2]**2).normalize()
        n.setXYZ(j,v.x,v.y,v.z)
      }
      this.add(trim,g.rotateX(pitch).translate(...center))
    }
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
    return this.weld(this.take(),parent,name,material)
  }

  // For machine-parts.ts, which finishes the same shapes its own way.
  protected take() {
    return this.shapes.splice(0)
  }
  protected weld(shapes:T.BufferGeometry[],parent:T.Group,name:string,material:T.Material) {
    const mesh=new T.Mesh(mergeGeometries(shapes),material)
    mesh.name=name
    parent.add(mesh)
    return mesh
  }
}
