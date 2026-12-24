import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { HeroId } from './story-acting'
import { cream, Figure, ink, red } from './story-figure'
import { suits, type SuitId } from './story-suits'

// What Aron and afi hold or wear while they act. Every part is built with the
// heroes and hidden, so a scene never waits for a shader when a torch comes on.

/** A big yellow hand torch. Its barrel runs along +y and the lens is at the top. */
export function heroTorch(material:T.Material,size:number) {
  const f=new Figure(material,true), root=new T.Group()
  root.name='Torch'
  root.scale.setScalar(size)
  const rubber=0x1d232d, shell=0xffc21f
  f.of('wet',()=>{
    f.loft(shell,[[-7.6,2.5,2.5],[-7,2.95,2.95],[5.2,2.95,2.95],[7.4,3.5,3.5],[10,5.3,5.3],[12.4,5.5,5.5]],0,20)
    f.loft(rubber,[[-8.6,2.2,2.2],[-8.2,3.1,3.1],[-6.4,3.2,3.2],[-6.2,2.9,2.9]],0,20)
    for(const y of [-3.6,-1.8,0,1.8])f.loft(rubber,[[y-.45,2.9,2.9],[y-.3,3.16,3.16],[y+.3,3.16,3.16],[y+.45,2.9,2.9]],0,20)
    f.loft(rubber,[[11.6,5.4,5.4],[11.9,5.95,5.95],[13.2,5.95,5.95],[13.5,5.4,5.4],[13.4,4.9,4.9],[12.6,4.7,4.7]],0,20)
  })
  f.loft(0xd9e2ea,[[9.6,1.4,1.4],[12.7,4.8,4.8]],0,20)
  f.joint(root,'Torch body')
  f.oval(red,0,0,0,.95,1.5,.55,0,10)
  const button=f.joint(root,'Torch button',0,4.9,-3.05)
  const lens=new T.Group()
  lens.name='Torch lens'
  lens.position.y=12.8
  lens.rotation.x=-Math.PI/2
  root.add(lens)
  const disc=(r:number,hex:number,name:string)=>{
    const mesh=new T.Mesh(new T.CircleGeometry(r,24),new T.MeshBasicMaterial({color:hex,toneMapped:false}))
    mesh.name=name
    lens.add(mesh)
    return mesh
  }
  const dark=disc(4.75,0x8fa2b4,'Torch glass'), lit=disc(4.75,0xfff4cf,'Torch light')
  // Additive blending sees both sides of the cone. Put the density in alpha
  // so converting the colour for the display cannot turn the beam solid.
  const long=300, beam=new T.Mesh(new T.CylinderGeometry(68,4.4,long,28,10,true).translate(0,long/2,0).rotateX(Math.PI/2),new T.ShaderMaterial({
    vertexShader:'varying vec3 n;varying vec3 v;varying float d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;d=position.z/'+long.toFixed(1)+';gl_Position=projectionMatrix*p;}',
    fragmentShader:`varying vec3 n;varying vec3 v;varying float d;
void main(){
  float edge=pow(abs(dot(normalize(n),normalize(v))),2.4);
  float reach=1.-d;
  float mist=.13*reach*reach+.18*exp(-22.*d);
  gl_FragColor=vec4(1.,.86,.56,edge*mist);
  #include <colorspace_fragment>
}`,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
  }))
  beam.name='Torch beam'
  beam.renderOrder=4
  lens.add(beam)
  root.visible=false
  return {root,lens,show(on:boolean,press:number) {
    lit.visible=beam.visible=on
    dark.visible=!on
    button.position.z=-3.05+.5*press
  }}
}

