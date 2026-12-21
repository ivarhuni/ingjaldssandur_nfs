import * as T from 'three'
import type { MarkPoint } from '../cutscene-set'
import type { FieldContext } from '../field'
import { snagabretti } from '../saga-props-a2'
import { Parts, pivot } from '../story-machinery-parts'
import type { VehicleModel } from '../types'
import { hash } from './hall-day-set'
import { Glows } from './night-lights'

// Brekka on a day of haymaking: grass that nobody has cut yet, a gate with
// three red tractors in it, and what each of them drags behind. The farm
// itself belongs to the world.
const smooth=T.MathUtils.smoothstep

/** How far into the opening of chapter 3 somebody watched, in seconds. A line
    that was skipped is still owed to them when the mowing starts. */
export const opening={watched:0}

export interface TallGrass { mesh:T.Mesh, frame(t:number,eye:T.Vector3):void }
/**
 * Uncut hay along a line, thick near it and thinner out to the sides. It
 * leans in the wind, and it lies down under a lens that flies over it.
 */
export function tallGrass(ground:(x:number,z:number)=>number,from:readonly [number,number],to:readonly [number,number],
  {count=5200,half=8.5,high=.74}:{count?:number,half?:number,high?:number}={}):TallGrass {
  const blades=5, one:number[]=[], bend:number[]=[], index:number[]=[]
  for(let b=0;b<blades;b++) {
    const a=b*2.4+.3, r=.05+.17*hash(b+1), lean=.09+.2*hash(b+5), h=.62+.38*hash(b+9), w=.012+.006*hash(b+3), c=Math.cos(a), s=Math.sin(a), at=one.length/3
    // Three levels and a tip: a blade that curves over under its own seeds.
    for(const [u,k] of [[0,1],[.42,.85],[.78,.55]] as const)for(const side of [-1,1]) {
      const out=r+lean*u*u
      one.push(c*out-s*side*w*k,h*u,s*out+c*side*w*k);bend.push(u,b/blades)
    }
    one.push(c*(r+lean),h,s*(r+lean));bend.push(1,b/blades)
    index.push(at,at+1,at+2,at+1,at+3,at+2,at+2,at+3,at+4,at+3,at+5,at+4,at+4,at+5,at+6)
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(one,3))
  g.setAttribute('blade',new T.Float32BufferAttribute(bend,2))
  g.setIndex(index)
  const dx=to[0]-from[0], dz=to[1]-from[1], length=Math.hypot(dx,dz), place:number[]=[], look:number[]=[]
  for(let i=0;i<count;i++) {
    // Even along the line, bunched towards it across.
    const u=(i+hash(i+.7))/count, wide=(hash(i+.13)*2-1), across=half*Math.sign(wide)*Math.abs(wide)**1.35
    const x=from[0]+dx*u-dz/length*across, z=from[1]+dz*u+dx/length*across
    const patch=.5+.5*Math.sin(x*.21+1.7*Math.sin(z*.13)), k=high*(.62+.5*hash(i+.41)+.2*patch)*(1-.35*Math.abs(wide)**4)
    place.push(x,ground(x,z)-.03,z,hash(i+.9)*6.283)
    look.push(k,patch*.6+hash(i+.27)*.4)
  }
  g.setAttribute('place',new T.InstancedBufferAttribute(new Float32Array(place),4))
  g.setAttribute('look',new T.InstancedBufferAttribute(new Float32Array(look),2))
  g.instanceCount=count
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{time:{value:0},eye:{value:new T.Vector3(0,-90,0)}},
    vertexShader:`
      uniform float time;uniform vec3 eye;
      attribute vec2 blade,look;attribute vec4 place;
      varying float tall,dry,shade;varying vec3 way;
      void main(){
        float c=cos(place.w),s=sin(place.w),u=blade.x;
        vec3 p=vec3(position.x*c-position.z*s,position.y*look.x,position.x*s+position.z*c);
        vec3 root=place.xyz;
        float wave=sin(time*1.7-root.x*.33-root.z*.21)+.5*sin(time*3.1+root.x*.9+place.w);
        vec2 wind=vec2(.13,.06)*(1.1+wave)*u*u;
        // The air under the lens presses it flat and away.
        vec2 off=root.xz-eye.xz;float d=length(off),low=1.-smoothstep(.6,3.4,d);
        wind+=off/max(d,.12)*low*.72*u;
        p.xz+=wind;
        p.y*=1.-.62*low*u-.12*dot(wind,wind);
        vec4 q=vec4(root+p,1.);
        way=q.xyz-cameraPosition;
        tall=u;dry=look.y;shade=.8+.2*sin(place.w*3.);
        gl_Position=projectionMatrix*viewMatrix*q;
      }`,
    fragmentShader:`
      varying float tall,dry,shade;varying vec3 way;
      void main(){
        // Lit from behind by a sun nine degrees up in the north-west.
        vec3 sun=normalize(vec3(-.608,.157,-.778));
        float through=pow(max(0.,dot(normalize(way),sun)),3.);
        vec3 deep=vec3(.035,.05,.016),green=vec3(.16,.2,.045),straw=vec3(.56,.4,.12);
        vec3 c=mix(deep,mix(green,straw,.25+.65*dry),smoothstep(0.,.95,tall));
        c*=shade*(.62+.5*tall);
        c+=vec3(1.,.55,.16)*through*tall*tall*(.32+.4*dry);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`})
  const mesh=new T.Mesh(g,material)
  mesh.name='Túnið · síðhært'
  mesh.frustumCulled=false
  return {mesh,frame(t,eye) {material.uniforms.time.value=t;(material.uniforms.eye.value as T.Vector3).copy(eye)}}
}

