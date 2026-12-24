// Dough. A few hundred points held together by links that stretch, give way
// for good when they are stretched too far, tear, and stick to whatever they
// meet again. Nothing here knows about three.js: metres, seconds, and a floor
// that is asked for.

/** How the stuff behaves. Batter, milk, dough and the monster are the same points with other ways. */
export interface Ways {
  /** Share of a link's error that is taken back in one small step. */
  stiff:number
  /** Strain a link bears before it starts to flow, and how fast it flows then, a second. */
  bears:number, flows:number
  /** Longest a link may be drawn, in spacings, before it tears. */
  tears:number
  /** Pull of the skin that rounds everything off, 0 to 1. */
  round:number
  /** Speed that is lost, a second. */
  thick:number
  gravity:number
  /** Hold of a surface: 0 slides like butter, 1 stays where it lands. */
  grip:number
}
export const kneaded:Ways={stiff:.42,bears:.10,flows:5.5,tears:2.35,round:.05,thick:1.4,gravity:9.8,grip:.55}
export const batter:Ways={stiff:.10,bears:.02,flows:26,tears:1.55,round:.03,thick:1.1,gravity:9.8,grip:.10}
export const milk:Ways={stiff:.02,bears:.01,flows:60,tears:1.25,round:.02,thick:.35,gravity:9.8,grip:.02}
/** Holds whatever shape it is given. */
export const moulded:Ways={stiff:.5,bears:.05,flows:9,tears:2.1,round:.012,thick:6,gravity:3,grip:.95}

/** What the dough lies on and runs into. It moves point i of d itself. */
export interface Solid {meet(d:Dough,i:number,dt:number):void}
/** A hand, a whisk, a rolling pin: a ball or a capsule that pushes and drags. */
export interface Fist {x:number,y:number,z:number, /** The other end of a capsule, from the middle. */ ax:number,ay:number,az:number, r:number, vx:number,vy:number,vz:number, drag:number, on:boolean}
export const fist=(r=.06):Fist=>({x:0,y:-9,z:0,ax:0,ay:0,az:0,r,vx:0,vy:0,vz:0,drag:.35,on:false})
/** Points a hand holds. */
export interface Hold {ids:number[],off:number[],pull:number[]}

const most=20
const {sqrt,min,max,floor}=Math

export class Dough {
  n=0
  readonly x:Float32Array
  readonly o:Float32Array
  readonly v:Float32Array
  /** Where the point was when it was made: what a pattern on the dough hangs on. */
  readonly home:Float32Array
  /** 0 to 1 each: flour on it, how brown it is, how wet it is, how much of it has turned from batter to dough. */
  readonly flour:Float32Array
  readonly brown:Float32Array
  readonly wet:Float32Array
  /** What has been poured over a bread: 1 is jam, -1 is butter. */
  readonly coat:Float32Array
  /** Seconds it still sticks where it is. */
  readonly glue:Float32Array
  /** A point that is asleep is neither moved nor drawn. */
  readonly gone:Uint8Array
  /** 1 while it touches something. */
  readonly touch:Uint8Array
  ways:Ways={...kneaded}
  readonly solids:Solid[]=[]
  readonly fists:Fist[]=[]
  readonly holds:Hold[]=[]
  /** Metres between two points at rest. It can grow. */
  d:number
  /** The hardest blow since somebody last read it, in metres a second, and where. */
  blow=0
  readonly blowAt=new Float32Array(3)
  /** Torn links since the last read, for the sound of it. */
  torn=0
  readonly centre=new Float32Array(3)
  // Links: partner lists, so that a pair is found without a search.
  readonly partner:Uint16Array
  readonly rest:Float32Array
  readonly held:Uint8Array
  // Everything within reach of a point, once a frame.
  pa:Uint16Array
  pb:Uint16Array
  pairs=0
  readonly near:Uint32Array
  readonly nearOf:Uint16Array
  readonly nears:Uint8Array
  private readonly head:Int32Array
  private readonly next:Int32Array
  private readonly pullX:Float32Array
  private readonly weigh:Float32Array
  private readonly goal:Float32Array
  private readonly key:Float32Array
  private readonly order:Uint16Array
  private left=0
  constructor(readonly cap:number,d:number) {
    this.d=d
    this.x=new Float32Array(cap*3);this.o=new Float32Array(cap*3);this.v=new Float32Array(cap*3);this.home=new Float32Array(cap*3)
    this.flour=new Float32Array(cap);this.brown=new Float32Array(cap);this.wet=new Float32Array(cap);this.coat=new Float32Array(cap);this.glue=new Float32Array(cap)
    this.gone=new Uint8Array(cap);this.touch=new Uint8Array(cap)
    this.partner=new Uint16Array(cap*most);this.rest=new Float32Array(cap*most);this.held=new Uint8Array(cap)
    this.pa=new Uint16Array(cap*48);this.pb=new Uint16Array(cap*48)
    this.near=new Uint32Array(cap);this.nearOf=new Uint16Array(cap*32);this.nears=new Uint8Array(cap)
    this.head=new Int32Array(8192);this.next=new Int32Array(cap)
    this.pullX=new Float32Array(cap*3);this.weigh=new Float32Array(cap)
    this.goal=new Float32Array(cap*3);this.key=new Float32Array(cap);this.order=new Uint16Array(cap)
  }

