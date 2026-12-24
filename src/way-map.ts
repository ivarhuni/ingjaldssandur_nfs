import { airstrip, airstripFrame } from './airstrip'
import { approach, isDescent, runout } from './descent'
import { brekkaLane } from './descent-drives'
import { road624 } from './road-624'
import { landAt } from './terrain-height'
import { surveyRoads } from './tracks'
import type { Track } from './types'
import { shutPlaces, type Shut } from './way-shut'

// The way somebody who knows the valley would drive: along 624 and the farm
// tracks where they go the right way, straight over dry ground where they do
// not, over the bridge and never through the river, the sea or a house.
//
// The valley lies on a grid of eight metres, half a byte a square, and a
// square is only looked at when a way goes near it. So nothing is built ahead,
// half a megabyte holds the whole valley and the second question is cheap.

export type Place={readonly x:number, readonly z:number}
/** A way over the ground: a point every step metres, and how far along each lies. */
export interface Way {
  readonly x:Float32Array
  readonly z:Float32Array
  /** 1 on a road or a track, 0 over open ground. */
  readonly road:Uint8Array
  readonly count:number
  readonly step:number
  readonly length:number
  /** False when no dry way was found and this is only the straight line. */
  readonly found:boolean
}
export interface WayWishes {
  /** Which way the vehicle points, so that the way begins ahead of it. */
  yaw?:number
  /** Over the open: a road is no better than grass. For short hops across a farm. */
  open?:boolean
}
type Land=Pick<ReturnType<typeof landAt>,'height'|'wet'|'inYard'|'nearbyRiver'>
export type WayLine={points:readonly Place[], lane:boolean}

export const waySquare=8
export const wayStep=2
const west=-3264,north=-3264,cols=816,rows=1175
const enum Kind {unknown,shut,road,lane,open,rough,steep,edge}
// What a metre costs. A road is worth a detour of about half as much again.
const price=[Infinity,Infinity,1,1.12,1.7,2.4,6,4.5]
const openPrice=[Infinity,Infinity,1,1,1.04,1.7,5,4]

/** 624 and the tracks of the farms, in the metres of the valley. */
export function valleyRoads():WayLine[] {
  const main:Place[]=[],frame=road624.at(0)
  for(let d=-approach;d<=road624.length+runout;d+=4) {
    const {x,z}=road624.at(d,frame).position
    main.push({x,z})
  }
  const lines:WayLine[]=[{points:main,lane:false}]
  const add=(points:readonly Place[])=>{
    // The survey draws 624 too. What lies on the road itself is no second road.
    let piece:Place[]=[]
    const keep=()=>{if(piece.length>2)lines.push({points:piece,lane:true});piece=[]}
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/4))
      for(let k=i===1?0:1;k<=n;k++) {
        const p={x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n}
        if(main.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<49))keep()
        else piece.push(p)
      }
    }
    keep()
  }
  for(const line of surveyRoads)add(line.map(([lon,lat])=>({x:(lon-road624.lon)*45400,z:(road624.lat-lat)*111500})))
  add(brekkaLane.points.map(([x,z])=>({x,z})))
  const strip=airstripFrame(road624)
  add([strip.at(10),strip.at(airstrip.length-10)])
  return lines
}

