import * as T from 'three'
import { fastNormals } from './fast-normals'
import { wet, wetClipGLSL, wetGLSL, wetted } from './fishing-wet'

// The rod and the line, in the metres of a place. The line is a real rope: it
// has a length, it hangs, it lies on the water and drifts, and it comes tight
// with a twang. The rod is a tapered spring: the tip is late when the hand
// moves, leans over to whatever pulls, and keeps its length while it bends.
const nodes=36
export class Line {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  readonly at=new Float32Array(nodes*3)
  private readonly was=new Float32Array(nodes*3)
  private readonly drawn:T.InterleavedBuffer
  private time=0
  /** Metres between the tip and the lure along the line. */
  length=3
  /** 0 slack, 1 straight. */
  taut=0
  private rest=0
  /** 0 to 1: how hard it is pulled. It sings, glows and trembles with it. */
  strain=0
  private twang=0
  constructor() {
    // Two corners a node: place, the next place, which side, how far along.
    this.drawn=new T.InterleavedBuffer(new Float32Array(nodes*2*8),8)
    this.drawn.setUsage(T.DynamicDrawUsage)
    const g=new T.BufferGeometry(), index:number[]=[]
    g.setAttribute('position',new T.InterleavedBufferAttribute(this.drawn,3,0))
    g.setAttribute('ahead',new T.InterleavedBufferAttribute(this.drawn,3,3))
    g.setAttribute('edge',new T.InterleavedBufferAttribute(this.drawn,2,6))
    for(let i=0;i<nodes;i++)for(const s of [0,1]) {
      this.drawn.array[(i*2+s)*8+6]=s?1:-1
      this.drawn.array[(i*2+s)*8+7]=i/(nodes-1)
      if(i&&s)index.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2)
    }
    g.setIndex(index)
    const material=new T.ShaderMaterial({name:'Fishing line',transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{...wet,screen:{value:900},strain:{value:0},shake:{value:0}},
      vertexShader:/* glsl */`
        attribute vec3 ahead; attribute vec2 edge;
        varying vec2 vEdge; varying vec3 vWet; varying float vThin;
        uniform float screen, strain, shake;
        ${wetGLSL}${wetClipGLSL}
        void main() {
          mat4 toClip=projectionMatrix*viewMatrix;
          vec3 p=position, q=ahead;
          float belly=sin(edge.y*3.1416);
          vec3 tremble=vec3(.3,1.,.2)*shake*belly*(sin(wetTime*91.+edge.y*19.)+.6*sin(wetTime*147.-edge.y*31.));
          p+=tremble; q+=tremble;
          vWet=p; vEdge=edge;
          vec4 a=wetClip(p,toClip), b=wetClip(q,toClip);
          vec2 way=(b.xy/max(.01,b.w)-a.xy/max(.01,a.w))*vec2(screen*projectionMatrix[1][1]/projectionMatrix[0][0],screen);
          way=length(way)>1e-4?normalize(way):vec2(0.,1.);
          // As thick as a real line, but never thinner than a pixel and a half: thinner than that it goes pale instead.
          float real=.0013*projectionMatrix[1][1]*screen/max(.05,a.w), half_=max(1.05,real);
          vThin=min(1.,.45+.55*real/half_);
          a.xy+=vec2(-way.y,way.x)*edge.x*half_/vec2(screen*projectionMatrix[1][1]/projectionMatrix[0][0],screen)*2.*a.w;
          gl_Position=a;
        }`,
      fragmentShader:/* glsl */`
        varying vec2 vEdge; varying vec3 vWet; varying float vThin;
        uniform float strain;
        ${wetGLSL}
        void main() {
          float bead=pow(.5+.5*sin(vEdge.y*230.+wetTime*(2.+30.*strain)),24.);
          vec3 c=mix(vec3(.80,.93,.74),vec3(1.5,.62,.22),smoothstep(.55,.95,strain));
          c+=bead*vec3(1.2,1.3,1.4)*(.35+strain);
          float a=(1.-.55*vEdge.x*vEdge.x)*vThin;
          if(wetUnder<.5) a*=vWet.y<0.?.55*exp(vWet.y*1.3):1.; else { if(vWet.y>.0) discard; c*=.75; }
          gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`})
    this.mesh=new T.Mesh(g,material)
    this.mesh.name='Fishing line'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=5
    this.mesh.onBeforeRender=renderer=>{
      material.uniforms.screen.value=(renderer.getRenderTarget()?.height??renderer.domElement.height)
      material.uniformsNeedUpdate=true
    }
  }
  /** Lay it straight between two points at once. */
  reset(tip:T.Vector3,end:T.Vector3) {
    for(let i=0;i<nodes;i++) {
      const t=i/(nodes-1), k=3*i
      this.at[k]=this.was[k]=tip.x+(end.x-tip.x)*t
      this.at[k+1]=this.was[k+1]=tip.y+(end.y-tip.y)*t
      this.at[k+2]=this.was[k+2]=tip.z+(end.z-tip.z)*t
    }
    this.length=tip.distanceTo(end)*1.02
    // Laid down like this it does not sing.
    this.twang=0
  }
  /** A point so many metres of line away from whatever hangs on the end. */
  point(far:number,out:T.Vector3) {
    const a=this.drawn.array
    let left=far
    for(let i=nodes-1;i>0;i--) {
      const p=i*16, q=p-16, x=a[q]-a[p], y=a[q+1]-a[p+1], z=a[q+2]-a[p+2], d=Math.hypot(x,y,z)
      if(d>=left||i===1)return out.set(a[p],a[p+1],a[p+2]).addScaledVector(link.set(x,y,z),d?Math.min(1,left/d):0)
      left-=d
    }
    return out
  }
  pluck(force:number) { this.twang=Math.min(.09,this.twang+force*.06) }
  /** flow: the current along z. blow: 1 while it flies, when the air holds it. */
  update(dt:number,tip:T.Vector3,end:T.Vector3,flow:number,flying=false) {
    const {at,was}=this, step=1/90, far=tip.distanceTo(end), link=Math.max(this.length,far*.985)/(nodes-1)
    const slack=T.MathUtils.clamp((this.length-far)/Math.max(.4,far),0,1)
    const taut=1-T.MathUtils.smoothstep(slack,.004,.05)
    if(taut>.6&&this.taut<.35)this.pluck(.5+this.strain)
    this.taut=taut
    this.time=Math.min(.1,this.time+dt)
    let guard=0
    for(;this.time>=step&&guard++<9;this.time-=step) {
      const drag=flying?.992:.965
      for(let i=1;i<nodes-1;i++) {
        const k=3*i
        const low=at[k+1]<=.014&&end.y>-.3
        for(let j=0;j<3;j++) {
          const v=(at[k+j]-was[k+j])*(low?.86:drag)
          was[k+j]=at[k+j]
          at[k+j]+=v
        }
        if(!low)at[k+1]-=(flying?3.2:5.6)*step*step
        else {
          at[k+1]=.012
          at[k+2]+=flow*.5*step
        }
      }
      for(let round=0;round<14;round++) {
        at[0]=tip.x;at[1]=tip.y;at[2]=tip.z
        const e=3*(nodes-1)
        at[e]=end.x;at[e+1]=end.y;at[e+2]=end.z
        for(let i=0;i+1<nodes;i++) {
          const a=3*i, b=a+3, dx=at[b]-at[a], dy=at[b+1]-at[a+1], dz=at[b+2]-at[a+2], d=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-6
          if(d<=link)continue
          const pull=(d-link)/d, wa=i===0?0:i===nodes-2?1:.5, wb=i===nodes-2?0:i===0?1:.5
          at[a]+=dx*pull*wa;at[a+1]+=dy*pull*wa;at[a+2]+=dz*pull*wa
          at[b]-=dx*pull*wb;at[b+1]-=dy*pull*wb;at[b+2]-=dz*pull*wb
        }
      }
    }
    this.twang*=Math.exp(-dt*5)
    this.rest+=dt
    const out=this.drawn.array as Float32Array
    for(let i=0;i<nodes;i++) {
      const t=i/(nodes-1), k=3*i, x=at[k]+(tip.x+(end.x-tip.x)*t-at[k])*taut*taut, y=at[k+1]+(tip.y+(end.y-tip.y)*t-at[k+1])*taut*taut, z=at[k+2]+(tip.z+(end.z-tip.z)*t-at[k+2])*taut*taut
      for(const s of [0,1]) {
        const o=(i*2+s)*8
        out[o]=x;out[o+1]=y;out[o+2]=z
        if(i) {
          const p=((i-1)*2+s)*8
          out[p+3]=x;out[p+4]=y;out[p+5]=z
          if(i===nodes-1) {
            out[o+3]=2*x-out[p];out[o+4]=2*y-out[p+1];out[o+5]=2*z-out[p+2]
          }
        }
      }
    }
    this.drawn.needsUpdate=true
    const u=this.mesh.material.uniforms
    u.strain.value=this.strain
    u.shake.value=this.twang+.0035*this.strain*this.strain*taut
  }
}