  clear() { this.n=0;this.pairs=0;this.held.fill(0);this.gone.fill(0);this.glue.fill(0);this.flour.fill(0);this.brown.fill(0);this.wet.fill(0);this.coat.fill(0);for(const h of this.holds)drop(h) }
  add(x:number,y:number,z:number,vx=0,vy=0,vz=0) {
    if(this.n>=this.cap)return -1
    const i=this.n++,k=3*i
    this.x[k]=this.o[k]=this.home[k]=x;this.x[k+1]=this.o[k+1]=this.home[k+1]=y;this.x[k+2]=this.o[k+2]=this.home[k+2]=z
    this.v[k]=vx;this.v[k+1]=vy;this.v[k+2]=vz
    this.held[i]=this.gone[i]=0;this.glue[i]=0
    return i
  }
  /** A lump of n points, packed the way oranges are, round about a place. squash flattens it. */
  lump(n:number,x:number,y:number,z:number,squash=1) {
    const {d}=this, spots:number[][]=[], r=Math.ceil(Math.cbrt(n)*.8)+2
    for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++) {
      const px=(a+(b&1)*.5+(c&1)*.5)*d*.98, py=b*d*.82, pz=(c+(b&1)*.33)*d*.87
      spots.push([px,py*squash,pz,px*px+py*py/(squash*squash)*squash*squash*1.0+pz*pz+(py*py)*(1/squash-1)])
    }
    spots.sort((p,q)=>p[3]-q[3])
    for(const [px,py,pz] of spots.slice(0,n))this.add(x+px,y+py,z+pz)
  }

  /** One frame, in small steps of a fixed length. */
  step(dt:number) {
    this.left=min(.05,this.left+dt)
    const h=1/240
    if(this.left<h)return
    this.neighbours()
    this.links()
    while(this.left>=h) {this.left-=h;this.small(h)}
    this.measure()
  }

  /** Who is next to whom. Dough that moves asks by itself; a bread that lies still is asked before it is wrapped. */
  neighbours() {
    const {n,x,gone,head,next,d,near,nearOf,nears}=this, cell=2*d, inv=1/cell, far=cell*cell, limit=this.pa.length
    head.fill(-1)
    const at=(i:number,j:number,k:number)=>(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791))&8191
    let pairs=0
    nears.fill(0,0,n)
    for(let i=0;i<n;i++) {
      if(gone[i])continue
      const a=3*i,px=x[a],py=x[a+1],pz=x[a+2],ci=floor(px*inv),cj=floor(py*inv),ck=floor(pz*inv)
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let w=-1;w<=1;w++) {
        for(let j=head[at(ci+u,cj+v,ck+w)];j>=0;j=next[j]) {
          const b=3*j,dx=x[b]-px,dy=x[b+1]-py,dz=x[b+2]-pz,r2=dx*dx+dy*dy+dz*dz
          if(r2>=far||pairs>=limit)continue
          // Two cells may share a bucket: count a pair once only.
          if(floor(x[b]*inv)!==ci+u||floor(x[b+1]*inv)!==cj+v||floor(x[b+2]*inv)!==ck+w)continue
          this.pa[pairs]=i;this.pb[pairs++]=j
          if(nears[i]<32)nearOf[32*i+nears[i]++]=j
          if(nears[j]<32)nearOf[32*j+nears[j]++]=i
        }
      }
      const key=at(ci,cj,ck)
      next[i]=head[key];head[key]=i
    }
    this.pairs=pairs
    near[0]=pairs
  }

  // Tears what is drawn too long, lets the rest flow, and joins what has met.
  private links() {
    const {n,x,d,partner,rest,held,ways}=this, tear=ways.tears*d
    for(let i=0;i<n;i++)for(let k=held[i]-1;k>=0;k--) {
      const s=i*most+k,j=partner[s]
      const a=3*i,b=3*j,dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2]
      if(this.gone[i]||this.gone[j]||dx*dx+dy*dy+dz*dz>tear*tear*1.44||rest[s]>tear) {
        const last=i*most+--held[i]
        partner[s]=partner[last];rest[s]=rest[last]
        this.torn++
      }
    }
    const join=1.32*d, join2=join*join
    for(let p=0;p<this.pairs;p++) {
      const i=this.pa[p],j=this.pb[p],a=3*i,b=3*j,dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2],r2=dx*dx+dy*dy+dz*dz
      if(r2>join2||held[i]>=most)continue
      let known=false
      for(let s=i*most,e=s+held[i];s<e;s++)if(partner[s]===j){known=true;break}
      if(!known)for(let s=j*most,e=s+held[j];s<e;s++)if(partner[s]===i){known=true;break}
      if(known)continue
      const s=i*most+held[i]++
      partner[s]=j;rest[s]=max(.92*d,sqrt(r2))
    }
  }

  private small(h:number) {
    const {n,x,o,v,gone,glue,ways,d,pa,pb,pairs,partner,rest,held,pullX,weigh,touch}=this
    const slow=Math.exp(-ways.thick*h), fall=ways.gravity*h, top=6.5
    for(let i=0;i<n;i++) {
      const a=3*i
      touch[i]=0
      o[a]=x[a];o[a+1]=x[a+1];o[a+2]=x[a+2]
      if(gone[i])continue
      if(glue[i]>0) {glue[i]-=h;v[a]=v[a+1]=v[a+2]=0;continue}
      let vx=v[a]*slow,vy=(v[a+1]-fall)*slow,vz=v[a+2]*slow
      const s2=vx*vx+vy*vy+vz*vz
      if(s2>top*top){const s=top/sqrt(s2);vx*=s;vy*=s;vz*=s}
      x[a]+=vx*h;x[a+1]+=vy*h;x[a+2]+=vz*h
    }
    // Nothing goes into anything else, and the skin draws everything together.
    const least=.93*d,least2=least*least,far=2*d,far2=far*far,round=ways.round
    if(round>0){pullX.fill(0,0,3*n);weigh.fill(0,0,n)}
    for(let p=0;p<pairs;p++) {
      const i=pa[p],j=pb[p],a=3*i,b=3*j,dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2],r2=dx*dx+dy*dy+dz*dz
      if(r2>=far2)continue
      if(round>0) {
        const w=1-r2/far2
        pullX[a]+=dx*w;pullX[a+1]+=dy*w;pullX[a+2]+=dz*w;pullX[b]-=dx*w;pullX[b+1]-=dy*w;pullX[b+2]-=dz*w
        weigh[i]+=w;weigh[j]+=w
      }
      if(r2<least2&&r2>1e-12) {
        const r=sqrt(r2),k=.42*(r-least)/r
        const gi=glue[i]>0?0:1,gj=glue[j]>0?0:1,sum=gi+gj
        if(!sum)continue
        const ki=k*2*gi/sum,kj=k*2*gj/sum
        x[a]+=dx*ki;x[a+1]+=dy*ki;x[a+2]+=dz*ki
        x[b]-=dx*kj;x[b+1]-=dy*kj;x[b+2]-=dz*kj
      }
    }
    if(round>0)for(let i=0;i<n;i++) {
      if(weigh[i]<.01||glue[i]>0||gone[i])continue
      const a=3*i,k=round/max(3,weigh[i])
      x[a]+=pullX[a]*k;x[a+1]+=pullX[a+1]*k;x[a+2]+=pullX[a+2]*k
    }
    const {stiff,bears,flows}=ways, creep=1-Math.exp(-flows*h)
    for(let i=0;i<n;i++)for(let s=i*most,e=s+held[i];s<e;s++) {
      const j=partner[s],a=3*i,b=3*j,dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2],r=sqrt(dx*dx+dy*dy+dz*dz)
      if(r<1e-6)continue
      let L=rest[s]
      const over=r-L*(1+bears),under=r-L*(1-bears)
      if(over>0)rest[s]=L+=over*creep
      else if(under<0)rest[s]=L=max(.9*d,L+under*creep)
      // What has flowed apart slowly finds its way back to an even spacing.
      const gi=glue[i]>0?0:1,gj=glue[j]>0?0:1,sum=gi+gj
      if(!sum)continue
      const k=stiff*(r-L)/r/sum,ki=k*gi,kj=k*gj
      x[a]+=dx*ki;x[a+1]+=dy*ki;x[a+2]+=dz*ki
      x[b]-=dx*kj;x[b+1]-=dy*kj;x[b+2]-=dz*kj
    }
    for(const f of this.fists)if(f.on)this.push(f,h)
    for(const s of this.solids)for(let i=0;i<n;i++)if(!gone[i])s.meet(this,i,h)
    const inv=1/h
    for(let i=0;i<n;i++) {
      const a=3*i
      v[a]=(x[a]-o[a])*inv;v[a+1]=(x[a+1]-o[a+1])*inv;v[a+2]=(x[a+2]-o[a+2])*inv
    }
  }

  private push(f:Fist,h:number) {
    const {n,x,o,gone,d}=this, r=f.r+.3*d, l2=f.ax*f.ax+f.ay*f.ay+f.az*f.az, reach=r+sqrt(l2)
    for(let i=0;i<n;i++) {
      if(gone[i])continue
      const a=3*i
      let dx=x[a]-f.x,dy=x[a+1]-f.y,dz=x[a+2]-f.z
      if(dx>reach||dx<-reach||dy>reach||dy<-reach||dz>reach||dz<-reach)continue
      if(l2>0) {
        const t=max(-1,min(1,(dx*f.ax+dy*f.ay+dz*f.az)/l2))
        dx-=t*f.ax;dy-=t*f.ay;dz-=t*f.az
      }
      const r2=dx*dx+dy*dy+dz*dz
      if(r2>=r*r||r2<1e-10)continue
      const l=sqrt(r2),k=min(.5*d,r-l)/l
      x[a]+=dx*k;x[a+1]+=dy*k;x[a+2]+=dz*k
      // And it is dragged along a little, as dough is by wool.
      x[a]+=(f.vx*h-(x[a]-o[a]))*f.drag;x[a+1]+=(f.vy*h-(x[a+1]-o[a+1]))*f.drag*.5;x[a+2]+=(f.vz*h-(x[a+2]-o[a+2]))*f.drag
      this.touch[i]=1
    }
  }

  /** Stops point i on a surface: n is the way out, deep how far it has gone in. Returns its speed into it. */
  stop(i:number,nx:number,ny:number,nz:number,deep:number,h:number,grip=this.ways.grip) {
    const {x,o}=this,a=3*i
    const mx=x[a]-o[a],my=x[a+1]-o[a+1],mz=x[a+2]-o[a+2],into=-(mx*nx+my*ny+mz*nz)/h
    x[a]+=nx*deep;x[a+1]+=ny*deep;x[a+2]+=nz*deep
    const tx=x[a]-o[a],ty=x[a+1]-o[a+1],tz=x[a+2]-o[a+2],along=tx*nx+ty*ny+tz*nz
    x[a]-=(tx-along*nx)*grip;x[a+1]-=(ty-along*ny)*grip;x[a+2]-=(tz-along*nz)*grip
    this.touch[i]=1
    if(into>this.blow) {this.blow=into;this.blowAt[0]=x[a];this.blowAt[1]=x[a+1];this.blowAt[2]=x[a+2]}
    return into
  }

  private measure() {
    const {n,x,gone,centre}=this
    let a=0,b=0,c=0,m=0
    for(let i=0;i<n;i++)if(!gone[i]){a+=x[3*i];b+=x[3*i+1];c+=x[3*i+2];m++}
    if(m){centre[0]=a/m;centre[1]=b/m;centre[2]=c/m}
  }

  /** A hand closes: whatever is within r of the place goes along with it. */
  grab(hold:Hold,x:number,y:number,z:number,r:number) {
    drop(hold)
    for(let i=0;i<this.n;i++) {
      if(this.gone[i])continue
      const a=3*i,dx=this.x[a]-x,dy=this.x[a+1]-y,dz=this.x[a+2]-z,l=sqrt(dx*dx+dy*dy+dz*dz)
      if(l>=r)continue
      hold.ids.push(i);hold.off.push(dx,dy,dz);hold.pull.push(min(1,1.5*(1-l/r)))
      this.glue[i]=0
    }
    return hold.ids.length
  }
  /** Carries what a hand holds to where the hand is now, in dt seconds. turn is about the upright. */
  carry(hold:Hold,x:number,y:number,z:number,dt:number,squeeze=1,turn=0) {
    const {ids,off,pull}=hold,c=Math.cos(turn),s=Math.sin(turn)
    for(let k=0;k<ids.length;k++) {
      const a=3*ids[k],ox=off[3*k]*squeeze,oz=off[3*k+2]*squeeze,w=pull[k]*min(1,dt*32)
      const tx=x+ox*c+oz*s,ty=y+off[3*k+1]*squeeze,tz=z-ox*s+oz*c
      for(const [m,t] of [[a,tx],[a+1,ty],[a+2,tz]] as const) {
        const move=(t-this.x[m])*w
        this.x[m]+=move
        this.v[m]+=(move/dt-this.v[m])*w
      }
    }
  }
  /** It draws itself together round its middle, stray bits and all: k is how eagerly, r how wide it may lie. */
  gather(k:number,r:number,dt:number) {
    const {n,x,v,gone,centre}=this
    for(let i=0;i<n;i++) {
      if(gone[i]||this.glue[i]>0)continue
      const a=3*i,dx=centre[0]-x[a],dz=centre[2]-x[a+2],l=sqrt(dx*dx+dz*dz)
      if(l<r)continue
      const w=k*(l-r)/l*dt
      v[a]+=dx*w-v[a]*min(1,2*dt);v[a+2]+=dz*w-v[a+2]*min(1,2*dt)
      if(this.touch[i])v[a+1]+=min(.5,l-r)*k*dt*.35
    }
  }
  /** Everything that is further than r from the middle is pulled back to it: a thing that keeps its shape. */
  ball(k:number,r:number,dt:number) {
    const {n,x,v,gone,centre,glue}=this
    for(let i=0;i<n;i++) {
      if(gone[i]||glue[i]>0)continue
      const a=3*i,dx=centre[0]-x[a],dy=centre[1]-x[a+1],dz=centre[2]-x[a+2],l=sqrt(dx*dx+dy*dy+dz*dz)
      if(l<r)continue
      const w=k*(l-r)/l*dt
      v[a]+=dx*w;v[a+1]+=dy*w;v[a+2]+=dz*w
    }
  }
  /** Closes a hole down through the middle, hole metres wide each way: everything comes in by as much as leaves the dough its size. */
  close(hole:number) {
    const {n,x,o,gone,centre,glue}=this,all=hole*hole
    for(let i=0;i<n;i++) {
      if(gone[i]||glue[i]>0)continue
      const a=3*i,dx=x[a]-centre[0],dz=x[a+2]-centre[2],l2=dx*dx+dz*dz
      if(l2<1e-8)continue
      const q=sqrt(max(0,l2-all)/l2)-1
      x[a]+=dx*q;o[a]+=dx*q;x[a+2]+=dz*q;o[a+2]+=dz*q
    }
  }
  /** Draws itself together to one round lump, flat by so much, and nothing in it is squeezed: what it loses in length it gains across. Old folds are forgotten. */
  even(flat:number,rate:number,dt:number) {
    const {n,x,o,gone,centre,glue}=this,w=1-Math.exp(-rate*dt)
    let xx=0,zz=0,xz=0,yy=0,m=0
    for(let i=0;i<n;i++)if(!gone[i]){const a=3*i,dx=x[a]-centre[0],dy=x[a+1]-centre[1],dz=x[a+2]-centre[2];xx+=dx*dx;zz+=dz*dz;xz+=dx*dz;yy+=dy*dy;m++}
    if(m<8)return
    // Its long way and its short way, seen from above.
    const turn=.5*Math.atan2(2*xz,xx-zz),c=Math.cos(turn),s=Math.sin(turn),mid=(xx+zz)/2,off=sqrt((xx-zz)*(xx-zz)/4+xz*xz)
    const long=sqrt((mid+off)/m),wide=sqrt(max(1e-8,(mid-off)/m)),high=sqrt(max(1e-8,yy/m)),across=Math.cbrt(long*wide*high/flat)
    const kl=Math.pow(across/long,w),kw=Math.pow(across/wide,w),kh=Math.pow(across*flat/high,w),lift=high*(kh-1)*2.1
    this.held.fill(0)
    for(let i=0;i<n;i++) {
      if(gone[i]||glue[i]>0)continue
      const a=3*i,dx=x[a]-centre[0],dy=x[a+1]-centre[1],dz=x[a+2]-centre[2],l=(dx*c+dz*s)*(kl-1),q=(dz*c-dx*s)*(kw-1)
      const gx=l*c-q*s,gy=dy*(kh-1)+lift,gz=l*s+q*c
      x[a]+=gx;o[a]+=gx;x[a+1]+=gy;o[a+1]+=gy;x[a+2]+=gz;o[a+2]+=gz
    }
  }
  /** Everything is driven to its own share of a speed. */
  push3(ax:number,ay:number,az:number,dt:number) { for(let i=0;i<this.n;i++){const a=3*i;this.v[a]+=ax*dt;this.v[a+1]+=ay*dt;this.v[a+2]+=az*dt} }
  /** Everything gets this speed on top of its own. */
  kick(vx:number,vy:number,vz:number,spin=0) {
    const [cx,,cz]=this.centre
    for(let i=0;i<this.n;i++) {
      const a=3*i
      this.v[a]+=vx+(this.x[a+2]-cz)*spin;this.v[a+1]+=vy;this.v[a+2]+=vz-(this.x[a]-cx)*spin
      this.glue[i]=0
    }
  }
  /** All of it is carried, whole, to a place, and does not fall meanwhile. */
  bear(x:number,y:number,z:number,dt:number,rate=11) {
    const {n,v,gone,centre}=this
    let a=0,b=0,c=0,m=0
    for(let i=0;i<n;i++)if(!gone[i]){a+=v[3*i];b+=v[3*i+1];c+=v[3*i+2];m++}
    if(!m)return
    const vx=(x-centre[0])*rate-a/m,vy=(y-centre[1])*rate-b/m+this.ways.gravity*dt*.5,vz=(z-centre[2])*rate-c/m
    for(let i=0;i<n;i++){const k=3*i;v[k]+=vx;v[k+1]+=vy;v[k+2]+=vz;this.glue[i]=0}
  }
  /** Set down with its middle at a place, at rest. */
  put(x:number,y:number,z:number) {
    this.measure()
    const {centre}=this,move=[x-centre[0],y-centre[1],z-centre[2]]
    for(let i=0;i<3*this.n;i++){this.x[i]+=move[i%3];this.o[i]=this.x[i];this.v[i]=0}
    centre[0]=x;centre[1]=y;centre[2]=z
  }
}
export function drop(hold:Hold) { hold.ids.length=hold.off.length=hold.pull.length=0 }
export const hold=():Hold=>({ids:[],off:[],pull:[]})

