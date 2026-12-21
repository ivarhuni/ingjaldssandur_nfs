import { fastNormals } from './fast-normals'
import * as T from 'three'
import { castMaterial, type P } from './cast-kit'
import { kollaBulbs, type Kolla } from './kolla-ghost'
import type { CastFigure } from './cast-figure'
import type { Side } from './cast-body'

// Bettý's white duvet cover with the blue flowers. One cloth, 2.2 by 2.5 m,
// that hangs on her line, trots about the valley on Kolla's back, fills like a
// sail and comes down over Logi. Every shape is a function from the cloth to
// the scene, so any two can be blended and any second can be asked for.
export const duvetWide=2.2, duvetLong=2.5
const across=28, down=32
const {smoothstep,clamp,lerp}=T.MathUtils
/** Writes where the cloth's own point lies: metres from its middle, across and along. */
export type ClothShape=(x:number,z:number,out:T.Vector3)=>void

const flowers=`
  varying vec2 vCloth;varying vec3 vGlow;uniform float glow,clock,plain;uniform vec4 eyes;
  vec3 duvet(vec2 p){
    vec3 white=vec3(.90,.93,.96);
    if(plain>.5){
      // A bed sheet straight from the cupboard: only the creases it was folded on.
      vec2 fold=abs(fract(p/.46)-.5)*.46;
      return white*(1.-.07*(1.-smoothstep(.0,.012+length(fwidth(p)),min(fold.x,fold.y))));
    }
    float aa=clamp(length(fwidth(p))/.27,.01,.5);
    vec2 g=p/.27;g.x+=.5*mod(floor(g.y),2.);
    vec2 id=floor(g),q=fract(g)-.5;
    float h=fract(sin(dot(id,vec2(12.989,78.233)))*43758.55),a=h*6.2832;
    q-=.13*vec2(h-.5,fract(h*7.)-.5);
    q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
    float r=length(q),petal=.235*(.74+.26*cos(5.*atan(q.y,q.x)));
    vec3 blue=mix(vec3(.035,.13,.52),vec3(.10,.36,.82),fract(h*13.));
    vec3 c=mix(white,blue,1.-smoothstep(petal-aa,petal+aa,r));
    c=mix(c,vec3(.95,.62,.10),1.-smoothstep(.062-aa*.5,.062+aa*.5,r));
    vec2 rim=vec2(${(duvetWide/2).toFixed(2)},${(duvetLong/2).toFixed(2)})-abs(p);
    float hem=min(rim.x,rim.y),soft=.012+length(fwidth(p));
    c=mix(c,vec3(.05,.2,.62),smoothstep(.05-soft,.05,hem)*(1.-smoothstep(.085,.085+soft,hem)));
    return c;
  }
`

/** The cloth itself, for the cover and for a scrap of it caught on a fence. */
export function duvetMaterial(plain=false) {
  const material=castMaterial(1.25), light=material.onBeforeCompile
  material.name='Duvet cover'
  material.vertexColors=false
  const uniforms={glow:{value:0},clock:{value:0},plain:{value:plain?1:0},eyes:{value:new T.Vector4(0,0,0,0)}}
  material.onBeforeCompile=function(shader,renderer) {
    light.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='attribute vec2 cloth;attribute vec3 lamp;varying vec2 vCloth;varying vec3 vGlow;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCloth=cloth;vGlow=lamp;')
    shader.fragmentShader=flowers+shader.fragmentShader
      .replace('#include <map_fragment>',`diffuseColor.rgb*=duvet(vCloth);
        // Where her eyes are the cloth sinks in a little, and something glints behind it.
        vec2 e=(vec2(abs(vCloth.x),vCloth.y)-eyes.xy)/vec2(.052,.062);
        float socket=exp(-dot(e,e)),glint=exp(-9.*dot(e,e));
        // Logi has cut two round holes in his.
        if(plain>.5)socket=1.-smoothstep(.75,1.05,dot(e,e)*2.2);
        diffuseColor.rgb*=1.-mix(.82,.97,plain)*socket*eyes.w;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(.05,.07,.11);
        totalEmissiveRadiance+=(.35+.65*diffuseColor.rgb)*vGlow*glow*(.9+.1*sin(clock*2.3+vCloth.y*9.));
        totalEmissiveRadiance+=vec3(1.,.55,.14)*glint*eyes.w*.9*(1.-plain);`)
  }
  material.customProgramCacheKey=()=>'duvet cover'
  return {material,uniforms}
}

