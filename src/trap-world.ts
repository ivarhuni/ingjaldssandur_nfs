import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Act as CastAct, Mark } from './cast-acts'
import { grip, held, weldingMask } from './cast-props'
import { cars, makeTune } from './cars'
import { Company, seatInCab, seats, steering } from './cutscene-cast'
import type { Ground, View } from './cutscene-camera'
import { settle } from './cutscene-set'
import { marksA5 } from './cutscenes/marks-a5'
import { Glows, Puffs } from './cutscenes/night-lights'
import { turnip } from './cutscenes/set-a5-airstrip'
import { DuvetCover, overFigure } from './duvet-cover'
import type { FieldContext } from './field'
import { Shape, type LanePose } from './ghost-chase'
import { tr } from './i18n'
import { Kolla, kollaAt, track, type Track } from './kolla-ghost'
import { withPlate } from './plates'
import { Shadows } from './shadows'
import { storyHay } from './story-hay'
import { Parts, pivot, type Point } from './story-machinery-parts'
import { makeTrailVehicle } from './trail-vehicles'
import { makeVehicle } from './vehicle'

// The yard in front of Samkomuhúsið on the night of the two traps, and the
// meadow between it and the cellar. The hall's gable is at x -703.6 and its
// door at z -755.4; the lane runs east along z -769 and down to the road.
const {clamp,lerp,smoothstep:smooth}=T.MathUtils
const west=-Math.PI/2
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
const solid=(glow=0x000000)=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:glow})
/** Towards something on the ground, as the cast count it. */
const towards=(from:readonly [number,number],to:readonly [number,number])=>Math.atan2(to[0]-from[0],to[1]-from[1])

// ---------------------------------------------------------------- plan A
const middle=-757
export const funnel={
  start:{x:-633,z:-768.4,yaw:west} as LanePose,
  /** In from the lane, a nudge for each of three bales, and a stop with the whole trap ahead. */
  lane:track([[-633,-768.4],[-641,-768],[-648.5,-766.4],[-654.5,-763.2],[-660,-759.7],[-665,-757.8],[-669.5,-757.1],[-672.5,middle]]),
  loose:[{from:[-653.4,-764],to:[-680.6,-763.6]},{from:[-661.4,-759.2],to:[-680.6,-750.4]},{from:[-668.9,-757.2],to:[-684.2,-762.1]}] as const,
  set:[[-677,-765.2],[-677,-748.8],[-684.2,-751.9]] as const,
  king:[-680.4,middle] as const,
  masseys:[{car:'massey',who:'gudni',way:[[-716,-772.5],[-703,-770],[-696,-764.6],[-692.4,-762],[-689,-761.9]]},
    {car:'massey-rod',who:'mundi',way:[[-716,-742.5],[-703,-744.5],[-696,-749.4],[-692.4,-752],[-689,-752.1]]}] as const,
  /** The line the banner hangs over. */
  line:-686.7,
  logi:[-687.1,middle] as const,
  /** One more bale behind them all, out of the lamplight, with three of Una's turnips on it. */
  larder:[-699.6,-759.4] as const,
  lens:{eye:[-664.6,2.5,-752.6],aim:[-686,1.75,-757.2],fov:35},
} as const
/** Seconds from the horn: the Masseys stand, the banner is up, Logi is under it. */
export const arrive=4.3, raised=6.4, under=10.4
export const flightTime=.86

const ring=(ground:Ground,x:number,z:number,r:number)=>{
  const path=new T.CatmullRomCurve3(Array.from({length:14},(_,i)=>{const a=i/14*2*Math.PI, u=x+r*Math.sin(a), v=z+r*Math.cos(a);return new T.Vector3(u,ground(u,v)+.035,v)}),true)
  return new T.Mesh(new T.TubeGeometry(path,42,.045,5,true).scale(1,1,1),new T.MeshBasicMaterial({color:0xe8f0f6}))
}
const line=(hex:number,r:number)=>{
  const mesh=new T.Mesh(new T.CylinderGeometry(r,r,1,6).translate(0,.5,0),new T.MeshLambertMaterial({color:hex,emissive:new T.Color(hex).multiplyScalar(.32)})), up=new T.Vector3(0,1,0), d=new T.Vector3()
  mesh.frustumCulled=false
  return {mesh,between(a:T.Vector3,b:T.Vector3) {
    const l=d.subVectors(b,a).length()
    mesh.position.copy(a)
    mesh.scale.set(1,Math.max(.001,l),1)
    mesh.quaternion.setFromUnitVectors(up,d.divideScalar(l||1))
  }}
}

/** The king of Vorblóm's kubb, as tall as Aron, with a face he takes seriously. */
function makeKing() {
  const root=new T.Group(), p=new Parts(), wood=0xffc17e, gold=0xf6c343, red=0xd2232e
  p.box(wood,[.36,1,.36],[0,.5,0],.03)
  p.box(red,[.385,.2,.385],[0,.13,0],.02)
  p.box(gold,[.4,.05,.4],[0,.25,0],.012)
  p.box(red,[.385,.2,.385],[0,.93,0],.02)
  p.box(gold,[.41,.06,.41],[0,.81,0],.012)
  for(const x of [-1,1])for(const z of [-1,1]) {
    p.add(gold,new T.ConeGeometry(.11,.24,4).rotateY(Math.PI/4).translate(x*.1,1.13,z*.1))
    p.oval(red,[.03,.03,.03],[x*.1,1.26,z*.1])
  }
  for(const s of [-1,1]) {
    p.oval(0x17202a,[.026,.045,.014],[s*.08,.68,.184])
    p.oval(0xffffff,[.009,.012,.006],[s*.08+.01,.7,.197])
    p.box(0x8a5328,[.09,.02,.02],[s*.085,.755,.185],.005,0)
    p.oval(0xb77340,[.085,.034,.03],[s*.07,.555,.195])
  }
  p.finish(root,'Kóngurinn',solid(0x2a1a0c))
  return root
}
/** Hay where a fork left it: a soft mound, and all the straws that will not lie down. */
function heap(p:Parts,[w,h,d]:Point,[x,y,z]:Point,n:number,seed=0) {
  const bed=[0xe0be5e,0xd6b150,0xe8c96c,0xcda748,0xdcb957], straw=[0xf6e09a,0xc79c42,0xeccb6b,0xb48835,0xfbeab0], nx=Math.ceil(w/.055), nz=Math.ceil(d/.055)
  const lie=(a:number,b:number)=>{
    const round=(1-Math.abs(a)**3)*(1-Math.abs(b)**3), u=a*w, v=b*d+seed
    return h*Math.max(0,round)**.6*(.8+.11*Math.sin(u*4.3+1.5*Math.sin(v*2.3))+.07*Math.sin(v*4.7+u*2.9)+.018*Math.sin(u*17-v*13))
  }
  // Short runs of one colour, laid every way: that is what makes it hay and not a cushion.
  const strip=(i:number,j:number)=>{const a=i/nx*2-1, b=j/nz*2-1;return new T.Vector3(x+a*w/2,y+lie(a,b)+.014*(hash(i*7.3+j*3.1+seed)-.5),z+b*d/2)}
  const tones=bed.map(()=>[] as number[])
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++) {
    const q=[strip(i,j),strip(i+1,j),strip(i,j+1),strip(i+1,j+1)], tone=tones[Math.floor(5*hash(Math.floor((i+j*.4)/2)*3.7+Math.floor((j-i*.3)/3)*1.9+seed))]
    for(const k of [0,2,1,1,2,3])tone.push(q[k].x,q[k].y,q[k].z)
  }
  tones.forEach((at,i)=>{
    if(!at.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(at,3))
    g.setAttribute('uv',new T.BufferAttribute(new Float32Array(at.length/3*2),2))
    // Lit as one soft mound, whatever colour each tuft is.
    const n=new Float32Array(at.length), up=new T.Vector3()
    for(let k=0;k<at.length;k+=3) {
      const a=(at[k]-x)/w*2, b=(at[k+2]-z)/d*2, e=.05
      up.set((lie(a-e,b)-lie(a+e,b))/(e*w),1.1,(lie(a,b-e)-lie(a,b+e))/(e*d)).normalize().toArray(n,k)
    }
    g.setAttribute('normal',new T.BufferAttribute(n,3))
    p.add(bed[i],g)
  })
  for(let i=0;i<n;i++) {
    const a=hash(i*3.1+seed)*2-1, b=hash(i*2.3+seed+.4)*2-1, q:Point=[x+a*w/2,y+lie(a,b)-.01,z+b*d/2], t=hash(i+4)*6.28, l=.1+.22*hash(i+9), da=2*l*Math.cos(t)/w, db=2*l*Math.sin(t)/d
    // It lies along the mound, and one end of it does not.
    p.bar(straw[(i*7)%5],.0075,q,[q[0]+l*Math.cos(t),Math.max(y,y+lie(a+da,b+db)+.01+.075*hash(i+7)**2),q[2]+l*Math.sin(t)],3,.004)
  }
}

