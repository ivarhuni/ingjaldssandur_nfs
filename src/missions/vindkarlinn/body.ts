// Vindkarlinn's body: five chains of pressurised rings. Every ring wants to sit
// where the one below it points, and pushes the harder the more air it holds.
// Without air it folds; when the air comes back it comes from the feet and up,
// and the head cracks like a whip. One body long is one unit here, whatever his
// size: a big man is the same man in slower time. Pure: no three.js.

export const trunk=0, legs=1, arms=3
/** Trunk, left and right leg, left and right arm. */
export const chainLong=[14,8,8,11,11] as const
export const chainFrom=[0,14,22,30,41] as const
export const chainStep=[.0495,.0486,.0486,.044,.044] as const
export const rings=52
/** Where an arm is sewn on, and where the head begins. */
const shoulder=8
export const head=11
export const hipHigh=.335
/** Radius of every ring of the trunk, a leg, an arm. */
export const girth:readonly (readonly number[])[]=[
  [.088,.104,.112,.114,.110,.103,.098,.097,.096,.080,.101,.116,.115,.098],
  [.066,.061,.058,.057,.057,.060,.068,.082],
  [.050,.046,.043,.041,.040,.040,.040,.041,.044,.053,.058],
]
export const girthOf=(chain:number)=>girth[chain===0?0:chain<3?1:2]

export interface ArmPose {/** Which way it leaves the shoulder: out to its side, up, ahead. */ out:number,up:number,on:number,/** How it curls on from there, over the whole arm: ahead and up. */ curl:number,lift:number,/** 0 to 1.6: how much it wants to. */ will:number}
export interface Pose {
  /** Radians at the hip: ahead, and to his right. */
  lean:number,side:number
  /** Radians over the whole trunk. */
  curl:number,bend:number,twist:number
  /** Radians the head is turned on his neck. */
  neck:number
  /** A buckle that runs up through him: how strong, ahead and sideways. */
  wave:number,sway:number
  /** Height of the hip, 1 standing. */
  stand:number
  /** Belly, 1 as sewn. */
  belly:number
  /** 0 to 1: how much the neck carries the head upright, whatever the belly does. */
  proud:number
  arm:readonly [ArmPose,ArmPose]
}
export const armPose=(out=.75,up=-.6,on=.1,curl=.4,lift=0,will=.6):ArmPose=>({out,up,on,curl,lift,will})
export const pose=():Pose=>({lean:0,side:0,curl:0,bend:0,twist:0,neck:0,wave:0,sway:0,stand:1,belly:1,proud:.5,arm:[armPose(),armPose()]})
const armKeys=['out','up','on','curl','lift','will'] as const, keys=['lean','side','curl','bend','twist','neck','wave','sway','stand','belly','proud'] as const
/** Moves a pose towards another, k from 0 to 1. */
export function easePose(from:Pose,to:Pose,k:number) {
  for(const n of keys)from[n]+=(to[n]-from[n])*k
  for(const s of [0,1] as const)for(const n of armKeys)from.arm[s][n]+=(to.arm[s][n]-from.arm[s][n])*k
}

/** Something hard that the cloth cannot go through: metres of the world. */
export interface Lump {x:number,y:number,z:number,r:number,vx:number,vz:number}

const clamp=(v:number,a=0,b=1)=>v<a?a:v>b?b:v
const gravity=1.05
/** When the air reaches each ring as he stands up, 0 to 1: the feet first, then legs, belly, chest, and head and arms last. */
const order=Float64Array.from({length:rings},(_,n)=>n<14?.30+.55*n/13:n<30?.26*(1-((n-14)%8)/7):.72+.28*((n-30)%11)/10)

export class Body {
  /** Middle of every ring and its speed, in body lengths of the world. */
  readonly at=new Float64Array(3*rings)
  readonly go=new Float64Array(3*rings)
  /** The side of every ring that was sewn to the front. */
  readonly front=new Float64Array(3*rings)
  /** 0 empty, 1 full. */
  readonly press=new Float64Array(rings).fill(1)
  readonly pose=pose()
  /** Where his feet want to stand, metres. */
  readonly foot=[{x:0,y:0,z:0},{x:0,y:0,z:0}]
  /** What stands in his way. r 0: nothing. */
  readonly lumps:Lump[]=[0,1].map(()=>({x:0,y:0,z:0,r:0,vx:0,vz:0}))
  /** Which way he looks: 0 north, clockwise. */
  yaw=0
  /** Air from the fan, 0 to 1, and how quickly it fills him. */
  air=1
  fill=2.6
  /** 0 a heap of cloth, 1 filled up to the hair: how high the air has come. */
  rise=1
  time=0
  private carry=0
  constructor(readonly size:number) {}