const a=new T.Vector3(), b=new T.Vector3()
export const mixShapes=(from:ClothShape,to:ClothShape,k:number):ClothShape=>k<=0?from:k>=1?to:(x,z,out)=>{
  const first=new T.Vector3()
  from(x,z,first)
  to(x,z,out)
  out.lerpVectors(first,out,k)
}

// Cloth from the crown: distance along it, radius, height below the crown.
const hood=[[0,0,-.05],[.1,.095,-.035],[.2,.165,.035],[.31,.185,.15],[.41,.185,.25],[.57,.295,.35]] as const
/** A person under the cloth: where the crown is, how far the hips are from below it, and where the hands push it out. */
interface Under {at:P, height:number, yaw:number, hips?:readonly [x:number,z:number], hands?:readonly {angle:number,far:number,low:number}[]}
function under({at,height,yaw,hips:[hx,hz]=[0,0],hands=[]}:Under,t:number):ClothShape {
  const c=Math.cos(yaw), s=Math.sin(yaw)
  return (x,z,out)=>{
    const d=Math.hypot(x,z), angle=Math.atan2(x,z), i=Math.max(1,hood.findIndex(p=>p[0]>=d)), past=Math.max(0,d-.57)
    const p=hood[i-1], q=hood[i], k=past?1:(d-p[0])/(q[0]-p[0])
    const fold=past*(.16*Math.sin(angle*9+1.3)+.07*Math.sin(angle*17+t*1.3))
    let r=(past?hood[5][1]:lerp(p[1],q[1],k))+past*.16+fold, low=past?hood[5][2]+past*.97:lerp(p[2],q[2],k)
    let flat=lerp(1,.78,smoothstep(d,.3,.6))
    for(const hand of hands) {
      // Along an arm the cloth runs out to the hand before it falls.
      const w=smoothstep(Math.cos(angle-hand.angle),.45,.95)*smoothstep(hand.far,.2,.36)
      if(!w)continue
      const run=Math.hypot(hand.far-.2,hand.low-.26), u=clamp((d-.42)/run,0,1), over=Math.max(0,d-.42-run)
      if(d>.42) {
        r=lerp(r,lerp(.2,hand.far,u)+over*.1+fold*.5,w)
        low=lerp(low,lerp(.26,hand.low,u)+over*.97,w)
        flat=lerp(flat,1,w)
      }
    }
    const lean=smoothstep(d,.25,.7), lx=r*Math.sin(angle)+hx*lean, lz=r*Math.cos(angle)*flat+hz*lean
    out.set(at[0]+lx*c+lz*s,Math.max(at[1]+.02,at[1]+height-low),at[2]-lx*s+lz*c)
  }
}
/** Over a person of this height standing at a point, down past the elbows. */
export const overPerson=(at:P,height:number,yaw=0,t=0):ClothShape=>under({at,height,yaw},t)
/** Over one of the cast as they stand this instant: it follows the head, and arms held out hold it out. Pose the figure first. */
export function overFigure(figure:CastFigure,t=0):ClothShape {
  const {position:root,rotation:{y:yaw}}=figure.root, head=figure.joint('head').position, hs=figure.look.build.head??1, c=Math.cos(yaw), s=Math.sin(yaw)
  const height=head.y+.345*hs
  const hands=(['foreL','foreR','fingersL','fingersR'] as const).map(joint=>{
    const p=figure.joint(joint).position, x=p.x-head.x*.5, z=p.z-head.z*.5, room=joint.startsWith('fore')?.05:.12
    return {angle:Math.atan2(x,z),far:Math.hypot(x,z)+room,low:height-p.y-.09}
  })
  return under({at:[root.x+head.x*c+head.z*s,root.y,root.z-head.x*s+head.z*c],height,yaw,hips:[-head.x*.6,-head.z*.6],hands},t)
}