const link=new T.Vector3()

const rings=22, round=8, long=2.35
const navy=new T.Color(0x12355c), gold=new T.Color(0xffc21f), coral=new T.Color(0xff4a22), dark=new T.Color(0x0c1c30)
/** Where the rod begins, in front of the hand, and how far the butt sticks out behind it. */
export class Rod {
  readonly root=new T.Group()
  readonly tip=new T.Vector3()
  readonly grip=new T.Vector3()
  /** Along the cork, before it bends. */
  readonly way=new T.Vector3(0,.6,.8)
  /** How far the tip is from where a stiff rod would have it, in metres. */
  get bend() { return this.lag.length() }
  /** Turns of the reel's handle. */
  turn=0
  /** To the left of whoever holds it: the reel hangs under the rod and its handle is on this side. */
  readonly left=new T.Vector3(1,0,0)
  private readonly blank:T.Mesh<T.BufferGeometry>
  private readonly eyes:T.InstancedMesh
  private readonly hand=new T.Group()
  private readonly crank=new T.Group()
  private readonly spool:T.Mesh
  private readonly lag=new T.Vector3()
  private readonly speed=new T.Vector3()
  private readonly last=new T.Vector3()
  private fresh=true
  private readonly spine=Array.from({length:rings},()=>new T.Vector3())
  constructor(readonly size=1) {
    const {root}=this
    root.name='Fishing rod'
    const g=new T.BufferGeometry(), index:number[]=[], colour:number[]=[]
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(rings*round*3),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(rings*round*3),3).setUsage(T.DynamicDrawUsage))
    for(let i=0;i<rings;i++) {
      const u=i/(rings-1), band=[.10,.36,.62,.82].some(b=>Math.abs(u-b)<.026), c=u>.93?coral:band?gold:u<.06?dark:navy
      for(let j=0;j<round;j++) {
        colour.push(c.r,c.g,c.b)
        const a=i*round+j, b=i*round+(j+1)%round
        if(i+1<rings)index.push(a,b,a+round,b,b+round,a+round)
      }
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
    g.setIndex(index)
    this.blank=new T.Mesh(g,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.34,clearcoat:.8,clearcoatRoughness:.12}))
    this.blank.frustumCulled=false
    this.blank.castShadow=true
    const steel=new T.MeshStandardMaterial({color:0xdfe6ea,roughness:.22,metalness:.9})
    this.eyes=new T.InstancedMesh(new T.TorusGeometry(.016,.0028,6,14),steel,7)
    this.eyes.frustumCulled=false
    // Cork, reel and crank ride in the hand. +y runs along the rod.
    const cork=new T.MeshStandardMaterial({color:0xc99355,roughness:.85}), black=new T.MeshStandardMaterial({color:0x15181d,roughness:.4}), red=new T.MeshStandardMaterial({color:0xe5352b,roughness:.3})
    const add=(shape:T.BufferGeometry,m:T.Material,to:T.Object3D=this.hand)=>{const mesh=new T.Mesh(shape,m);mesh.castShadow=true;to.add(mesh);return mesh}
    const profile=[[-.25,.0],[-.25,.018],[-.235,.021],[-.22,.0165],[-.12,.0145],[-.03,.0165],[.0,.0155],[.10,.0145],[.13,.0175],[.145,.013],[.15,0]].map(([y,r])=>new T.Vector2(r,y))
    add(new T.LatheGeometry(profile,14),cork)
    add(new T.CylinderGeometry(.0195,.0195,.02,14).translate(0,-.247,0),red)
    const reel=new T.Group()
    reel.position.set(0,-.035,.062)
    this.hand.add(reel)
    add(new T.BoxGeometry(.014,.085,.05).translate(0,0,-.032),black,reel)
    this.spool=add(new T.CylinderGeometry(.044,.044,.034,22).rotateZ(Math.PI/2),red,reel)
    add(new T.TorusGeometry(.046,.0045,8,26).rotateY(Math.PI/2).translate(.019,0,0),steel,reel)
    add(new T.TorusGeometry(.046,.0045,8,26).rotateY(Math.PI/2).translate(-.019,0,0),steel,reel)
    for(let i=0;i<6;i++)add(new T.CylinderGeometry(.0065,.0065,.037,8).rotateZ(Math.PI/2).translate(0,.027*Math.cos(i*Math.PI/3),.027*Math.sin(i*Math.PI/3)),black,this.spool)
    this.crank.position.x=.03
    reel.add(this.crank)
    add(new T.BoxGeometry(.006,.084,.013),steel,this.crank)
    add(new T.CapsuleGeometry(.0095,.02,4,10).rotateZ(Math.PI/2).translate(.018,.036,0),black,this.crank)
    root.add(this.blank,this.eyes,this.hand)
  }
  /** The knob of the crank, for the other hand. */
  knob(out:T.Vector3) { return this.crank.localToWorld(out.set(.018,.036,0)) }
  reset() { this.fresh=true }
  /**
   * grip and way are where the hands hold it now. pull points from the tip to
   * what hangs on the line; strain 0 to 1 is how hard.
   */
  update(dt:number,grip:T.Vector3,way:T.Vector3,pull:T.Vector3|undefined,strain:number) {
    const {lag,speed,last,spine,size}=this, L=long*size
    this.grip.copy(grip)
    this.way.copy(way).normalize()
    stiff.copy(grip).addScaledVector(this.way,L)
    if(this.fresh) {
      this.fresh=false
      lag.set(0,-.02,0)
      speed.set(0,0,0)
      last.copy(stiff)
    }
    // The hand goes, the tip stays for a moment.
    lag.addScaledVector(a.subVectors(stiff,last),-.72)
    last.copy(stiff)
    want.set(0,-.05*size,0)
    if(pull) {
      a.copy(pull).addScaledVector(this.way,-pull.dot(this.way))
      want.addScaledVector(a,strain*1.42*size)
    }
    let left=Math.min(dt,.06)
    while(left>0) {
      const h=Math.min(left,.008)
      left-=h
      const k=190-60*strain
      speed.addScaledVector(a.subVectors(want,lag),k*h).multiplyScalar(Math.exp(-9*h))
      lag.addScaledVector(speed,h)
    }
    const most=1.5*size
    if(lag.length()>most)lag.setLength(most)
    // Bends mostly near the tip, and keeps its length.
    const seg=L/(rings-1)
    spine[0].copy(grip)
    a.copy(grip)
    for(let i=1;i<rings;i++) {
      const u=i/(rings-1)
      b.copy(grip).addScaledVector(this.way,L*u).addScaledVector(lag,u**2.15)
      c.subVectors(b,a).normalize()
      a.copy(b)
      spine[i].copy(spine[i-1]).addScaledVector(c,seg)
    }
    this.tip.copy(spine[rings-1])
    this.draw()
    this.crank.rotation.x=this.turn*Math.PI*2
    this.spool.rotation.x=this.turn*Math.PI*2
  }
  private draw() {
    const {spine,size}=this, position=this.blank.geometry.attributes.position as T.BufferAttribute, normal=this.blank.geometry.attributes.normal as T.BufferAttribute
    side.copy(this.left).addScaledVector(this.way,-this.left.dot(this.way)).normalize()
    let eye=0
    for(let i=0;i<rings;i++) {
      const u=i/(rings-1), r=size*(.0135*(1-u)+.0032+(u>.93?.003:0))
      a.subVectors(spine[Math.min(rings-1,i+1)],spine[Math.max(0,i-1)]).normalize()
      b.crossVectors(a,side).normalize()
      c.crossVectors(b,a)
      for(let j=0;j<round;j++) {
        const t=j/round*Math.PI*2, x=Math.cos(t), y=Math.sin(t), nx=c.x*x+b.x*y, ny=c.y*x+b.y*y, nz=c.z*x+b.z*y, n=i*round+j
        position.setXYZ(n,spine[i].x+nx*r,spine[i].y+ny*r,spine[i].z+nz*r)
        normal.setXYZ(n,nx,ny,nz)
      }
      if(i%3===0&&i>2&&eye<7) {
        turn.setFromUnitVectors(z,a)
        const s=size*(1.25-.75*u)
        this.eyes.setMatrixAt(eye++,m.compose(want.copy(spine[i]).addScaledVector(b,-(r+.016*s)),turn,scale.setScalar(s)))
      }
    }
    this.eyes.count=eye
    this.eyes.instanceMatrix.needsUpdate=true
    position.needsUpdate=normal.needsUpdate=true
    this.hand.position.copy(spine[0])
    m.makeBasis(side,this.way,b.crossVectors(side,this.way))
    this.hand.quaternion.setFromRotationMatrix(m)
    this.hand.scale.setScalar(size)
  }
}
const stiff=new T.Vector3(), want=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), side=new T.Vector3(), scale=new T.Vector3()
const z=new T.Vector3(0,0,1), turn=new T.Quaternion(), m=new T.Matrix4()

