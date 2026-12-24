import * as T from 'three'
import { halves } from '../light-formats'
import { seesThrough } from './panes'
import { paints } from './sunlight'
import { openness, type Pane } from './trim'

// The light inside a cabin, worked out once behind the loading screen. Two
// hundred small shadow maps, one for each direction of the sky, tell every
// point of the trim how much it sees through each window; the sun is then sent
// in from twenty sides, and what it lights lights the rest. While driving a
// point only looks up its own line in this book: the brightness of a window
// and the place of the sun may change with every bend for next to nothing.

/** In place of a line in the book: a thing that stands on the dash, wherever that is. */
export const onDash=-2

/** The windows by the side they are on: ahead, left, right, behind and above. */
export const sides=5
const wide=1024

/** One mesh of trim: still parts throw shade, others only take light. */
export interface Lit { mesh:T.Mesh, still:boolean }

const vertex='void main() { gl_Position = vec4(position.xy,0.,1.); }'
const book=/* glsl */`
  precision highp float; precision highp sampler2D;
  uniform sampler2D points, facings;
  ivec2 line() { return ivec2(gl_FragCoord.xy); }
`

const skyFragment=/* glsl */`
  ${book}
  layout(location = 0) out vec4 four;
  layout(location = 1) out vec4 rest;
  uniform sampler2D nearest; uniform mat4 toMap; uniform vec3 ray; uniform float share, texel;
  ${seesThrough}
  void main() {
    vec3 p = texelFetch(points,line(),0).xyz, n = texelFetch(facings,line(),0).xyz;
    four = rest = vec4(0.);
    float slope = dot(n,ray);
    if (slope <= 0.) return;
    p += n*.004;
    float side, open = throughPane(p,ray,.02,side);
    vec3 at = (toMap*vec4(p,1.)).xyz;
    float free = 0.;
    // A soft edge, or two hundred skies would show as two hundred shadows.
    for (int i = 0; i < 8; i++) {
      float a = float(i)*2.4, r = texel*(1.2+float(i)*.75);
      free += step(at.z-.0032,texture(nearest,at.xy+vec2(cos(a),sin(a))*r).r);
    }
    float light = share*slope*open*free*.125;
    if (side < .5) four.x = light; else if (side < 1.5) four.y = light; else if (side < 2.5) four.z = light; else if (side < 3.5) four.w = light; else rest.x = light;
  }
`
// What the sun sees of the cabin: how brightly it is lit, where it is and which way it faces.
const lampVertex=/* glsl */`
  in vec3 color; out vec3 paint, spot, facing;
  uniform mat4 cabin; uniform vec3 ray;
  void main() {
    vec4 at = cabin*modelMatrix*vec4(position,1.);
    spot = at.xyz; paint = color; facing = normalize(mat3(cabin)*mat3(modelMatrix)*normal);
    if (dot(facing,ray) < 0.) facing = -facing;
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);
  }
`
const lampFragment=/* glsl */`
  precision highp float;
  in vec3 paint, spot, facing;
  layout(location = 0) out vec4 light;
  layout(location = 1) out vec4 place;
  layout(location = 2) out vec4 way;
  uniform vec3 ray;
  ${seesThrough}
  void main() {
    float side, open = throughPane(spot,ray,.006,side);
    float seen = open > .5 ? 1. : 0.;
    light = vec4(paint*seen,seen); place = vec4(spot*seen,1.); way = vec4(normalize(facing)*seen,1.);
  }
`
const gatherFragment=/* glsl */`
  precision highp float; precision highp sampler2D;
  layout(location = 0) out vec4 light;
  layout(location = 1) out vec4 place;
  layout(location = 2) out vec4 way;
  uniform sampler2D lit, spots, ways; uniform float area;
  void main() {
    ivec2 base = ivec2(gl_FragCoord.xy)*12;
    vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
    for (int j = 0; j < 12; j++) for (int i = 0; i < 12; i++) { ivec2 q = base+ivec2(i,j); a += texelFetch(lit,q,0); b += texelFetch(spots,q,0); c += texelFetch(ways,q,0); }
    float k = max(a.a,1.);
    light = vec4(a.rgb*area,a.a); place = vec4(b.xyz/k,1.); way = vec4(c.xyz/k,1.);
  }
`
const bounceFragment=/* glsl */`
  ${book}
  layout(location = 0) out vec4 swing;
  layout(location = 1) out vec4 tint;
  uniform sampler2D lit, spots, ways; uniform vec3 ray; uniform float share;
  void main() {
    vec3 p = texelFetch(points,line(),0).xyz, n = texelFetch(facings,line(),0).xyz, sum = vec3(0.);
    for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
      vec4 a = texelFetch(lit,ivec2(i,j),0);
      if (a.a < .5) continue;
      vec3 to = texelFetch(spots,ivec2(i,j),0).xyz-p, away = texelFetch(ways,ivec2(i,j),0).xyz;
      float far = max(dot(to,to),1e-5); to /= sqrt(far);
      sum += a.rgb*max(0.,dot(n,to))*max(0.,dot(away,-to)+.08)/(far+.025);
    }
    sum *= .3183*share;
    float all = dot(sum,vec3(.3333));
    swing = vec4(all,3.*all*ray); tint = vec4(sum,0.);
  }
`