/** A cup of cocoa with a white band, as they stand by the guitar on the drawn page. It stands along +y, its handle away from the palm. */
export function heroCup(material:T.Material,tint:number,size:number) {
  const f=new Figure(material,true), root=new T.Group()
  root.name='Cup'
  root.scale.setScalar(size)
  f.of('wet',()=>{
    f.loft(tint,[[-4.5,.1,.1],[-4.45,3.3,3.3],[-4.1,3.6,3.6],[4.3,4,4],[4.6,3.85,3.85],[4.5,3.5,3.5],[3.3,3.4,3.4]],0,20)
    f.loft(cream,[[-1.2,3.7,3.7],[-1.1,3.86,3.86],[1.3,3.98,3.98],[1.4,3.8,3.8]],0,20)
    f.add(tint,new T.TorusGeometry(2.3,.62,8,16).rotateY(Math.PI/2).translate(0,0,4.6))
    f.loft(0x6b3d26,[[3.4,3.5,3.5],[3.5,.1,.1]],0,20)
  })
  f.joint(root,'Cup of cocoa')
  root.position.set(0,.6*size,1.5*size)
  root.visible=false
  return root
}

/** A stick of chalk. It runs along +y from the pinch and draws with its top, 4 cm out. */
export function heroChalk(material:T.Material) {
  const f=new Figure(material,true), root=new T.Group()
  root.name='Chalk'
  f.loft(0xfbfaf2,[[-2.2,.02,.02],[-2.15,.72,.72],[3.5,.66,.66],[3.95,.4,.4],[4,.02,.02]],0,10)
  f.joint(root,'Chalk stick')
  root.visible=false
  return root
}

/** The car key on a ring with a small woollen sheep. The blade runs along +y. */
export function heroKey(material:T.Material) {
  const f=new Figure(material,true), root=new T.Group()
  root.name='Car key'
  f.of('wet',()=>{
    f.loft(0xc7ced4,[[1.2,.42,.14],[5.2,.42,.14],[5.8,.16,.1]],0,8)
    for(const y of [2.6,3.3,4.3])f.oval(0xaab3ba,.42,y,0,.16,.24,.1,0,6)
    f.loft(ink,[[-2.4,.5,.4],[-2,1.25,.62],[.6,1.25,.62],[1.3,.7,.45]],0,12)
  })
  f.add(0xd8dde2,new T.TorusGeometry(.8,.13,6,14).translate(0,-3,0))
  f.joint(root,'Key')
  f.line(cream,.14,[0,0,0],[0,-1.4,.1])
  f.oval(0xf6f0e2,0,-2.9,0,1.5,1.2,1.15,0,10)
  f.oval(0x2a2a30,1.35,-2.6,.1,.62,.66,.58,0,8)
  for(const x of [-.7,.6])f.line(0x2a2a30,.18,[x,-3.7,.2],[x,-4.6,.2])
  const charm=f.joint(root,'Key sheep',0,-3.6,0)
  root.visible=false
  return {root,charm}
}