/** A banner between two poles: rolled, raised, and then on top of whoever was under it. */
class Banner {
  private static readonly cols=44
  private static readonly rows=12
  readonly mesh
  readonly high=1.95
  private readonly a=new T.Vector3()
  private readonly p=new T.Vector3()
  private readonly q=new T.Vector3()
  constructor(readonly width:number) {
    const {cols,rows}=Banner, g=new T.PlaneGeometry(width,this.high,cols,rows)
    this.mesh=new T.Mesh(g,new T.MeshLambertMaterial({map:this.paint(),side:T.DoubleSide,emissive:0x35332e}))
    this.mesh.name='Gildran · borðinn'
    this.mesh.frustumCulled=false
    this.mesh.castShadow=true
  }
  private paint() {
    const canvas=document.createElement('canvas'), w=canvas.width=1792, h=canvas.height=400, pen=canvas.getContext('2d')!
    pen.fillStyle='#fff6df'
    pen.fillRect(0,0,w,h)
    // Pennants along both hems, in the four colours of the summer fête.
    const flags=['#d2232e','#f6b92c','#1d86c8','#2f9a5f']
    for(let i=0;i<28;i++)for(const s of [0,1]) {
      pen.fillStyle=flags[(i+s)%4]
      pen.beginPath()
      pen.moveTo(i*64,s?h:0)
      pen.lineTo(i*64+64,s?h:0)
      pen.lineTo(i*64+32,s?h-50:50)
      pen.closePath()
      pen.fill()
    }
    const text=tr('WELCOME, BREKKUSKOTTA!','VELKOMIN, BREKKUSKOTTA!')
    pen.textAlign='center'
    pen.textBaseline='middle'
    let size=190
    do pen.font=`900 ${size-=4}px "Arial Rounded MT Bold","Avenir Next",Arial,sans-serif`
    while(size>70&&pen.measureText(text).width>w-150)
    pen.lineWidth=size*.12
    pen.lineJoin='round'
    pen.strokeStyle='#17233a'
    pen.strokeText(text,w/2,h/2+8)
    pen.fillStyle='#d2232e'
    pen.fillText(text,w/2,h/2+8)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    return map
  }
  /** top: metres above the ground. fall: seconds since nothing held it. over: who is under it, and how tall.
   *  He turns on the spot to get out, and that winds it round him: a parcel with two red socks. */
  frame(t:number,ground:Ground,top:number,open:number,fall:number,over?:{x:number,z:number,height:number}) {
    const wound=over?smooth(fall,.86,1.62):0
    const {cols,rows}=Banner, at=this.mesh.geometry.attributes.position as T.BufferAttribute, {a}=this
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++) {
      const u=i/cols-.5, v=j/rows, n=j*(cols+1)+i
      // Seen from the east the first letter is to the south.
      const z=middle-u*this.width, sag=.22*(1-4*u*u)
      a.set(funnel.line+.06*Math.sin(t*1.7+u*9+v*2)*v,ground(funnel.line,z)+top-sag-v*this.high*open,z)
      if(fall>0) {
        const k=smooth(fall-.09*(1-v)-.05*Math.abs(u),0,.78), e=k*k
        let x=funnel.line+(v-.42)*this.high*.92, w=middle-u*this.width*.96
        if(over) {
          // It gathers round him: a parcel, still talking.
          const d=Math.hypot(x-over.x,w-over.z), pull=.36*Math.exp(-((d/1.5)**2))
          x=lerp(x,over.x,pull);w=lerp(w,over.z,pull)
        }
        const fold=.05+.05*Math.sin(w*5.1+x*2.3)+.04*Math.sin(w*11-x*7)
        const bx=lerp(a.x,x,k), bz=lerp(a.z,w,k)
        let y=lerp(a.y,ground(x,w)+fold,e)+.3*Math.sin(Math.PI*k)*Math.sin(u*7+fall*8)*.4
        if(over) {
          const d=Math.hypot(bx-over.x,bz-over.z), body=over.height*(1-smooth(d,.2,.78))
          y=Math.max(y,ground(bx,bz)+body)
        }
        a.set(bx,y,bz)
        if(over&&wound) {
          // Up first and then round, or he stands there with a sheet about his waist.
          const goal=this.parcel(-u*this.width,(1-v)*this.high,(1-wound)*2.6,t,ground,over), lifted=lerp(a.y,goal.y,smooth(wound,0,.42))
          a.lerp(goal,wound).setY(lifted)
          // On its way round it stays outside him, head and all.
          const dx=a.x-over.x, dz=a.z-over.z, d=Math.hypot(dx,dz), foot=ground(over.x,over.z), h=a.y-foot
          if(wound<1&&d<.34&&h>.3) {
            const dome=1.7+.36*Math.sqrt(1-(d/.34)**2)
            if(h>1.55)a.y=Math.max(a.y,foot+dome)
            else {const out=.34/Math.max(d,.02);a.x=over.x+dx*out;a.z=over.z+dz*out}
          }
        }
      }
      at.setXYZ(n,a.x,a.y,a.z)
    }
    at.needsUpdate=true
    fastNormals(this.mesh.geometry)
  }
  /** Round him once from each side, closed over his head and open at the shins; what is left lies on the grass.
   *  s: metres along it from its middle, southwards. h: metres down from its upper hem. */
  private parcel(s:number,h:number,twist:number,t:number,ground:Ground,{x,z}:{x:number,z:number}) {
    const {p}=this, way=Math.sign(s)||1, d=Math.abs(s), once=2.25, on=Math.min(d,once), high=this.high
    const lump=.02*Math.sin(h*8+s*3.1)+.012*Math.sin(h*19-s*7), wriggle=.035*Math.sin(t*8.5)*(1-h/high)
    const r=(.335+.016*on+(way>0?.012:0)+lump)*(.16+.84*Math.sin(Math.min(1,h/.36)*Math.PI/2)), a=way*on/.385+twist
    p.set(x+r*Math.cos(a)+wriggle*.4,ground(x,z)+2.03-h*.92-.045*on*h/high+.02*Math.sin(s*5),z+r*Math.sin(a)+wriggle)
    if(d>once) {
      const past=d-once, k=smooth(past,0,.85), gx=x+.3+(.42-h/high)*1.15*(.6+.4*k), gz=z+way*(.3+past*.96)
      this.q.set(gx,ground(gx,gz)+.05+.05*Math.sin(gz*5.1+gx*2.3)+.04*Math.sin(gz*11-gx*7),gz)
      p.lerp(this.q,k)
    }
    return p
  }
  top(t:number,ground:Ground,top:number,out:T.Vector3) {return out.set(funnel.line,ground(funnel.line,middle)+top-.22,middle)}
}