/** Two white posts and two leaves that stand open. The mark is the middle of the way through, facing out. */
export function farmGate(ground:(x:number,z:number)=>number,{x,z,yaw}:MarkPoint,half=6.1) {
  const root=new T.Group()
  root.name='Hliðið á Brekku'
  const c=Math.cos(yaw), s=Math.sin(yaw)
  for(const side of [-1,1]) {
    const px=x+side*half*c, pz=z+side*half*s, post=pivot(root,'Hliðstólpi',px,ground(px,pz),pz), p=new Parts()
    post.rotation.y=Math.PI-yaw
    p.box(0xf1ecdc,[.24,1.75,.24],[0,.8,0],.02);p.box(0xd84a34,[.3,.09,.3],[0,1.7,0],.02);p.box(0xf1ecdc,[.2,.1,.2],[0,1.79,0],.02)
    for(const y of [.35,1.2])p.box(0x27333b,[.27,.07,.27],[0,y,0],.01)
    p.finish(post,'Hliðstólpi',new T.MeshLambertMaterial({vertexColors:true}))
    // The leaf is swung right back, so it runs away from whoever comes through.
    const leaf=pivot(post,'Hliðgrind',0,0,-.14), q=new Parts(), long=2.9
    for(const y of [.3,.58,.86,1.14])q.box(0xe9e3d1,[.05,.09,long],[0,y,-long/2],.012)
    for(const u of [.06,long/2,long-.06])q.box(0xe9e3d1,[.06,1.04,.08],[0,.72,-u],.012)
    q.bar(0xe9e3d1,.03,[0,.3,-.08],[0,1.14,-long+.08],6)
    leaf.rotation.y=-side*.5
    q.finish(leaf,'Hliðgrind · fjalir',new T.MeshLambertMaterial({vertexColors:true}))
  }
  return root
}

/** The amber lamp on a cab roof. flash(0..1) is how bright it is now. */
export function roofBeacon(model:VehicleModel,height:number,ahead=-.72) {
  const p=new Parts(), root=new T.Group()
  root.name='Snúningsljós'
  root.position.set(0,height,ahead*-1)
  p.bar(0x20262c,.1,[0,-.02,0],[0,.04,0],14)
  p.finish(root,'Snúningsljós · fótur',new T.MeshLambertMaterial({vertexColors:true}))
  const glass=new T.MeshBasicMaterial({color:0x7a3a10,toneMapped:false})
  const dome=new T.Mesh(new T.SphereGeometry(.085,14,8,0,Math.PI*2,0,Math.PI/2).scale(1,1.45,1).translate(0,.04,0),glass)
  const glow=new Glows(1,'Snúningsljós · bjarmi')
  glow.add(0xff9a2c,1.35,.004,0,.12,0,0,.8)
  root.add(dome,glow.mesh)
  model.lamps.frame.add(root)
  const cold=new T.Color(0x7a3a10), hot=new T.Color(0xffc062)
  return (level:number)=>{glass.color.lerpColors(cold,hot,Math.min(1,level));glow.dim(0,.95*level)}
}