  /** Stands him up at once, at rest. */
  place(x:number,y:number,z:number,yaw=this.yaw) {
    this.yaw=yaw
    const c=Math.cos(yaw),s=Math.sin(yaw), {at,size}=this, X=x/size,Y=y/size,Z=z/size
    this.foot.forEach((f,i)=>{const d=(i?1:-1)*.075*size;f.x=x+c*d;f.y=y;f.z=z+s*d})
    this.go.fill(0);this.press.fill(this.air)
    const put=(i:number,right:number,up:number)=>{at[3*i]=X+c*right;at[3*i+1]=Y+up;at[3*i+2]=Z+s*right}
    for(let i=0;i<14;i++)put(i,0,hipHigh+i*chainStep[0])
    for(const side of [0,1]) {
      const d=side?1:-1
      for(let i=0;i<8;i++)put(chainFrom[1+side]+i,d*(.05+.025*i/7),hipHigh-i*chainStep[1])
      for(let i=0;i<11;i++)put(chainFrom[3+side]+i,d*(.09+i*chainStep[3]*.8),hipHigh+shoulder*chainStep[0]-i*chainStep[3]*.5)
    }
    this.frames()
  }
  /** A big man is slow: seconds of his own in one of ours. */
  get pace() {return clamp(Math.sqrt(13/this.size),.3,1.7)}

