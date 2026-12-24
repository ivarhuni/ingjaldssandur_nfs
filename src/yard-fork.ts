import * as T from 'three'
import { airstrip } from './airstrip'
import { forkApproach, forkMedian } from './race-forks'
import type { ForkSection } from './race-stunts'
import { onGravel, roadStations, runwayBlend } from './road-surface'
import { coursePieces } from './set-piece-director'
import type { Track } from './types'
import { angle, bar, rowSpace, standing, Yard, type P3, type Row, type Space } from './yard-kit'
import { board, dryWall, flood, guy, lights, mast, paints } from './yard-parts'
import { drain } from './steps'

// Where the road parts. A gantry of galvanised lattice carries a board of
// lights over each way: arrows that climb where it is fast, a star where the
// prizes are. Between the two runs a low wall of field stones with turf on it,
// lined with white stones as along the drive up to a farm.

type Ground = (x:number,z:number)=>number
const sides = [-1,1] as const
const edge = (track:Track,d:number) => T.MathUtils.lerp(track.width/2,airstrip.width/2,runwayBlend(track,d))
/** How far outside the road its posts stand. */
const verge = 2.72
const film = { fast:0x35dcea, prize:0xffb01a, free:0xf4f8f6 }

/** A square girder of lattice across the road between two places. */
export function girder(y:Yard, x0:number, x1:number, low:number, high:number, s:number, deep:number, {paint=undefined as number|undefined, wear=.1} = {}) {
  const n = Math.max(4,Math.round((x1-x0)/1.25)), at = (f:number,j:number,k:number):P3 => [x0+(x1-x0)*f,j ? high : low,s+(k-.5)*deep]
  const look = () => { if(paint===undefined) y.skin('zinc',{tone:.4}); else y.skin('oxide',{paint,wear}) }
  look()
  y.near(()=>{
    for(const j of [0,1]) for(const k of [0,1]) for(let i=0;i<n;i+=3) y.member(at(i/n,j,k),at(Math.min(n,i+3)/n,j,k),angle(.09,.09,.014),{caps:false})
    for(let i=0;i<=n;i++) {
      for(const k of [0,1]) y.tube(at(i/n,0,k),at(i/n,1,k),.020,5)
      for(const j of [0,1]) y.tube(at(i/n,j,0),at(i/n,j,1),.018,4)
      if(i===n) break
      const a = i%2, b = 1-a
      for(const k of [0,1]) y.tube(at(i/n,a,k),at((i+1)/n,b,k),.024,5)
      for(const j of [0,1]) y.tube(at(i/n,j,a),at((i+1)/n,j,b),.018,4)
    }
  })
  y.far(()=>{
    const m = Math.round(n/2)*2
    for(const j of [0,1]) for(const k of [0,1]) y.tube(at(0,j,k),at(1,j,k),.05,3)
    for(let i=0;i<m;i++) for(const k of [0,1]) y.tube(at(i/m,(i+k)%2,k),at((i+1)/m,1-(i+k)%2,k),.03,3)
  })
}

/** A long banner of cloth, laced top and bottom to two rods: x is its laced side, way the side it lies on. */
export function banner(y:Yard, x:number, s:number, low:number, high:number, wide:number, way:number, dyes:readonly number[]) {
  const cuts = [0,.13,.87,1], n = 6, h = high-low
  for(let c=0;c<3;c++) {
    y.skin('cloth',{paint:dyes[c===1 ? 0 : 1]})
    const row = (i:number):P3[] => [0,1].map(j=>[x+way*wide*cuts[c+j],low+h*i/n,s])
    y.net(Array.from({length:n+1},(_,i)=>row(i)),(i,j)=>[wide*cuts[c+j],h*i/n],{both:true,tones:(i,j)=>.30*cuts[c+j]*Math.sin(Math.PI*i/n)})
  }
  y.skin('zinc')
  for(const v of [low,high]) y.tube([x-way*.1,v,s],[x+way*(wide+.05),v,s],.022,5)
}

// Pictures of a board: 1 arrows that climb, 4 a star, 5 an arrow straight on.
const signs = (fast:boolean,competitive:boolean) => fast ? [lights.cyan,1] : competitive ? [lights.amber,4] : [0xf2fbff,5]
const colour = (fast:boolean,competitive:boolean) => fast ? film.fast : competitive ? film.prize : film.free