// A hat is an egg round the head, cut by a brim that rises over the brow and
// drops over the ears. Head units: the origin is the top of the neck.
export type HatShape={cy:number,cz:number,rx:number,ry:number,rz:number,front:number,slope:number,ears:number}
export const hats:Record<HeroId,HatShape>={
  aron:{cy:17,cz:-.7,rx:15.9,ry:19.6,rz:16.3,front:18.6,slope:.42,ears:7},
  joi:{cy:15.2,cz:-1,rx:15.8,ry:19.4,rz:16.2,front:17.6,slope:.42,ears:6.4},
}
export const brimAt=({front,slope,ears,rx}:HatShape,x:number,z:number)=>front+slope*z-ears*(x/rx)**2
export function heroHat(material:T.Material,who:HeroId,id:SuitId) {
  const shape=hats[who], {cy,cz,rx,ry,rz}=shape, kit=suits[id]
  const [base,band,mark,puff]=who==='aron'?[kit.body,kit.stripe,kit.trim,cream]:[0x24344f,cream,red,red]
  const f=new Figure(material,true), root=new T.Group()
  root.name='Woolly hat'
  const point=(theta:number,phi:number,out:number)=>{
    const r=1+out/16, s=Math.sin(phi)
    return new T.Vector3(rx*r*s*Math.sin(theta),cy+ry*r*Math.cos(phi),cz+rz*r*s*Math.cos(theta))
  }
  // Where the brim crosses the egg on each side.
  const low=(theta:number)=>{
    let a=.2, b=Math.PI*.95
    for(let i=0;i<24;i++) {
      const m=(a+b)/2, p=point(theta,m,0)
      if(p.y>brimAt(shape,p.x,p.z))a=m
      else b=m
    }
    return a
  }
  const tints=[base,band,mark].map(hex=>new T.Color(hex)), deep=new T.Color(base).multiplyScalar(.72), c=new T.Color()
  const columns=96, v=new T.Vector3()
  // Every stitch has one colour of its own, as in a real knitted hat.
  const knit=(rows:number,at:(theta:number,v:number)=>T.Vector3,tint:(theta:number,v:number)=>T.Color)=>{
    const net=new T.BufferGeometry(), points:number[]=[], faces:number[]=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<columns;i++)points.push(...at(2*Math.PI*i/columns,j/rows).toArray())
    const corner=(i:number,j:number)=>j*columns+i%columns
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)faces.push(corner(i,j),corner(i+1,j),corner(i,j+1),corner(i,j+1),corner(i+1,j),corner(i+1,j+1))
    net.setAttribute('position',new T.Float32BufferAttribute(points,3))
    net.setIndex(faces)
    fastNormals(net)
    const position:number[]=[], normal:number[]=[], index:number[]=[], colour:number[]=[]
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++) {
      const a=position.length/3, k=tint(2*Math.PI*(i+.5)/columns,(j+.5)/rows)
      for(const c of [corner(i,j),corner(i+1,j),corner(i,j+1),corner(i+1,j+1)]) {
        position.push(...v.fromBufferAttribute(net.attributes.position,c).toArray())
        normal.push(...v.fromBufferAttribute(net.attributes.normal,c).toArray())
        colour.push(k.r,k.g,k.b)
      }
      index.push(a,a+1,a+2,a+2,a+1,a+3)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
    g.setIndex(index)
    const color=f.add(0xffffff,g).attributes.color
    for(let i=0;i<color.count;i++)color.setXYZ(i,colour[3*i],colour[3*i+1],colour[3*i+2])
  }
  // The crown, with a row of knitted diamonds above the cuff.
  knit(26,(theta,v)=>point(theta,T.MathUtils.lerp(low(theta),.02,v),.12*Math.cos(theta*24)),(theta,v)=>{
    // Nine rows of the pattern: one plain row on each side of seven of diamonds.
    const row=Math.round(v*26-.5)-11, u=theta*12/(2*Math.PI)%1
    if(Math.abs(row)<5)c.copy(Math.abs(2*u-1)<1.05-Math.abs(row)/4?tints[2]:tints[1])
    else c.copy(tints[0]).lerp(deep,.35*(.5-.5*Math.cos(theta*24)))
    return c
  })
  // A turned-up ribbed cuff.
  knit(8,(theta,v)=>{
    const a=Math.PI*(v*1.25-.12), edge=low(theta), thick=1.5*Math.sin(Math.max(0,Math.min(Math.PI,a)))**.45
    return point(theta,edge+.02-.24*v,thick+.14*Math.cos(theta*40))
  },theta=>c.copy(tints[0]).lerp(deep,.55*(.5-.5*Math.cos(theta*40))))
  const ball=new T.SphereGeometry(1,16,12), q=ball.attributes.position
  for(let i=0;i<q.count;i++) {
    const r=4.1*(1+.07*Math.sin(q.getX(i)*9)*Math.sin(q.getY(i)*8+1)*Math.sin(q.getZ(i)*9+2))
    q.setXYZ(i,q.getX(i)*r,q.getY(i)*r+cy+ry+2.6,q.getZ(i)*r+cz-.6)
  }
  fastNormals(ball)
  f.add(puff,ball)
  f.joint(root,'Woolly hat knit')
  root.visible=false
  return root
}