  step(dt:number,ground:(x:number,z:number)=>number) {
    this.carry=Math.min(.1,this.carry+dt*this.pace)
    const h=1/150
    while(this.carry>=h){this.carry-=h;this.tick(h,ground)}
    this.frames()
  }
  private readonly floor=new Float64Array(rings)
  private turn=0
  private tick(h:number,ground:(x:number,z:number)=>number) {
    const {at,go,press,pose:p,foot,size,lumps,floor}=this, t=this.time+=h
    // The height of the ground is asked for a few rings a step.
    for(let k=0;k<9;k++){const i=this.turn=(this.turn+1)%rings;floor[i]=ground(at[3*i]*size,at[3*i+2]*size)/size}
    // Air climbs from the feet to the head.
    const rate=this.fill*h
    for(let c=0;c<5;c++)for(let i=0;i<chainLong[c];i++) {
      const n=chainFrom[c]+i, below=c===0?(i?press[n-1]:Math.min(press[21],press[29])):c<3?(i<7?press[n+1]:this.air):i?press[n-1]:press[shoulder]
      const want=Math.min(this.air,below*1.12+.02,.02+clamp((this.rise*1.22-order[n])/.22))
      press[n]+=(want-press[n])*Math.min(1,rate*(want>press[n]?3.2:1.6))
    }
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw)
    // Hip: over the feet, as high as the legs carry it.
    const legAir=.5*(press[17]+press[25]), mx=(foot[0].x+foot[1].x)/2/size,mz=(foot[0].z+foot[1].z)/2/size,my=(foot[0].y+foot[1].y)/2/size
    const firm=clamp((legAir-.25)/.5)
    {
      const ox=s*p.lean*.05+c*p.side*.05,oz=-c*p.lean*.05+s*p.side*.05
      const k=260*firm, up=my+hipHigh*p.stand*(.25+.75*legAir)
      go[0]+=((mx+ox-at[0])*k-go[0]*9*firm)*h;go[2]+=((mz+oz-at[2])*k-go[2]*9*firm)*h
      go[1]+=((up-at[1])*k*1.3-go[1]*11*firm-gravity*(1-firm*.75))*h
      at[0]+=go[0]*h;at[1]+=go[1]*h;at[2]+=go[2]*h
      this.rest(0,girth[0][0]*.7,h)
    }
    // Trunk: each ring stands on the one below.
    let ux=s*Math.sin(p.lean)+c*Math.sin(p.side),uy=Math.cos(p.lean)*Math.cos(p.side),uz=-c*Math.sin(p.lean)+s*Math.sin(p.side)
    // A buckle runs up through him about once a second, now to one side, now to the other.
    const run=t*1.05, knee=(run%1)*17-1.5, way=Math.floor(run)%2?1:-1, limp=.42, swayWay=Math.floor(run)%4<2?1:-1
    for(let i=1;i<14;i++) {
      const n=3*i,q=n-3,L=chainStep[0]
      const near=Math.exp(-((i-knee)**2)/2.6), a=(p.curl/13+p.wave*way*near*.42), b=(p.bend/13+p.sway*swayWay*near*.42)
      // Bend the direction ahead (s,0,-c) and to the right (c,0,s).
      let dx=ux+(s*a+c*b),dy=uy-(a*(ux*s-uz*c)+b*(ux*c+uz*s)),dz=uz+(-c*a+s*b)
      let l=1/(Math.hypot(dx,dy,dz)||1);dx*=l;dy*=l;dz*=l
      if(i>6) {const e=p.proud*press[i]*Math.min(1,(i-6)/3)*.5;dx+=(s*.10-dx)*e;dy+=(1-dy)*e;dz+=(-c*.10-dz)*e;l=1/(Math.hypot(dx,dy,dz)||1);dx*=l;dy*=l;dz*=l}
      const pr=press[i], k=1500*pr*pr*(1-.45*near*Math.min(1,p.wave+p.sway)), d=46*(.3+.7*pr)
      const wantX=at[q]+dx*L,wantY=at[q+1]+dy*L,wantZ=at[q+2]+dz*L
      go[n]+=((wantX-at[n])*k-(go[n]-go[q])*d-go[n]*.5)*h
      go[n+1]+=((wantY-at[n+1])*k-(go[n+1]-go[q+1])*d-gravity-go[n+1]*.25)*h
      go[n+2]+=((wantZ-at[n+2])*k-(go[n+2]-go[q+2])*d-go[n+2]*.5)*h
      this.link(n,q,L,pr,h)
      this.rest(i,girth[0][i]*(.35+.45*pr),h)
      // The next one stands on this one: on where it is, when there is little air
      // in him; more on where it ought to be, when he is full.
      const gx=at[n]-at[q],gy=at[n+1]-at[q+1],gz=at[n+2]-at[q+2];l=1/(Math.hypot(gx,gy,gz)||1)
      const e=clamp(limp+.75*(1-pr),0,1),kx=gx*l*e+dx*(1-e),ky=gy*l*e+dy*(1-e),kz=gz*l*e+dz*(1-e);l=1/(Math.hypot(kx,ky,kz)||1)
      ux=kx*l;uy=ky*l;uz=kz*l
    }
    // Arms: thrown from the shoulder like a rope with air in it.
    const S=3*shoulder
    const tx=at[S+3]-at[S-3],ty=at[S+4]-at[S-2],tz=at[S+5]-at[S-1];let l=1/(Math.hypot(tx,ty,tz)||1);const Ux=tx*l,Uy=ty*l,Uz=tz*l
    // His own front there, square to the trunk.
    const turned=p.twist*shoulder/13;let fx=s*Math.cos(turned)+c*Math.sin(turned),fy=0,fz=-c*Math.cos(turned)+s*Math.sin(turned);const dot=fx*Ux+fz*Uz;fx-=dot*Ux;fy-=dot*Uy;fz-=dot*Uz;l=1/(Math.hypot(fx,fy,fz)||1);fx*=l;fy*=l;fz*=l
    const rx=fy*Uz-fz*Uy,ry=fz*Ux-fx*Uz,rz=fx*Uy-fy*Ux
    for(const side of [0,1] as const) {
      const w=side?1:-1,from=chainFrom[3+side],arm=p.arm[side],L=chainStep[3],r0=3*from
      at[r0]=at[S]+rx*w*.078+Ux*.012;at[r0+1]=at[S+1]+ry*w*.078+Uy*.012;at[r0+2]=at[S+2]+rz*w*.078+Uz*.012
      go[r0]=go[S];go[r0+1]=go[S+1];go[r0+2]=go[S+2]
      let vx=rx*w*arm.out+Ux*arm.up+fx*arm.on,vy=ry*w*arm.out+Uy*arm.up+fy*arm.on,vz=rz*w*arm.out+Uz*arm.up+fz*arm.on
      l=1/(Math.hypot(vx,vy,vz)||1);vx*=l;vy*=l;vz*=l
      const wild=p.wave+p.sway,airy=2+9*Math.max(0,1-wild*.6)
      for(let i=1;i<11;i++) {
        const n=r0+3*i,q=n-3,pr=press[from+i], snake=wild*.26*Math.sin(t*7.4-i*.8+side*2.1), a=arm.curl/10+snake,b=arm.lift/10+wild*.2*Math.cos(t*5.1-i*.7+side)
        let dx=vx+fx*a+Ux*b,dy=vy+fy*a+Uy*b,dz=vz+fz*a+Uz*b;l=1/(Math.hypot(dx,dy,dz)||1);dx*=l;dy*=l;dz*=l
        const k=(i===1?1300:760)*pr*pr*arm.will,d=1.4*Math.sqrt(k)*(.3+.7*pr)
        go[n]+=((at[q]+dx*L-at[n])*k-(go[n]-go[q])*d-go[n]*airy)*h
        go[n+1]+=((at[q+1]+dy*L-at[n+1])*k-(go[n+1]-go[q+1])*d-gravity*.8-go[n+1]*airy)*h
        go[n+2]+=((at[q+2]+dz*L-at[n+2])*k-(go[n+2]-go[q+2])*d-go[n+2]*airy)*h
        this.link(n,q,L,pr,h)
        this.rest(from+i,girth[2][i]*(.35+.45*pr),h)
        const gx=at[n]-at[q],gy=at[n+1]-at[q+1],gz=at[n+2]-at[q+2];l=1/(Math.hypot(gx,gy,gz)||1)
        const e=clamp(.26+.2*Math.min(1.6,wild)+.7*(1-pr),0,1);vx=gx*l*e+dx*(1-e);vy=gy*l*e+dy*(1-e);vz=gz*l*e+dz*(1-e);l=1/(Math.hypot(vx,vy,vz)||1);vx*=l;vy*=l;vz*=l
      }
    }
    // Legs: sewn on at the hip, feet where they are told; what is too long bows out.
    for(const side of [0,1] as const) {
      const w=side?1:-1,from=chainFrom[1+side],r0=3*from,e=r0+21,f=foot[side],L=chainStep[1],full=7*L
      at[r0]=at[0]+c*w*.048;at[r0+1]=at[1]-.01;at[r0+2]=at[2]+s*w*.048
      go[r0]=go[0];go[r0+1]=go[1];go[r0+2]=go[2]
      const X=f.x/size,Y=f.y/size+.036,Z=f.z/size
      go[e]+=((X-at[e])*900-go[e]*42)*h;go[e+1]+=((Y-at[e+1])*900-go[e+1]*42)*h;go[e+2]+=((Z-at[e+2])*900-go[e+2]*42)*h
      at[e]+=go[e]*h;at[e+1]+=go[e+1]*h;at[e+2]+=go[e+2]*h
      const far=Math.hypot(at[e]-at[r0],at[e+1]-at[r0+1],at[e+2]-at[r0+2]),slack=Math.sqrt(Math.max(0,full*full-far*far))*.42
      for(let i=1;i<7;i++) {
        const n=r0+3*i,u=i/7,bow=slack*Math.sin(Math.PI*u),pr=press[from+i],k=620*(.25+.75*pr)
        const wx=at[r0]+(at[e]-at[r0])*u+(s*.82+c*w*.57)*bow,wy=at[r0+1]+(at[e+1]-at[r0+1])*u,wz=at[r0+2]+(at[e+2]-at[r0+2])*u+(-c*.82+s*w*.57)*bow
        go[n]+=((wx-at[n])*k-go[n]*20)*h;go[n+1]+=((wy-at[n+1])*k-go[n+1]*20-gravity*(1-pr))*h;go[n+2]+=((wz-at[n+2])*k-go[n+2]*20)*h
        at[n]+=go[n]*h;at[n+1]+=go[n+1]*h;at[n+2]+=go[n+2]*h
        this.rest(from+i,girth[1][i]*.6,h)
      }
    }
    // A car goes under the cloth, never through it.
    for(const m of lumps)if(m.r>0) {
      const X=m.x/size,Y=m.y/size,Z=m.z/size,kv=1/size/this.pace
      for(let i=0;i<rings;i++) {
        const n=3*i,R=m.r/size+(i<14?.05:.025),dx=at[n]-X,dy=at[n+1]-Y,dz=at[n+2]-Z,d2=dx*dx+dy*dy+dz*dz
        if(d2>=R*R)continue
        const d=Math.sqrt(d2)||1e-6,out=(R-d)/d*.35
        at[n]+=dx*out;at[n+1]+=Math.max(0,dy*out);at[n+2]+=dz*out
        go[n]+=(m.vx*kv-go[n])*.05;go[n+2]+=(m.vz*kv-go[n+2])*.05;go[n+1]-=go[n+1]*.05
      }
    }
  }
  /** Cloth does not stretch. With air in it, it does not shorten either. */
  private link(n:number,q:number,L:number,pr:number,h:number) {
    const {at,go}=this
    const ox=at[n],oy=at[n+1],oz=at[n+2]
    let x=ox+go[n]*h,y=oy+go[n+1]*h,z=oz+go[n+2]*h
    const dx=x-at[q],dy=y-at[q+1],dz=z-at[q+2],d=Math.hypot(dx,dy,dz)||1e-9,low=L*(.18+.74*clamp(pr*1.25)),want=d>L*1.06?L*1.06:d<low?low:d
    if(want!==d){const k=want/d;x=at[q]+dx*k;y=at[q+1]+dy*k;z=at[q+2]+dz*k;go[n]+=((x-ox)/h-go[n])*.9;go[n+1]+=((y-oy)/h-go[n+1])*.9;go[n+2]+=((z-oz)/h-go[n+2])*.9}
    const fast=Math.hypot(go[n],go[n+1],go[n+2]);if(fast>7){const k=7/fast;go[n]*=k;go[n+1]*=k;go[n+2]*=k}
    at[n]=x;at[n+1]=y;at[n+2]=z
  }
  private rest(i:number,r:number,h:number) {
    const {at,go,floor}=this,n=3*i,low=floor[i]+r
    if(at[n+1]>=low)return
    at[n+1]+=(low-at[n+1])*Math.min(1,60*h);if(go[n+1]<0)go[n+1]*=-.18
    const k=Math.exp(-9*h);go[n]*=k;go[n+2]*=k
  }
  /** Carries his front from the hip out into every ring. */
  private frames() {
    const {at,front,pose:p,yaw}=this
    for(let c=0;c<5;c++) {
      const from=chainFrom[c],n=chainLong[c]
      let fx=Math.sin(yaw),fy=0,fz=-Math.cos(yaw)
      if(c>2){const S=3*shoulder;fx=front[S];fy=front[S+1];fz=front[S+2]}
      for(let i=0;i<n;i++) {
        const a=3*(from+Math.max(0,i-1)),b=3*(from+Math.min(n-1,i+1)),k=3*(from+i)
        let x=at[b]-at[a],y=at[b+1]-at[a+1],z=at[b+2]-at[a+2];let l=1/(Math.hypot(x,y,z)||1);x*=l;y*=l;z*=l
        if(c===0&&i>0) {// what he twists, a little in every ring
          const w=p.twist/13+(i>8&&i<12?p.neck/3:0),k=Math.cos(w),q=Math.sin(w),d=(fx*x+fy*y+fz*z)*(1-k),rx=fy*z-fz*y,ry=fz*x-fx*z,rz=fx*y-fy*x;fx=fx*k+rx*q+x*d;fy=fy*k+ry*q+y*d;fz=fz*k+rz*q+z*d
        }
        const d=fx*x+fy*y+fz*z;fx-=d*x;fy-=d*y;fz-=d*z;l=Math.hypot(fx,fy,fz)
        if(l<1e-4){fx=y;fy=-x;fz=0;l=Math.hypot(fx,fy,fz)||1}
        fx/=l;fy/=l;fz/=l
        front[k]=fx;front[k+1]=fy;front[k+2]=fz
      }
    }
  }
}

// ---------- his skin ----------
/** How much wider than sewn a ring is, with its air and his belly. The drawing uses the same. */
export const swell=(body:Body,i:number)=>(.62+.38*Math.min(1.12,body.press[i]*1.12))*(i<14?(1+(body.pose.belly-1)*Math.exp(-((i-3.6)**2)/7)):1)
