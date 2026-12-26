import * as T from 'three'
import { footprint } from './snow-press'

// The kit behind everybody who acts in the story beside Aron Máni and Jói afi.
// A figure is one skinned mesh, so it costs one draw and one shadow draw
// however many joints move. Geometry is written in centimetres above the soles,
// facing +Z with the figure's left hand on +X, and scaled once when it is built.
export type P=readonly [x:number,y:number,z:number]
export type Hoop={y:number, rx:number, rz:number, x?:number, z?:number}
export type Tint=number|((column:number,row:number)=>number)
export type Weight<J>=readonly (readonly [J,number])[]
export type Bind<J>=J|((x:number,y:number,z:number)=>Weight<J>)

const {smoothstep,clamp}=T.MathUtils

/** Blend from one joint to the next over a band of height, for elbows, knees and waists. */
export const blend=<J>(below:J,above:J,from:number,to:number)=>(_:number,y:number):Weight<J>=>{
  const w=smoothstep(y,from,to)
  return [[below,1-w],[above,w]]
}
/** Evenly spaced column angles in degrees, the first one facing forward. */
export const columns=(n:number)=>Array.from({length:n},(_,i)=>i*360/n)

/** Collects surfaces. Each face carries its own flat tint, as on the driver cards, over smooth normals. */
export class Sculpt<J extends string> {
  private readonly position:number[]=[]
  private readonly normal:number[]=[]
  private readonly color:number[]=[]
  private readonly skinIndex:number[]=[]
  private readonly skinWeight:number[]=[]
  private readonly index:number[]=[]
  /** Pieces of the head are drawn around its pivot: everything added is scaled and moved by these. */
  origin:P=[0,0,0]
  size=1
  constructor(readonly joints:readonly J[]) {}

  get triangles() { return this.index.length/3 }

  /** tones shade each point on top of its faces' tints, for the hollows between curls. */
  surface(points:readonly P[],faces:readonly (readonly [number,number,number,number])[],bind:Bind<J>,tones?:readonly number[]) {
    const {origin:[ox,oy,oz],size}=this
    const at=points.map(([x,y,z])=>new T.Vector3(ox+size*x,oy+size*y,oz+size*z))
    const normals=points.map(()=>new T.Vector3()), u=new T.Vector3(), v=new T.Vector3()
    for(const [a,b,c] of faces) {
      u.subVectors(at[b],at[a]).cross(v.subVectors(at[c],at[a]))
      for(const i of [a,b,c])normals[i].add(u)
    }
    const made=new Map<string,number>(), tint=new T.Color()
    for(const [a,b,c,hex] of faces)for(const i of [a,b,c]) {
      const key=i+':'+hex
      let vertex=made.get(key)
      if(vertex===undefined) {
        vertex=this.position.length/3
        made.set(key,vertex)
        const p=at[i], n=normals[i].normalize()
        this.position.push(p.x,p.y,p.z)
        this.normal.push(n.x,n.y,n.z)
        tint.setHex(hex).multiplyScalar(tones?.[i]??1)
        this.color.push(tint.r,tint.g,tint.b)
        const weights=typeof bind==='function'?bind(p.x,p.y,p.z):[[bind,1]] as Weight<J>
        for(let k=0;k<4;k++) {
          this.skinIndex.push(weights[k]?this.joints.indexOf(weights[k][0]):0)
          this.skinWeight.push(weights[k]?.[1]??0)
        }
      }
      this.index.push(vertex)
    }
  }