const prepareAll=(ctx:FieldContext,model:ReturnType<typeof makeVehicle>)=>{
  ctx.prepareVehicle?.(model)
  Shadows.prepare(model.root)
  return model
}
/** The rope that held the banner, tied round whoever is in it, with a bow. Origin at its knot, +z out of the parcel. */
function bow() {
  const root=new T.Group(), p=new Parts(), hex=0xffb52e, r=.415
  p.pipe(hex,.021,Array.from({length:25},(_,i)=>{const a=i/24*2*Math.PI;return [r*Math.sin(a),.018*Math.sin(a*3),r*Math.cos(a)-r] as Point}),48)
  for(const s of [-1,1]) {
    p.pipe(hex,.019,[[0,0,.02],[s*.1,.1,.05],[s*.2,.09,.05],[s*.21,.0,.05],[s*.1,-.02,.05],[0,0,.03]],20)
    p.pipe(hex,.017,[[0,0,.03],[s*.05,-.1,.06],[s*.12,-.2,.05]],8)
  }
  p.oval(0xff9d1c,[.035,.035,.03],[0,0,.035])
  p.finish(root,'Slaufa á pakkanum',solid(0x4a2f06))
  return root
}
/** All that can be seen of him, and his opinion of it: one sleeve and one thumb. Origin at the elbow, +z out of the parcel. */
function thumbUp() {
  const root=new T.Group(), p=new Parts(), sleeve=0x079495, trim=0x49d2bd, skin=0xf6b68f, crease=0xd98d6b
  p.bar(sleeve,.082,[0,0,-.12],[0,.035,.27],14,.07)
  p.bar(trim,.0835,[0,.012,.02],[0,.018,.075],14,.0815)
  p.bar(0x15344a,.077,[0,.033,.25],[0,.038,.3],14,.075)
  p.oval(skin,[.074,.078,.086],[0,.05,.37])
  for(let i=0;i<4;i++)p.oval(i%2?skin:0xf9c19d,[.062,.021,.03],[-.022,.106-.036*i,.43])
  for(let i=0;i<3;i++)p.oval(crease,[.05,.004,.02],[-.024,.088-.036*i,.448])
  p.bar(skin,.031,[.008,.1,.365],[.012,.2,.35],10,.029)
  p.oval(skin,[.034,.046,.033],[.012,.226,.346])
  p.oval(0xffdbb2,[.02,.026,.008],[.012,.234,.317])
  p.finish(root,'Logi · þumall',solid(0x1d1512))
  return root
}
/** Two lamps that burn and light the ground a little ahead of a machine. */
export function headlights(glows:Glows,x:number,y:number,z:number,hex=0xffe3a8,spill=.3) {
  const lamps=[-1,1].map(s=>({s,i:glows.add(hex,.75,.009,0,0,0,0,.6)})), pool=glows.add(hex,4.4,0,0,0,0,0,0), p=new T.Vector3()
  return (model:T.Object3D,power:number)=>{
    model.updateMatrixWorld()
    for(const {s,i} of lamps) {
      glows.move(i,p.set(s*x,y,z).applyMatrix4(model.matrixWorld))
      glows.dim(i,power)
    }
    glows.move(pool,p.set(0,.3,z-3).applyMatrix4(model.matrixWorld))
    glows.dim(pool,spill*power)
  }
}
/** A work lamp on three legs, for a yard with a job to do. */
function workLamp(ground:Ground,glows:Glows,x:number,z:number,high:number,at:readonly [number,number]) {
  const root=new T.Group(), p=new Parts(), y=ground(x,z)
  for(let i=0;i<3;i++) {
    const a=i*2.094+.4
    p.bar(0xf2b413,.025,[.55*Math.cos(a),0,.55*Math.sin(a)],[0,high*.62,0],6)
  }
  p.bar(0x2c3541,.03,[0,high*.5,0],[0,high,0],6)
  p.finish(root,'Vinnuljós',solid())
  const head=new T.Mesh(new T.BoxGeometry(.5,.3,.12),new T.MeshBasicMaterial({color:0xfff0c8}))
  head.position.y=high
  head.rotation.set(0,Math.atan2(at[0]-x,at[1]-z),0)
  root.add(head)
  root.position.set(x,y,z)
  glows.add(0xffe2a6,1.7,.012,x,y+high,z,.85,.5)
  const light=new T.PointLight(0xffdca0,46,34,1.5)
  light.position.set(x+(at[0]-x)*.05,y+high+.1,z+(at[1]-z)*.05)
  return {root,light}
}

const {logi:[inX,inZ]}=funnel
/** Both hands against his chest, or they come out through the parcel. */
const tucked:CastAct={do:'hold',t:-9,at:{L:[inX+.2,1.12,inZ-.1],R:[inX+.2,1.16,inZ+.1]}}

