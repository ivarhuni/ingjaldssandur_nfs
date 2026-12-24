import type { Forge, Point } from './forge'
import type { Link, MountFit } from './index'
import { stock as s } from './paints'

// The rack every roof carries. Its bars bend to the roof that is really
// there, and the hoses lie on it: from one side to the other, and one that
// runs back over the tailgate and into the car.

/** What the maker of a rack needs to know of a roof (item-mounts.ts measures it). */
export interface Roof {
  readonly id:string
  /** The top of the bodywork here, -Infinity beside it. */
  at(x:number, z:number):number
  /** Where the body ends behind. */
  readonly end:number
}
/** A line over the roof that never dips into it and sags no more than a bar would. */
function over(roof:Roof, xs:readonly number[], z:number, lift:number, floor:number, reach=.03) {
  const y=xs.map(x=>{
    let top=-Infinity
    for(const dx of [-reach,-reach/2,0,reach/2,reach])for(const dz of [-reach,0,reach])top=Math.max(top,roof.at(x+dx,z+dz))
    return Math.max(floor,top+lift)
  })
  for(let pass=0;pass<3;pass++)for(let i=1;i<y.length-1;i++)y[i]=Math.max(y[i],(y[i-1]+y[i+1])/2)
  return y
}

/** Two short bars under each machine. Nothing crosses the middle of the roof:
 * from the low lens of a boost that is where the car ahead shows. */
export function drawRack(f:Forge, {height,z,halfSpan,roof}:MountFit) {
  if(!roof)return
  const outer=halfSpan+.145, inner=halfSpan-.185, n=f.near ? 9 : 5
  for(const e of [-1,1]){
    for(const dz of [-.21,.21]){
      const xs=Array.from({length:n},(_,i)=>e*(inner+(outer-inner)*i/(n-1)))
      const y=over(roof,xs,z+dz,.018,height-.020,Math.max(.03,(outer-inner)/(n-1)/2+.01))
      // Under the shoe the bar lies exactly as high as it needs to.
      const line=xs.map((x,i)=>[x,Math.abs(Math.abs(x)-halfSpan)<.15 ? Math.min(y[i],height-.010) : y[i],z+dz] as Point)
      f.tube(line,.0125,s.ink,{flat:.72,sides:f.near ? 9 : 4})
      for(const [tip,way] of [[line[n-1],e],[line[0],-e]] as const)
        f.rod([tip[0]-way*.004,tip[1],tip[2]],[tip[0]+way*.012,tip[1],tip[2]],.0165,s.rubber)
      // A leg down to the roof on each side of the shoe, with its clamp.
      for(const x of [e*(halfSpan+.105),e*(halfSpan-.145)]){
        const top=height-.014
        let ground=-Infinity
        for(const p of [-.03,0,.03])for(const q of [-.04,-.02,0,.02,.04])ground=Math.max(ground,roof.at(x+p,z+dz+q))
        if(!(ground>height-.34))continue
        f.block([x,(ground+top)/2-.001,z+dz],[.030,Math.max(.012,top-ground+.004),.046],s.zinc,{bevel:.003})
        f.block([x,ground+.007,z+dz],[.052,.010,.074],s.rubber,{bevel:.003})
        if(f.near && Math.abs(x)>halfSpan)f.facing([x,top+.010,z+dz],[0,1,0],()=>f.bolt(.0075,s.steel,s.attack))
      }
    }
    // The two bars are one frame.
    const x=e*(halfSpan+.125)
    if(f.near)f.rod([x,Math.max(roof.at(x,z)+.012,height-.030),z-.21],[x,Math.max(roof.at(x,z)+.012,height-.030),z+.21],.0085,s.zinc)
  }
}

const thin=.0095
/** The way home for the one hose that leaves the roof: back from the right-hand machine,
 * down the back of the car. Undefined where there is nothing to lie on. */
