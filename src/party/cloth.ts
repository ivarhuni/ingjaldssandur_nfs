import * as T from 'three'

// The woollen blanket: a small grid of points with threads between them, held at
// its hem by hands and pressed down by whoever lies in it. Fixed steps, no
// random number, so the same play gives the same folds. Metres, in the frame of
// the party: x to the right, y up from the ground, -z towards the lens.

export interface Weight {x:number,y:number,z:number,r:number}
export interface Grip {
  /** Which points of the hem a hand has, and by how much each stands beside the middle of the hand. */
  readonly points:readonly {readonly i:number,readonly x:number,readonly z:number}[]
  readonly at:T.Vector3
  /** 0 it has let go, 1 it holds. */
  hold:number
}
export const clothStep=1/120
/** Points along one side, and the metres of wool between the first and the last. */
export const across=27, wide=3.05

export class Cloth {
  readonly p=new Float32Array(across*across*3)
  private readonly q=new Float32Array(across*across*3)
  private readonly pairs:Uint16Array
  private readonly rests:Float32Array
  /** How hard a pair is held to its length: threads, slanting ones, and the stiffness of thick wool. */
  private readonly power:Float32Array
  readonly grips:Grip[]=[]
  readonly weights:Weight[]=[]
  /** Metres a second. */
  readonly wind=new T.Vector3()
  /** Height of the ground at the middle, and what lies under it: 0 the plain ground of the party. */
  floor=0
  constructor() {
    const pairs:number[]=[], rests:number[]=[], power:number[]=[], cell=wide/(across-1), id=(i:number,j:number)=>j*across+i
    const tie=(i:number,j:number,k:number,l:number,w:number)=>{
      if(k<0||l<0||k>=across||l>=across)return
      pairs.push(id(i,j),id(k,l))
      rests.push(cell*Math.hypot(k-i,l-j))
      power.push(w)
    }
    // Every kind of thread by itself, so that a pass goes over the whole cloth evenly.
    for(let j=0;j<across;j++)for(let i=0;i<across;i++)tie(i,j,i+1,j,1)
    for(let j=0;j<across;j++)for(let i=0;i<across;i++)tie(i,j,i,j+1,1)
    for(let j=0;j<across;j++)for(let i=0;i<across;i++)tie(i,j,i+1,j+1,.5)
    for(let j=0;j<across;j++)for(let i=0;i<across;i++)tie(i,j,i-1,j+1,.5)
    for(let j=0;j<across;j++)for(let i=0;i<across;i++) {tie(i,j,i+3,j,.16);tie(i,j,i,j+3,.16)}
    this.pairs=new Uint16Array(pairs)
    this.rests=new Float32Array(rests)
    this.power=new Float32Array(power)
    this.lay(1)
  }
  /** Flat, drawn together to so much of its size, at a height. */
  lay(size:number,height=1,x0=0,z0=0) {
    const {p,q}=this
    for(let j=0;j<across;j++)for(let i=0;i<across;i++) {
      const k=3*(j*across+i), u=i/(across-1)-.5, v=j/(across-1)-.5
      p[k]=q[k]=x0+u*wide*size
      p[k+1]=q[k+1]=height-.12*Math.cos(u*9)*Math.cos(v*8)*(1-size)-(1-size)*.8*(1-4*Math.max(u*u,v*v))
      p[k+2]=q[k+2]=z0+v*wide*size
    }
  }
  /** A hand at the hem: x and z from -1 to 1 along the cloth. */
  grip(x:number,z:number) {
    const last=across-1, i=Math.round((x*.5+.5)*last), j=Math.round((z*.5+.5)*last), cell=wide/last, points:{i:number,x:number,z:number}[]=[]
    // Two neighbours along the hem belong to the same fist.
    for(const d of [-1,0,1]) {
      const along=j===0||j===last, a=along?i+d:i, b=along?j:j+d
      if(a<0||b<0||a>last||b>last)continue
      points.push({i:b*across+a,x:(a-i)*cell*.8,z:(b-j)*cell*.8})
    }
    const grip={points,at:new T.Vector3(),hold:1}
    this.grips.push(grip)
    return grip
  }
  /** Metres that the middle hangs, for whoever wants to know. */
  height(x:number,z:number) {
    let best=0, least=Infinity
    for(let k=0;k<this.p.length;k+=3) {
      const d=(this.p[k]-x)**2+(this.p[k+2]-z)**2
      if(d<least) {least=d;best=this.p[k+1]}
    }
    return best
  }
  step() {
    const {p,q,pairs,rests,power,wind,floor}=this, h2=clothStep*clothStep, fall=-9.8*h2, stay=.988
    for(let k=0;k<p.length;k+=3) {
      const vx=(p[k]-q[k])*stay, vy=(p[k+1]-q[k+1])*stay, vz=(p[k+2]-q[k+2])*stay
      q[k]=p[k]
      q[k+1]=p[k+1]
      q[k+2]=p[k+2]
      p[k]+=vx+wind.x*h2
      p[k+1]+=vy+fall+wind.y*h2
      p[k+2]+=vz+wind.z*h2
    }
    for(let pass=0;pass<7;pass++) {
      this.hold()
      for(let n=0;n<rests.length;n++) {
        const a=3*pairs[2*n], b=3*pairs[2*n+1], x=p[b]-p[a], y=p[b+1]-p[a+1], z=p[b+2]-p[a+2], d=Math.sqrt(x*x+y*y+z*z)||1e-6
        // Wool pushes back less than it pulls.
        const off=d-rests[n], k=.5*power[n]*(off>0?1:.35)*off/d
        p[a]+=x*k;p[a+1]+=y*k;p[a+2]+=z*k
        p[b]-=x*k;p[b+1]-=y*k;p[b+2]-=z*k
      }
      this.press()
    }
    this.hold()
    for(let k=1;k<p.length;k+=3)if(p[k]<floor+.03) {
      p[k]=floor+.03
      // It lies where it touches the ground.
      q[k-1]+=(p[k-1]-q[k-1])*.4
      q[k+1]+=(p[k+1]-q[k+1])*.4
    }
  }
  private hold() {
    const {p}=this
    for(const {points,at,hold} of this.grips)if(hold>0)for(const {i,x,z} of points) {
      const k=3*i
      p[k]+=(at.x+x-p[k])*hold
      p[k+1]+=(at.y-p[k+1])*hold
      p[k+2]+=(at.z+z-p[k+2])*hold
    }
  }
  /** Whoever lies in it is above it: the cloth goes round him from below. */
  private press() {
    const {p,q}=this
    for(const w of this.weights)for(let k=0;k<p.length;k+=3) {
      const dx=p[k]-w.x, dz=p[k+2]-w.z, d2=dx*dx+dz*dz, r2=w.r*w.r
      if(d2>=r2)continue
      const under=w.y-Math.sqrt(r2-d2)
      if(p[k+1]>under&&p[k+1]<w.y+.9) {
        p[k+1]=under
        // Wool on a jacket does not slide.
        q[k]+=(p[k]-q[k])*.2
        q[k+2]+=(p[k+2]-q[k+2])*.2
      }
    }
  }
}

