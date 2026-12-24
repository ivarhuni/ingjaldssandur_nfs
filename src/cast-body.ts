import { blend, columns, Sculpt, type Bind, type Hoop, type P, type Tint, type Weight } from './cast-kit'

// One adult body, from the proportions Jói afi already has at 175 cm: big
// head, long arms, broad boots. Each person stretches it and dresses it in the
// colours of their own driver card. All lengths are centimetres above the soles.
export const castJoints=['pelvis','waist','chest','neck','head','eyes','lids','browL','browR','rest','smile','open','jaw','sway',
  'upperL','foreL','handL','fingersL','indexL','thumbL','upperR','foreR','handR','fingersR','indexR','thumbR',
  'thighL','shinL','footL','thighR','shinR','footR'] as const
export type CastJoint=typeof castJoints[number]
export type Side='L'|'R'
export const sides=['L','R'] as const
/** The figure's own left hand is on +X when it faces +Z. */
export const signOf=(side:Side)=>side==='L'?1:-1

// The four skins of the driver cards (src/driver-ink.ts): base, light, mid, deep, blush.
export const skins={
  peach: {base:0xf3b584,light:0xffdab0,mid:0xd57e58,deep:0x9c4c41,blush:0xe6926a},
  ruddy: {base:0xe9a675,light:0xffd2a0,mid:0xc96a4b,deep:0x8d403a,blush:0xe37c5b},
  rose:  {base:0xefae90,light:0xffe0bf,mid:0xd37c67,deep:0x9f4c4b,blush:0xe58972},
  copper:{base:0xda9267,light:0xffc994,mid:0xb7583d,deep:0x803e37,blush:0xcf714d},
} as const
export type Skin={readonly base:number,readonly light:number,readonly mid:number,readonly deep:number,readonly blush:number}

export interface Build {
  /** Centimetres to the crown of the hair. */
  height:number
  /** Head size against Jói's. */
  head?:number
  shoulder?:number
  girth?:number
  waist?:number
  hip?:number
  limb?:number
  /** Leave the legs out of a figure that is only ever seen over a door. */
  legs?:boolean
}
export type Jaw='round'|'square'|'lean'|'heart'

export const ink=0x18202f
const front=[0,20,42,66,92,122,152,180,208,238,268,294,318,340] as const
export const faceColumns:readonly number[]=front
const jaws:Record<Jaw,readonly number[]>={
  round: [1.06,1.06,1.05,1.03,1.01,1,1,1,1],
  square:[1.2,1.14,1.08,1.03,.99,.99,1,1,1],
  lean:  [.84,.85,.89,.92,.94,.95,.96,.97,.98],
  heart: [.7,.8,.9,.97,1,1,1,1,1],
}

/** Part of the way from one colour to another, as the eye sees it. */
export function mixed(from:number,to:number,k:number) {
  const part=(s:number)=>Math.round((from>>s&255)+((to>>s&255)-(from>>s&255))*k)<<s
  return part(16)|part(8)|part(0)
}

const smooth=(t:number)=>{const k=Math.min(1,Math.max(0,t));return k*k*(3-2*k)}
/** Light along the hair: locks beside each other differ a little, and a band of shine lies below the crown. */
const sheen=(lock:number,t:number)=>(1+.075*Math.sin(lock*2.9+1)+.05*Math.sin(lock*5.3))*(.87+.23*smooth(t/.55)-.12*smooth((t-.55)/.45))

export class Body extends Sculpt<CastJoint> {
  readonly k:number
  readonly hs:number
  readonly headY:number
  readonly torsoHoops:Hoop[]
  readonly skull:Hoop[]
  readonly shoulderX:number
  readonly hipX:number
  readonly upper:number
  readonly lower:number
  swayAt:P=[0,0,0]
  /** Thick red wool instead of whatever shoes the clothes ask for. */
  socks=false
  private readonly limb:number
  constructor(readonly spec:Build,jaw:Jaw) {
    super(castJoints)
    const {height,head=1,shoulder=1,girth=1,waist=1,hip=1,limb=1}=spec
    this.hs=head
    this.headY=height-33*head
    const k=this.k=this.headY/142.5
    this.limb=limb*(.35+.65*k)
    this.shoulderX=19*shoulder*(.4+.6*k)
    this.hipX=9.4*hip*(.4+.6*k)
    this.upper=27.2*k
    this.lower=24.8*k
    const w=.45+.55*k
    const band=(y:number,rx:number,rz:number,wide:number,z=0):Hoop=>({y:y*k,rx:rx*w*wide,rz:rz*w*(.45+.55*wide),z})
    this.torsoHoops=[
      band(74.5,19.2,12.5,hip*girth),band(85,18.4,11.9,hip*girth),band(95,16.6,10.8,waist*girth),band(106,17.8,11.7,(waist+shoulder)*.5*girth,.3),
      band(117,19.8,12.1,shoulder*(.6+.4*girth),.5),band(127,20,11.4,shoulder*(.75+.25*girth),.1),band(134,15.4,9.8,shoulder),band(139,8.4,7.4,1),
    ]
    const m=jaws[jaw]
    this.skull=([[-2.6,5.2,4.6,4],[-.8,8.8,7.4,2.9],[2.6,11.4,9.6,1.8],[6,12.7,11,1],[9.6,13.2,11.9,.5],
      [13,13.3,12.3,.2],[17,13.1,12.3,0],[21.5,12.2,11.4,-.3],[26.5,8.8,8.3,-.8]] as const)
      .map(([y,rx,rz,z],i)=>({y,rx:rx*m[i],rz:rz*(.5+.5*m[i]),z}))
  }