  /** Cross sections stacked along Y. A row of tints sits between two hoops, a column between two angles. */
  loft(hoops:readonly Hoop[],angles:readonly number[],tint:Tint,bind:Bind<J>,caps:'both'|'top'|'bottom'|'none'='both',wobble?:(angle:number,row:number)=>number) {
    const n=angles.length, points:P[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    hoops.forEach(({y,rx,rz,x=0,z=0},row)=>{
      for(const deg of angles) {
        const a=deg*Math.PI/180, k=1+(wobble?.(deg,row)??0)
        points.push([x+rx*k*Math.sin(a),y,z+rz*k*Math.cos(a)])
      }
    })
    for(let row=0;row+1<hoops.length;row++)for(let i=0;i<n;i++) {
      const a=row*n+i, b=row*n+(i+1)%n, hex=shade(i,row)
      faces.push([a,b,a+n,hex],[b,b+n,a+n,hex])
    }
    const cap=(row:number,top:boolean)=>{
      const {y,x=0,z=0}=hoops[row], centre=points.push([x,y,z])-1
      for(let i=0;i<n;i++) {
        const a=row*n+i, b=row*n+(i+1)%n, hex=shade(i,Math.min(row,hoops.length-2))
        faces.push(top?[centre,a,b,hex]:[centre,b,a,hex])
      }
    }
    if(caps==='both'||caps==='bottom')cap(0,false)
    if(caps==='both'||caps==='top')cap(hoops.length-1,true)
    this.surface(points,faces,bind)
  }

  ball([x,y,z]:P,[rx,ry,rz]:P,tint:Tint,bind:Bind<J>,sides=8,rows=4) {
    const hoops=Array.from({length:rows-1},(_,i):Hoop=>{
      const a=Math.PI*((i+1)/rows-.5)
      return {y:y+ry*Math.sin(a),rx:rx*Math.cos(a),rz:rz*Math.cos(a),x,z}
    })
    // The poles sit on the true surface, not on the first ring.
    const n=sides, points:P[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    for(const h of hoops)for(const deg of columns(n)) {
      const a=deg*Math.PI/180
      points.push([x+h.rx*Math.sin(a),h.y,z+h.rz*Math.cos(a)])
    }
    const low=points.push([x,y-ry,z])-1, high=points.push([x,y+ry,z])-1, last=(rows-2)*n
    for(let i=0;i<n;i++) {
      const j=(i+1)%n
      faces.push([low,j,i,shade(i,0)],[high,last+i,last+j,shade(i,rows-1)])
      for(let r=0;r+2<rows;r++) {
        const a=r*n+i, b=r*n+j
        faces.push([a,b,a+n,shade(i,r+1)],[b,b+n,a+n,shade(i,r+1)])
      }
    }
    this.surface(points,faces,bind)
  }

  /** A swept lock, strap or limb: one [width, depth] per point, zero for a pointed tip. */
  tube(path:readonly P[],section:readonly (readonly [number,number])[],tint:Tint,bind:Bind<J>,sides=4,out:P=[0,0,1]) {
    const line=path.map(p=>new T.Vector3(...p)), ref=new T.Vector3(...out)
    const points:P[]=[], rows:number[][]=[], faces:[number,number,number,number][]=[]
    const along=new T.Vector3(), side=new T.Vector3(), face=new T.Vector3(), v=new T.Vector3()
    line.forEach((p,i)=>{
      along.subVectors(line[Math.min(line.length-1,i+1)],line[Math.max(0,i-1)]).normalize()
      side.crossVectors(along,ref).normalize()
      face.crossVectors(side,along)
      const [w,d]=section[i]
      if(!w&&!d) {rows.push(Array(sides).fill(points.push([p.x,p.y,p.z])-1)); return}
      rows.push(Array.from({length:sides},(_,k)=>{
        const a=2*Math.PI*(k+.5)/sides
        v.copy(p).addScaledVector(side,w*Math.cos(a)).addScaledVector(face,d*Math.sin(a))
        return points.push([v.x,v.y,v.z])-1
      }))
    })
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    const add=(a:number,b:number,c:number,hex:number)=>{if(a!==b&&b!==c&&a!==c)faces.push([a,b,c,hex])}
    for(let r=0;r+1<rows.length;r++)for(let i=0;i<sides;i++) {
      const j=(i+1)%sides, hex=shade(i,r)
      add(rows[r][i],rows[r+1][i],rows[r][j],hex)
      add(rows[r][j],rows[r+1][i],rows[r+1][j],hex)
    }
    for(const [row,flip] of [[rows[0],false],[rows.at(-1)!,true]] as const)for(let i=1;i+1<sides;i++)
      if(flip)add(row[0],row[i+1],row[i],shade(i,rows.length-2))
      else add(row[0],row[i],row[i+1],shade(i,0))
    this.surface(points,faces,bind)
  }

  /** A flat ribbon over a surface: the path and its width are in that surface's own coordinates. */
  ribbon(on:(u:number,v:number)=>P,path:readonly (readonly [number,number])[],width:number|readonly number[],tint:number,bind:Bind<J>) {
    const points:P[]=[], faces:[number,number,number,number][]=[]
    path.forEach(([u,v],i)=>{
      const a=path[Math.max(0,i-1)], b=path[Math.min(path.length-1,i+1)]
      const du=b[0]-a[0], dv=b[1]-a[1], l=Math.hypot(du,dv)||1, w=(typeof width==='number'?width:width[i])/2
      points.push(on(u-dv/l*w,v+du/l*w),on(u+dv/l*w,v-du/l*w))
      if(i)faces.push([2*i-2,2*i-1,2*i,tint],[2*i-1,2*i+1,2*i,tint])
    })
    this.surface(points,faces,bind)
  }

  /** A convex patch over a surface, fanned from its centre. */
  plate(on:(u:number,v:number)=>P,outline:readonly (readonly [number,number])[],tint:number,bind:Bind<J>) {
    const n=outline.length, mean=(k:0|1)=>outline.reduce((sum,p)=>sum+p[k],0)/n
    this.surface([on(mean(0),mean(1)),...outline.map(([u,v])=>on(u,v))],
      outline.map((_,i)=>[0,i+1,(i+1)%n+1,tint]as const),bind)
  }

  geometry(scale=.01) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.position.map(v=>v*scale),3))
    geometry.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.skinIndex,4))
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(this.skinWeight,4))
    geometry.setIndex(this.index)
    return geometry
  }
  /** The finished rig. rest holds each joint's place in the centimetres the parts were drawn in. */
  build(name:string,material:T.Material,rest:Readonly<Record<J,P>>,scale=.01) {
    return new SkinRig(name,this.geometry(scale),material,this.joints,rest,scale)
  }
}

