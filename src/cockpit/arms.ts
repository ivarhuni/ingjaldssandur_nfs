import * as T from 'three'
import type { DriverId } from '../driver-roster'
import { alloy, cloth, ease, hide, mix, through, Trim, type P, type Stuff } from './trim'

// The driver's own arms, seen from the seat: a gloved hand on each side of the
// wheel, a sleeve to the elbow and one to the shoulder. The hands turn with
// the rim, the elbows follow, and the right hand goes to the lever and back
// when the gearbox changes up.

export interface Suit { sleeve:Stuff, shade:Stuff, stripe:Stuff, glove:Stuff, back:Stuff, cuff:Stuff, knit?:readonly Stuff[] }

// What each driver wears in the cutscenes: the sleeve, its shaded side, a stripe and the back of the gloves.
const wardrobe:Partial<Record<DriverId,readonly [sleeve:number,shade:number,stripe:number,glove:number]>>={
  aron:[0x1553c0,0x0e3a8c,0x7fdcff,0x1aa3dc], joi:[0xb01c22,0x7d1218,0xf0dfb4,0xb01c22],
  logi:[0x079495,0x15344a,0xf9efda,0xff7740], gummi:[0x3f5f9e,0x2b467c,0x6f97d0,0x6f97d0],
  brodir:[0x167a83,0x124054,0xedb078,0x167a83], siggi:[0x44715d,0x2c4f48,0xcc7936,0xcc7936],
  gudni:[0x254c78,0x172945,0xf2d7a8,0x254c78], mundi:[0x965341,0x703933,0xe79c68,0x5b654e],
  halli:[0xead9b4,0xc9b68d,0x47567c,0x47567c], sigurvins:[0x2b2838,0x1c1a28,0x6f6790,0xb82a3c],
  halla:[0x12696c,0x0b4750,0x49b0a4,0x49b0a4], oskar:[0x314d86,0x1c2c53,0xffaf39,0xffaf39],
  kristjan:[0x343d52,0x202638,0xe13c28,0xe13c28], eyrun:[0x5a3c72,0x34253f,0xb98adf,0xb98adf],
  betty:[0x7b3b4b,0x542733,0xe7c58c,0xe7c58c],
}
export const suitOf=(driver:string|undefined, paint:number):Suit => {
  const [sleeve,shade,stripe,glove]=wardrobe[driver as DriverId] ?? [0x3a3f49,0x24272e,paint,paint]
  return {
    sleeve:cloth(sleeve), shade:cloth(shade), stripe:cloth(stripe), glove:hide(0x2b2d32,.6), back:hide(glove,.5), cuff:cloth(0x24262b),
    // A lopapeysa: rows of blue and rust above the wrist.
    knit:driver==='halli' ? [cloth(0x47567c),cloth(0x2f3b5c),cloth(0xbf4a2e)] : undefined,
  }
}

/** The left hand closed round a bar along +Y. +X points away from the wheel's middle, +Z to the driver. */
function hand(t:Trim, suit:Suit, side:1|-1) {
  const m=(p:P):P => [p[0]*side,p[1],p[2]]
  // Back of the hand, from the wrist to the row of knuckles.
  const from=new T.Vector3(.047,-.052,.088), to=new T.Vector3(.031,.002,.021)
  const axis=new T.Vector3().subVectors(to,from).normalize(), wide=new T.Vector3(-.16,.98,.10).normalize()
  const out=new T.Vector3().crossVectors(wide,axis).normalize(); wide.crossVectors(axis,out).normalize()
  t.sheet((u,v)=>v>.30 && v<.80 && u>.12 && u<.38 ? suit.back : suit.glove,28,20,(u,v)=>{
    const a=u*2*Math.PI, k=v, c=new T.Vector3().lerpVectors(from,to,k), bow=.010*Math.sin(k*Math.PI)
    const w=mix(.0265,.0430,ease(0,.75,k))*(1-.10*ease(.85,1,k)), h=mix(.0200,.0155,k)
    const cap=v>.93 ? Math.sqrt(1-((v-.93)/.07)**2*.75) : 1
    // Four soft ridges run to the knuckles.
    const ridge=Math.sin(a)>0 ? .0013*ease(.35,.9,k)*Math.cos(Math.cos(a)*12.2) : 0
    c.addScaledVector(out,bow+Math.sin(a)*(h*cap+ridge)).addScaledVector(wide,Math.cos(a)*w*cap)
    return m([c.x,c.y,c.z])
  })
  // Fingers wrap away from the driver and close behind the rim.
  for (let i=0;i<4;i++) {
    const y=.0325-.0205*i, length=[.96,1.05,1,.86][i], r0=[.0101,.0104,.0100,.0089][i]
    const polar=(angle:number,r:number,dy:number):P=>[Math.sin(angle)*r,y+dy,Math.cos(angle)*r]
    const line=through([polar(.62,.037,.001),polar(1.12,.0385,.0015),polar(1.12+.62*length,.0375,.001),polar(1.12+1.18*length,.0325,0),polar(1.12+1.75*length,.0285,-.0005),polar(1.12+2.35*length,.0265,-.001)])
    t.tube((_,v)=>v>.18 && v<.40 ? suit.back : suit.glove,k=>m(line(k)),(k)=>{
      const knuckle=Math.exp(-(((k-.17)/.09)**2))+.75*Math.exp(-(((k-.52)/.08)**2)), r=r0*(1-.20*k)+.0013*knuckle
      return [r,r*.96]
    },22,14,[0,1,0])
  }
  // The thumb lies along the front of the rim.
  const thumb=through([[.026,-.026,.052],[.011,-.012,.046],[-.002,.010,.036],[-.007,.034,.028],[-.008,.052,.0245]])
  t.tube(suit.glove,k=>m(thumb(k)),(k)=>{ const r=mix(.0150,.0096,ease(0,.6,k))+.0012*Math.exp(-(((k-.60)/.10)**2)); return [r,r*.92] },20,14,[0,0,1])
  // Cuff and strap over the sleeve.
  const back=new T.Vector3().subVectors(from,to).normalize()
  t.tube((_,v)=>v>.32 && v<.62 ? suit.cuff : suit.glove,k=>m([from.x+back.x*(.05*k-.012),from.y+back.y*(.05*k-.012),from.z+back.z*(.05*k-.012)]),(k)=>[mix(.0285,.0345,k),mix(.0225,.0300,k)],10,22,[0,1,0])
  t.block(alloy(0xb9c0c8,.3),m([from.x+back.x*.012+.026,from.y+back.y*.012+.004,from.z+back.z*.012]),[.004,.016,.012],.0015)
}