export interface FunnelState {
  time:number
  /** When each bale was nudged, and the seconds one takes to its mark. */
  rolled:readonly (number|undefined)[], roll:number
  /** Seconds since the horn, and since the baton left the window. */
  called?:number, thrown?:number
  car:LanePose
  /** A film of it: no rings on the grass, and nobody but who the picture needs. More for them to do, on the clock of the horn. */
  film?:{logi:readonly CastAct[],drivers:readonly (readonly CastAct[])[],/** Turnips left on the bale behind. */left:number}
}
export class FunnelYard {
  readonly lens:View&{k:number}={eye:new T.Vector3(),aim:new T.Vector3(),fov:funnel.lens.fov,k:0}
  private readonly root=new T.Group()
  private readonly glows=new Glows(40,'Gildran · ljós')
  private readonly bales
  private readonly rings
  private readonly banner=new Banner(8.6)
  readonly masseys
  /** Guðni to the north and Mundi to the south, at their wheels. */
  readonly drivers
  private readonly king=makeKing()
  private readonly baton=new T.Group()
  private readonly rope=line(0xf3dfae,.022)
  private readonly bow=bow()
  private readonly thumb=thumbUp()
  private readonly stock:T.Group[]=[]
  private readonly cast
  private readonly path
  private readonly sheet=new DuvetCover({plain:true})
  private readonly dust=new Puffs(28,0xd8cfae,'Gildran · ryk')
  private readonly p=new T.Vector3()
  private readonly q=new T.Vector3()
  private readonly y:Ground
  constructor(private readonly ctx:FieldContext) {
    const {root,glows}=this, {ground}=ctx
    this.y=ground
    root.name='Gildran · tregtin við Samkomuhúsið'
    ctx.root.add(root)
    const hay=storyHay().shape, straw=solid(0x2b2008)
    const bale=(x:number,z:number,yaw:number)=>{
      const group=new T.Group(), mesh=new T.Mesh(hay,straw)
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      group.rotation.order='YXZ'
      group.rotation.y=yaw
      group.position.set(x,ground(x,z)+.7,z)
      root.add(group)
      return group
    }
    funnel.set.forEach(([x,z],i)=>bale(x,z,.35*(i%2?1:-1)))
    const [lx,lz]=funnel.larder, top=ground(lx,lz)+1.4
    bale(lx,lz,.2)
    for(const [i,k] of [0,.42,-.4].entries()) {
      const g=new T.Group(), p=new Parts()
      turnip(p,[0,0,0],.17,[.5*Math.cos(i*2.4),.8,.5*Math.sin(i*2.4)])
      p.finish(g,'Rófa á rúllunni',solid(0x3a2c2c))
      g.position.set(lx+.12*(i-1),top+.12,lz+k)
      root.add(g)
      this.stock.push(g)
    }
    // The roll lies across its own way.
    this.bales=funnel.loose.map(({from,to})=>bale(from[0],from[1],Math.atan2(to[0]-from[0],to[1]-from[1])))
    this.rings=funnel.loose.map(({to})=>{const mesh=ring(ground,to[0],to[1],1.12);root.add(mesh);return mesh})
    this.masseys=funnel.masseys.map(({car:id,who,way},i)=>{
      const car=cars.find(c=>c.id===id)!, model=prepareAll(ctx,makeVehicle(car,{...makeTune(car),wing:false,neon:false})), mast=new T.Group(), foot=new Parts(), pole=new Parts()
      foot.box(0x2c3541,[.5,.12,.2],[0,.62,-1.98],.02)
      foot.bar(0xc9d3da,.05,[0,.55,-2.05],[0,2.35,-2.05],8)
      foot.finish(model.root,'Stöng á Massey',solid())
      pole.bar(0xffc531,.036,[0,0,0],[0,2.2,0],8)
      pole.oval(0xffc531,[.075,.075,.075],[0,2.24,0])
      pole.finish(mast,'Stöng á Massey · efri hluti',solid(0x3a2a05))
      model.root.add(mast)
      root.add(model.root)
      return {model,mast,way:track(way.map(([x,z])=>[x,z] as const)),lamps:headlights(glows,.42,1.02,-1.55),i,who}
    })
    this.cast=new Company([{id:'logi',dress:'socks'},'gauja'],ground)
    this.drivers=this.masseys.map(({model,who})=>seatInCab(model.root,who,this.cast.material))
    held.clipboard(this.cast.figure('gauja'),this.cast.material)
    const door:[number,number]=[-701.2,-755.5]
    this.path=this.cast.path('logi',{x:door[0],z:door[1],yaw:Math.PI/2},[{t:.5,to:[-694.4,-757.9],speed:1.45},{t:5.6,to:[funnel.logi[0],funnel.logi[1]],speed:1.5,face:Math.PI/2}])
    const stick=new Parts(), wood=0xffc17e
    stick.bar(wood,.05,[0,-.42,0],[0,.42,0],10)
    for(const s of [-1,1]) {
      stick.bar(0x009bd4,.053,[0,s*.26,0],[0,s*.38,0],10)
      stick.bar(0xfff6df,.054,[0,s*.22,0],[0,s*.25,0],10)
    }
    stick.finish(this.baton,'Kastprik',solid(0x3a2408))
    this.king.rotation.order='YXZ'
    this.king.rotation.y=Math.PI/2
    const lamp=workLamp(ground,glows,-689.6,-744.4,3.1,[-683,-757])
    root.add(lamp.root,lamp.light,this.banner.mesh,this.king,this.baton,this.rope.mesh,this.bow,this.thumb,this.cast.root,this.sheet.mesh,this.dust.mesh,glows.mesh)
  }
  private puff(slot:number,age:number,x:number,z:number) {
    for(let i=0;i<7;i++) {
      const a=i*.9+slot, r=.5+1.1*Math.sqrt(clamp(age,0,1.2)), n=slot*7+i, on=age>0&&age<1.3
      this.dust.set(n,x+r*Math.sin(a),this.y(x,z)+.25+.3*clamp(age,0,1.3)*hash(i),z+r*Math.cos(a),.5+.9*clamp(age,0,1.3),on?.34*(1-age/1.3):0)
    }
  }
  frame(dt:number,state:FunnelState) {
    const {p,q,y}=this, {time,called,thrown,roll,car,film}=state
    for(const ring of this.rings)ring.visible=!film
    this.stock.forEach((g,i)=>{g.visible=i<(film?.left??3)})
    // ---------- three bales, each with somewhere to be ----------
    funnel.loose.forEach(({from,to},i)=>{
      const at=state.rolled[i], bale=this.bales[i], u=at===undefined?0:clamp((time-at)/roll,0,1), e=1-(1-u)**2.1, far=Math.hypot(to[0]-from[0],to[1]-from[1])
      const x=lerp(from[0],to[0],e), z=lerp(from[1],to[1],e), hop=u>0&&u<1?.22*Math.abs(Math.sin(e*far*.9))*(1-u):0
      const rest=at===undefined?0:time-at-roll, rock=rest>0?.16*Math.sin(rest*8)*Math.exp(-rest*3.2):0
      bale.position.set(x,y(x,z)+.7+hop,z)
      bale.rotation.x=e*far/.7+rock
      const mark=this.rings[i].material, home=rest>0
      mark.color.setHex(home?0xffc531:0xe8f0f6).multiplyScalar(home?1+1.4*Math.exp(-rest*3):.72+.28*Math.sin(time*4+i))
      this.puff(i,rest,to[0],to[1])
    })
    // ---------- two brothers on time ----------
    const show=called??-1, up=smooth(show,arrive,raised), top=1.15+3.2*up
    this.masseys.forEach(({model,mast,way,lamps,i},n)=>{
      const u=clamp((show-.25*i)/(arrive-.25*i),0,1), s=way.length*(1-(1-u)**1.9), at=way.at(s), speed=show<0?0:way.length*1.9*(1-u)**.9/arrive*Number(u<1)
      model.root.visible=show>=0
      settle(model,y,at.x,at.z,Math.PI-at.yaw)
      model.update(dt,speed,0,u>.6&&u<1,false,true)
      mast.position.set(0,.3+1.9*up,-2.05)
      lamps(model.root,show<0?0:.75)
      const acts:CastAct[]=[{do:'wave',t:arrive+.4+.3*n,dur:1.6,arm:n?'L':'R'}]
      if(thrown!==undefined)acts.push({do:'laugh',t:called!-thrown+flightTime+.7},{do:'point',t:called!-thrown+flightTime+.5,arm:n?'R':'L',toward:[0,.4,-6]})
      this.drivers[n].play(Math.max(0,show),film?film.drivers[n]:acts)
    })
    // ---------- the banner and the king who holds it ----------
    const fall=thrown===undefined?0:Math.max(0,thrown-flightTime-.12), hit=thrown===undefined?0:Math.max(0,thrown-flightTime)
    const {logi,king}=funnel, met=smooth(fall,.35,.75)
    this.banner.mesh.visible=show>arrive
    if(this.banner.mesh.visible)this.banner.frame(time,y,top,smooth(up,.05,.75),fall,{x:logi[0],z:logi[1],height:2.02-.1*met+.05*met*Math.sin(time*9)})
    const tied=smooth(fall,1.5,1.75)
    this.bow.visible=tied>0
    if(tied) {
      this.bow.position.set(logi[0]+.42+.014*Math.sin(time*8.5),y(logi[0],logi[1])+1.02,logi[1]+.02*Math.sin(time*8.5))
      this.bow.rotation.set(0,Math.PI/2,.03*Math.sin(time*8.5))
      this.bow.scale.setScalar(lerp(1.25,1,tied))
    }
    // The one thing he can still move.
    const agreed=film?.logi.find(a=>a.do==='thumb')?.t, since=agreed===undefined?-1:show-agreed
    this.thumb.visible=since>0
    if(since>0) {
      const k=smooth(since,0,.2), over=.22*Math.exp(-since*7)*Math.sin(since*22), pump=.05*smooth(since,2.6,2.75)*(1-smooth(since,3.5,3.7))*Math.abs(Math.sin((since-2.6)*9))
      this.thumb.position.set(logi[0]+.12,y(logi[0],logi[1])+1.24+pump,logi[1]+.3)
      this.thumb.rotation.set(-.34-over,.3,.05*Math.sin(time*5),'YXZ')
      this.thumb.scale.setScalar(1.5)
      this.thumb.translateZ(-.6*(1-k)+.1*over)
    }
    const tip=Math.min(1,hit/.42), lean=Math.PI/2*(tip*tip*1.06-.06*smooth(hit,.42,.6))
    this.king.position.set(king[0]-.18*Math.sin(lean),y(king[0],king[1])+.17*Math.sin(lean),king[1])
    this.king.rotation.x=-lean
    const taut=show>arrive&&fall<.5
    this.rope.mesh.visible=taut
    if(taut) {
      this.king.updateMatrixWorld()
      this.rope.between(p.set(0,1.02,-.12).applyMatrix4(this.king.matrixWorld),this.banner.top(time,y,Math.max(.1,top-7*fall*fall),q))
    }
    // ---------- one baton, out of the window ----------
    const right=Math.cos(car.yaw), ahead=Math.sin(car.yaw), hand=q.set(car.x-.95*right+.1*ahead,y(car.x,car.z)+1.34,car.z-.95*ahead-.1*right)
    this.baton.visible=thrown!==undefined
    if(thrown!==undefined) {
      const u=clamp(thrown/flightTime,0,1), after=Math.max(0,thrown-flightTime), x=lerp(hand.x,king[0]+.2,u), z=lerp(hand.z,king[1],u)
      const bounce=clamp(after/.5,0,1)
      this.baton.position.set(x+1.1*bounce,Math.max(y(x,z)+.06,lerp(hand.y,y(king[0],king[1])+.75,u)+1.15*4*u*(1-u)*.8+.5*Math.sin(Math.PI*bounce)-.75*bounce),z+.9*bounce)
      this.baton.rotation.set(0,Math.PI/2,Math.min(1,after?1:u)*9.4+after*3*(1-bounce))
    }
    // ---------- a second ghost, in red socks ----------
    const out=show>.3
    if(out) {
      const wrapped=met>.4
      this.cast.play('logi',show,[{do:'tiptoe',t:.4,dur:under-.6},...(wrapped?[]:[{do:'armsOut',t:.6} as CastAct]),{do:'look',t:under,toward:[king[0],1.6,king[1]]},...(fall?[{do:'worry',t:show-fall} as CastAct]:[]),...(wrapped?[tucked]:[]),...film?.logi.filter(a=>a.do!=='thumb')??[]],{blocking:this.path})
      this.sheet.mesh.visible=!wrapped
      this.sheet.drape(overFigure(this.cast.figure('logi'),time),{t:time,eyes:1})
    } else {
      this.cast.exit('logi')
      this.sheet.mesh.visible=false
    }
    if(film)this.cast.exit('gauja')
    const stand:[number,number]=[-682.6,-746.2], gauja:CastAct[]=[{do:'carry',t:-9,arm:'L'}]
    if(show<0)gauja.push({do:'point',t:-9,arm:'R',toward:[-681,.4,-756]})
    else gauja.push({do:'beckon',t:.4,dur:2.6,arm:'R'},{do:'look',t:3,toward:[logi[0],1.6,logi[1]]},...(fall>.4?[{do:'laugh',t:show-fall+.4} as CastAct,{do:'gasp',t:show-fall,dur:.6} as CastAct]:[]))
    if(!film)this.cast.play('gauja',Math.max(0,show),gauja,{blocking:this.cast.path('gauja',{x:stand[0],z:stand[1],yaw:towards(stand,[-676,-757])})})
    // ---------- where to look from ----------
    const {eye,aim}=funnel.lens, close=smooth(show,2,8)*.16+.12*smooth(fall,.1,.9)
    this.lens.eye.set(lerp(eye[0],aim[0],close),y(eye[0],eye[2])+eye[1],lerp(eye[2],aim[2],close))
    this.lens.aim.set(aim[0],y(aim[0],aim[2])+aim[1],aim[2])
    this.lens.fov=funnel.lens.fov-3*smooth(fall,.05,.6)
    this.puff(3,fall-.5,logi[0]+.6,logi[1])
    this.dust.commit()
  }
}