  /** Where each joint turns. */
  joints3():Record<CastJoint,P> {
    const {k,hs,headY,shoulderX:sx,hipX:hx}=this
    const onHead=(x:number,y:number,z:number):P=>[hs*x,headY+hs*y,hs*z+.5]
    const arm=(s:number)=>({upper:[s*sx,124.5*k,0] as P,fore:[s*sx,124.5*k-this.upper,0] as P,hand:[s*sx,124.5*k-this.upper-this.lower,0] as P,
      fingers:[s*sx,124.5*k-this.upper-this.lower-6.4*this.limb,0] as P,index:[s*sx,124.5*k-this.upper-this.lower-6*this.limb,2.9*this.limb] as P,
      thumb:[s*(sx-.3*this.limb),124.5*k-this.upper-this.lower-2*this.limb,3.2*this.limb] as P})
    const l=arm(1), r=arm(-1)
    return {pelvis:[0,82*k,0],waist:[0,94*k,0],chest:[0,108*k,0],neck:[0,136*k,-.4],head:onHead(0,0,0),
      eyes:onHead(0,13,11),lids:onHead(0,14.7,11.5),browL:onHead(5,17.4,11.5),browR:onHead(-5,17.4,11.5),
      rest:onHead(0,5.6,11),smile:onHead(0,5.6,11),open:onHead(0,5.2,11),jaw:onHead(0,8,2),sway:this.swayAt,
      upperL:l.upper,foreL:l.fore,handL:l.hand,fingersL:l.fingers,indexL:l.index,thumbL:l.thumb,
      upperR:r.upper,foreR:r.fore,handR:r.hand,fingersR:r.fingers,indexR:r.index,thumbR:r.thumb,
      thighL:[hx,81*k,0],shinL:[hx,44.5*k,0],footL:[hx,8.4,0],thighR:[-hx,81*k,0],shinR:[-hx,44.5*k,0],footR:[-hx,8.4,0]}
  }

  // ---------- surfaces to draw on ----------
  private hoopAt(hoops:readonly Hoop[],y:number) {
    const i=Math.min(hoops.length-1,Math.max(1,hoops.findIndex(h=>h.y>y)<0?hoops.length-1:hoops.findIndex(h=>h.y>y)))
    const a=hoops[i-1], b=hoops[i], t=Math.min(1,Math.max(0,(y-a.y)/(b.y-a.y))), mix=(p=0,q=0)=>p+(q-p)*t
    return {rx:mix(a.rx,b.rx),rz:mix(a.rz,b.rz),z:mix(a.z,b.z)}
  }
  /** Across the chest in centimetres from the middle, height in the 142.5 cm body. */
  readonly chest=(lift:number)=>(x:number,y:number):P=>{
    const {rx,rz,z}=this.hoopAt(this.torsoHoops,y*this.k), u=Math.max(-.995,Math.min(.995,x/rx))
    const c=Math.sqrt(1-u*u)
    return [x+lift*u,y*this.k,z+(rz+lift)*c]
  }
  /** Round the body: degrees from the front, height in the 142.5 cm body. */
  readonly round=(lift:number)=>(deg:number,y:number):P=>{
    const {rx,rz,z}=this.hoopAt(this.torsoHoops,y*this.k), a=deg*Math.PI/180
    return [(rx+lift)*Math.sin(a),y*this.k,z+(rz+lift)*Math.cos(a)]
  }
  /** The face, in head centimetres. */
  readonly face=(lift:number)=>(x:number,y:number):P=>{
    const {rx,rz,z}=this.hoopAt(this.skull,y), u=Math.max(-.97,Math.min(.97,x/rx))
    const c=Math.sqrt(1-u*u)
    return [x+lift*u*.8,y,z+(rz+lift)*c]
  }
  /** Round the skull: degrees from the front, head centimetres up. */
  skullAt(deg:number,y:number,lift:number):P {
    const top=this.skull.at(-1)!
    const {rx,rz,z}=this.hoopAt(this.skull,y), a=deg*Math.PI/180
    // Above the last hoop the crown closes over.
    const over=Math.max(0,(y-top.y)/(30-top.y)), shrink=Math.sqrt(Math.max(0,1-over*over))
    return [(rx*shrink+lift)*Math.sin(a),y,z+(rz*shrink+lift)*Math.cos(a)]
  }
  inHead(draw:()=>void) {
    this.origin=[0,this.headY,.5]
    this.size=this.hs
    draw()
    this.origin=[0,0,0]
    this.size=1
  }