/** A flat top with edges: a table. Beyond its edge the dough hangs down and falls to the floor. */
export class Slab implements Solid {
  constructor(public x0:number,public x1:number,public z0:number,public z1:number,public top:number,public thick=.06,public grip?:number) {}
  meet(d:Dough,i:number,h:number) {
    const a=3*i,x=d.x[a],y=d.x[a+1],z=d.x[a+2],r=.45*d.d
    if(y>=this.top+r||y<this.top-this.thick||x<this.x0-r||x>this.x1+r||z<this.z0-r||z>this.z1+r)return
    const deep=this.top+r-y
    // Out over the nearest side, or up.
    const side=min(x-this.x0,this.x1-x,z-this.z0,this.z1-z)+r
    if(side<deep*.6&&d.o[a+1]<this.top) {
      if(x-this.x0+r===side)d.stop(i,-1,0,0,side,h,.2)
      else if(this.x1-x+r===side)d.stop(i,1,0,0,side,h,.2)
      else if(z-this.z0+r===side)d.stop(i,0,0,-1,side,h,.2)
      else d.stop(i,0,0,1,side,h,.2)
      return
    }
    d.stop(i,0,1,0,deep,h,this.grip)
  }
}
/** A plane, with everything on the side its normal points to. sticky holds a hard landing for that many seconds. */
export class Wall implements Solid {
  constructor(public nx:number,public ny:number,public nz:number,public w:number,public sticky=0,public grip?:number) {}
  meet(d:Dough,i:number,h:number) {
    const a=3*i,deep=this.w+.45*d.d-(d.x[a]*this.nx+d.x[a+1]*this.ny+d.x[a+2]*this.nz)
    if(deep<=0)return
    const into=d.stop(i,this.nx,this.ny,this.nz,deep,h,this.grip)
    if(this.sticky&&into>1.1&&d.glue[i]<=0)d.glue[i]=this.sticky*(.35+.65*((i*7919%97)/97))
  }
}
/** The inside of a round bowl: a ball cut off at its rim, with a flat bottom. */
export class Bowl implements Solid {
  constructor(public x:number,public y:number,public z:number,/** Of the ball. */ public r:number,/** Height of the rim above the middle of the ball. */ public rim:number,/** Height of the flat bottom above it, below 0. */ public flat:number) {}
  meet(d:Dough,i:number,h:number) {
    const a=3*i,x=d.x[a]-this.x,y=d.x[a+1]-this.y,z=d.x[a+2]-this.z,r=.45*d.d
    if(y>this.rim+r)return
    const l=sqrt(x*x+y*y+z*z)
    if(l>this.r-r&&l<this.r+.05&&y<this.rim)d.stop(i,-x/l,-y/l,-z/l,l-this.r+r,h,.12)
    if(d.x[a+1]-this.y<this.flat+r&&l<this.r+.05)d.stop(i,0,1,0,this.flat+r-(d.x[a+1]-this.y),h,.2)
  }
}