// ---------------------------------------------------------------- plan B
export const ramp={foot:-758.7,top:-761.3,x:-688,floor:.62,half:.86} as const
export const orchard={
  start:{x:-683.2,z:-719,yaw:0} as LanePose,
  /** Up past the five marks, round the front of the trailer and back to a place in the dark, 26 m off. */
  lane:track([[-683.2,-719],[-684,-729],[-684.3,-744],[-684.3,-757],[-683.6,-765],[-680.4,-770.6],[-674,-772.6],[-667,-770.6],[-661.6,-764.6],[-659.4,-757.4],[-660.2,-752.4],[-663.2,-750.6]]),
  marks:[[-688,-741],[-688,-745.6],[-688,-750.2],[-688,-754.8],[-688,-760.1]] as const,
  /** The ghost's own way: out of the dark, along the turnips and up. */
  walk:track([[-693,-712],[-690.4,-724],[-688.3,-733],[-688,-741],[-688,-750],[-688,ramp.foot],[-688,ramp.top],[-688,-762.5]]),
  betty:[-690.7,-757.3] as const,
  arelia:[-693.4,-752.6] as const,
  /** Where along it something with lights on stands and wonders, just short of the first turnip. */
  wonders:27.7,
  lens:{eye:[-661.4,1.7,-746.8],aim:[-688,1.15,-749.2],fov:30},
  /** Before that, while it drives round to hide: from across the field, with the lit trailer behind it. */
  across:{eye:[-647.5,2.5,-748.5],aim:[-683,1.3,-761.5],fov:33,from:50},
} as const
/** The ground, with the ramp and the floor of the trailer on it. */
export const upRamp=(ground:Ground):Ground=>(x,z)=>{
  const y=ground(x,z)
  if(Math.abs(x-ramp.x)>ramp.half+.2||z>ramp.foot||z<ramp.top-4.4)return y
  return Math.max(y,lerp(ground(ramp.x,ramp.foot)+.05,ground(ramp.x,ramp.top)+ramp.floor+.05,clamp((ramp.foot-z)/(ramp.foot-ramp.top),0,1)))
}