  // ---------- clothes ----------
  readonly trunk=(_:number,y:number):Weight<CastJoint>=>{
    const {k}=this
    return y<97*k?blend<CastJoint>('pelvis','waist',84*k,97*k)(0,y):blend<CastJoint>('waist','chest',97*k,111*k)(0,y)
  }
  /** Rows up the body: hem, hips, waist, ribs, chest, shoulder, yoke. Columns are 24 degrees, starting at the zip. */
  torso(tint:Tint) {
    this.loft(this.torsoHoops,columns(15).map(a=>a+12),tint,this.trunk)
  }
  /** A coat below the waist. It follows the thighs, so it can sit down and walk. */
  skirt(to:number,flare:number,tint:Tint,from=92) {
    const {k,hipX}=this, [low,high]=[this.torsoHoops[0],this.torsoHoops[1]]
    const hoops=[to,(to+78)/2,80,from].map((y,i):Hoop=>{
      const t=(from-y)/(from-to), base=i===3?this.hoopAt(this.torsoHoops,from*k):i===2?high:low
      return {y:y*k,rx:base.rx+.9+flare*t,rz:base.rz+.9+flare*.8*t,z:base.z}
    })
    this.loft(hoops,columns(15).map(a=>a+12),tint,(x,y)=>{
      const follow=.82*Math.min(1,Math.max(0,(84*k-y)/(26*k))), left=Math.min(1,Math.max(0,.5+x/(2.2*hipX)))
      return [['pelvis',1-follow],['thighL',follow*left],['thighR',follow*(1-left)]]
    },'none')
  }
  /** Rows down the arm: shoulder cap, yoke, upper sleeve, elbow, forearm, cuff. */
  sleeves(tint:(row:number,column:number)=>number,thick=1) {
    const {upper,lower,shoulderX,k}=this, l=this.limb*thick, top=124.5*k
    for(const side of sides) {
      const s=signOf(side), x=s*shoulderX, r=(v:number)=>v*l
      const rows:[number,number,number][]=[[7.4,3.4,4.4],[3.6,6.3,6.9],[-5,6.9,7.3],[-15,6.2,6.6],[-upper,5.6,5.9],[-upper-9,5.5,5.7],[-upper-lower+4,4.7,4.9],[-upper-lower-.6,4.8,5]]
      const hoops=rows.map(([y,rx,rz])=>({y:top+y,rx:r(rx),rz:r(rz),x})).reverse()
      this.loft(hoops,columns(8).map(a=>a+22.5),(i,row)=>tint(hoops.length-2-row,i),
        blend<CastJoint>(('fore'+side) as CastJoint,('upper'+side) as CastJoint,top-upper-4.5,top-upper+4.5))
    }
  }
  hands(tint:number,shade=tint) {
    const {upper,lower,shoulderX,limb:l,k}=this, top=124.5*k-upper-lower
    for(const side of sides) {
      const s=signOf(side), x=s*shoulderX
      const at=(dx:number,dy:number,dz:number):P=>[x+s*dx*l,top+dy*l,dz*l]
      this.loft([{y:top-7*l,rx:2.2*l,rz:4.3*l,x},{y:top-3.4*l,rx:2.6*l,rz:4.4*l,x},{y:top+1*l,rx:2.7*l,rz:3.3*l,x}],columns(6),tint,('hand'+side) as CastJoint)
      this.tube([at(0,-6.4,-1.1),at(-.2,-9.6,-1.2),at(-.5,-12.6,-.9)],[[2.9*l,1.8*l],[2.9*l,1.75*l],[2*l,1.2*l]],(_,r)=>r?shade:tint,('fingers'+side) as CastJoint,6,[1,0,0])
      this.tube([at(0,-5.8,2.9),at(-.1,-9.4,3.1),at(-.2,-13,3)],[[1.35*l,1.5*l],[1.3*l,1.35*l],[.85*l,.9*l]],tint,('index'+side) as CastJoint,5,[1,0,0])
      this.tube([at(-.3,-1.4,2.6),at(-.6,-4.4,5.4),at(-.9,-7.8,6.4)],[[1.6*l,1.6*l],[1.6*l,1.6*l],[1.15*l,1.15*l]],tint,('thumb'+side) as CastJoint,5,[1,0,0])
    }
  }
  /** Rows up the leg: shin, calf, knee, thigh, hip. */
  legs(tint:Tint,from=0) {
    if(this.spec.legs===false)return
    const {k,hipX}=this, w=this.limb*(.6+.4*(this.spec.girth??1))
    for(const side of sides) {
      const x=signOf(side)*hipX
      const rows:[number,number,number,number][]=[[9,5.7,6.2,0],[26,6.5,7.2,0],[44.5,7,7.8,.5],[60,8.3,9.2,.3],[73,8.9,10,0],[84,6.8,8,0]]
      const hoops=rows.slice(from).map(([y,rx,rz,z])=>({y:y*k,rx:rx*w,rz:rz*w,x,z}))
      this.loft(hoops,columns(8).map(a=>a+22.5),tint,
        blend<CastJoint>(('shin'+side) as CastJoint,('thigh'+side) as CastJoint,40*k,49*k),'none')
    }
  }
  /** A boot or a shoe: sole, welt, upper and, above top 11, a shaft over the trousers. */
  shoes(upper:number,sole:number,options:{top?:number,cuff?:number,toe?:number}={}) {
    if(this.spec.legs===false)return
    const {top=11,cuff=upper,toe=upper}=options, {hipX}=this, w=.55+.45*this.k
    if(this.socks) {
      const red=0xd9302b, deep=0xa81f24, wool=0xf6ead2
      for(const side of sides) {
        const x=signOf(side)*hipX, hoops:Hoop[]=[[0,4.4,10.6,3.4],[2.4,5.2,11.4,3.4],[6,5,9,2.2],[10.4,5.3,6.6,.6],[17,6,6.8,0],[25,6.9,7.7,0],[31,7.6,8.4,0],[36,7.5,8.3,0]].map(([y,rx,rz,z])=>({y,rx:rx*w,rz:rz*w,x,z}))
        // A darned toe and heel, ribs, and a pale band at the top.
        this.loft(hoops,columns(10).map(a=>a+18),(i,row)=>row===5?wool:row<2&&(i<2||i>7)?wool:row===2&&i>3&&i<6||i%2===0&&row>3?deep:red,
          blend<CastJoint>(('foot'+side) as CastJoint,('shin'+side) as CastJoint,8,15),'both')
      }
      return
    }
    for(const side of sides) {
      const x=signOf(side)*hipX, foot=('foot'+side) as CastJoint, shin=('shin'+side) as CastJoint
      const hoops:Hoop[]=[{y:0,rx:5.4*w,rz:12*w,x,z:4.1},{y:2.6,rx:5.8*w,rz:12.4*w,x,z:4.1},{y:6.4,rx:5.3*w,rz:10.4*w,x,z:3},{y:10.6,rx:5.8*w,rz:6.9*w,x,z:.5}]
      if(top>12)hoops.push({y:top-3,rx:7*w,rz:7.7*w,x,z:.1},{y:top,rx:7.5*w,rz:8.2*w,x})
      else hoops.push({y:top+2,rx:6.1*w,rz:7*w,x})
      this.loft(hoops,columns(10).map(a=>a+18),(i,row)=>row===0?sole:row===hoops.length-2?cuff:row===1&&(i<2||i>7)?toe:upper,
        top>12?blend<CastJoint>(foot,shin,8,15):foot,'both')
    }
  }
  /** A turned-up or standing collar, open at the throat by gap degrees on either side. */
  collar(tint:Tint,{gap=24,low=131,high=141,spread=1.16,rise=0,n=9}:{gap?:number,low?:number,high?:number,spread?:number,rise?:number,n?:number}={}) {
    const points:P[]=[], faces:[number,number,number,number][]=[], on=this.round(.6), {k}=this
    for(let i=0;i<=n;i++) {
      const deg=gap+(360-2*gap)*i/n, back=.5-.5*Math.cos(deg*Math.PI/180)
      points.push(on(deg,low))
      const a=deg*Math.PI/180, r=9.2*spread*(.5+.5*k)
      points.push([r*Math.sin(a)*1.04,(high+rise*back)*k,r*.9*Math.cos(a)-.3])
      if(i) {
        const hex=typeof tint==='number'?tint:tint(i-1,0), p=2*i-2
        faces.push([p,p+2,p+1,hex],[p+2,p+3,p+1,hex])
      }
    }
    this.surface(points,faces,'chest')
  }
  /** A pair of lapels from the collar down to the first button. */
  lapels(tint:number,{from=136,to=112,wide=7.4,gap=4.4,lift=1,notch=true}:{from?:number,to?:number,wide?:number,gap?:number,lift?:number,notch?:boolean}={}) {
    for(const s of [1,-1])this.plate(this.chest(lift),[
      [s*gap,from],[s*(gap+wide*.8),from-3.4],...(notch?[[s*(gap+wide*.62),from-7] as const]:[]),[s*(gap+wide),from-9.5],[s*.6,to],
    ],tint,'chest')
  }
  zip(tint:number,from=76,to=124,wide=1.3) {
    this.ribbon(this.chest(.5),[[0,from],[0,96],[0,108],[0,to]],wide,tint,this.trunk)
  }
  neck(skin:Skin,wide=1) {
    const {k,headY}=this, r=.62+.38*k
    this.loft([{y:132*k,rx:7.2*wide*r,rz:6.6*wide*r},{y:headY-1.5,rx:6.1*wide*r,rz:5.9*wide*r,z:.2},{y:headY+4,rx:6.4*wide*r,rz:6*wide*r,z:.8}],columns(8),(i)=>i===0||i===7?skin.mid:skin.base,
      blend<CastJoint>('chest','neck',132*k,headY-1),'none')
  }