/** Folded small and hung over somebody's forearm, as Bettý does when it is hers again. Pose the figure first, with 'carry' on that arm. */
export function overArm(figure:CastFigure,side:Side='L'):ClothShape {
  figure.root.updateMatrix()
  const own=figure.root.matrix, elbow=figure.joint(('fore'+side) as 'foreL').position.clone().applyMatrix4(own), wrist=figure.joint(('hand'+side) as 'handL').position.clone().applyMatrix4(own)
  const along=wrist.clone().sub(elbow).normalize(), middle=elbow.clone().lerp(wrist,.62), out2=new T.Vector3(along.z,0,-along.x).normalize(), rise=new T.Vector3().crossVectors(out2,along).normalize()
  if(rise.y<0)rise.negate()
  // Seven folds across and four along, like a screen.
  const fold=(v:number,size:number,n:number)=>{const f=clamp(v/size*n,0,n-1e-6), i=Math.floor(f), k=f-i;return {i,at:(i%2?1-k:k)-.5}}
  return (x,z,out)=>{
    const u=fold(x+x0,duvetWide,7), v=fold(z+z0,duvetLong,4), layer=(u.i*4+(u.i%2?3-v.i:v.i))*.0024
    const r=.05+layer, hang=v.at*duvetLong/4, turn=clamp(hang/r,-Math.PI/2,Math.PI/2), past=Math.max(0,Math.abs(hang)-r*Math.PI/2)
    out.copy(middle).addScaledVector(along,u.at*duvetWide/7+.01*Math.sin(v.i*2+hang*9)).addScaledVector(rise,r*Math.cos(turn)-r*.3).addScaledVector(out2,r*Math.sin(turn)+Math.sign(hang)*past*.1)
    out.y-=past
  }
}
const x0=duvetWide/2, z0=duvetLong/2

/** From wherever it is, up and down over somebody's head, the middle first. k runs 0 to 1, beside a 'hood' act. */
export function pulledOver(from:ClothShape,figure:CastFigure,k:number,t=0):ClothShape {
  const to=overFigure(figure,t), high=figure.root.position.y+figure.height+.16
  return (x,z,out)=>{
    const late=.4*Math.hypot(x,z)/1.7, e=smoothstep(k,late,late+.6), first=new T.Vector3()
    from(x,z,first)
    to(x,z,out)
    const top=Math.max(first.y,high)
    // Up in front of him, over the crown, and down.
    out.lerpVectors(first,out,smoothstep(e,.3,1))
    out.y=lerp(out.y,Math.max(out.y,top),Math.sin(Math.PI*Math.min(1,e*1.15)))
  }
}

/** Full of wind, wherever it is in the air. open runs from a bell to a flying carpet. */
export function sail(at:P,{open=.3,yaw=0,pitch=0,roll=0,t=0,flap=1}:{open?:number,yaw?:number,pitch?:number,roll?:number,t?:number,flap?:number}={}):ClothShape {
  const turn=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ')), curl=lerp(1.12,.32,open)
  return (x,z,out)=>{
    const d=Math.hypot(x,z)||1e-4, bent=d*curl, r=Math.sin(Math.min(bent,1.75))/curl, edge=smoothstep(d,.4,1.5)
    const wave=flap*(.11*Math.sin(z*4.6-t*8.1)+.05*Math.sin(x*6.1+z*2.2-t*11.3))*(.35+edge)
    out.set(x/d*r,-(1-Math.cos(Math.min(bent,1.9)))/curl+wave,z/d*r+.04*flap*Math.sin(x*5-t*7)).applyQuaternion(turn)
    out.x+=at[0]
    out.y+=at[1]
    out.z+=at[2]
  }
}

