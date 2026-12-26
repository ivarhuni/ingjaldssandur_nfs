// Batter. A few hundred points held together by links that stretch, give way
// for good when they are stretched too far, tear, and stick to whatever they
// meet again. Nothing here knows about three.js: metres, seconds, and a floor
// that is asked for.

/** How the stuff behaves. Flour, milk and batter are the same points with other ways. */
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
export const batter:Ways={stiff:.10,bears:.02,flows:26,tears:1.55,round:.03,thick:1.1,gravity:9.8,grip:.10}
/** What the batter lies on and runs into. It moves point i of d itself. */
export interface Solid {meet(d:Dough,i:number,dt:number):void}
/** A hand or a whisk: a ball or a capsule that pushes and drags. */
export interface Fist {x:number,y:number,z:number, /** The other end of a capsule, from the middle. */ ax:number,ay:number,az:number, r:number, vx:number,vy:number,vz:number, drag:number, on:boolean}
export const fist=(r=.06):Fist=>({x:0,y:-9,z:0,ax:0,ay:0,az:0,r,vx:0,vy:0,vz:0,drag:.35,on:false})
const most=20
const {sqrt,min,max,floor}=Math

export class Dough {
  n=0
  readonly x:Float32Array
  readonly o:Float32Array
  readonly v:Float32Array
  /** Where the point was when it was made: what a pattern on the batter hangs on. */
  readonly home:Float32Array
  /** 0 to 1 each: flour on it, how brown it is, how wet it is. */
  readonly flour:Float32Array
  readonly brown:Float32Array
  readonly wet:Float32Array
  ways:Ways={...batter}
  readonly solids:Solid[]=[]
  readonly fists:Fist[]=[]
  /** Metres between two points at rest. */
  readonly d:number
  readonly centre=new Float32Array(3)
  // Links: partner lists, so that a pair is found without a search.
  readonly partner:Uint16Array
  readonly rest:Float32Array
  readonly held:Uint8Array
  // Everything within reach of a point, once a frame.
  pa:Uint16Array
  pb:Uint16Array
  pairs=0
  readonly nearOf:Uint16Array
  readonly nears:Uint8Array
  private readonly head:Int32Array
  private readonly next:Int32Array
  private readonly pullX:Float32Array
  private readonly weigh:Float32Array
  private left=0
  constructor(readonly cap:number,d:number) {
    this.d=d
    this.x=new Float32Array(cap*3);this.o=new Float32Array(cap*3);this.v=new Float32Array(cap*3);this.home=new Float32Array(cap*3)
    this.flour=new Float32Array(cap);this.brown=new Float32Array(cap);this.wet=new Float32Array(cap)
    this.partner=new Uint16Array(cap*most);this.rest=new Float32Array(cap*most);this.held=new Uint8Array(cap)
    this.pa=new Uint16Array(cap*48);this.pb=new Uint16Array(cap*48)
    this.nearOf=new Uint16Array(cap*32);this.nears=new Uint8Array(cap)
    this.head=new Int32Array(8192);this.next=new Int32Array(cap)
    this.pullX=new Float32Array(cap*3);this.weigh=new Float32Array(cap)
  }

  clear() { this.n=0;this.pairs=0;this.held.fill(0);this.flour.fill(0);this.brown.fill(0);this.wet.fill(0) }
  add(x:number,y:number,z:number,vx=0,vy=0,vz=0) {
    if(this.n>=this.cap)return -1
    const i=this.n++,k=3*i
    this.x[k]=this.o[k]=this.home[k]=x;this.x[k+1]=this.o[k+1]=this.home[k+1]=y;this.x[k+2]=this.o[k+2]=this.home[k+2]=z
    this.v[k]=vx;this.v[k+1]=vy;this.v[k+2]=vz
    this.held[i]=0
    return i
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

  /** Who is next to whom. */
  private neighbours() {
    const {n,x,head,next,d,nearOf,nears}=this, cell=2*d, inv=1/cell, far=cell*cell, limit=this.pa.length
    head.fill(-1)
    const at=(i:number,j:number,k:number)=>(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791))&8191
    let pairs=0
    nears.fill(0,0,n)
    for(let i=0;i<n;i++) {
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
  }

  // Tears what is drawn too long, lets the rest flow, and joins what has met.
  private links() {
    const {n,x,d,partner,rest,held,ways}=this, tear=ways.tears*d
    for(let i=0;i<n;i++)for(let k=held[i]-1;k>=0;k--) {
      const s=i*most+k,j=partner[s]
      const a=3*i,b=3*j,dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2]
      if(dx*dx+dy*dy+dz*dz>tear*tear*1.44||rest[s]>tear) {
        const last=i*most+--held[i]
        partner[s]=partner[last];rest[s]=rest[last]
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
    const {n,x,o,v,ways,d,pa,pb,pairs,partner,rest,held,pullX,weigh}=this
    const slow=Math.exp(-ways.thick*h), fall=ways.gravity*h, top=6.5
    for(let i=0;i<n;i++) {
      const a=3*i
      o[a]=x[a];o[a+1]=x[a+1];o[a+2]=x[a+2]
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
        x[a]+=dx*k;x[a+1]+=dy*k;x[a+2]+=dz*k
        x[b]-=dx*k;x[b+1]-=dy*k;x[b+2]-=dz*k
      }
    }
    if(round>0)for(let i=0;i<n;i++) {
      if(weigh[i]<.01)continue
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
      const k=stiff*(r-L)/r/2
      x[a]+=dx*k;x[a+1]+=dy*k;x[a+2]+=dz*k
      x[b]-=dx*k;x[b+1]-=dy*k;x[b+2]-=dz*k
    }
    for(const f of this.fists)if(f.on)this.push(f,h)
    for(const s of this.solids)for(let i=0;i<n;i++)s.meet(this,i,h)
    const inv=1/h
    for(let i=0;i<n;i++) {
      const a=3*i
      v[a]=(x[a]-o[a])*inv;v[a+1]=(x[a+1]-o[a+1])*inv;v[a+2]=(x[a+2]-o[a+2])*inv
    }
  }

  private push(f:Fist,h:number) {
    const {n,x,o,d}=this, r=f.r+.3*d, l2=f.ax*f.ax+f.ay*f.ay+f.az*f.az, reach=r+sqrt(l2)
    for(let i=0;i<n;i++) {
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
      // And it is dragged along a little, as batter is by wool.
      x[a]+=(f.vx*h-(x[a]-o[a]))*f.drag;x[a+1]+=(f.vy*h-(x[a+1]-o[a+1]))*f.drag*.5;x[a+2]+=(f.vz*h-(x[a+2]-o[a+2]))*f.drag
    }
  }

  /** Stops point i on a surface: n is the way out, deep how far it has gone in. */
  stop(i:number,nx:number,ny:number,nz:number,deep:number,h:number,grip=this.ways.grip) {
    const {x,o}=this,a=3*i
    x[a]+=nx*deep;x[a+1]+=ny*deep;x[a+2]+=nz*deep
    const tx=x[a]-o[a],ty=x[a+1]-o[a+1],tz=x[a+2]-o[a+2],along=tx*nx+ty*ny+tz*nz
    x[a]-=(tx-along*nx)*grip;x[a+1]-=(ty-along*ny)*grip;x[a+2]-=(tz-along*nz)*grip
  }

  private measure() {
    const {n,x,centre}=this
    let a=0,b=0,c=0
    for(let i=0;i<n;i++){a+=x[3*i];b+=x[3*i+1];c+=x[3*i+2]}
    if(n){centre[0]=a/n;centre[1]=b/n;centre[2]=c/n}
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