/** Joints stand side by side under the root: the poser works out each one in the figure's own frame. */
export class SkinRig<J extends string> {
  readonly root=new T.Group()
  readonly mesh:T.SkinnedMesh
  readonly bones={} as Record<J,T.Bone>
  readonly rest={} as Record<J,T.Vector3>
  private readonly one=new T.Vector3(1,1,1)
  constructor(name:string,geometry:T.BufferGeometry,material:T.Material,joints:readonly J[],rest:Readonly<Record<J,P>>,scale:number) {
    this.root.name=name
    const list=joints.map(joint=>{
      const bone=this.bones[joint]=new T.Bone()
      bone.name=joint
      bone.matrixAutoUpdate=false
      this.rest[joint]=new T.Vector3(...rest[joint]).multiplyScalar(scale)
      bone.position.copy(this.rest[joint])
      bone.updateMatrix()
      this.root.add(bone)
      return bone
    })
    const skeleton=new T.Skeleton(list,joints.map(j=>new T.Matrix4().makeTranslation(this.rest[j].clone().negate())))
    this.mesh=this.skin(name+' · figure',geometry,material,skeleton)
    geometry.addEventListener('dispose',()=>skeleton.dispose())
  }
  /** Another layer on the same joints, such as a costume that can be shown by itself. */
  layer(name:string,geometry:T.BufferGeometry,material:T.Material) {
    return this.skin(name,geometry,material,this.mesh.skeleton)
  }
  private skin(name:string,geometry:T.BufferGeometry,material:T.Material,skeleton:T.Skeleton) {
    const mesh=new T.SkinnedMesh(geometry,material)
    mesh.name=name
    mesh.bind(skeleton,new T.Matrix4())
    mesh.castShadow=mesh.receiveShadow=true
    // Room for a raised arm or a leap, whatever the pose of the moment is.
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox!, middle=(min.y+max.y)/2
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,middle,0),(max.y-min.y)*.5+.75)
    mesh.boundingBox=new T.Box3().setFromCenterAndSize(mesh.boundingSphere.center,new T.Vector3().setScalar(2*mesh.boundingSphere.radius))
    this.root.add(mesh)
    return mesh
  }
  set(joint:J,position:T.Vector3,quaternion:T.Quaternion,scale=this.one) {
    const bone=this.bones[joint]
    bone.position.copy(position)
    bone.quaternion.copy(quaternion)
    bone.scale.copy(scale)
    bone.matrix.compose(position,quaternion,scale)
    bone.matrixWorldNeedsUpdate=true
  }
}

// The light on the family's own faces (src/story-actors.ts): the sun wraps
// round, a warm bounce holds in the shade, and a cool rim lifts the outline.
export function castMaterial(fill=1,rim=1) {
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}), bounce={value:new T.Vector2(fill,rim)}
  material.name='Cast'
  material.onBeforeCompile=shader=>{
    shader.uniforms.bounce=bounce
    shader.fragmentShader='uniform vec2 bounce;\n'+shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        'float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 );'))
      .replace('#include <opaque_fragment>',`float facing = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );
outgoingLight = .8 * outgoingLight + diffuseColor.rgb * vec3( .30, .27, .25 ) * bounce.x + pow( 1.0 - facing, 3.0 ) * vec3( .22, .25, .30 ) * bounce.y;
#include <opaque_fragment>`)
  }
  material.customProgramCacheKey=()=>'cast'
  return material
}