/** Folded over a washing line between two pegs. wind runs from still air to a gale. */
export function onLine(from:P,to:P,t=0,wind=.5):ClothShape {
  const dx=to[0]-from[0], dz=to[2]-from[2], l=Math.hypot(dx,dz)||1, ux=dx/l, uz=dz/l
  return (x,z,out)=>{
    const u=clamp(x/duvetWide+.5,0,1), drop=Math.abs(z), side=Math.sign(z)||1, along=(u-.5)*duvetWide+l/2
    const sag=.07*Math.sin(Math.PI*u)+.016*Math.sin(u*Math.PI*8)*(1-smoothstep(drop,0,.4))
    const gust=wind*(.62+.38*Math.sin(t*2.1+u*1.7)), belly=gust*(.34*drop+.3*drop*drop)
    const ripple=wind*drop*(.15*Math.sin(drop*5.2-t*8.6+u*3.1)+.06*Math.sin(u*13-t*10.4))
    const off=belly+ripple+side*.018*(1-wind*.4)
    out.set(from[0]+ux*along-uz*off,lerp(from[1],to[1],u)-sag-Math.sqrt(Math.max(.2*drop*drop,drop*drop-belly*belly*.8)),from[2]+uz*along+ux*off)
  }
}

/** Pushes a point of cloth up and out of Kolla's head, neck and back, so nothing of her shows through. */
function clearOf(kolla:Kolla) {
  kolla.root.updateMatrix()
  const own=kolla.root.matrix, k=kolla.size, {poll,nose}=kolla, v=new T.Vector3()
  const at=(x:number,y:number,z:number)=>new T.Vector3(x,y-.62,z+.08).applyMatrix4(kolla.spine)
  const balls=([[poll.clone().add(a.set(0,-.1,.0)),.2],[poll.clone().lerp(nose,.6).add(a.set(0,.0,.0)),.15],[poll.clone().lerp(at(0,.9,.25),.5),.2],
    [at(0,.72,.12),.33],[at(0,.72,-.16),.34],[at(0,.72,-.44),.32]] as [T.Vector3,number][]).map(([c,r])=>[c.applyMatrix4(own),r*k] as const)
  return (p:T.Vector3)=>{
    for(const [c,r] of balls) {
      const d=v.subVectors(p,c).length()
      if(d>=r)continue
      // Up rather than sideways: the cloth came from above.
      v.y+=1.1*(r-d)
      p.copy(c).addScaledVector(v,r/Math.max(1e-4,v.length()))
    }
  }
}

/** On Kolla's back, from her tail over her ears and down past her nose. speed only bends the hem. */
export function onKolla(kolla:Kolla,t=0,speed=0,beat=0):ClothShape {
  kolla.root.updateMatrix()
  const own=kolla.root.matrix.clone()
  const spine=(x:number,y:number,z:number)=>new T.Vector3(x,y-.62,z+.08).applyMatrix4(kolla.spine)
  // Her outline from tail to nose: each stop has a half width.
  const stops=[[spine(0,.58,-.7),.24],[spine(0,.82,-.66),.3],[spine(0,1,-.44),.375],[spine(0,1.025,-.05),.4],[spine(0,1.01,.22),.37],
    [kolla.poll.clone().lerp(spine(0,1.06,.3),.5),.27],[kolla.poll.clone().add(a.set(0,.06,-.03)),.215],[kolla.poll.clone().lerp(kolla.nose,.45).add(a.set(0,.085,.05)),.175],
    [kolla.nose.clone().add(a.set(0,.09,.03)),.13],[kolla.nose.clone().add(a.set(0,-.06,.075)),.14]] as const
  const length=[0]
  for(let i=1;i<stops.length;i++)length.push(length[i-1]+stops[i][0].distanceTo(stops[i-1][0]))
  const total=length[stops.length-1], middle=(total-.12)/2, clear=clearOf(kolla)
  return (x,z,out)=>{
    const s=z+middle, found=length.findIndex(v=>v>=s), i=Math.max(1,found<0?stops.length-1:found)
    const k=clamp((s-length[i-1])/(length[i]-length[i-1]),0,1), e=k*k*(3-2*k)
    b.lerpVectors(stops[i-1][0],stops[i][0],e)
    const before=Math.max(0,-s), after=Math.max(0,s-total), end=before+after, way=after?1:-1
    const half=lerp(stops[i-1][1],stops[i][1],e)+end*.34, arc=half*1.36
    const d=Math.abs(x), side=Math.sign(x)||1, angle=Math.min(1,d/arc)*Math.PI/2, past=Math.max(0,d-arc)
    const hung=end?smoothstep(end,0,.2):0, round=1-Math.cos(angle), drop=past+end
    // Deep soft folds, deeper the farther it hangs.
    const fold=(1-Math.exp(-2.6*drop))*(.07*Math.sin((past?z*15:0)+(end?x*17:0)+1.1)+.025*Math.sin(z*31+x*23+t*2.2))
    const swing=drop*drop*(.16*clamp(speed*.2,0,1)+.05*Math.sin(beat-drop*2.4+z*2))
    out.set(b.x+side*(half*Math.sin(angle)+past*.2+(past?fold:0)),
      b.y-end*.96-past*.96-half*.74*round*(1-hung),
      b.z+way*(end*.14+(end?fold:0))-way*half*.8*round*hung-swing)
    out.y=Math.max(out.y,.025+.01*Math.sin(z*19+x*13))
    clear(out.applyMatrix4(own))
  }
}