export function wayHome({height,z,halfSpan,roof}:MountFit):Point[]|undefined {
  if(!roof)return
  const x=halfSpan-.13, path:Point[]=[[x+.03,height+.045,z+.18],[x+.01,height+.040,z+.27]], r=thin
  let last=height
  for(let d=z+.36;d<roof.end-.06;d+=.05){
    let top=-Infinity
    for(const e of [-.03,0,.03])for(const q of [-.06,-.03,0,.03,.06])top=Math.max(top,roof.at(x+e,d+q))
    // It goes in through the skin where a wing stands up or the glass falls away.
    if(!(top>height-.62))break
    if(top>last+.028 || top<last-.2){path.pop();break}
    last=top
    path.push([x+.012*Math.sin(d*9),top+r+.009,d])
  }
  return path.length<4 ? undefined : path
}
export function drawSupply(f:Forge, path:Point[]) {
  f.tube(path,thin,s.rubber,{smooth:true,sides:f.near ? 7 : 3})
  const end=path[path.length-1]
  f.facing([end[0],end[1]-.012,end[2]+.004],[0,1,.35],()=>f.turn([[0,.030],[.008,.028,s.rubber],[.018,.017,s.rubber],[.022,.0,s.rubber]]))
  if(f.near)for(let i=5;i<path.length-1;i+=5)f.block([path[i][0],path[i][1]+.001,path[i][2]],[.036,.0235,.013],s.zinc,{bevel:.002})
}

/** Where a hose crosses the roof: behind its crown, where it stands lowest before the lens.
 * The flat roof of a cab ends too soon to hide one: it has an edge. */
function crossing(roof:Roof, z:number, height:number, r:number):{d:number, edge:boolean} {
  let best=0, least=Infinity, crown=-Infinity
  const top=(d:number)=>{
    let y=-Infinity
    for(let x=-.42;x<=.421;x+=.06)y=Math.max(y,roof.at(x,z+d))
    return y
  }
  for(let d=.24;d<=1.201;d+=.03)if(!(top(d)>height-.45))return {d,edge:true}
  for(let d=-.40;d<=.601;d+=.04)crown=Math.max(crown,top(d))
  for(let d=-.40;d<=.601;d+=.04){
    const y=top(d)
    if(!(y>crown-.09))continue
    // As a lens 6.5 m behind and a hand over the roof sees it.
    const slope=(y+2*r-height-.25)/(6.5-d)
    if(slope<least-1e-5){least=slope;best=d}
  }
  return {d:best,edge:false}
}
export function drawLink(f:Forge, link:Link, {height,z,halfSpan,roof}:MountFit) {
  if(!roof)return
  const k=halfSpan/.64, {from,to,r}=link, n=f.near ? 13 : 7
  const a=from[0]*k, b=to[0]*k, {d:cross,edge}=crossing(roof,z,height,r)
  const ends=[[a,from,Math.sign(b-a)],[b,to,Math.sign(a-b)]] as const
  if(edge){
    // On a cab nothing may cross: each machine drinks from below, through the roof.
    for(const [x,[,y,dz]] of ends){
      const e=Math.sign(x), hole:Point=[e*(halfSpan-.215),0,z+.33]
      let top=-Infinity
      for(const p of [-.03,0,.03])for(const q of [-.06,-.03,0,.03])top=Math.max(top,roof.at(hole[0]+p,hole[2]+q))
      if(!(top>height-.25))top=height-.06
      f.tube([[x,height+y,z+dz],[(x+hole[0])/2,Math.max(height+y*.6,top+.05),z+(dz+.24)/2],[hole[0],top+.055,z+.25],[hole[0],top+.045,z+.315],[hole[0],top-.02,hole[2]]],r,link.paint,{smooth:true,steps:f.near ? 18 : 7,sides:f.near ? (r>.02 ? 12 : 7) : 4})
      f.facing([hole[0],top-.004,hole[2]],[0,1,0],()=>f.turn([[0,r*2.4],[.007,r*2.3,s.rubber],[.016,r*1.35,s.rubber],[.020,0,s.rubber]]))
    }
  } else {
    const line=Array.from({length:n},(_,i)=>{
      const t=(i+.5)/n, bow=Math.min(1,1.5*Math.sin(t*Math.PI)), dz=z+(from[2]+(to[2]-from[2])*t)*(1-bow)+cross*bow, x=a+(b-a)*(i+.6)/(n+.2)
      return [x,over(roof,[x],dz,r+.004,height-.16)[0],dz] as Point
    })
    f.tube([[a,height+from[1],z+from[2]],...line,[b,height+to[1],z+to[2]]],r,link.paint,{smooth:true,steps:f.near ? 36 : 11,sides:f.near ? (r>.02 ? 12 : 7) : 4})
  }
  if(f.near)for(const [x,[,y,dz],e] of ends)f.facing([x,height+y,z+dz],[e,-.25,0],()=>{f.hex(r*1.5,r*1.1,s.brass);f.at([0,0,r*1.6],()=>f.clip(r*1.06,s.bright,.011))})
}
