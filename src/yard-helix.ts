import * as T from 'three'
import { angle, bar, iBeam, ring, standing, Yard, type P3 } from './yard-kit'
import { bale, board, bulb, cuts, flag, flood, guy, lattice, lights, mast, paints, pennants } from './yard-parts'
import { layRibbon } from './yard-ribbon'
import { helix, helixAt, poseHelix, trickHalf } from './trick-deck'
import type { PieceSpec } from './set-piece'
import type { Track } from './types'
import { drain } from './steps'

// The double helix at the end of Ástún's lap. Two silage pipes as thick as a
// man is tall, striped like sticks of rock, wind once round each other, and the
// road runs between them: up, over on its back, and down. Nine great hoops of
// lattice hold the pipes, and the lamps in the hoops run with whoever comes.

const red = 0xe2351f, blue = 0x1d63b8, white = 0xf6f2ea, vermilion = 0xe5452a, steel = 0xaeb7ba
/** Metres from the axis to the hoops, and the pipes' own measure. */
export const helixHoop = 15.4
const pipe = {out:1.05, radius:.92}

export function* helixSteps(track:Track, spec:PieceSpec, ground:(x:number,z:number)=>number, seed:number, detail:boolean) {
  const y = new Yard(seed,detail), {random} = y, half = trickHalf(track), end = spec.start+spec.span
  const ribbon = layRibbon(track,spec.start,end,(d,f)=>poseHelix(track,spec,d,0,f),ground)
  const {long,step,rows} = ribbon, count = rows.length-1
  y.space = ribbon.space
  y.shade = (x,h,s)=>h>-.05 ? 1 : T.MathUtils.clamp(.36+.05*ribbon.clear(s)+.5*Math.max(0,(Math.abs(x)-half+2)/2),.24,1)

  // ——— What the wheels touch ———
  const lanes = 6
  y.skin('oxide',{paint:0x14233b,wear:.05,tone:.5,shift:[0,0]})
  y.deck(1)
  yield
  for(let i=0;i<count;i++) for(let j=0;j<lanes;j++) {
    const a = i*step, b = a+step, l = half*(2*j/lanes-1), r = half*(2*(j+1)/lanes-1)
    const k = y.quad([l,0,a],[r,0,a],[r,0,b],[l,0,b],[[l,a],[r,a],[r,b],[l,b]])
    if(k!==undefined) [[l,a],[r,a],[r,b],[l,b]].forEach(([u,v],n)=>y.deckAt(k+n,u,v))
  }
  y.deck(0)
  const smooth = y.count

  // ——— The two pipes ———
  // Each colour is one band laid round the pipe at a slant; four bands to a turn, so they meet themselves.
  const band = 1.7, bands = Math.ceil(long/band)
  yield
  for(const side of [-1,1]) {
    yield
    const cx = side*(half+pipe.out), hue = side<0 ? red : blue
    const sink = (s:number) => -.30-1.1*(1-T.MathUtils.smoothstep(Math.min(s,long-s),0,9))
    const wrap = (sides:number, wide:number, n:number) => {
      for(let i=-4;i<n;i++) {
        y.skin('sheet',{paint:i%2 ? white : hue,wear:.02,tone:.5})
        y.net(Array.from({length:sides+1},(_,k)=>{
          const t = 2*Math.PI*k/sides
          return [0,1].map(j=>{
            const s = T.MathUtils.clamp((i+j+4*k/sides)*wide,0,long)
            return [cx+pipe.radius*Math.cos(t),sink(s)+pipe.radius*Math.sin(t),s] as P3
          })
        }),(k,j)=>[(i+j)*wide,2*Math.PI*pipe.radius*k/sides])
      }
    }
    y.near(()=>wrap(16,band,bands))
    y.far(()=>wrap(8,band*2,Math.ceil(bands/2)))
    // Clamps of flat steel where two lengths meet, with a lamp on each.
    for(let s=6;s<long-6;s+=6.8) {
      y.near(()=>{
        y.skin('zinc',{tone:.5})
        y.sweep(ring(pipe.radius+.07,16),[-.14,.14].map(o=>({o:[cx,sink(s),s+o] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false,true)
        y.box([cx+side*(pipe.radius+.12),sink(s),s],[.16,.34,.22])
      })
      bulb(y,[cx-side*.2,sink(s)+pipe.radius+.12,s],.09,lights.bulb,4,.02+.96*(s/6.8%6/6))
    }
  }

  // ——— Between them ———
  y.skin('oxide',{paint:0x1b2c49,wear:.045,tone:.4})
  yield
  for(let i=0;i<count;i++) if(ribbon.clear(i*step)>.3) y.quad([half,-.09,i*step],[-half,-.09,i*step],[-half,-.09,(i+1)*step],[half,-.09,(i+1)*step])
  const bay = 4*step, bays = Math.floor(long/bay)
  yield
  for(let i=1;i<bays;i++) {
    yield
    const s = i*bay
    if(ribbon.clear(s)<1) continue
    y.skin('oxide',{paint:steel,wear:.09+.06*random(),tone:.6})
    y.near(()=>y.member([-half-.5,-.46,s],[half+.5,-.46,s],iBeam(.26,.52)))
    y.far(()=>y.member([-half-.5,-.46,s],[half+.5,-.46,s],bar(.22,.5),{caps:false}))
    if(i>=bays-1) continue
    y.near(()=>{
      y.skin('oxide',{paint:vermilion,wear:.08,tone:.5})
      for(const [a,b] of [[-half,0],[0,half],[0,-half],[half,0]]) y.member([a,-.78,s],[b,-.78,s+bay],angle(.12,.12,.014),{caps:false})
      y.skin('oxide',{paint:steel,wear:.12,tone:.5})
      for(const x of [-half*.66,-half*.33,0,half*.33,half*.66]) y.member([x,-.24,s],[x,-.24,s+bay],bar(.10,.24),{caps:false})
    })
  }

  // ——— Hoops ———
  const frame = track.at(spec.start), hoops = 9, here = new T.Vector3()
  const stationOf = (i:number) => spec.start+spec.span*(helix.climb+(1-2*helix.climb)*i/(hoops-1))
  const foot = (x:number,s:number) => { y.space.point(x,0,s,here); return ground(here.x,here.z) }
  y.shade = ()=>1
  yield
  for(let i=0;i<hoops;i++) {
    yield
    const d = stationOf(i), at = track.at(d,frame), base = at.position.y, {high,turn} = helixAt((d-spec.start)/spec.span)
    y.space = standing(at.position,at.right)
    const flash = i===(hoops-1)/2, R = helixHoop+(flash ? .5 : 0), deep = flash ? .8 : .42, tall = flash ? 1.5 : .9
    const P = (t:number,r:number,s:number):P3 => [r*Math.cos(t),high+r*Math.sin(t),s]
    const paint = flash ? paints.amber : i%2 ? vermilion : white, other = flash ? 0xf6f2ea : i%2 ? white : vermilion
    const chords = (parts:number, thick:number, sides:number) => {
      for(const [r,s] of [[R,-deep],[R,deep],[R+tall,0]]) for(let k=0;k<parts;k++) {
        // Eight painted lengths to a hoop, turn about.
        y.skin('oxide',{paint:Math.floor(k*8/parts)%2 ? other : paint,wear:.06,tone:.5})
        y.pipe([0,.5,1].map(f=>P(2*Math.PI*(k+f)/parts,r,s)),thick,sides)
      }
    }
    y.near(()=>{
      chords(48,.10,7)
      const n = 48
      y.skin('oxide',{paint:steel,wear:.08,tone:.6})
      for(let k=0;k<n;k++) {
        const a = 2*Math.PI*k/n, b = 2*Math.PI*(k+1)/n, m = (a+b)/2
        for(const s of [-deep,deep]) { y.tube(P(a,R,s),P(m,R+tall,0),.042,5); y.tube(P(m,R+tall,0),P(b,R,s),.042,5) }
        y.tube(P(a,R,-deep),P(a,R,deep),.042,5)
      }
    })
    y.far(()=>{
      chords(24,.13,4)
      y.skin('oxide',{paint:steel,wear:.08,tone:.6})
      for(let k=0;k<24;k++) y.tube(P(2*Math.PI*k/24,R,0),P(2*Math.PI*(k+.5)/24,R+tall,0),.06,3)
    })
    // Lamps on the inside, one run after the other as the car goes through.
    const lamps = flash ? 48 : 36
    for(let k=0;k<lamps;k++) {
      const t = 2*Math.PI*(k+.5)/lamps
      const make = () => bulb(y,P(t,R-.24,0),flash ? .16 : .12,flash ? 0xffeebe : k%2 ? lights.bulb : lights.amber,flash ? 5 : 3.6,.02+.96*((k/6+i*.4)%1))
      if(k%2) make(); else y.near(make)
    }
    // Arms from the hoop to both pipes.
    for(const side of [-1,1]) {
      const c = side*Math.cos(turn), e = side*Math.sin(turn), r0 = half+pipe.out+pipe.radius-.1
      y.skin('oxide',{paint:steel,wear:.08,tone:.6})
      for(const o of [-.5,.5]) y.member([r0*c,high+r0*e,0],[(R+.1)*Math.cos(Math.atan2(e,c)+o*.09),high+(R+.1)*Math.sin(Math.atan2(e,c)+o*.09),0],bar(.26,.26),{caps:false,up:[0,0,1]})
    }
    // What it stands on: a block on each side, and a raking leg.
    for(const side of [-1,1]) {
      const x = side*(R+4.4), f = foot(x,0)-base, b:P3 = [x,f+.3,0]
      y.skin('concrete')
      y.box([x,f,0],[2.2,1.3,2.6],'b')
      lattice(y,b,P(side>0 ? .52 : Math.PI-.52,R+tall*.5,0),.8,steel,{wear:.08})
      lattice(y,b,P(side>0 ? -.42 : Math.PI+.42,R+tall*.5,0),.6,steel,{wear:.08})
      const u = side*R*.62, g = foot(u,0)-base
      y.skin('concrete')
      y.box([u,g-.1,0],[2.6,1.0,2.2],'b')
      if(i%2===0) y.near(()=>guy(y,P(side>0 ? .9 : Math.PI-.9,R+tall,0),[x+side*3.4,foot(x+side*3.4,0)-base+.1,0]))
    }
    if(!(i%2)) {
      y.skin('zinc',{tone:.7})
      y.tube([0,high+R+tall,0],[0,high+R+tall+5,0],.07,y.detail ? 6 : 3,.6)
      flag(y,[.07,high+R+tall+2.7,0],3.4,2.2,1,flash ? cuts.iceland : i%4 ? cuts.chequers : cuts.crew)
      bulb(y,[0,high+R+tall+5.2,0],.2,lights.red,4)
    }
  }

  // ——— The way up and the way down ———
  const twist0 = ribbon.at(stationOf(0)), twist1 = ribbon.at(stationOf(hoops-1))
  yield
  for(let i=1;i<bays;i++) {
    yield
    const s = i*bay
    if(s>twist0-3 && s<twist1+3 || i%2) continue
    const row = rows[Math.round(s/step)]
    if(row.clear<1.6) continue
    const flat = row.right.clone().setY(0)
    y.space = standing(row.position,flat)
    for(const side of [-1,1]) {
      const x = side*(half-.7), f = foot(x+side*1.1,0)-row.position.y
      y.skin('concrete')
      y.box([x+side*1.1,f,0],[1.4,1.1,1.4],'b')
      if(row.clear>3) lattice(y,[x+side*1.1,f+.4,0],[x,-.75,0],.66,i%4 ? vermilion : steel,{wear:.08})
      else { y.skin('oxide',{paint:steel,wear:.1}); y.member([x+side*1.1,f+.4,0],[x,-.6,0],bar(.34,.34),{caps:false}) }
    }
    if(row.clear>4) {
      const f = foot(0,0)-row.position.y
      y.skin('oxide',{paint:steel,wear:.09})
      y.near(()=>{ for(const side of [-1,1]) y.member([side*(half+.2),f*.8,0],[-side*(half-.7),-.9,0],angle(.14,.14,.016),{caps:false}) })
    }
  }

  // ——— The door ———
  const door = track.at(spec.start-3,frame)
  y.space = standing(door.position,door.right)
  const from = door.position.y
  yield
  for(const side of [-1,1]) {
    yield
    const x = side*(half+2.3), f = foot(x,0)-from
    y.skin('concrete')
    y.box([x,f-.05,0],[1.6,.8,1.6],'b')
    mast(y,x,0,f+.3,13,{w:.7,first:side<0 ? red : blue,second:white})
    board(y,[x,3.2,-.5],1.8,5.4,lights.white,1)
    flood(y,[x-side*.4,9.6,-.3],-1)
    y.skin('zinc',{tone:.7})
    y.tube([x,13,0],[x,17,0],.06,y.detail ? 6 : 3,.6)
    flag(y,[x+side*.06,14.6,0],3.6,2.3,side,side<0 ? cuts.iceland : cuts.crew)
    // Bales in white, green and pink wrap, three high, as they stand in the yard in autumn.
    const wraps = [0xf4f4ee,0x9fd0a0,0xf2a7c3,0xf4f4ee,0x6d5a86]
    for(let k=0;k<3;k++) for(let n=0;n<3-k;n++) bale(y,x+side*(2.6+1.28*(n+k*.5)),foot(x+side*(2.6+1.28*(n+k*.5)),0)-from-.05+k*1.08,-2.4,'s',wraps[(k*2+n+(side>0 ? 1 : 0))%5])
  }
  pennants(y,[-half-2.3,12.8,0],[half+2.3,12.8,0],1.4,28,[0xff4c25,0xf7fafc,0x1d63b8,0xffc61a,0xf7fafc])
  return {yard:y,half,long,plate:2*step,smooth,rows,step,ribbon}
}
/** The same, whole. */
export const buildHelix = (...plan:Parameters<typeof helixSteps>) => drain(helixSteps(...plan))