export interface Release {
  /** Scene second at which the sound goes in under the hem. */
  t:number
  /** Whoever it comes down on: where they stand and how tall they are. */
  on:P
  height:number
  yaw?:number
  /** The one it lands on, when it is one of the cast: then the cloth follows head and arms. */
  figure?:CastFigure
}
/** The unmasking: fill and lift to 4 s, across the headlights to 6.4 s, then down over somebody. */
export function releaseAt(kolla:Kolla,{t:start,on,height,yaw=0,figure}:Release,t:number):{shape:ClothShape,glow:number,eyes:number} {
  const u=t-start, worn=onKolla(kolla,t)
  if(u<=0)return {shape:worn,glow:1,eyes:1}
  const from=kolla.root.position, heading=Math.atan2(on[0]-from.x,on[2]-from.z)
  // It swells on her back like a sail filling, sinks a little, and goes.
  const fill=smoothstep(u,1.7,2.9), swell=smoothstep(u,0,.8)*(.62+.38*Math.sin(u*4.4))
  const puffed:ClothShape=(x,z,out)=>{
    worn(x,z,out)
    const far=smoothstep(Math.hypot(x,z),.2,1.3), wide=1+.34*swell*(.35+.65*far)
    out.set(from.x+(out.x-from.x)*wide,out.y+swell*(.3-.12*far+.03*Math.sin(x*7+z*5-t*9)),from.z+(out.z-from.z)*wide)
  }
  const rise=smoothstep(u,1.9,4.1), go=smoothstep(u,3.9,6.4), top=lerp(1.25,Math.max(3.2,height+1.35),rise)
  // Its middle starts over her shoulders, so it lifts off her head and not through it.
  const turn=kolla.root.rotation.y, ahead=.34*kolla.size
  const air:P=[lerp(from.x+ahead*Math.sin(turn),on[0],go),from.y+top+.5*Math.sin(Math.PI*go)-.55*smoothstep(u,5.8,6.5),lerp(from.z+ahead*Math.cos(turn),on[2],go)]
  const flying=sail(air,{open:lerp(.05,.75,smoothstep(u,2.2,3.6))*(1-.7*smoothstep(u,5.5,6.5)),yaw:heading,
    pitch:-.35*Math.sin(Math.PI*go),roll:.16*Math.sin(u*2.4),t,flap:smoothstep(u,.3,2)})
  const settle=figure?overFigure(figure,t):overPerson(on,height,yaw,t)
  // The middle of the cloth finds the head first; the rest follows it down.
  const landing:ClothShape=(x,z,out)=>{
    const late=.45*Math.hypot(x,z)/1.5, k=smoothstep(u,6+late,6.75+late), first=new T.Vector3()
    flying(x,z,first)
    settle(x,z,out)
    out.lerpVectors(first,out,k)
  }
  const clear=clearOf(kolla), lifting=mixShapes(puffed,flying,fill)
  return {shape:u>6?landing:(x,z,out)=>{lifting(x,z,out);clear(out)},glow:1-smoothstep(u,1.8,2.6),eyes:1-smoothstep(u,0,.8)}
}