/** The panes grouped by side, for the shader: which of the five each belongs to. */
export function sideOf(pane:Pane, inside:T.Vector3) {
  const p=pane.map(q=>new T.Vector3(...q)), centre=p.reduce((s,q)=>s.add(q),new T.Vector3()).divideScalar(p.length)
  const n=new T.Vector3().subVectors(p[2],p[0]).cross(new T.Vector3().subVectors(p[3],p[1])).normalize()
  if (n.dot(new T.Vector3().subVectors(centre,inside))<0) n.negate()
  const facing=[-n.z,-n.x,n.x,n.z,n.y*.9]
  return facing.indexOf(Math.max(...facing))
}

// The programs of the bake stay for the next cabin: linking them costs more than running them.
const kitchen=new Map<string,T.Material>()
function tool<M extends T.Material>(key:string, make:()=>M):M {
  let m=kitchen.get(key) as M|undefined
  if (!m) kitchen.set(key,m=make())
  return m
}
/** The same program with other ingredients. */
function serve<M extends T.ShaderMaterial>(m:M, uniforms:Record<string,T.IUniform>) {
  for (const [name,{value}] of Object.entries(uniforms)) (m.uniforms[name]??={value}).value=value
  return m
}

/** Directions spread evenly over a sphere. */
const spread=(i:number,n:number)=>{ const y=1-2*(i+.5)/n, r=Math.sqrt(1-y*y), a=i*2.399963; return new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)) }

export class Daylight {
  /** Ahead, left, right, behind · above · the sun's echo and how it swings with the sun · its colour. */
  readonly pages={ four:{value:null as T.Texture|null}, rest:{value:null as T.Texture|null}, swing:{value:null as T.Texture|null}, tint:{value:null as T.Texture|null} }
  private readonly owned:{dispose():void}[]=[]
  private lines=0

  constructor(private readonly panes:readonly Pane[], private readonly paneUniforms:{panes:{value:T.Vector4[]}, facing:{value:number[]}}, private readonly inside:T.Vector3) {}

  /** Give every point its line, and its corners their shade. root is the cabin's own frame. */
  open(root:T.Object3D, parts:readonly Lit[], renderer?:T.WebGLRenderer) {
    root.updateWorldMatrix(true,true)
    const back=root.matrixWorld.clone().invert(), frame=new T.Matrix4(), turn=new T.Matrix3(), p=new T.Vector3(), n=new T.Vector3()
    this.lines=parts.reduce((sum,{mesh})=>sum+mesh.geometry.attributes.position.count,0)
    if (!this.lines) return
    const high=Math.ceil(this.lines/wide), points=new Float32Array(wide*high*4), facings=new Float32Array(wide*high*4)
    let line=0
    const near=new Nearness(parts.filter(q=>q.still).map(q=>q.mesh),back,this.inside)
    for (const {mesh} of parts) {
      const {position,normal,place}=mesh.geometry.attributes as Record<string,T.BufferAttribute>
      frame.multiplyMatrices(back,mesh.matrixWorld)
      turn.setFromMatrix4(frame)
      for (let i=0;i<position.count;i++,line++) {
        p.fromBufferAttribute(position,i).applyMatrix4(frame).toArray(points,4*line)
        n.fromBufferAttribute(normal,i).applyMatrix3(turn).normalize().toArray(facings,4*line)
        place.setXY(i,line,place.getY(i)*near.shade(p,n))
      }
      place.needsUpdate=true
    }
    if (paints(renderer) && halves) this.bake(renderer,root,parts,points,facings,high)
    else this.reckon(points,facings,high)
  }