function gantry(y:Yard, track:Track, fork:ForkSection, competitive:boolean, ground:Ground) {
  const d = fork.start+3, {position,right} = track.at(d), space = y.space = standing(position,right)
  const reach = edge(track,d)+verge, low = 9.32, high = 10.28
  const foot = (x:number,s:number) => { const p = space.point(x,0,s,new T.Vector3()); return ground(p.x,p.z)-position.y }
  girder(y,-reach-.55,reach+.55,low,high,0,.86)
  for(const side of sides) {
    const x = side*reach, fast = side===fork.fastSide, hue = colour(fast,competitive), down = Math.min(foot(x-.5,0),foot(x+.5,0))
    y.skin('concrete')
    y.box([x,Math.max(.10,down+.25)-.5,0],[1.35,1.2,1.35],'b')
    mast(y,x,0,Math.max(.10,down+.25)+.08,high+.12,{w:.80,taper:1,first:paints.galvanised,second:paints.galvanised})
    // Which way is which, in cloth on the masts as well.
    banner(y,x+side*.52,-.30,3.0,8.7,1.15,side,[hue,0xf2eee5])
    for(const e of [-1,1]) guy(y,[x,high,e*.3],[x+side*2.4,foot(x+side*2.4,e*3.4)+.12,e*3.4])
    const [light,kind] = signs(fast,competitive), c = side*4.8, w = 5.0, h = 2.80, b = 6.22
    board(y,[c,b,-.30],w,h,light,kind)
    y.skin('zinc')
    y.near(()=>{
      for(const e of [-1,1]) for(const s of [-.12,-.42]) y.member([c+e*w*.36,b+h*.5,s+.17],[c+e*w*.36,low+.05,s+.17],bar(.05,.05))
      for(const e of [-1,1]) y.member([c+e*w*.36,low-.02,-.5],[c+e*w*.36,low-.02,.5],bar(.07,.06))
    })
    y.near(()=>{ for(const e of [-1,1]) { y.skin('zinc'); y.tube([c+e*1.3,high,-.40],[c+e*1.3,high+.22,-.75],.02,5); flood(y,[c+e*1.3,high+.24,-.75],-1,lights.white,2.2) } })
  }
}

// The same two pictures on the verge, some twenty metres earlier.
function repeaters(y:Yard, track:Track, fork:ForkSection, competitive:boolean, ground:Ground, last:number) {
  // Half way between two posts of the road's own rails.
  const pitch = track.length/Math.ceil(track.length/4), period = onGravel(track) ? 10 : 5
  let best = Infinity, station = 0
  for(let i=Math.ceil((fork.start-30)/pitch);(i+.5)*pitch<=fork.start-11;i++) {
    const d = (i+.5)*pitch, diff = Math.abs(fork.start-20-d)
    if(diff>=best || i%period===0 || (i+1)%period===0 || d<last+8) continue
    const {position,right} = track.at(d)
    if(sides.some(side=>{
      const p = position.clone().addScaledVector(right,side*(edge(track,d)+verge))
      return Math.abs(ground(p.x,p.z)-p.y)>.62
    })) continue
    best = diff
    station = d
  }
  if(!station) return
  const {position,right} = track.at(station)
  for(const side of sides) {
    const [light,kind] = signs(side===fork.fastSide,competitive), at = position.clone().addScaledVector(right,side*(edge(track,station)+verge))
    // Turned a little towards who comes.
    const turned = right.clone().applyAxisAngle(new T.Vector3(0,1,0),-side*.27)
    y.space = standing(at,turned)
    const foot = ground(at.x,at.z)-at.y, w = 1.92, b = 1.30
    y.skin('concrete')
    y.box([0,foot+.02,.06],[1.3,.30,.5],'b')
    y.skin('zinc')
    for(const e of [-1,1]) y.member([e*.5,foot,.10],[e*.5,b+1.7,.10],bar(.08,.08),{caps:false})
    y.near(()=>{ for(const e of [-1,1]) y.member([e*.5,foot+.16,.12],[e*-.5,b,.12],bar(.03,.03)) })
    board(y,[0,b,-.10],w,w,light,kind)
  }
}

