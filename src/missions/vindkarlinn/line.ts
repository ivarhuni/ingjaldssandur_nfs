// The yellow line of the meadow: out of the nose of the car, one bend, a
// straight and one more bend, the shortest way a car can go to a place and a
// heading there. Pure: no three.js. Yaw is the game's own: 0 north (-z), clockwise.

export interface Place {x:number,z:number}
export interface Pose extends Place {yaw:number}
/** What the line keeps away from: metres from its middle. */
export interface Round extends Place {r:number}
/** Metres a place lies outside the meadow, 0 inside. */
export type Field=(x:number,z:number)=>number
/** The meadow between its corners, going round to the right, and metres that stay free along its ditch. */
export function meadow(corners:readonly (readonly [number,number])[],free:number):Field {
  const sides=corners.map(([x,z],i)=>{const [u,v]=corners[(i+1)%corners.length],far=Math.hypot(u-x,v-z);return {x,z,nx:(v-z)/far,nz:(x-u)/far}})
  return (x,z)=>{let out=0;for(const s of sides)out=Math.max(out,(x-s.x)*s.nx+(z-s.z)*s.nz+free);return out}
}

/** Metres between two points of a line. */
export const step=2
const full=2*Math.PI
const turn=(a:number)=>((a%full)+full)%full

/** Every bend, straight and bend from one pose to the other, as metres and radians: way 1 right, -1 left. */
function* words(a:Pose,b:Pose,r:number) {
  for(const one of [1,-1])for(const two of [1,-1]) {
    const cx=a.x+Math.cos(a.yaw)*r*one,cz=a.z+Math.sin(a.yaw)*r*one,ex=b.x+Math.cos(b.yaw)*r*two,ez=b.z+Math.sin(b.yaw)*r*two
    const dx=ex-cx,dz=ez-cz,far=Math.hypot(dx,dz)
    let along=far,yaw=Math.atan2(dx,-dz)
    if(one!==two) {
      if(far<2*r)continue
      along=Math.sqrt(far*far-4*r*r)
      yaw+=one*Math.asin(2*r/far)
    }
    yield {one,two,first:turn(one*(yaw-a.yaw)),along,last:turn(two*(b.yaw-yaw))}
  }
}
/** The points of the best of them, and what it costs: its length, and much more wherever it comes too near something. */
export function bend(a:Pose,b:Pose,r:number,keep:readonly Round[],field:Field):{points:Place[],cost:number} {
  let best:{points:Place[],cost:number}|undefined
  for(const w of words(a,b,r)) {
    // A full circle that is only a rounding error is no circle.
    const first=w.first>full-.02?0:w.first,last=w.last>full-.02?0:w.last
    const long=[first*r,w.along,last*r],points:Place[]=[]
    let {x,z,yaw}=a,cost=0
    long.forEach((metres,i)=>{
      const n=Math.max(1,Math.ceil(metres/step)),d=metres/n,way=i===0?w.one:i===2?w.two:0,k=way*d/r
      if(metres<.01)return
      for(let j=0;j<n;j++) {
        const chord=way?2*r*Math.sin(d/r/2):d
        x+=Math.sin(yaw+k/2)*chord;z-=Math.cos(yaw+k/2)*chord;yaw+=k
        points.push({x,z});cost+=d
        for(const o of keep)cost+=30*Math.max(0,o.r-Math.hypot(x-o.x,z-o.z))
        cost+=30*field(x,z)
      }
    })
    if(!best||cost<best.cost)best={points,cost}
  }
  return best??{points:[{x:b.x,z:b.z}],cost:1e6}
}
/** Straight on: points after a pose. */
export function ahead(from:Pose,metres:number):Place[] {
  const n=Math.max(1,Math.round(metres/step)),s=Math.sin(from.yaw),c=Math.cos(from.yaw)
  return Array.from({length:n},(_,i)=>{const d=(i+1)/n*metres;return {x:from.x+s*d,z:from.z-c*d}})
}
export const on=(from:Pose,metres:number):Pose=>({x:from.x+Math.sin(from.yaw)*metres,z:from.z-Math.cos(from.yaw)*metres,yaw:from.yaw})
export const facing=(from:Place,to:Place)=>Math.atan2(to.x-from.x,-(to.z-from.z))

/** Whoever drives along a line: where they are on it, and how far beside it. */
export class Along {
  points:readonly Place[]=[]
  private i=0
  /** Metres beside it, and metres still to go. */
  off=0
  left=0
  take(points:readonly Place[]) {this.points=points;this.i=0;this.off=0;this.left=(points.length-1)*step}
  /** After the car moved. */
  follow(x:number,z:number) {
    const {points}=this;let best=Infinity,at=this.i
    // Only a little way on: a line that comes round again is not jumped.
    for(let i=this.i;i<Math.min(points.length,this.i+9);i++){const d=Math.hypot(points[i].x-x,points[i].z-z);if(d<best){best=d;at=i}}
    this.i=at;this.off=best
    this.left=(points.length-1-at)*step
  }
  at(metres:number) {return this.points[Math.min(this.points.length-1,this.i+Math.round(metres/step))]}
}