  /** Without a screen, or on a driver without floats: the windows by themselves, nothing in between. */
  private reckon(points:Float32Array, facings:Float32Array, high:number) {
    const four=new Float32Array(wide*high*4), rest=new Float32Array(wide*high*4), p=new T.Vector3(), n=new T.Vector3(), seen:number[]=[], side=this.panes.map(q=>sideOf(q,this.inside))
    for (let i=0;i<this.lines;i++) {
      openness(p.fromArray(points,4*i),n.fromArray(facings,4*i),this.panes,seen)
      side.forEach((s,k)=>{ if (s<4) four[4*i+s]+=seen[k]; else rest[4*i]+=seen[k] })
    }
    const page=(data:Float32Array)=>{ const t=new T.DataTexture(data,wide,high,T.RGBAFormat,T.FloatType); t.needsUpdate=true; this.owned.push(t); return t }
    this.pages.four.value=page(four)
    this.pages.rest.value=page(rest)
    this.pages.swing.value=this.pages.tint.value=page(new Float32Array(wide*high*4))
  }

  private bake(renderer:T.WebGLRenderer, root:T.Object3D, parts:readonly Lit[], points:Float32Array, facings:Float32Array, high:number) {
    const made:{dispose():void}[]=[], own=<R extends {dispose():void}>(x:R)=>{ made.push(x); return x }
    const sheet=(data:Float32Array)=>{ const t=own(new T.DataTexture(data,wide,high,T.RGBAFormat,T.FloatType)); t.needsUpdate=true; return {value:t} }
    const at={points:sheet(points), facings:sheet(facings)}, {panes,facing}=this.paneUniforms, glass={cabinPanes:panes,cabinFacing:facing}
    const target=(w:number,h:number,count:number,depth=false)=>new T.WebGLRenderTarget(w,h,{count,type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:depth})
    const sky=target(wide,high,2), echo=target(wide,high,2)
    this.owned.push(sky,echo)
    // Shapes: a copy of the still parts, for the lamp and the maps.
    const still=new T.Scene(), dark=tool('dark',()=>new T.MeshBasicMaterial({name:'Cockpit bake',side:T.DoubleSide,colorWrite:false}))
    still.matrixWorldAutoUpdate=false
    for (const {mesh,still:stays} of parts) if (stays) {
      const copy=new T.Mesh(mesh.geometry,dark)
      copy.frustumCulled=false
      copy.matrixWorld.multiplyMatrices(root.matrixWorld.clone().invert(),mesh.matrixWorld)
      still.add(copy)
    }
    const size=512, reach=1.55, lens=new T.OrthographicCamera(-reach,reach,reach,-reach,0,2*reach+2), map=own(new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType)}))
    map.depthTexture!.minFilter=map.depthTexture!.magFilter=T.NearestFilter
    const look=(ray:T.Vector3)=>{
      lens.position.copy(this.inside).addScaledVector(ray,reach+1)
      lens.up.set(0,Math.abs(ray.y)>.9 ? 0 : 1,Math.abs(ray.y)>.9 ? 1 : 0)
      lens.lookAt(this.inside)
      lens.updateMatrixWorld()
    }
    const quad=own(new T.PlaneGeometry(2,2)), flat=new T.Camera(), stage=new T.Scene(), screen=new T.Mesh(quad)
    screen.frustumCulled=false
    stage.add(screen)
    const pass=(fragmentShader:string,uniforms:Record<string,T.IUniform>,add:boolean)=>serve(tool(fragmentShader,()=>new T.RawShaderMaterial({name:'Cockpit bake',glslVersion:T.GLSL3,vertexShader:'in vec3 position;\n'+vertex,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,
      ...(add ? {blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,transparent:true} : {blending:T.NoBlending})})),uniforms)
    const before=renderer.getRenderTarget(), {autoClear,shadowMap}=renderer, {autoUpdate,needsUpdate}=shadowMap, colour=renderer.getClearColor(new T.Color()), alpha=renderer.getClearAlpha(), {autoReset}=renderer.info, scissor=renderer.getScissorTest()
    renderer.info.autoReset=shadowMap.autoUpdate=shadowMap.needsUpdate=false
    renderer.autoClear=false
    renderer.setScissorTest(false)
    renderer.setClearColor(0x000000,0)
    try {
      const count=192, toMap=new T.Matrix4(), half=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
      const skyPass=pass(skyFragment,{...at,...glass,nearest:{value:map.depthTexture},toMap:{value:toMap},ray:{value:new T.Vector3()},share:{value:4/count},texel:{value:1/size}},true)
      renderer.setRenderTarget(sky); renderer.clear()
      for (let i=0;i<count;i++) {
        const ray=spread(i,count)
        look(ray)
        still.overrideMaterial=dark
        renderer.setRenderTarget(map); renderer.clear(); renderer.render(still,lens)
        toMap.multiplyMatrices(half,lens.projectionMatrix).multiply(lens.matrixWorldInverse)
        skyPass.uniforms.ray.value.copy(ray)
        screen.material=skyPass
        renderer.setRenderTarget(sky); renderer.render(stage,flat)
      }
      // The sun's echo.
      const grid=96, suns=22, lampMap=own(target(grid,grid,3,true)), few=own(target(grid/12,grid/12,3))
      const lampPass=serve(tool('lamp',()=>new T.ShaderMaterial({name:'Cockpit bake',glslVersion:T.GLSL3,vertexShader:lampVertex,fragmentShader:lampFragment,side:T.DoubleSide,toneMapped:false,blending:T.NoBlending})),{...glass,cabin:{value:new T.Matrix4()},ray:{value:new T.Vector3()}})
      const [lit,spots,ways]=lampMap.textures.map(value=>({value})), [l2,s2,w2]=few.textures.map(value=>({value}))
      const gatherPass=pass(gatherFragment,{lit,spots,ways,area:{value:(2*reach/grid)**2}},false)
      const bouncePass=pass(bounceFragment,{...at,lit:l2,spots:s2,ways:w2,ray:{value:new T.Vector3()},share:{value:1/suns}},true)
      renderer.setRenderTarget(echo); renderer.clear()
      for (let i=0;i<suns;i++) {
        const ray=spread(i,suns)
        look(ray)
        lampPass.uniforms.ray.value.copy(ray)
        still.overrideMaterial=lampPass
        renderer.setRenderTarget(lampMap); renderer.clear(); renderer.render(still,lens)
        screen.material=gatherPass
        renderer.setRenderTarget(few); renderer.render(stage,flat)
        bouncePass.uniforms.ray.value.copy(ray)
        screen.material=bouncePass
        renderer.setRenderTarget(echo); renderer.render(stage,flat)
      }
      [this.pages.four.value,this.pages.rest.value]=sky.textures;
      [this.pages.swing.value,this.pages.tint.value]=echo.textures
    } finally {
      renderer.setRenderTarget(before)
      renderer.autoClear=autoClear
      renderer.setScissorTest(scissor)
      renderer.setClearColor(colour,alpha)
      renderer.info.autoReset=autoReset
      shadowMap.autoUpdate=autoUpdate
      shadowMap.needsUpdate=needsUpdate
      for (const x of made) x.dispose()
      // What the tools keep hold of is gone.
      for (const m of kitchen.values()) if (m instanceof T.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof T.Texture) u.value=null
    }
  }

  dispose() {
    for (const x of this.owned) x.dispose()
    this.owned.length=0
    for (const page of Object.values(this.pages)) page.value=null
  }
}