export function buildFork(track:Track, fork:ForkSection, competitive:boolean, ground:Ground, seed:number, detail = true) {
  const y = new Yard(seed,detail), ends = coursePieces(track).map(p=>p.start+p.span)
  const last = Math.max(...ends.map(end=>end<=fork.start ? end : end-track.length))
  gantry(y,track,fork,competitive,ground)
  repeaters(y,track,fork,competitive,ground,last)
  // Studs of cast steel in the gravel lead up to it, bright in a headlamp.
  const road = roadSpace(track,fork.start-40,fork.start)
  y.space = road
  for(const offset of [32,24,16,8]) {
    if(fork.start-offset<last+3) continue
    for(const side of sides) for(const dx of [-.27,.27]) {
      const s = 40-offset, x = side*4.8+dx, tall = .062
      y.skin('zinc',{tone:.6})
      y.box([x,tall/2-.012,s],[.36,tall,.22],'b')
      y.film(colour(side===fork.fastSide,competitive))
      y.quad([x-.15,.004,s-.114],[x+.15,.004,s-.114],[x+.15,tall-.016,s-.114],[x-.15,tall-.016,s-.114])
      y.quad([x-.15,tall-.008,s-.08],[x+.15,tall-.008,s-.08],[x+.15,tall-.008,s+.06],[x-.15,tall-.008,s+.06])
    }
  }
  return y
}

// The road itself, as straight as it is drawn between its stations.
function roadSpace(track:Track, from:number, to:number) {
  const stride = track.length/roadStations(track).segments, first = Math.floor(from/stride)-1, last = Math.ceil(to/stride)+1, rows:Row[] = []
  for(let i=first;i<=last;i++) {
    const {position,right,forward} = track.at(i*stride), flat = Math.hypot(forward.x,forward.z)
    rows.push({position:position.clone(),right:right.clone(),up:new T.Vector3(0,1,0),forward:new T.Vector3(forward.x/flat,0,forward.z/flat)})
  }
  return rowSpace(rows,first*stride-from,stride)
}