export class WayMap {
  /** Two squares a byte. */
  private readonly squares=new Uint8Array(cols*rows>>1)
  /** Where a square lies on a road: the line, and the point on it. */
  private readonly roads=new Map<number,number>()
  /** Squares looked at so far, for the tests and the curious. */
  known=0
  constructor(private readonly land:Land, private readonly lines:readonly WayLine[], shut:readonly Shut[]=[]) {
    for(const {x,z,wide} of shut)for(let j=Math.floor((z-wide-north)/waySquare);j<=Math.floor((z+wide-north)/waySquare);j++)
      for(let i=Math.floor((x-wide-west)/waySquare);i<=Math.floor((x+wide-west)/waySquare);i++)if(i>=0&&j>=0&&i<cols&&j<rows)this.set(j*cols+i,Kind.shut)
    // Where a farm track goes through the river there is no way: only 624 has a bridge.
    const fords=new Set<number>()
    for(const {points,lane} of lines)if(lane)for(const {x,z} of points)if(land.wet(x,z))fords.add(this.at(x,z))
    lines.forEach(({points,lane},l)=>points.forEach((p,i)=>{
      const c=this.at(p.x,p.z)
      if(c<0||lane&&fords.has(c))return
      const was=this.roads.get(c)
      // The main road owns a crossing.
      if(was!==undefined && !lines[was>>>20].lane && lane)return
      this.roads.set(c,l*2**20+i)
      this.set(c,lane?Kind.lane:Kind.road)
    }))
  }
  private at(x:number,z:number) {
    const i=Math.floor((x-west)/waySquare),j=Math.floor((z-north)/waySquare)
    return i<0||j<0||i>=cols||j>=rows?-1:j*cols+i
  }
  private set(c:number,kind:Kind) {
    const k=c>>1
    this.squares[k]=c&1?this.squares[k]&15|kind<<4:this.squares[k]&240|kind
  }
  private kind(c:number):Kind {
    const known=c&1?this.squares[c>>1]>>4:this.squares[c>>1]&15
    if(known)return known
    const kind=this.look(west+(c%cols+.5)*waySquare,north+(Math.floor(c/cols)+.5)*waySquare)
    this.set(c,kind)
    this.known++
    return kind
  }
  private look(x:number,z:number):Kind {
    const {land}=this
    if(land.inYard(x,z,2.6))return Kind.shut
    const y=land.height(x,z)
    if(y<=.35)return Kind.shut
    const river=land.nearbyRiver(x,z)
    if(river<17)for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)if(land.wet(x+a*4.9,z+b*4.9))return Kind.shut
    const slope=Math.hypot(land.height(x+4,z)-land.height(x-4,z),land.height(x,z+4)-land.height(x,z-4))/8
    if(slope>.62)return Kind.shut
    if(slope>.34)return Kind.steep
    if(land.inYard(x,z,5.5))return Kind.edge
    return slope>.17?Kind.rough:Kind.open
  }
  /** Whether a vehicle can stand here. */
  free(x:number,z:number) {
    const c=this.at(x,z)
    return c>=0 && this.kind(c)!==Kind.shut
  }
  /** Straight over dry and easy ground from one place to the other. */
  clear(ax:number,az:number,bx:number,bz:number) {
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/3)
    for(let i=1;i<n;i++) {
      const c=this.at(ax+(bx-ax)*i/n,az+(bz-az)*i/n)
      if(c<0)return false
      const kind=this.kind(c)
      if(kind===Kind.shut||kind===Kind.steep||kind===Kind.edge)return false
    }
    return true
  }

  /** The whole way at once: about a millisecond for each hundred metres the first time. */
  route(from:Place,to:Place,wishes?:WayWishes):Way {
    const work=this.search(from,to,wishes)
    for(;;) {
      const step=work.next()
      if(step.done)return step.value
    }
  }
  /** The same, a few hundred squares at a time. */
  *search(from:Place,to:Place,{yaw,open=false}:WayWishes={}):Generator<void,Way> {
    const a=this.at(from.x,from.z),b=this.at(to.x,to.z)
    const straight=(found:boolean)=>this.finish([from,to],[0,0],found,yaw)
    if(a<0||b<0)return straight(false)
    if(a===b)return straight(true)
    const cost=open?openPrice:price
    // A window round both ends, wide enough for the bends of the pass.
    const ax=a%cols,az=Math.floor(a/cols),bx=b%cols,bz=Math.floor(b/cols)
    const margin=24+Math.ceil(.22*Math.hypot(ax-bx,az-bz))
    const x0=Math.max(0,Math.min(ax,bx)-margin),x1=Math.min(cols-1,Math.max(ax,bx)+margin)
    const z0=Math.max(0,Math.min(az,bz)-margin),z1=Math.min(rows-1,Math.max(az,bz)+margin)
    const w=x1-x0+1,h=z1-z0+1
    const far=new Float32Array(w*h).fill(Infinity),back=new Uint8Array(w*h),done=new Uint8Array(w*h)
    const heap=new Heap()
    const start=(az-z0)*w+ax-x0,end=(bz-z0)*w+bx-x0,ex=bx-x0,ez=bz-z0
    far[start]=0
    heap.push(start,0)
    let turns=0
    while(heap.size) {
      const at=heap.pop()
      if(at===end)break
      if(done[at])continue
      done[at]=1
      if(!(++turns&255))yield
      const x=at%w,z=(at-x)/w,here=this.kind((z+z0)*cols+x+x0)
      for(let k=0;k<8;k++) {
        const u=x+stepX[k],v=z+stepZ[k]
        if(u<0||v<0||u>=w||v>=h)continue
        const next=v*w+u
        if(done[next])continue
        const c=(v+z0)*cols+u+x0
        let kind=this.kind(c)
        // The two ends may stand where nobody would drive: in a yard, on a bank.
        if(kind===Kind.shut) {
          if(next!==end && Math.max(Math.abs(u-ax+x0),Math.abs(v-az+z0))>1 && Math.max(Math.abs(u-ex),Math.abs(v-ez))>1)continue
          kind=Kind.edge
        }
        const long=k<4?1:Math.SQRT2
        const total=far[at]+long*.5*(cost[kind]+Math.min(6,cost[here]))
        if(total>=far[next])continue
        far[next]=total
        back[next]=k
        const dx=Math.abs(u-ex),dz=Math.abs(v-ez)
        heap.push(next,total+Math.max(dx,dz)+.4142*Math.min(dx,dz))
      }
    }
    if(far[end]===Infinity)return straight(false)
    const squares:number[]=[]
    for(let at=end;at!==start;) {
      const x=at%w
      squares.push(((at-x)/w+z0)*cols+x+x0)
      at-=stepZ[back[at]]*w+stepX[back[at]]
    }
    squares.push(a)
    yield
    return this.draw(squares.reverse(),from,to,yaw,open)
  }

  // Squares into a line: the road's own middle where the way follows a road,
  // and one straight pull over open ground.
  private draw(squares:readonly number[],from:Place,to:Place,yaw:number|undefined,open:boolean) {
    const out:Place[]=[from],road:number[]=[0]
    const middle=(c:number)=>({x:west+(c%cols+.5)*waySquare,z:north+(Math.floor(c/cols)+.5)*waySquare})
    const last=squares.length-1
    for(let i=1;i<=last;) {
      const on=this.roads.get(squares[i])
      if(on!==undefined) {
        const line=on>>>20
        let j=i,end=on&0xfffff
        for(;j<last;j++) {
          const next=this.roads.get(squares[j+1])
          if(next===undefined||next>>>20!==line||Math.abs((next&0xfffff)-end)>5)break
          end=next&0xfffff
        }
        let begin=on&0xfffff
        const {points}=this.lines[line],deck=this.land.nearbyRiver(points[begin].x,points[begin].z)<26||this.land.nearbyRiver(points[end].x,points[end].z)<26
        if(j-i>=2||deck) {
          const to1=middle(squares[Math.min(last,j+1)]),from1=out[out.length-1],near=points[Math.min(points.length-1,begin+1)]
          const way=Math.sign(end-begin)||((near.x-points[begin].x)*(to1.x-from1.x)+(near.z-points[begin].z)*(to1.z-from1.z)<0?-1:1)
          if(deck) {
            // Onto a bridge straight, and off it straight: the road's own line from bank to bank.
            begin=Math.max(0,Math.min(points.length-1,begin-way*4))
            end=Math.max(0,Math.min(points.length-1,end+way*4))
            while(out.length>1 && Math.hypot(out[out.length-1].x-points[begin].x,out[out.length-1].z-points[begin].z)<20) {out.pop();road.pop()}
          }
          for(let k=begin;;k+=way) {
            out.push(points[k])
            road.push(1)
            if(k===end)break
          }
          i=j+1
          continue
        }
      }
      // As far as the ground is clear, but no further than the next road.
      let k=i
      const {x,z}=out[out.length-1]
      for(let j=i;j<=last && j<i+80;j++) {
        const p=j===last?to:middle(squares[j])
        if(!open && j>i+1 && this.roads.has(squares[j-1]) && this.roads.has(squares[j]))break
        if(this.clear(x,z,p.x,p.z))k=j
      }
      out.push(k===last?to:middle(squares[k]))
      road.push(0)
      i=k+1
    }
    const end=out[out.length-1]
    if(end.x!==to.x||end.z!==to.z) {out.push(to);road.push(0)}
    return this.finish(out,road,true,yaw)
  }

  // Even steps, then rounded off as wheels would do it, never into water or a wall.
  private finish(points:readonly Place[],road:readonly number[],found:boolean,yaw?:number):Way {
    const line=[...points],kind=[...road]
    if(yaw!==undefined && line.length>1) {
      const ahead=Math.min(9,Math.hypot(line[1].x-line[0].x,line[1].z-line[0].z)*.4)
      const nose={x:line[0].x+Math.sin(yaw)*ahead,z:line[0].z-Math.cos(yaw)*ahead}
      if(ahead>3 && this.free(nose.x,nose.z)) {line.splice(1,0,nose);kind.splice(1,0,0)}
    }
    let length=0
    for(let i=1;i<line.length;i++)length+=Math.hypot(line[i].x-line[i-1].x,line[i].z-line[i-1].z)
    const count=Math.max(2,Math.round(length/wayStep)+1),gap=length/(count-1)
    const x=new Float32Array(count),z=new Float32Array(count),on=new Uint8Array(count)
    for(let i=0,k=1,before=0;i<count;i++) {
      const s=i*gap
      let long=Math.hypot(line[k].x-line[k-1].x,line[k].z-line[k-1].z)
      while(k<line.length-1 && before+long<s) {
        before+=long
        k++
        long=Math.hypot(line[k].x-line[k-1].x,line[k].z-line[k-1].z)
      }
      const t=long>0?Math.min(1,(s-before)/long):0
      x[i]=line[k-1].x+(line[k].x-line[k-1].x)*t
      z[i]=line[k-1].z+(line[k].z-line[k-1].z)*t
      on[i]=kind[k]
    }
    const rounds=14
    for(let r=0;r<rounds;r++) {
      let px=x[0],pz=z[0]
      for(let i=1;i<count-1;i++) {
        const qx=x[i],qz=z[i]
        // The road is where it is. Only its ends give way.
        const give=on[i]&&on[i-1]&&on[i+1]&&r>3?0:.5
        const nx=qx+give*((px+x[i+1])/2-qx),nz=qz+give*((pz+z[i+1])/2-qz)
        px=qx
        pz=qz
        if(give && (r%4===3||r===rounds-1) && !this.free(nx,nz))continue
        x[i]=nx
        z[i]=nz
      }
    }
    let total=0
    for(let i=1;i<count;i++)total+=Math.hypot(x[i]-x[i-1],z[i]-z[i-1])
    return {x,z,road:on,count,step:total/(count-1),length:total,found}
  }
}