/**
 * Cloth gathers where a joint bends it. The folds are soft rolls with a tight
 * valley between them: rings that slide up from the cuff, slanted ones that
 * twist along the arm and deep ones that bunch at the elbow. Returns 0 in a
 * valley, 1 on a roll, and how far the cloth stands out there.
 */
function fold(a:number, v:number, wrist:boolean):[roll:number, out:number] {
  const roll=(x:number)=>Math.pow(Math.abs(Math.sin(x)),.62), warp=.55*Math.sin(a*2+v*4.1)+.35*Math.sin(a*3-v*7+1.3)
  const ring=roll(v*31+warp*1.5+.6*Math.sin(a+.4)), twist=roll(v*13.5+a*.5+warp*1.2+.8), knot=roll(v*21-1.35*Math.sin(a-.5)+warp*1.9)
  // Pulled flat over the outside of the arm, gathered along its inside.
  const slack=.62+.38*Math.sin(a*1+2.5), low=ease(.42,.05,v)*slack, mid=(.35+.65*Math.sin(Math.min(1,v)*Math.PI))*(.5+.5*Math.sin(a*2+v*5+.7)), high=ease(.50,.97,v)*(.55+.45*slack)
  const [n,m,f]=wrist ? [.0052,.0030,.0088] : [.0105,.0036,.0080]
  const weight=n*low+m*mid+f*high
  return [(ring*n*low+twist*m*mid+knot*f*high)/(weight+1e-9),ring*n*low+twist*m*mid+knot*f*high-weight*.55]
}
/** A sleeve along +Z from the wrist or the elbow. */
function sleeve(t:Trim, suit:Suit, length:number, r0:number, r1:number, wrist:boolean) {
  const knit=(u:number,v:number)=>{
    const row=Math.floor((v-.10)*34), col=Math.floor(u*20)
    if (row<0 || row>10) return undefined
    const [blue,deep,rust]=suit.knit!
    if (row===0 || row===10) return deep
    const step=(col+Math.abs(5-row))%4
    return step===0 ? blue : row===5 && step===2 ? rust : undefined
  }
  t.sheet((u,v)=>{
    if (wrist && v<.070) return suit.cuff
    if (wrist && !suit.knit && v<.088) return suit.shade
    if (suit.knit && wrist) { const s=knit(u,v); if (s) return s }
    if (!suit.knit && Math.abs(u-.25)<.021) return suit.stripe
    return Math.sin(u*2*Math.PI)<-.30 ? suit.shade : suit.sleeve
  },64,96,(u,v)=>{
    const a=u*2*Math.PI, end=v<.03 ? Math.sin(v/.03*Math.PI/2) : v>.97 ? Math.sin((1-v)/.03*Math.PI/2) : 1
    // A forearm swells below the elbow. The knitted cuff draws the cloth in.
    const swell=wrist ? .0055*Math.sin(Math.min(1,v*1.35)*Math.PI) : .003*Math.sin(v*Math.PI), rib=wrist && v<.070 ? .0009*Math.sin(a*26)-.0035 : 0
    const r=(mix(r0,r1,v**.8)+swell+rib+(rib ? 0 : fold(a,v,wrist)[1]))*(.30+.70*end)
    return [r*1.05*Math.cos(a),r*.93*Math.sin(a),length*v]
  },{shade:(u,v)=>{
    const a=u*2*Math.PI, [roll,]=wrist && v<.088 ? [1] : fold(a,v,wrist)
    // Little light finds its way down into a fold.
    return (.72+.28*Math.sin(a))*mix(.46,1.06,roll)
  }})
}