/** The wall between the two ways: never wider than what a car is kept away from. */
export function* islandSteps(track:Track, fork:ForkSection, competitive:boolean, seed:number, detail = true) {
  const y = new Yard(seed,detail), from = fork.start+forkApproach, long = fork.end-forkApproach-from
  const road = roadSpace(track,from,from+long), full = .85, wide = (s:number) => forkMedian(fork,from+s)/full
  // It grows out of the road and sinks into it again.
  const bent:Space = { point:(x,h,s,out)=>road.point(x*wide(s),h>0 ? h*Math.min(1,wide(s)*1.5) : h,s,out), turn:road.turn }
  y.space = bent
  const top = (s:number) => .47+.05*Math.sin(s*.9)+.03*Math.sin(s*2.3), nose = 10, a = nose+.45, b = long-1.6
  for(const side of sides) {
    yield
    dryWall(y,side*.60,side,a,b,()=>-.05,top,{thick:.34,pitch:.25,long:.50,batter:.12})
  }
  // Turf on top, a little ragged, hanging over the stones.
  const n = Math.round((b-a)/.7), across = [-.60,-.47,-.16,.18,.46,.61]
  y.skin('earth',{paint:0xa3b45c,tone:.5})
  yield
  y.near(()=>y.net(Array.from({length:n+1},(_,i)=>{
    const s = a+(b-a)*i/n
    return across.map((x,k):P3=>{
      const rim = k===0 || k===5
      return [x*(1+.05*Math.sin(s*3.1+k)),top(s)+(rim ? -.075 : .05+.035*Math.sin(s*2.1+k*1.7)+.025*Math.sin(s*5.3+k*2.9)),s]
    })
  }),(i,j)=>[across[j],a+(b-a)*i/n]))
  const m = Math.round((b-a)/2.4)
  yield
  y.far(()=>y.net(Array.from({length:m+1},(_,i)=>{ const s = a+(b-a)*i/m; return [-.58,0,.58].map((x):P3=>[x,top(s)+(x ? -.04 : .07),s]) }),(i,j)=>[j*.6,a+(b-a)*i/m]))
  yield
  y.near(()=>{
    for(let i=0;i<long*6;i++) {
      const s = a+(b-a)*y.random(), x = (y.random()-.5)*1.0, h = .08+.14*y.random()*y.random(), t = top(s)+.02
      y.skin('cloth',{paint:[0x6a7c3a,0x7f8c46,0x596b30,0x9c9660][Math.floor(4*y.random())]})
      for(let k=0;k<3;k++) {
        const turn = k*2.1+s, c = .009*Math.cos(turn), d = .009*Math.sin(turn), lean = .16*(y.random()-.5)
        y.net([[[x-c,t,s-d],[x+c,t,s+d]],[[x+lean+9*d-.002,t+h,s+lean],[x+lean+9*d+.002,t+h,s+lean]]],(p,q)=>[q*.05,p*h],{both:true})
      }
    }
  })
  // White stones along both feet, as beside the drive up to a farm.
  const white = () => y.skin('concrete',{paint:0xf6f3ea,wear:.10})
  // Round ones from the beach.
  const pebble = (x:number,h:number,s:number,r:number,l:number) => {
    const f = .8+.4*y.random()
    white()
    y.lathe([x,h,s],[[.004,-l],[r*.62,-l*.80],[r*.94*f,-l*.38],[r,l*.12*f],[r*.80,l*.62],[r*.40,l*.92],[.004,l]],8,{axis:'s'})
  }
  yield
  y.near(()=>{
    for(const side of sides) for(let s=a+.2;s<b;s+=.70+.14*y.random()) pebble(side*.72,.05,s,.115+.02*y.random(),.17+.05*y.random())
    // Ahead of the wall they stand closer and closer to the middle.
    for(const side of sides) for(let s=2.2;s<nose-1.9;s+=.86) pebble(side*.60,.07,s+side*.2,.17+.03*y.random(),.21+.05*y.random())
  })
  yield
  y.far(()=>{
    white()
    for(const side of sides) for(let s=a+.3;s<b-1;s+=2.4) y.box([side*.71,.05,s+.6],[.19,.20,1.2],'b')
    for(const side of sides) for(let s=3;s<nose-2;s+=2.2) y.box([side*.6,.08,s],[.32,.26,.9],'b')
  })
  // Stakes with a coloured arrow to either side.
  y.space = { point:(x,h,s,out)=>road.point(x*wide(s),h,s,out), turn:road.turn }
  yield
  for(let s=21.4;s<long-8;s+=11.4) {
    yield
    y.skin('buoy',{paint:0xf6d32c})
    y.box([0,.80,s],[.10,.76,.05],'b')
    y.box([0,.98,s+.01],[.74,.44,.03])
    arrows(y,s-.012,.78,.40,.35,fork.fastSide,competitive)
  }
  // The nose: worn tyres, bolted together, and a board of lights that parts.
  yield
  for(const [x,s] of [[-.40,nose-1.05],[.40,nose-1.05],[0,nose-1.62]]) for(let i=0;i<2;i++) {
    yield
    if(Math.abs(x)<.1 && i) continue
    y.skin('tyre')
    tyreStack(y,x,.13+i*.235,s,i ? 0xf2eee5 : paints.ink)
  }
  y.skin('concrete')
  y.box([0,.16,nose],[1.5,.40,.55],'b')
  const w = 1.44, h = .74, low = .50
  y.skin('oxide',{paint:paints.ink,wear:.1})
  y.box([0,low+h/2,nose+.02],[w+.10,h+.10,.14])
  yield
  for(const side of sides) {
    yield
    const fast = side===fork.fastSide, x0 = side*.02, x1 = side*w/2, e = nose-.056
    y.led(signs(fast,competitive)[0],6)
    if(side>0) y.quad([x0,low,e],[x1,low,e],[x1,low+h,e],[x0,low+h,e],[[0,-h/2],[w/2,-h/2],[w/2,h/2],[0,h/2]])
    else y.quad([x1,low,e],[x0,low,e],[x0,low+h,e],[x1,low+h,e],[[w/2,-h/2],[0,-h/2],[0,h/2],[w/2,h/2]])
  }
  return y
}
/** The same, whole. */
export const buildIsland = (...plan:Parameters<typeof islandSteps>) => drain(islandSteps(...plan))

function tyreStack(y:Yard, x:number, h:number, s:number, paint:number) {
  y.skin('tyre',{paint,wear:.16})
  y.near(()=>y.lathe([x,h,s],[[.20,-.04],[.18,-.09],[.28,-.118],[.345,-.09],[.36,-.05],[.36,.05],[.345,.09],[.28,.118],[.18,.09],[.20,.04]],16,{axis:'y'}))
  y.far(()=>y.lathe([x,h,s],[[.36,-.11],[.36,.11],[.18,.10]],7,{axis:'y'}))
}

function arrows(y:Yard, s:number, low:number, high:number, wide:number, fastSide:number, competitive:boolean) {
  for(const side of sides) {
    y.film(colour(side===fastSide,competitive))
    const p = (u:number,v:number):P3 => [side*u*wide,low+v*high,s]
    for(const q of [[[.10,.04],[.45,.04],[.95,.5],[.58,.5]],[[.58,.5],[.95,.5],[.45,.96],[.10,.96]]]) {
      const at = q.map(([u,v])=>p(u,v)) as [P3,P3,P3,P3]
      if(side>0) y.quad(...at); else y.quad(at[1],at[0],at[3],at[2])
    }
  }
}