/** What is drawn of it: two sides of thick wool and a plaited hem, by the points alone. */
export class Blanket {
  readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  private readonly at:T.BufferAttribute
  private readonly normal:T.BufferAttribute
  private readonly ring:number[]=[]
  private readonly flat=new Float32Array(across*across*3)
  constructor(readonly cloth:Cloth,pattern:Pattern) {
    const n=across*across, last=across-1
    for(let i=0;i<last;i++)this.ring.push(i)
    for(let j=0;j<last;j++)this.ring.push(j*across+last)
    for(let i=last;i>0;i--)this.ring.push(last*across+i)
    for(let j=last;j>0;j--)this.ring.push(j*across)
    const hem=this.ring.length, sides=7, count=2*n+hem*sides, index:number[]=[], place=new Float32Array(count*3)
    for(let j=0;j<across;j++)for(let i=0;i<across;i++)for(const s of [0,1])place.set([i/last*wide,j/last*wide,s?-1:0],3*(s*n+j*across+i))
    for(let j=0;j<last;j++)for(let i=0;i<last;i++) {
      const a=j*across+i, b=a+1, c=a+across, d=c+1
      // The threads run the other way from cell to cell, so that a fold has no grain.
      if((i+j)%2)index.push(a,c,b,b,c,d)
      else index.push(a,c,d,a,d,b)
      const m=n
      if((i+j)%2)index.push(a+m,b+m,c+m,b+m,d+m,c+m)
      else index.push(a+m,d+m,c+m,a+m,b+m,d+m)
    }
    for(let i=0;i<hem;i++)for(let s=0;s<sides;s++) {
      const a=2*n+i*sides+s, b=2*n+i*sides+(s+1)%sides, c=2*n+(i+1)%hem*sides+s, d=2*n+(i+1)%hem*sides+(s+1)%sides
      index.push(a,b,c,b,d,c)
      place.set([i/hem*4*wide,s/sides,1],3*a)
    }
    const g=new T.BufferGeometry()
    this.at=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    this.normal=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',this.at)
    g.setAttribute('normal',this.normal)
    g.setAttribute('place',new T.BufferAttribute(place,3))
    g.setIndex(index)
    this.mesh=new T.Mesh(g,woolPaint(pattern))
    this.mesh.name='Blanket'
    this.mesh.frustumCulled=false
    this.mesh.castShadow=this.mesh.receiveShadow=true
    this.draw()
  }
  /** between: how far the picture stands between the last step and the next one is not worth a second copy: the steps are half a picture long. */
  draw() {
    const {cloth:{p},flat,ring}=this, n=across*across, at=this.at.array as Float32Array, normal=this.normal.array as Float32Array, thick=.013
    for(let j=0;j<across;j++)for(let i=0;i<across;i++) {
      const l=3*(j*across+Math.max(0,i-1)), r=3*(j*across+Math.min(across-1,i+1)), u=3*(Math.max(0,j-1)*across+i), d=3*(Math.min(across-1,j+1)*across+i)
      const ax=p[r]-p[l], ay=p[r+1]-p[l+1], az=p[r+2]-p[l+2], bx=p[d]-p[u], by=p[d+1]-p[u+1], bz=p[d+2]-p[u+2]
      let x=by*az-bz*ay, y=bz*ax-bx*az, z=bx*ay-by*ax
      const long=Math.sqrt(x*x+y*y+z*z)||1, k=3*(j*across+i)
      x/=long;y/=long;z/=long
      flat[k]=x;flat[k+1]=y;flat[k+2]=z
      normal[k]=x;normal[k+1]=y;normal[k+2]=z
      at[k]=p[k]+x*thick;at[k+1]=p[k+1]+y*thick;at[k+2]=p[k+2]+z*thick
      const m=k+3*n
      normal[m]=-x;normal[m+1]=-y;normal[m+2]=-z
      at[m]=p[k]-x*thick;at[m+1]=p[k+1]-y*thick;at[m+2]=p[k+2]-z*thick
    }
    const sides=7
    for(let i=0;i<ring.length;i++) {
      const a=3*ring[i], before=3*ring[(i+ring.length-1)%ring.length], after=3*ring[(i+1)%ring.length]
      along.set(p[after]-p[before],p[after+1]-p[before+1],p[after+2]-p[before+2]).normalize()
      up.set(flat[a],flat[a+1],flat[a+2])
      out.crossVectors(along,up).normalize()
      up.crossVectors(out,along)
      for(let s=0;s<sides;s++) {
        const w=s/sides*2*Math.PI, c=Math.cos(w), v=Math.sin(w), k=3*(2*n+i*sides+s), r=.026
        const x=out.x*c+up.x*v, y=out.y*c+up.y*v, z=out.z*c+up.z*v
        normal[k]=x;normal[k+1]=y;normal[k+2]=z
        at[k]=p[a]+x*r+out.x*.006;at[k+1]=p[a+1]+y*r;at[k+2]=p[a+2]+z*r+out.z*.006
      }
    }
    this.at.needsUpdate=this.normal.needsUpdate=true
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
const along=new T.Vector3(), up=new T.Vector3(), out=new T.Vector3()

/** Five yarns, and what is knitted into the wool for this kind of mission. */
export interface Pattern {readonly yarns:readonly [ground:number,second:number,third:number,dark:number,hem:number],readonly emblem:keyof typeof emblems}

/** Rows of stitches, the right way up: . nothing, 1 the second yarn, 2 the third, 3 the dark one. */
export const emblems={
  sheep:['...1111111....','.11111111111..','.111111111133.','111111111113333','11111111111333.','.1111111111....','..11111111.....','..3.3...3.3....','..3.3...3.3....'],
  fish:['....11111....1.','..111111111.11.','.1311111111111.','.1111112211111.','..111111111.11.','....11111....1.'],
  tractor:['..1111.........','..1..1...3.....','..1..1...3.....','.111111111111..','.111111111111..','.333.1111111...','33333111.333...','33233....323...','33333....333...','.333...........'],
  house:['......1........','.....111.......','....11111......','...1111111.....','..111111111....','.11111111111...','..222222222....','..2..22.222....','..2..22.222....','..222222.22....'],
  balloon:['.....1111......','...11211211....','..1121111211...','..1121111211...','...11211211....','....112211.....','.....1..1......','.....3333......','.....3333......'],
  flag:['3113311331.....','3113311331.....','3331133113.....','3331133113.....','3113311331.....','3113311331.....','3..............','3..............','3..............','3..............'],
  flake:['.......1.......','.....1.1.1.....','...1..111..1...','....1..1..1....','...1.1.1.1.1...','..11111211111..','...1.1.1.1.1...','....1..1..1....','...1..111..1...','.....1.1.1.....','.......1.......'],
  heart:['...11...11.....','..1111.1111....','.11111111111...','.11112211111...','.11111111111...','..111111111....','...1111111.....','....11111......','.....111.......','......1........'],
  lummur:['.....2222......','..33333333333..','.1111111111111.','..33333333333..','.1111111111111.','..33333333333..','.1111111111111.','..33333333333..'],
} as const satisfies Record<string,readonly string[]>

/** Thick wool on big needles: three centimetres a stitch, so that it is still a stitch from across the yard. */
const stitches=104
/** One number a stitch: which yarn it is knitted with. Natural wool all over, the emblems walk along the hem, and in the middle lies the yoke of a sweater, as it does when somebody spreads one out. */
export function chart(emblem:Pattern['emblem']) {
  const out=new Uint8Array(stitches*stitches), half=stitches/2, rows=emblems[emblem], every=17, foot=5, high=11, turns=14
  for(let y=0;y<stitches;y++)for(let x=0;x<stitches;x++) {
    const dx=Math.min(x,stitches-1-x), dy=Math.min(y,stitches-1-y), d=Math.min(dx,dy), along=dx<dy?(x<half?y:stitches-1-y):y<half?stitches-1-x:x, a=Math.abs(along-half+.5)|0
    let c=0
    if(d<2)c=1
    else if(d===3)c=along%3?0:3
    else if(d>=foot&&d<foot+high) {
      const n=along-half+every*2
      if(a<every*2) {const row=rows[high-1-(d-foot)-Math.max(0,high-rows.length-1)], ch=row?.[n%every-1];c=ch&&ch!=='.'?+ch:0}
      // A star in every corner, where two rows of them meet.
      else {const u=Math.abs(dx-foot-5), v=Math.abs(dy-foot-5);if(u<6&&v<6)c=Math.abs(u-v)<1||Math.min(u,v)<1&&Math.max(u,v)<5?1:0}
    } else if(d===17)c=along%2?1:0
    if(!c&&d>17) {
      const u=x-half+.5, v=y-half+.5, r=Math.hypot(u,v)*1.27, w=((Math.atan2(v,u)/(2*Math.PI)*turns)%1+1)%1-.5, s=Math.abs(w)
      if(r<9)c=0
      else if(r<11.5)c=1
      else if(r<13)c=0
      else if(r<24) {const k=Math.sin(Math.PI*(r-13)/11)**.8;c=s<.17*k?2:s<.43*k?1:0}
      else if(r<26)c=0
      else if(r<36)c=s<.46*(1-(r-26)/10)?r<29&&s<.16?2:3:0
      else if(r>37&&r<39)c=s<.12?1:0
    }
    out[y*stitches+x]=c
  }
  return out
}

export function woolPaint({yarns,emblem}:Pattern) {
  const map=chart(emblem), pixels=new Uint8Array(stitches*stitches*4), tone=new T.Color()
  // Linear values in eight bits would show steps in the dark yarns: the root goes in, and the paint squares it.
  for(let i=0;i<map.length;i++) {tone.set(yarns[map[i]]);pixels.set([Math.sqrt(tone.r)*255,Math.sqrt(tone.g)*255,Math.sqrt(tone.b)*255,255],4*i)}
  const picture=new T.DataTexture(pixels,stitches,stitches,T.RGBAFormat)
  picture.magFilter=T.NearestFilter
  picture.minFilter=T.LinearMipmapLinearFilter
  picture.generateMipmaps=true
  picture.anisotropy=8
  picture.wrapS=picture.wrapT=T.RepeatWrapping
  picture.needsUpdate=true
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0})
  m.name='Woollen blanket'
  const hem=new T.Color(yarns[4])
  m.onBeforeCompile=shader=>{
    shader.uniforms.knitted={value:picture}
    shader.uniforms.plait={value:hem}
    shader.vertexShader='attribute vec3 place; varying vec3 vPlace;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPlace=place;')
    shader.fragmentShader=`uniform sampler2D knitted; uniform vec3 plait; varying vec3 vPlace; float woolHigh=0.;\n`+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        {
          vec2 st=vPlace.xy/${wide.toFixed(3)}*${stitches.toFixed(1)}, w=fwidth(st);
          // From far away only the colours are left: a stitch smaller than a few points of the screen would swim.
          float near=1.-smoothstep(.10,.34,max(w.x,w.y));
          if(vPlace.z>.5) {
            // A plait round the hem: two strands that cross.
            float a=vPlace.x*21., s=vPlace.y*6.2832;
            float strand=.5+.5*sin(a*3.1416+s*2.);
            woolHigh=strand*.8;
            diffuseColor.rgb=plait*mix(.62,1.08,strand);
          } else {
            // Stocking stitch: every stitch is a V, and leans over the one below it.
            vec2 f=fract(st)-.5; float v=f.y+abs(f.x)*.9-.25;
            float leg=1.-smoothstep(.12,.46,abs(fract(v+.5)-.5)), gap=smoothstep(.0,.13,abs(f.x))*smoothstep(.5,.38,abs(f.x));
            woolHigh=mix(.6,leg*gap,near);
            vec2 at=(floor(vec2(st.x,st.y+abs(f.x)*.9-.25))+.5)/${stitches.toFixed(1)};
            vec3 yarn=mix(texture2D(knitted,st/${stitches.toFixed(1)}).rgb,textureLod(knitted,at,0.).rgb,near);
            yarn*=yarn;
            float fibre=fract(sin(dot(floor(st*vec2(5.,9.)),vec2(12.99,78.23)))*43758.55);
            diffuseColor.rgb=yarn*mix(.92,mix(.50,1.12,woolHigh)*(.90+.18*fibre),near);
          }
        }`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), a=cross(sy,normal), b=cross(normal,sx);
          float det=dot(sx,a), far=smoothstep(9.,3.,length(vViewPosition));
          vec3 g=sign(det)*(dFdx(woolHigh)*a+dFdy(woolHigh)*b)*.0035*far;
          normal=normalize(abs(det)*normal-clamp(g,-abs(det),abs(det)));
        }`)
      .replace('#include <opaque_fragment>',`{
          // Light goes a little way through wool, and its fluff catches it at the edge.
          float facing=clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.);
          outgoingLight+=diffuseColor.rgb*pow(1.-facing,3.)*.35;
        }
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=>'party-wool'
  m.addEventListener('dispose',()=>picture.dispose())
  return m
}