export class DuvetCover {
  readonly mesh:T.Mesh<T.BufferGeometry,T.Material>
  readonly triangles=across*down*2
  private readonly uniforms:ReturnType<typeof duvetMaterial>['uniforms']
  /** Bettý's flowered cover, or with plain Logi's own white sheet, which may be larger. */
  constructor({plain=false,size=1}:{plain?:boolean,size?:number}={}) {
    const {material,uniforms}=duvetMaterial(plain), g=new T.BufferGeometry(), cloth:number[]=[], lamp:number[]=[], index:number[]=[]
    this.uniforms=uniforms
    // Colour from inside, baked where each bulb lies against the cloth.
    const colour=new T.Color()
    for(let j=0;j<=down;j++)for(let i=0;i<=across;i++) {
      const x=(i/across-.5)*duvetWide*size, z=(j/down-.5)*duvetLong*size
      cloth.push(x,z)
      const sum=[0,0,0]
      for(const bulb of kollaBulbs) {
        const [bx,by,bz]=bulb.at, side=Math.sign(bx)||1, top=.95-by/100
        const u=side*Math.min(1.05,Math.abs(bx)/100*.9+Math.max(0,top)), v=bz/100+(bulb.joint==='neck'?.22:.02)
        const w=.95*Math.exp(-((x-u)**2+(z-v)**2)/.017)
        colour.setHex(bulb.hex)
        sum[0]+=w*colour.r
        sum[1]+=w*colour.g
        sum[2]+=w*colour.b
      }
      lamp.push(...sum)
      if(i<across&&j<down) {
        const p=j*(across+1)+i, q=p+across+1
        index.push(p,q,p+1,p+1,q,q+1)
      }
    }
    const buffer=()=>new T.BufferAttribute(new Float32Array(cloth.length/2*3),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',buffer())
    g.setAttribute('normal',buffer())
    g.setAttribute('cloth',new T.Float32BufferAttribute(cloth,2))
    g.setAttribute('lamp',new T.Float32BufferAttribute(lamp,3))
    g.setIndex(index)
    this.mesh=new T.Mesh(g,material)
    this.mesh.name=plain?'Logi · white sheet':'Bettý · duvet cover'
    this.mesh.castShadow=this.mesh.receiveShadow=true
    this.mesh.frustumCulled=false
    this.drape(sail([0,2,0]))
  }
  /** Lays the cloth. glow is the string of lights inside it; eyes is the look of a ghost. */
  drape(shape:ClothShape,{glow=0,eyes=0,t=0,face=.95,apart=.085}:{glow?:number,eyes?:number,t?:number,/** Metres of cloth from its middle to the eyes, and from one eye to the nose. */face?:number,apart?:number}={}) {
    const g=this.mesh.geometry, at=g.getAttribute('position') as T.BufferAttribute, cloth=g.getAttribute('cloth'), out=new T.Vector3()
    for(let i=0;i<at.count;i++) {
      shape(cloth.getX(i),cloth.getY(i),out)
      at.setXYZ(i,out.x,out.y,out.z)
    }
    at.needsUpdate=true
    fastNormals(g)
    this.uniforms.glow.value=glow
    this.uniforms.clock.value=t
    this.uniforms.eyes.value.set(apart,face,0,eyes)
  }
  /** Trotting about on Kolla, lit from inside. */
  haunt(kolla:Kolla,{t=0,speed=0,beat=0,glow=1,eyes=1}:{t?:number,speed?:number,beat?:number,glow?:number,eyes?:number}={}) {
    this.drape(onKolla(kolla,t,speed,beat),{glow,eyes,t})
  }
}