/** Where two parts meet it is darker. A coarse grid remembers the closest part of every cell of air. */
class Nearness {
  private readonly nx:number
  private readonly ny:number
  private readonly nz:number
  private readonly low:T.Vector3
  private readonly spots:number[]=[]
  private readonly owner:Int32Array
  private readonly q=new T.Vector3()

  constructor(meshes:readonly T.Mesh[], back:T.Matrix4, middle:T.Vector3, private readonly cell=.028) {
    this.low=middle.clone().sub(new T.Vector3(1.05,.95,1.15))
    this.nx=Math.ceil(2.10/cell); this.ny=Math.ceil(1.60/cell); this.nz=Math.ceil(2.10/cell)
    const {nx,ny,nz}=this, count=nx*ny*nz, owner=this.owner=new Int32Array(count).fill(-1), far=new Float32Array(count).fill(1e9)
    const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), frame=new T.Matrix4()
    const put=(x:number,y:number,z:number)=>{
      const i=Math.floor((x-this.low.x)/cell), j=Math.floor((y-this.low.y)/cell), k=Math.floor((z-this.low.z)/cell)
      if (i<0 || j<0 || k<0 || i>=nx || j>=ny || k>=nz) return
      const o=(k*ny+j)*nx+i, d=(x-this.low.x-(i+.5)*cell)**2+(y-this.low.y-(j+.5)*cell)**2+(z-this.low.z-(k+.5)*cell)**2
      if (d<far[o]) { far[o]=d; owner[o]=this.spots.length/3; this.spots.push(x,y,z) }
    }
    for (const mesh of meshes) {
      const at=mesh.geometry.attributes.position, index=mesh.geometry.index!
      frame.multiplyMatrices(back,mesh.matrixWorld)
      const world=new Float32Array(at.count*3)
      for (let i=0;i<at.count;i++) { a.fromBufferAttribute(at,i).applyMatrix4(frame).toArray(world,3*i); put(a.x,a.y,a.z) }
      for (let i=0;i<index.count;i+=3) {
        a.fromArray(world,3*index.getX(i)); b.fromArray(world,3*index.getX(i+1)); c.fromArray(world,3*index.getX(i+2))
        const steps=Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a)))/(cell*.6))
        if (steps<2) continue
        for (let u=0;u<=steps;u++) for (let v=0;v<=steps-u;v++) { const s=u/steps, t=v/steps, r=1-s-t; put(a.x*r+b.x*s+c.x*t,a.y*r+b.y*s+c.y*t,a.z*r+b.z*s+c.z*t) }
      }
    }
    // Pass the closest spot on, there and back.
    const {spots}=this, tell=(o:number,x:number,y:number,z:number,from:number)=>{
      const s=owner[from]
      if (s<0) return
      const d=(spots[3*s]-x)**2+(spots[3*s+1]-y)**2+(spots[3*s+2]-z)**2
      if (d<far[o]) { far[o]=d; owner[o]=s }
    }
    const row=nx, slab=nx*ny
    for (let round=0;round<2;round++) for (const way of [1,-1]) for (let kk=0;kk<nz;kk++) for (let jj=0;jj<ny;jj++) for (let ii=0;ii<nx;ii++) {
      const i=way>0 ? ii : nx-1-ii, j=way>0 ? jj : ny-1-jj, k=way>0 ? kk : nz-1-kk, o=k*slab+j*row+i
      const x=this.low.x+(i+.5)*cell, y=this.low.y+(j+.5)*cell, z=this.low.z+(k+.5)*cell
      const li=way>0 ? i>0 : i<nx-1, lj=way>0 ? j>0 : j<ny-1, lk=way>0 ? k>0 : k<nz-1
      if (li) tell(o,x,y,z,o-way)
      if (lj) tell(o,x,y,z,o-way*row)
      if (lk) tell(o,x,y,z,o-way*slab)
      if (li && lj) tell(o,x,y,z,o-way*(row+1))
      if (li && lk) tell(o,x,y,z,o-way*(slab+1))
      if (lj && lk) tell(o,x,y,z,o-way*(slab+row))
    }
  }

  /** 1 in the open, down to about a third deep in a corner. */
  shade(p:T.Vector3, n:T.Vector3) {
    const {cell,nx,ny,nz,q,spots,owner}=this
    let dark=0
    for (const [h,w] of taps) {
      q.copy(p).addScaledVector(n,h)
      const i=Math.floor((q.x-this.low.x)/cell), j=Math.floor((q.y-this.low.y)/cell), k=Math.floor((q.z-this.low.z)/cell)
      if (i<0 || j<0 || k<0 || i>=nx || j>=ny || k>=nz) continue
      const s=owner[(k*ny+j)*nx+i]
      if (s<0) continue
      const d=Math.sqrt((spots[3*s]-q.x)**2+(spots[3*s+1]-q.y)**2+(spots[3*s+2]-q.z)**2)
      dark+=w*Math.max(0,1-d/h-.04)
    }
    return Math.max(.30,1-dark)
  }
}
const taps=[[.018,.50],[.042,.46],[.085,.36],[.160,.26]] as const