export interface Reach { shoulders:readonly [T.Vector3,T.Vector3], upper:number, fore:number }

const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), d=new T.Vector3(), q=new T.Quaternion(), place=new T.Matrix4()

export class Arms {
  readonly root=new T.Group()
  private readonly sides:{hand:T.Mesh, fore:T.Mesh, upper:T.Mesh, grip:T.Matrix4}[]
  private readonly at=new T.Vector3()
  private readonly turn=new T.Quaternion()
  /** grips place the hands when they do not hold a round wheel. */
  constructor(material:T.Material, suit:Suit, private readonly reach:Reach, rim:number, private readonly size=1, grips?:readonly [T.Matrix4,T.Matrix4]) {
    this.root.name='Driver arms'
    this.sides=([-1,1] as const).map((side,i)=>{
      const parts=[(t:Trim)=>hand(t,suit,side),(t:Trim)=>sleeve(t,suit,reach.fore/size,.0300,.0425,true),(t:Trim)=>sleeve(t,suit,reach.upper/size,.0445,.060,false)]
      const [palm,fore,upper]=parts.map(draw=>{
        const trim=new Trim()
        // The arms hang in the shade of the roof, a little below the windscreen.
        trim.shade=.34
        draw(trim)
        const mesh=new T.Mesh(trim.geometry(),material)
        mesh.scale.setScalar(size)
        mesh.frustumCulled=false
        this.root.add(mesh)
        return mesh
      })
      // Ten to two, a little lower: high enough to see, low enough to be relaxed.
      const angle=side<0 ? Math.PI-.30 : .30
      const grip=grips?.[i] ?? new T.Matrix4().makeRotationZ(side<0 ? angle-Math.PI : angle).setPosition(rim*Math.cos(angle),rim*Math.sin(angle),0)
      return {hand:palm,fore,upper,grip}
    })
  }

  dispose() { for (const {hand,fore,upper} of this.sides) for (const m of [hand,fore,upper]) m.geometry.dispose() }

  /** wheel is the rim's frame in the cabin. lever is where a hand holds the gear knob, away 0..1 how far the right hand has gone there. */
  pose(wheel:T.Matrix4, lever:T.Matrix4, away:number) {
    this.sides.forEach((side,i)=>{
      place.multiplyMatrices(wheel,side.grip).decompose(this.at,this.turn,d)
      if (i && away>0) {
        lever.decompose(a,q,d)
        const u=ease(0,1,away)
        this.at.lerp(a,u)
        this.at.y+=.035*Math.sin(u*Math.PI)
        this.turn.slerp(q,u)
      }
      side.hand.position.copy(this.at)
      side.hand.quaternion.copy(this.turn)
      // Wrist, then elbow, then shoulder.
      const wrist=a.set(.052*(i ? 1 : -1),-.066,.108).multiplyScalar(this.size).applyQuaternion(this.turn).add(this.at)
      const shoulder=this.reach.shoulders[i], {fore,upper}=this.reach
      b.subVectors(shoulder,wrist)
      const far=Math.min(b.length(),(fore+upper)*.998), along=b.normalize()
      const near=(far*far+fore*fore-upper*upper)/(2*far), out=Math.sqrt(Math.max(0,fore*fore-near*near))
      c.set(i ? .55 : -.55,-1,.15)
      c.addScaledVector(along,-c.dot(along)).normalize()
      const elbow=d.copy(wrist).addScaledVector(along,near).addScaledVector(c,out)
      lay(side.fore,wrist,elbow,fore)
      lay(side.upper,elbow,shoulder,upper)
    })
  }
}
const from=new T.Vector3(), reach=new T.Vector3(), over=new T.Vector3(), across=new T.Vector3(), frame=new T.Matrix4()
function lay(mesh:T.Mesh, start:T.Vector3, end:T.Vector3, length:number) {
  from.copy(start)
  reach.subVectors(end,start)
  const stretch=reach.length()/length
  reach.normalize()
  // The stripe keeps to the upper side.
  over.set(0,1,0).addScaledVector(reach,-reach.y).normalize()
  frame.makeBasis(across.crossVectors(over,reach),over,reach)
  mesh.quaternion.setFromRotationMatrix(frame)
  mesh.position.copy(from)
  mesh.scale.z=mesh.scale.x*stretch
}