/** Bettý's sheep trailer: slats, a round roof, a ramp and a great deal of hay. Origin on the ground under its tail; the drawbar points to -z. */
/** hatch: on that side (1 right, -1 left) the two upper boards leave the middle bay open, wide enough for a ram's head. ramp: down on the ground, or else the tail is shut. */
export function sheepTrailer({hatch=0,ramp:open=true}:{hatch?:-1|0|1,ramp?:boolean}={}) {
  const root=new T.Group(), p=new Parts(), hay=new Parts(), long=4.3, half=.98, floor=ramp.floor, eave=2.05
  const green=0x2f7a52, pale=0xe9efe6, steel=0xa9b7c0
  p.box(0x7b5a36,[2*half,.09,long],[0,floor,-long/2],.01)
  for(const s of [-1,1]) {
    for(const z of [-.05,-long/3,-2*long/3,-long+.05])p.box(green,[.08,eave-floor+.1,.08],[s*half,(eave+floor)/2,z],.01)
    for(let i=0;i<5;i++)for(const [from,to] of hatch===s&&i>2?[[0,1/3],[2/3,1]]:[[0,1]])p.box(i<2?green:pale,[.035,.17,(to-from)*long],[s*(half+.02),floor+.2+i*.27,-(from+to)*long/2],.01)
    p.box(green,[.1,.1,long+.1],[s*half,eave,-long/2],.02)
    p.box(green,[.07,.16,long+.1],[s*(half+.01),floor-.05,-long/2],.02)
    for(const z of [-1.72,-2.52]) {
      p.add(0x15181d,new T.CylinderGeometry(.34,.34,.2,20).rotateZ(Math.PI/2).translate(s*(half+.16),.34,z))
      p.add(0xe9b23c,new T.CylinderGeometry(.17,.17,.215,14).rotateZ(Math.PI/2).translate(s*(half+.16),.34,z))
    }
    p.box(green,[.3,.05,1.7],[s*(half+.15),.75,-2.12],.02)
    p.bar(steel,.045,[s*.62,floor-.08,-long],[0,.52,-long-1.5],8)
  }
  p.add(pale,new T.CylinderGeometry(half+.1,half+.1,long+.16,24,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2).scale(1,.42,1).translate(0,eave,-long/2))
  for(let i=0;i<=5;i++)p.add(steel,new T.TorusGeometry(half+.11,.018,5,20,Math.PI).scale(1,.42,1).translate(0,eave,-.02-i*(long-.04)/5))
  p.box(pale,[2*half,.95,.05],[0,floor+.5,-long+.03],.01)
  p.bar(steel,.05,[0,.05,-long-1.4],[0,.52,-long-1.4],8)
  // The ramp, with cleats for small hooves.
  const down=ramp.foot-ramp.top, at=(k:number):Point=>[0,lerp(floor+.02,.05,k),k*down]
  if(!open)p.box(pale,[2*half,.95,.05],[0,floor+.5,.03],.01)
  else for(let i=0;i<9;i++) {
    const [x,y,z]=at((i+.5)/9)
    p.box(i%2?0x9a7044:0x8a6238,[2*ramp.half,.05,down/9+.01],[x,y,z],0,Math.atan2(floor,down))
    p.box(0xe9d3a4,[2*ramp.half-.1,.035,.05],[x,y+.035,z],.008,Math.atan2(floor,down))
  }
  p.finish(root,'Bettý · fjárkerra',solid(0x0b120e))
  heap(hay,[2*half-.08,1.12,long-.55],[0,floor+.04,-long/2-.25],1100)
  if(open)heap(hay,[1.5,.17,1.15],[0,floor-.05,.1],260,40)
  hay.finish(root,'Bettý · hey í kerrunni',solid(0x3b2a0a))
  const lantern=pivot(root,'Lukt í kerrunni',0,eave+.16,-.35), box=new Parts()
  box.box(0x2c3541,[.2,.04,.2],[0,.13,0],.01)
  box.box(0x2c3541,[.2,.04,.2],[0,-.13,0],.01)
  box.bar(0x2c3541,.01,[0,.14,0],[0,.26,0],5)
  box.finish(lantern,'Lukt',solid())
  const flame=new T.Mesh(new T.BoxGeometry(.13,.22,.13),new T.MeshBasicMaterial({color:0xffd27a}))
  lantern.add(flame)
  return {root,lantern}
}
function pail() {
  const root=new T.Group(), p=new Parts()
  p.add(0xa9b7c0,new T.LatheGeometry([[0,0],[.1,0],[.14,.24],[.15,.24],[.15,.25]].map(([r,y])=>new T.Vector2(r,y-.4)),18))
  p.add(0x6d7d88,new T.TorusGeometry(.14,.006,5,20,Math.PI).translate(0,-.16,0))
  for(let i=0;i<5;i++)p.oval(0xe8c766,[.05,.035,.05],[.07*Math.cos(i*1.3),-.17,.07*Math.sin(i*1.3)])
  p.finish(root,'Fata',solid())
  return root
}