const stepX=[1,-1,0,0,1,1,-1,-1],stepZ=[0,0,1,-1,1,-1,1,-1]

/** The nearest first. */
class Heap {
  private at=new Int32Array(1024)
  private far=new Float32Array(1024)
  size=0
  push(what:number,far:number) {
    if(this.size===this.at.length) {
      const at=new Int32Array(2*this.size),wide=new Float32Array(2*this.size)
      at.set(this.at)
      wide.set(this.far)
      this.at=at
      this.far=wide
    }
    let i=this.size++
    while(i) {
      const up=i-1>>1
      if(this.far[up]<=far)break
      this.at[i]=this.at[up]
      this.far[i]=this.far[up]
      i=up
    }
    this.at[i]=what
    this.far[i]=far
  }
  pop() {
    const top=this.at[0],n=--this.size,what=this.at[n],far=this.far[n]
    let i=0
    for(;;) {
      let k=2*i+1
      if(k>=n)break
      if(k+1<n && this.far[k+1]<this.far[k])k++
      if(this.far[k]>=far)break
      this.at[i]=this.at[k]
      this.far[i]=this.far[k]
      i=k
    }
    this.at[i]=what
    this.far[i]=far
    return top
  }
}

/** A line somebody drew already, as a way: even steps, corners a little rounded. */
export function wayAlong(points:readonly Place[],rounds=3):Way {
  let length=0
  for(let i=1;i<points.length;i++)length+=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z)
  const count=Math.max(2,Math.round(length/wayStep)+1),gap=length/(count-1)
  const x=new Float32Array(count),z=new Float32Array(count)
  let k=1,before=0,long=Math.hypot(points[1].x-points[0].x,points[1].z-points[0].z)
  for(let i=0;i<count;i++) {
    while(k<points.length-1 && before+long<i*gap) {
      before+=long
      k++
      long=Math.hypot(points[k].x-points[k-1].x,points[k].z-points[k-1].z)
    }
    const t=long>0?Math.min(1,(i*gap-before)/long):0
    x[i]=points[k-1].x+(points[k].x-points[k-1].x)*t
    z[i]=points[k-1].z+(points[k].z-points[k-1].z)*t
  }
  for(let r=0;r<rounds;r++)for(let i=1;i<count-1;i++) {
    x[i]+=((x[i-1]+x[i+1])/2-x[i])*.5
    z[i]+=((z[i-1]+z[i+1])/2-z[i])*.5
  }
  return {x,z,road:new Uint8Array(count).fill(1),count,step:gap,length,found:true}
}

const maps=new WeakMap<object,WayMap>()
let lines:WayLine[]|undefined
/** The one map of a course's land. Free to ask for: it fills itself where ways go. */
export function wayMap(track:Track=road624) {
  const land=landAt(track)
  let map=maps.get(land)
  if(!map) {
    if(isDescent(track))lines??=valleyRoads()
    else {
      const count=Math.ceil(track.length/4)
      lines=undefined
      map=new WayMap(land,[{lane:false,points:Array.from({length:count+1},(_,i)=>{const {x,z}=track.at(i*track.length/count).position;return {x,z}})}])
    }
    maps.set(land,map??=new WayMap(land,lines!,shutPlaces(track)))
  }
  return map
}
/** How one would drive from one place in the valley to another. */
export const route=(from:Place,to:Place,wishes?:WayWishes,track:Track=road624)=>wayMap(track).route(from,to,wishes)