/** Soft ground contact for the whole company in one draw. It stays when the shadow map is off. */
export class Contacts {
  readonly mesh:T.InstancedMesh
  private readonly matrix=new T.Matrix4()
  private readonly tilt=new T.Quaternion()
  private readonly turn=new T.Quaternion()
  private readonly normal=new T.Vector3()
  private readonly size=new T.Vector3()
  private readonly at=new T.Vector3()
  private readonly feet:object[]=[]
  constructor(count:number) {
    const g=new T.PlaneGeometry(1.5,1.5,14,14).rotateX(-Math.PI/2)
    const p=g.attributes.position, colors=new T.BufferAttribute(new Float32Array(4*p.count),4)
    for(let i=0;i<p.count;i++) {
      const r=Math.hypot(p.getX(i),p.getZ(i))/.75
      colors.setXYZW(i,.008,.012,.024,.58*Math.exp(-5.2*r*r)*(1-smoothstep(r,.72,1)))
    }
    g.setAttribute('color',colors)
    this.mesh=new T.InstancedMesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),count)
    this.mesh.name='Cast · contact shadows'
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  place(i:number,x:number,z:number,yaw:number,wide:number,long:number,ground:(x:number,z:number)=>number) {
    const reach=.24
    // Both feet down (they are shorter while somebody jumps): snow keeps the print.
    if(long>.36)footprint(this.feet[i]??={},x,ground(x,z),z,yaw)
    this.normal.set(ground(x-reach,z)-ground(x+reach,z),2*reach,ground(x,z-reach)-ground(x,z+reach)).normalize()
    this.tilt.setFromUnitVectors(up,this.normal).multiply(this.turn.setFromAxisAngle(up,yaw))
    this.matrix.compose(this.at.set(x,ground(x,z)+.018,z),this.tilt,this.size.set(wide,1,long))
    this.mesh.setMatrixAt(i,this.matrix)
    this.mesh.instanceMatrix.needsUpdate=true
  }
  hide(i:number) {
    this.mesh.setMatrixAt(i,this.matrix.makeScale(0,0,0))
    this.mesh.instanceMatrix.needsUpdate=true
  }
}

const up=new T.Vector3(0,1,0)
const along=new T.Vector3(), bend=new T.Vector3(), first=new T.Vector3(), second=new T.Vector3()
const ax=new T.Vector3(), ay=new T.Vector3(), az=new T.Vector3(), basis=new T.Matrix4()
/** Two bones from a to a target. forward is +1 for a knee, -1 for an elbow. Returns the joint between them. */
export function limb(from:T.Vector3,to:T.Vector3,upper:number,lower:number,pole:T.Vector3,forward:1|-1,
  upperTurn:T.Quaternion,lowerTurn:T.Quaternion,middle=new T.Vector3()) {
  along.subVectors(to,from)
  const reach=clamp(along.length(),Math.abs(upper-lower)+.001,(upper+lower)*.9995)
  along.normalize()
  bend.copy(pole).addScaledVector(along,-pole.dot(along))
  if(bend.lengthSq()<1e-8)bend.set(0,0,forward).addScaledVector(along,-forward*along.z)
  bend.normalize()
  const a=(upper*upper-lower*lower+reach*reach)/(2*reach), h=Math.sqrt(Math.max(0,upper*upper-a*a))
  middle.copy(from).addScaledVector(along,a).addScaledVector(bend,h)
  first.subVectors(middle,from).normalize()
  second.copy(from).addScaledVector(along,reach).sub(middle).normalize()
  // One hinge axis for both bones, so cloth and knuckles never flip.
  ay.copy(along).negate()
  az.copy(bend).multiplyScalar(forward)
  ax.crossVectors(ay,az).normalize()
  for(const [direction,turn] of [[first,upperTurn],[second,lowerTurn]] as const) {
    ay.copy(direction).negate()
    az.crossVectors(ax,ay)
    turn.setFromRotationMatrix(basis.makeBasis(ax,ay,az))
  }
  return middle
}