export interface OrchardState {
  time:number
  /** When each turnip left the window. */
  laid:readonly (number|undefined)[]
  car:LanePose
  /** Seconds since the lamps went out, and 0 to 1 how still everybody is. */
  dark?:number, calm:number
  /** Metres along its walk, metres a second, and how bright. */
  ghost:number, pace:number, glow:number
  /** 0: the lens is across the field. 1: beside the car. */
  beside:number
}
export class OrchardYard {
  readonly lens:View&{k:number}={eye:new T.Vector3(),aim:new T.Vector3(),fov:orchard.lens.fov,k:0}
  /** Where along the walk each turnip lies. */
  readonly eaten:readonly number[]
  private readonly root=new T.Group()
  private readonly glows=new Glows(24,'Gildran · ljós')
  private readonly rings
  private readonly turnips
  private readonly cast
  private readonly shape
  private readonly light=new T.PointLight(0xffc66e,17,15,1.5)
  private readonly shine
  private readonly p=new T.Vector3()
  constructor(private readonly ctx:FieldContext) {
    const {root,glows}=this, {ground}=ctx
    root.name='Gildran · rófur upp rampinn'
    ctx.root.add(root)
    const trailer=sheepTrailer(), tail=ramp.top, floor=ground(ramp.x,tail)
    trailer.root.position.set(ramp.x,floor,tail)
    root.add(trailer.root)
    this.light.position.set(ramp.x,floor+1.95,tail+.25)
    this.shine=glows.add(0xffc66e,1.5,.012,ramp.x,floor+2.21,tail-.35,.85,.45)
    const rover=prepareAll(ctx,makeVehicle(cars.find(c=>c.id==='rover')!,{...makeTune(cars.find(c=>c.id==='rover')!),wing:false,neon:false}))
    settle(rover,ground,ramp.x,tail-8.1,0)
    rover.update(0,0,0,false,false,true)
    root.add(rover.root)
    const up=upRamp(ground)
    this.rings=orchard.marks.map(([x,z])=>{const mesh=ring(up,x,z,.62);root.add(mesh);return mesh})
    this.turnips=orchard.marks.map((_,i)=>{
      const g=new T.Group(), p=new Parts()
      turnip(p,[0,0,0],.2,[.5*Math.cos(i*2),.8,.5*Math.sin(i*2)])
      p.finish(g,'Rófa',solid(0x2c1f22))
      root.add(g)
      return g
    })
    this.eaten=orchard.marks.map(([,z])=>{
      let s=0
      while(s<orchard.walk.length&&orchard.walk.at(s).z>z+.55)s+=.1
      return s
    })
    this.cast=new Company(['betty','arelia'],ground)
    grip(this.cast.figure('betty'),pail(),'carry',{side:'L'})
    this.shape=new Shape(root,up)
    root.add(this.light,this.cast.root,glows.mesh)
  }
  frame({time,laid,car,dark,calm,ghost,pace,glow,beside}:OrchardState) {
    const {ground}=this.ctx, up=upRamp(ground), {betty,arelia,marks,walk}=orchard
    marks.forEach(([x,z],i)=>{
      const at=laid[i], g=this.turnips[i], age=at===undefined?-1:time-at, gone=ghost>this.eaten[i]
      const u=clamp(age/.7,0,1), right=Math.cos(car.yaw), ahead=Math.sin(car.yaw), hx=car.x-right, hz=car.z-ahead
      g.visible=at!==undefined&&!gone
      const rest=Math.max(0,age-.7), hop=.22*Math.abs(Math.sin(rest*7))*Math.exp(-rest*4)
      g.position.set(lerp(hx,x,u),lerp(ground(hx,hz)+1.3,up(x,z)+.2,u)+1.5*4*u*(1-u)*.8+hop,lerp(hz,z,u))
      g.rotation.set((1-u)*7,i,0)
      const {material}=this.rings[i]
      this.rings[i].visible=!gone
      material.color.setHex(rest>0?0x7a5f2a:0xffe08a).multiplyScalar(rest>0?.6:.75+.35*Math.sin(time*4-i*.9))
    })
    const hush=dark!==undefined, near=ghost>this.eaten[2], w=walk.at(ghost), look:[number,number,number]=hush?[w.x,ground(w.x,w.z)+.7,w.z]:[car.x,ground(car.x,car.z)+1.2,car.z]
    const b:CastAct[]=[{do:'carry',t:-9,arm:'L'},{do:'look',t:-9,toward:look}]
    if(hush&&!near)b.push({do:'palm',t:time-dark+.2,dur:2.8,arm:'R'})
    if(near)b.push({do:'smile',t:-9})
    this.cast.play('betty',time,b,{blocking:this.cast.path('betty',{x:betty[0],z:betty[1],yaw:towards(betty,[-688,-748])})})
    this.cast.play('arelia',time,[{do:'look',t:-9,toward:look},...(time<4?[{do:'point',t:.3,dur:2.6,arm:'L',toward:[ramp.x,1.6,ramp.top]} as CastAct]:[])],{blocking:this.cast.path('arelia',{x:arelia[0],z:arelia[1],yaw:towards(arelia,[-687,-742])})})
    this.shape.frame(time,walk,ghost,pace,glow)
    // The lantern dips with the headlamps, and burns up when there is a guest.
    const inside=smooth(ghost,walk.length-3,walk.length-.6), lamp=hush?.55+.1*Math.sin(time*2.1)+.6*inside:1
    this.light.intensity=17*lamp
    this.glows.dim(this.shine,.85*lamp)
    const {eye,aim,fov}=orchard.lens, k=calm
    this.lens.eye.set(eye[0],ground(eye[0],eye[2])+eye[1],eye[2])
    // The whole of the way at first, then along with whoever walks it.
    this.lens.aim.set(aim[0],ground(aim[0],aim[2])+aim[1],lerp(aim[2],clamp(w.z-3.4,-760.4,aim[2]),k*smooth(ghost,orchard.wonders+2,orchard.wonders+7)))
    this.lens.fov=lerp(fov,lerp(27,18,smooth(ghost,orchard.wonders,this.eaten[3])),k)
    if(beside>=1)return
    const {across}=orchard, back=1-smooth(beside,0,1), follow=.42
    this.p.set(across.eye[0],ground(across.eye[0],across.eye[2])+across.eye[1],across.eye[2])
    this.lens.eye.lerp(this.p,back)
    this.p.set(lerp(across.aim[0],car.x,follow),ground(across.aim[0],across.aim[2])+across.aim[1],lerp(across.aim[2],car.z,follow))
    this.lens.aim.lerp(this.p,back)
    this.lens.fov=lerp(this.lens.fov,across.fov,back)
  }
}