  // ---------- the face ----------
  /** Skull with the cards' planes: light brow, blush under the eye, shade beneath the jaw. */
  head3(skin:Skin,{stubble,top=true}:{stubble?:number,top?:boolean}={}) {
    const hoops=top?this.skull:this.skull.slice(0,-1)
    this.loft(hoops,front,(i,row)=>{
      const side=i<7?i:13-i
      if(stubble&&(row<=2&&side<=4||row===3&&(side===2||side===3)))return stubble
      if(row===0)return skin.deep
      if(row===1)return side>2?skin.mid:skin.base
      if(row<=3&&side===3)return mixed(skin.base,skin.mid,.7)
      if(row===6&&side<2)return skin.light
      return skin.base
    },'head')
    if(!stubble)for(const s of [1,-1])this.plate(this.face(.1),Array.from({length:8},(_,i)=>[s*(7.9+2.3*Math.cos(i*Math.PI/4)),8.9+1.5*Math.sin(i*Math.PI/4)] as const),mixed(skin.base,skin.blush,.55),'head')
  }
  nose(skin:Skin,kind:'fine'|'round'|'long'|'square'='fine') {
    const [w,out,low]={fine:[1.9,2.7,0],round:[2.7,3.2,0],long:[2.2,3.5,-.9],square:[2.6,3.1,-.3]}[kind]
    const on=this.face(.1), z=on(0,10)[2], p=(x:number,y:number,d:number):P=>[x,y,z+d]
    const points=[p(0,14.2,.4),p(0,11.4,out*.62),p(0,8.8+low,out),p(0,7.5+low,out*.35)]
    for(const s of [1,-1])points.push(p(s*1.2,14,-.5),p(s*1.7,10.8,-.1),p(s*w,8.5+low,.5),p(s*w*.6,7.4+low,-.2))
    const faces:[number,number,number,number][]=[]
    for(const o of [4,8]) {
      const left=o===4, tone=left?skin.mid:skin.base
      const add=(a:number,b:number,c:number,hex:number)=>faces.push(left?[a,c,b,hex]:[a,b,c,hex])
      add(0,o,1,tone);add(1,o,o+1,tone);add(1,o+1,2,left?skin.mid:skin.light);add(2,o+1,o+2,tone)
      add(2,o+2,3,skin.deep);add(3,o+2,o+3,skin.deep)
    }
    this.surface(points,faces,'head')
  }
  ears(skin:Skin,stud?:number) {
    for(const s of [1,-1]) {
      this.ball([s*13.2*(this.skull[4].rx/13.2),10.4,.2],[1.9,3.7,2.6],(i)=>(i===1||i===4)?skin.mid:skin.base,'head',6,3)
      if(stud!==undefined)this.ball([s*(this.skull[3].rx+1.7),6.6,1],[1,1,1],stud,'head',4,3)
    }
  }
  /** big is what a thick lens does to them. */
  eyes({iris,lash=ink,open=1,tired=0,big=1}:{iris:number,lash?:number,open?:number,tired?:number,big?:number},skin:Skin) {
    for(const s of [1,-1]) {
      const at=(lift:number)=>{const on=this.face(lift);return (u:number,v:number)=>on(s*(5.1+u*big),13+v*open*big)}
      const rim=[[2.9,.2],[1.6,1.25],[-.3,1.5],[-2,.75],[-2.8,-.45],[-1.2,-1.15],[.8,-1.25],[2.2,-.7]] as const
      this.plate(at(.16),rim,0xfff6e6,'head')
      const disc=(r:number,n:number,x=0,y=0)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)] as const)
      const look=-.15*s
      this.plate(at(.34),disc(1.32,8,look*s,.08),iris,'eyes')
      this.plate(at(.46),disc(.72,6,look*s,.1),ink,'eyes')
      this.plate(at(.56),disc(.32,3,look*s+.42*s,.6),0xffffff,'eyes')
      this.ribbon(at(.5),[[3.4,.15],[1.7,1.4],[-.3,1.75],[-2.2,.95],[-3,-.4]],[.35,.85,.9,.7,.3],lash,'head')
      if(tired)this.ribbon(at(.2),[[-2.4,-1.5],[-.2,-2.2],[2.4,-1.6]],[.3,.6,.3],skin.mid,'head')
      // The lid hangs from its own joint and closes when that joint is full size.
      this.plate(at(.72),rim.map(([u,v])=>[u*1.06,v*1.12] as const),skin.mid,'lids')
      this.ribbon(at(.86),[[2.9,-.5],[.8,-1.35],[-1.2,-1.25],[-2.8,-.6]],.5,lash,'lids')
    }
  }
  /** Eyes creased shut by a laugh. */
  laughing(lash=ink) {
    for(const s of [1,-1]) {
      const on=this.face(.35)
      this.ribbon((u,v)=>on(s*(5.1+u),13+v),[[3,-.4],[1.4,1],[-.6,1.25],[-2.9,-.1]],[.5,1.1,1.1,.5],lash,'head')
    }
  }
  brows(tint:number,{tilt=0,thick=1.35,rise=0}:{tilt?:number,thick?:number,rise?:number}={}) {
    for(const side of sides) {
      const s=signOf(side), on=this.face(.55)
      this.ribbon((u,v)=>on(s*u,v),[[1.9,16.9+rise-tilt],[4.6,18+rise],[8.5,16.8+rise+tilt*.4]],[thick,thick*1.15,thick*.45],tint,('brow'+side) as CastJoint)
    }
  }
  private crescent(half:number,y:number,curve:number,high:number,lift:number,tint:number,bind:Bind<CastJoint>,wry=0,n=6) {
    const on=this.face(lift), points:P[]=[], faces:[number,number,number,number][]=[]
    for(let i=0;i<=n;i++) {
      const u=-1+2*i/n, base=y+curve*u*u+wry*u
      points.push(on(u*half,base+.12),on(u*half,base-high*(1-u*u)-.12))
      if(i)faces.push([2*i-2,2*i-1,2*i,tint],[2*i-1,2*i+1,2*i,tint])
    }
    this.surface(points,faces,bind)
  }
  /** The resting mouth is the one on the card. A grin and a talking mouth wait on joints of their own. */
  mouth(kind:'line'|'smile'|'wry'|'grin'|'stern',lip=0x8a4038,inside=0x642b33) {
    const teeth=0xfff6d9
    if(kind==='grin') {
      this.crescent(4.6,6.6,1.2,2.9,.25,inside,'rest')
      this.crescent(4.1,6.45,1.1,1.25,.4,teeth,'rest')
    } else {
      const [curve,wry]={line:[.2,0],smile:[1.2,0],wry:[.9,-.75],stern:[-.55,0]}[kind]
      this.crescent(4.1,5.6,curve,.62,.3,lip,'rest',wry)
    }
    this.crescent(4.9,6.7,1.35,3.1,.25,inside,'smile')
    this.crescent(4.4,6.55,1.25,1.35,.4,teeth,'smile')
    const on=this.face(.28), oval=(rx:number,ry:number,y:number)=>Array.from({length:8},(_,i)=>[rx*Math.cos(i*Math.PI/4),y+ry*Math.sin(i*Math.PI/4)] as const)
    this.plate(on,oval(2.7,2.2,5.1),inside,'open')
    this.plate(this.face(.42),[[-1.9,6.2],[1.9,6.2],[1.6,5.7],[-1.6,5.7]],teeth,'open')
  }

  // ---------- hair and hats ----------
  /** A shell over the skull from the hairline to the crown. rise is its thickness. */
  hair(line:(deg:number)=>number,rise:(deg:number,t:number)=>number,tint:Tint,{rows=3,crown=2.6,angles=front as readonly number[],bind='head' as Bind<CastJoint>}={}) {
    const n=angles.length, points:P[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    const turn=(deg:number)=>deg>180?deg-360:deg
    for(const deg of angles)points.push(this.skullAt(deg,line(turn(deg)),.1))
    for(let r=0;r<=rows;r++)for(const deg of angles) {
      const t=r/rows, from=line(turn(deg)), y=from+(28.2-from)*Math.pow(t,.86), lift=rise(turn(deg),t)
      const p=this.skullAt(deg,y,lift)
      points.push([p[0],y+lift*.7*t,p[2]])
    }
    const top=points.push([0,30+crown,-1.4])-1, tones=[...angles.map(()=>.86)]
    for(let r=0;r<=rows;r++)for(let i=0;i<n;i++)tones.push(sheen(i,r/rows))
    tones.push(.96)
    for(let r=0;r<=rows;r++)for(let i=0;i<n;i++) {
      const a=r*n+i, b=r*n+(i+1)%n, hex=shade(i,r)
      faces.push([a,b,a+n,hex],[b,b+n,a+n,hex])
    }
    for(let i=0;i<n;i++)faces.push([(rows+1)*n+i,(rows+1)*n+(i+1)%n,top,shade(i,rows+1)])
    this.surface(points,faces,bind,tones)
  }
  /** Curly hair: every other point of the shell is a tuft, and the hollows between go dark. */
  curls(line:(deg:number)=>number,rise:(deg:number,t:number)=>number,tint:Tint,{rows=6,n=22,crown=3,bump=1.5}:{rows?:number,n?:number,crown?:number,bump?:number}={}) {
    const points:P[]=[], tones:number[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    const wild=(a:number,b:number)=>{const v=Math.sin(a*91.7+b*47.3)*43758.5;return v-Math.floor(v)-.5}
    for(let r=0;r<=rows;r++)for(let i=0;i<n;i++) {
      const tuft=(i+r)%2===0, deg=(i+(r%2)*.5+wild(i,r)*.8)*360/n, turned=deg>180?deg-360:deg, t=r/rows, from=line(turned)
      const y=from+(28.4-from)*Math.pow(t,.8)+wild(r,i)*2.2, lift=rise(turned,t)+(tuft?bump:-bump*.7)*(1+wild(i+3,r)*1.1)
      const p=this.skullAt(deg,Math.max(2,y),Math.max(.2,lift))
      points.push([p[0],y+(r?Math.max(0,lift)*.7*t:tuft?-1:.6),p[2]])
      tones.push(tuft?1.08+wild(i,r+5)*.14:r?.76:.74)
    }
    for(let r=0;r<rows;r++)for(let i=0;i<n;i++) {
      const a=r*n+i, b=r*n+(i+1)%n, hex=shade(i>>1,r)
      if((i+r)%2)faces.push([a,b,a+n,hex],[b,b+n,a+n,hex])
      else faces.push([a,b,b+n,hex],[a,b+n,a+n,hex])
    }
    const top=points.push([0,30+crown,-1.4])-1
    tones.push(1.05)
    for(let i=0;i<n;i++)faces.push([rows*n+i,rows*n+(i+1)%n,top,shade(i>>1,rows)])
    this.surface(points,faces,'head',tones)
  }
  /** Hair that hangs behind the ears: degrees round the back between from and 360-from. */
  curtain(from:number,bottom:(deg:number)=>number,rise:(deg:number,t:number)=>number,tint:Tint,{top=20,rows=3,n=8,bind='head' as Bind<CastJoint>}={}) {
    const points:P[]=[], tones:number[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    for(let i=0;i<=n;i++)for(let r=0;r<=rows;r++) {
      const deg=from+(360-2*from)*i/n, t=r/rows, y=top+(bottom(deg)-top)*t
      const p=this.skullAt(deg,Math.max(2.6,y),rise(deg,t))
      points.push([p[0],y,p[2]])
      tones.push(sheen(i,.5-.5*t))
      if(i&&r) {
        const a=i*(rows+1)+r, hex=shade(i-1,r-1)
        faces.push([a-rows-2,a-1,a-rows-1,hex],[a-rows-1,a-1,a,hex])
      }
    }
    this.surface(points,faces,bind,tones)
  }
  lock(path:readonly P[],wide:number,deep:number,tint:Tint,bind:Bind<CastJoint>='head',blunt=.5) {
    this.tube(path,path.map((_,i)=>{
      const t=i/(path.length-1), k=i===path.length-1?0:(blunt+(1-blunt)*Math.sin(Math.PI*Math.min(1,.25+t)))
      return [wide*k,deep*k] as const
    }),tint,bind,4)
  }
  spikes(list:readonly (readonly [deg:number,y:number,length:number,lean:number])[],wide:number,tint:(i:number,row:number)=>number) {
    list.forEach(([deg,y,length,lean],i)=>{
      const a=this.skullAt(deg,y,0), b=this.skullAt(deg+lean*.6,y+length*.42,length*.42), c=this.skullAt(deg+lean,y+length*.8,length*.78)
      const up=Math.min(1,Math.max(0,(y-17)/11))*length*.34
      this.tube([a,[b[0],b[1]+up*.5,b[2]],[c[0],c[1]+up,c[2]]],[[wide,wide*.8],[wide*.72,wide*.6],[0,0]],(_,row)=>tint(i,row),'head',4)
    })
  }
  /** A beard over the jaw. top is the hairline on the cheek, drop how far it hangs below the chin. */
  beard({top=(deg:number)=>Math.abs(deg)<30?3.4:9.5,drop=3,rise=1.6,span=104,point=0,tint}:{top?:(deg:number)=>number,drop?:number,rise?:number,span?:number,point?:number,tint:Tint}) {
    const angles=[-1,-.76,-.52,-.26,0,.26,.52,.76,1].map(u=>u*span), rows=3, stride=rows+2
    const points:P[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    angles.forEach((deg,i)=>{
      const middle=Math.cos(Math.min(90,Math.abs(deg))*Math.PI/180), end=-1-drop*(.25+.75*middle)-point*middle**3+(i%2?.9:-.5)
      for(let r=0;r<=rows;r++) {
        const t=r/rows, y=top(deg)+(end-top(deg))*t, hug=Math.max(.4,y), p=this.skullAt(deg,hug,.35+rise*Math.sin(Math.PI*Math.min(1,.2+t*.75)))
        const pull=y<hug?1-.22*Math.min(1,(hug-y)/6)*(1+point*.06):1
        points.push([p[0]*pull,y,p[2]*(.35+.65*pull)+(1-pull)*4])
      }
      // Close it underneath, back to the throat.
      const tip=points.at(-1)!
      points.push([tip[0]*.55,Math.max(end+1.6,-3.4),tip[2]*.45])
      if(i)for(let r=1;r<stride;r++) {
        const a=i*stride+r, hex=shade(i-1,Math.min(r-1,rows-1))
        faces.push([a-stride-1,a-stride,a-1,hex],[a-stride,a,a-1,hex])
      }
    })
    this.surface(points,faces,'jaw')
  }
  moustache(tint:number,{wide=6.2,deep=1.5,droop=1.2,y=7.1}={}) {
    for(const s of [1,-1]) {
      const on=this.face(.9), p=(x:number,dy:number)=>on(s*x,y+dy)
      this.tube([p(.1,.5),p(wide*.45,.35),p(wide*.8,-droop*.5),p(wide,-droop+.4)],[[deep*.75,deep*.8],[deep,deep*.85],[deep*.7,deep*.6],[0,0]],tint,'jaw',4)
    }
  }
  /** Spectacles: two rims, a bridge and the arms. */
  glasses(rim:number,{half=false,lens,r=3.5}:{half?:boolean,lens?:number,r?:number}={}) {
    const on=this.face(1.15)
    for(const s of [1,-1]) {
      const ring=Array.from({length:half?6:9},(_,i)=>{
        const a=half?Math.PI+i*Math.PI/5:i*Math.PI/4
        return [s*(5.1+r*1.06*Math.cos(a)),12.7+r*.86*Math.sin(a)] as const
      })
      if(half)ring.push([s*(5.1+r*1.06),12.9],[s*(5.1-r*1.06),12.9])
      if(lens!==undefined)this.plate(this.face(1),ring.slice(0,8),lens,'head')
      this.ribbon(on,ring,.72,rim,'head')
      this.ribbon((u,v)=>this.skullAt(u,v,1),[[s*40,13.4],[s*66,13.2],[s*92,12.6]],.7,rim,'head')
    }
    this.ribbon(on,[[-1.7,13.3],[0,13.8],[1.7,13.3]],.7,rim,'head')
  }
  /** A crown that fits over the head: [height, width against the head] for each seam. slant lowers the back. */
  dome(seams:readonly (readonly [y:number,wide:number])[],top:number,tint:Tint,{slant=0,ahead=0}:{slant?:number,ahead?:number}={}) {
    const n=front.length, points:P[]=[], faces:[number,number,number,number][]=[]
    const shade=(column:number,row:number)=>typeof tint==='number'?tint:tint(column,row)
    for(const [y,wide] of seams)for(const deg of front) {
      const p=this.skullAt(deg,19,1.5), c=Math.cos(deg*Math.PI/180)
      points.push([p[0]*wide,y-slant*(1-c)/2,p[2]*wide+ahead*(.5+.5*c)])
    }
    const last=(seams.length-1)*n, crown=points.push([0,top-slant*.35,ahead*.4-.6])-1
    for(let r=0;r+1<seams.length;r++)for(let i=0;i<n;i++) {
      const a=r*n+i, c=r*n+(i+1)%n, hex=shade(i,r)
      faces.push([a,c,a+n,hex],[c,c+n,a+n,hex])
    }
    for(let i=0;i<n;i++)faces.push([last+i,last+(i+1)%n,crown,shade(i,seams.length-1)])
    this.surface(points,faces,'head')
  }
  /** A peaked cap. */
  cap(crown:Tint,peak:number,under:number,{bottom=19.2,reach=12.4,button=peak,edge=mixed(peak,0xffffff,.3)}={}) {
    this.dome([[bottom,1.04],[bottom+3.4,1.12],[bottom+7.2,1.1],[bottom+10.6,.92],[bottom+12.8,.58]],bottom+13.8,crown,{slant:3})
    this.ball([0,bottom+13.2,-.6],[1.5,.9,1.5],button,'head',6,3)
    this.peak(peak,under,bottom,reach,66,edge)
  }
  peak(tint:number,under:number,y:number,reach:number,spread=64,edge=tint) {
    const points:P[]=[], faces:[number,number,number,number][]=[], n=8
    for(let i=0;i<=n;i++) {
      const u=-1+2*i/n, a=this.skullAt(u*spread,19,1.7), out=reach*Math.sqrt(Math.max(0,1-u*u*.97)), lip=y+.7-.17*out-1.5*u*u
      points.push([a[0],y+1.4-.9*u*u,a[2]],[a[0]*1.06,lip,a[2]+out],[a[0]*1.06,lip-1.1,a[2]+out-.2],[a[0],y-.6-.9*u*u,a[2]])
      if(i) {
        const p=4*i-4
        for(const [q,hex] of [[p,tint],[p+1,edge],[p+2,under]] as const)faces.push([q,q+1,q+4,hex],[q+1,q+5,q+4,hex])
      }
    }
    this.surface(points,faces,'head')
  }
  /** Goggles pushed up on the forehead. */
  goggles(strap:number,frame:number,lens:number,glint:number,y=22.4) {
    const band=(deg:number,v:number)=>this.skullAt(deg,v,3+1.1*smooth(Math.min(deg,360-deg)/70))
    this.ribbon(band,[[50,y+.3],[90,y-1],[135,y-2],[180,y-2.4],[225,y-2],[270,y-1],[310,y+.3]],2.4,strap,'head')
    for(const s of [1,-1]) {
      const on=(lift:number)=>(u:number,v:number)=>this.skullAt(s*(22+u),y+v,lift)
      this.plate(on(4),[[-19,2.6],[2,3.5],[24,2.4],[27,-.6],[14,-3.2],[-8,-3.3],[-19,-1.4]],frame,'head')
      this.plate(on(4.7),[[-14,1.6],[2,2.4],[19,1.5],[21,-.5],[11,-2.2],[-7,-2.3],[-14,-.9]],lens,'head')
      this.plate(on(5),[[-9,1.1],[-1,1.7],[-6,-1.6],[-12,-.9]],glint,'head')
    }
  }
}