/** A landing net: a wooden bow with a knotted bag. The handle runs along +y from the fist; the bow is at the top and opens to +z. */
export function landingNet(size=1) {
  const root=new T.Group(), wood=wetted(new T.MeshStandardMaterial({color:0xb06a2c,roughness:.5}),{key:'net',veil:'.6'}), string=wetted(new T.MeshStandardMaterial({color:0x2f8f5b,roughness:.8,side:T.DoubleSide}),{key:'net',veil:'.6'})
  root.name='Landing net'
  const bow=new T.CatmullRomCurve3(Array.from({length:12},(_,i)=>{const a=i/12*Math.PI*2;return new T.Vector3(.2*Math.sin(a),.98-.25*Math.cos(a)*(Math.cos(a)>0?1:.86),0)}),true)
  const add=(g:T.BufferGeometry,m:T.Material)=>{const mesh=new T.Mesh(g,m);mesh.castShadow=true;root.add(mesh)}
  add(new T.TubeGeometry(bow,40,.013,8,true),wood)
  // In short pieces, for it goes down through the surface.
  add(new T.CylinderGeometry(.014,.017,.95,10,24).translate(0,.27,0),wood)
  // The bag, thread by thread.
  const depth=.36, at=(a:number,v:number)=>{
    const p=bow.getPointAt(((a%1)+1)%1), k=Math.sqrt(Math.max(0,1-(v*.96)**2.4))
    return new T.Vector3(p.x*k,.98+(p.y-.98)*k-.10*v*v,-depth*v)
  }
  const threads:T.BufferGeometry[]=[]
  const n=22, rows=9
  for(let i=0;i<n;i++)for(const s of [1,-1]) {
    const path=Array.from({length:rows+1},(_,j)=>at((i+s*j*.5)/n,j/rows))
    threads.push(new T.TubeGeometry(new T.CatmullRomCurve3(path),rows*2,.0017,3,false))
  }
  for(const g of threads) {const mesh=new T.Mesh(g,string);root.add(mesh)}
  root.scale.setScalar(size)
  return root
}
/** A rounded stone, a metre across, for whatever wants one. */
export function stone(seed:number,flatness=1,detail=4) {
  const g=new T.IcosahedronGeometry(.5,detail), p=g.attributes.position, v=new T.Vector3()
  const wave=(x:number,y:number,z:number,k:number,s:number)=>Math.sin(x*k+s*1.7)*Math.cos(y*k*1.13-s*2.3)*Math.sin(z*k*.91+s*3.1+x*k*.4)
  // Worn facets: planes cut the ball, and water has rounded the edges.
  const cuts=Array.from({length:9},(_,i)=>{const a=seed*2.399+i*2.4, y=((i*.618+seed*.31)%1)*1.7-.85, r=Math.sqrt(1-y*y);return {n:new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r),d:.36+.09*((i*.77+seed*.53)%1)}})
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i)
    for(const {n,d} of cuts) {
      const over=v.dot(n)-d
      if(over>-.03)v.addScaledVector(n,-(over+.03)*.82*T.MathUtils.smoothstep(over,-.03,.05))
    }
    v.multiplyScalar(1+.07*wave(v.x,v.y,v.z,5,seed)+.03*wave(v.x,v.y,v.z,11,seed+4))
    p.setXYZ(i,v.x,v.y*flatness,v.z)
  }
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  // Weld, so that the light runs over the edges.
  const keys=new Map<string,number>(), index:number[]=[], points:number[]=[]
  for(let i=0;i<p.count;i++) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*2e3)).join()
    let k=keys.get(key)
    if(k===undefined) {
      keys.set(key,k=points.length/3)
      points.push(p.getX(i),p.getY(i),p.getZ(i))
    }
    index.push(k)
  }
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(points,3))
  out.setIndex(index)
  return fastNormals(out)
}