// ---------------------------------------------------------------- behind the quad
const {'alfadalur.fjorhjol':home}=marksA5
export const meadow={
  start:{x:-664,z:-748,yaw:Math.PI} as LanePose,
  lane:track([[-664,-748],[-663.6,-734],[-657,-708],[-649,-672],[-646,-632],[-651,-588],[-660,-548],[-666.5,-512],[-669,-486],[-671.5,-471],[-675,-464.4],[home.x-.6,home.z+.4]]),
} as const
/** Langafi on his quad with a lantern on the back, and a sheep who knows the way. */
export class QuadGuide {
  private readonly root=new T.Group()
  private readonly glows=new Glows(12,'Fjórhjólið · ljós')
  private readonly quad
  private readonly cast
  private readonly kolla=new Kolla()
  private readonly lamps
  private readonly tail
  private readonly wool
  private readonly p=new T.Vector3()
  constructor(private readonly ctx:FieldContext) {
    const {root,glows}=this, {ground}=ctx
    root.name='Fjórhjólið á undan'
    ctx.root.add(root)
    // His own, with his own plate on it.
    const quad=this.quad=withPlate(ctx.car.id,'Langafi',()=>makeTrailVehicle('quad',ctx.car,ctx.tune(ctx.car)))
    for(const o of [...quad.root.getObjectByName('Tandem saddle')?.children??[]])if(o.name!=='Passenger rails and bars')o.removeFromParent()
    Shadows.prepare(quad.root)
    root.add(quad.root)
    const lantern=pivot(quad.root,'Lukt á fjórhjólinu',0,1.12,.86), box=new Parts()
    box.bar(0x2c3541,.014,[0,-.3,0],[0,.3,0],6)
    box.box(0x2c3541,[.17,.035,.17],[0,.12,0],.01)
    box.box(0x2c3541,[.17,.035,.17],[0,-.12,0],.01)
    box.finish(lantern,'Lukt',solid())
    lantern.add(new T.Mesh(new T.BoxGeometry(.11,.2,.11),new T.MeshBasicMaterial({color:0xffd54a})))
    this.lamps=headlights(glows,.26,.82,-.95,0xffe3a8,.09)
    this.tail=glows.add(0xffd54a,1.35,.013,0,0,0,.8,.5)
    this.cast=new Company(['kristjan'],ground)
    // He was welding when somebody howled.
    weldingMask(this.cast.figure('kristjan'),this.cast.material).raise(1)
    // Clear of the cap, so it shows from in front that it is up there.
    const hinge=this.cast.figure('kristjan').joint('head').getObjectByName('Welding mask · hinge')!
    hinge.rotation.x=-1.02
    hinge.position.y+=.035
    hinge.position.z-=.02
    hinge.scale.multiplyScalar(1.1)
    this.kolla.dress({lights:true,bells:2,glow:1})
    this.wool=glows.add(0xffc9a0,1.7,.012,0,0,0,.3,0)
    // Somebody has left a lamp on in the cellar.
    glows.add(0xffc66e,2.2,.02,-677.3,ground(-677.3,-468.3)+1.5,-468.3,.8,.3)
    glows.add(0xffc66e,6.5,.05,-676.5,ground(-676.5,-468.3)+1.1,-468.3,.3,0)
    root.add(this.cast.root,this.kolla.root,glows.mesh)
  }
  /** s: metres of the lane the quad has done. wave: seconds since he last looked back.
   *  film: what else he does, and then the sheep is somebody else's to move. */
  frame(t:number,dt:number,way:Track,s:number,speed:number,wave:number,film?:{shown:boolean,acts:readonly CastAct[],back?:readonly [x:number,y:number,z:number]}) {
    this.root.visible=film?.shown??true
    this.kolla.root.visible=!film
    if(!this.root.visible)return
    const {ground}=this.ctx, at=way.at(s), {quad,glows,p}=this, sway=.02*Math.sin(t*5.1)*Math.min(1,speed/4)
    settle(quad,ground,at.x,at.z,Math.PI-at.yaw)
    quad.root.rotation.z+=sway
    const ahead=way.at(s+3), bend=Math.atan2(Math.sin(at.yaw-ahead.yaw),Math.cos(at.yaw-ahead.yaw))
    quad.update(dt,speed,clamp(bend*2,-1,1),false,false,true)
    this.lamps(quad.root,.8)
    glows.move(this.tail,p.set(0,1.12,.86).applyMatrix4(quad.root.matrixWorld))
    // He sits a little behind the middle, over the back axle.
    const level=quad.root.position.y-ground(at.x,at.z), mark:Mark={x:at.x-.2*Math.sin(at.yaw),z:at.z-.2*Math.cos(at.yaw),yaw:at.yaw}
    const acts:CastAct[]=[steering(mark,.33,ground(at.x,at.z)+.98,.56)]
    if(wave<2.6)acts.push({do:'beckon',t:t-wave,dur:2.4,arm:'L'},{do:'look',t:t-wave,dur:2.4,toward:film?.back?[...film.back]:[at.x-9*Math.sin(at.yaw),1.2,at.z-9*Math.cos(at.yaw)]})
    if(film)acts.push(...film.acts)
    this.cast.play('kristjan',t,acts,{blocking:this.cast.path('kristjan',mark),seat:{...seats.quad,height:seats.quad.height+level}})
    glows.dim(this.wool,film?0:.3)
    if(film)return
    // Kolla trots beside him with her lights on: nobody has asked her to stop.
    const beat=(q:number)=>Math.max(0,s-1.4+(q-t)*speed), side:Track={length:way.length,at(d) {
      const m=way.at(d)
      return {x:m.x+1.75*Math.cos(m.yaw),z:m.z-1.75*Math.sin(m.yaw),yaw:m.yaw}
    }}
    const pose=kollaAt([],t,{track:side,distance:beat})
    this.kolla.pose(pose,ground,t)
    glows.move(this.wool,p.set(pose.x,ground(pose.x,pose.z)+.8,pose.z))
  }
}