/** What each neighbour has behind the tractor, high on the three-point hitch. */
export function implement(model:VehicleModel,kind:'rake'|'bale'|'wrap') {
  const root=new T.Group(), p=new Parts(), z=2.35
  root.name='Tæki · '+kind
  p.box(0x2b3238,[1.1,.1,.1],[0,.78,z-.34],.02)
  for(const s of [-1,1])p.bar(0x2b3238,.035,[s*.42,.6,z-.75],[s*.42,.8,z-.34],8)
  if(kind==='rake') {
    p.bar(0xf2b632,.05,[-1.72,.98,z],[1.72,.98,z],8)
    for(let i=0;i<4;i++) {
      const x=(i-1.5)*1.02, at=(g:T.BufferGeometry)=>g.rotateY(.5).translate(x,1.12,z+.05)
      p.add(0xf2b632,at(new T.TorusGeometry(.56,.022,6,26)));p.add(0xf2b632,at(new T.TorusGeometry(.17,.03,6,14)))
      for(let k=0;k<18;k++) {
        const a=k*Math.PI/9, tine=new T.CylinderGeometry(.008,.014,.66,4).translate(0,.4,0).rotateZ(a+.18)
        p.add(k%2?0xd7dde0:0xf2b632,at(tine))
      }
    }
  } else {
    const wrapped=kind==='wrap', roll=new T.CylinderGeometry(.68,.68,1.24,26,1).rotateZ(Math.PI/2).translate(0,1.36,z+.2)
    p.add(wrapped?0xf7f6ee:0xd9b04e,roll)
    for(let i=0;i<(wrapped?7:9);i++)p.add(wrapped?0xdfe4e2:0xb98a30,new T.TorusGeometry(.685,wrapped?.008:.014,5,28).rotateY(Math.PI/2).translate((i/(wrapped?6:8)-.5)*1.16,1.36,z+.2))
    for(const s of [-1,1])for(let i=1;i<4;i++)p.add(wrapped?0xe6e9e4:0xc49a3c,new T.TorusGeometry(.17*i,.012,5,24).rotateY(Math.PI/2).translate(s*.625,1.36,z+.2))
    for(const s of [-1,1])p.bar(0x2b3238,.04,[s*.4,.72,z-.3],[s*.4,.7,z+.75],8)
  }
  p.finish(root,'Tæki · smíði',new T.MeshLambertMaterial({vertexColors:true}))
  model.lamps.frame.add(root)
  return root
}

/** The column of the wheel that left with the painted driver would float in front of his face. Returns what puts it back. */
export function withoutColumn(model:T.Object3D) {
  const back:(()=>void)[]=[], line=new T.Line3(new T.Vector3(0,1.54,.084),new T.Vector3(0,1.743,.414)), p=new T.Vector3(), q=new T.Vector3()
  model.traverse(o=>{
    if(!(o instanceof T.Mesh)||o.name!=='Graphite'||!o.geometry.index)return
    const whole=o.geometry as T.BufferGeometry, at=whole.attributes.position, index=whole.index!, kept:number[]=[]
    const column=Array.from({length:at.count},(_,i)=>line.closestPointToPoint(p.fromBufferAttribute(at,i),true,q).distanceTo(p)<.047)
    for(let i=0;i<index.count;i+=3) {
      const corner=[index.getX(i),index.getX(i+1),index.getX(i+2)]
      if(!corner.every(k=>column[k]))kept.push(...corner)
    }
    if(kept.length===index.count)return
    // Everything but the index is shared with the tractor that drives on afterwards.
    const rest=new T.BufferGeometry()
    for(const [name,value] of Object.entries(whole.attributes))rest.setAttribute(name,value)
    rest.setIndex(kept)
    rest.boundingSphere=whole.boundingSphere
    o.geometry=rest
    back.push(()=>{o.geometry=whole})
  })
  return ()=>back.splice(0).forEach(put=>put())
}
/** The wheel of the old Massey, wide enough for two of him. It stands where the toolkit puts Aron's hands. */
export function boysWheel() {
  const root=new T.Group(), p=new Parts(), r=.2
  root.name='Stýrið'
  const wheel=pivot(root,'Stýri',0,.75,.26)
  wheel.rotation.x=-.65
  p.add(0x14181f,new T.TorusGeometry(r,.0165,10,40))
  p.bar(0x14181f,.036,[0,0,-.012],[0,0,.022],16);p.bar(0xc9d0d4,.02,[0,0,-.02],[0,0,-.012],14)
  for(let i=0;i<3;i++){const a=Math.PI/2+i*Math.PI*2/3;p.bar(0xb8c2c8,.0085,[0,0,.004],[r*Math.cos(a),r*Math.sin(a),0],8)}
  p.finish(wheel,'Stýri · hringur',new T.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.42}))
  const column=new Parts()
  column.bar(0x20262c,.022,[0,.745,.27],[0,.42,.52],10)
  column.finish(root,'Stýri · leggur',new T.MeshLambertMaterial({vertexColors:true}))
  return {root,turn(a:number) {wheel.rotation.set(-.65,0,0);wheel.rotateZ(a)}}
}

/** Snagabrettið on the long wall of the barn, where the mark is. */
export function brekkaBoard(ctx:Pick<FieldContext,'ground'>,{x,z,yaw}:MarkPoint,height=1.55) {
  const board=snagabretti()
  board.root.position.set(x,ctx.ground(x,z)+height,z)
  board.root.rotation.y=Math.PI-yaw
  return board
}

/** An even swell and fall, for a lamp that turns: 0 to 1, `per` times a second. */
export const beat=(age:number,per=1.5)=>age<0?0:smooth(Math.cos(age*per*Math.PI*2),.1,.95)
