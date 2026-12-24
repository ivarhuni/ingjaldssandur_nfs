import * as T from 'three'
import { bar, rowSpace, Yard, type P3, type Row } from './yard-kit'
import { bulb, cuts, flag, flood, lattice, lights, mast, paints, pennants } from './yard-parts'
import { makeTrackFrame } from './tracks'
import { cod, codLift, trickHalf } from './trick-deck'
import { jumpLip } from './race-jumps'
import type { PieceSpec } from './set-piece'
import type { Track } from './types'
import { drain } from './steps'

// The great cod of Áin. Boat builders made it: frames as in a trawler, clinker
// planks over them in the colours of a cod, eyes made of two mooring buoys and
// a barbel of ship's rope with a lamp on it. It comes up out of the river with
// its mouth open, right in the way of whoever leaves the end of the old bridge,
// and lets him out again under its tail.

const back = [0x6f7f3a,0x7d8a42,0x5f7038,0x8b9450], flank = [0xb9a85e,0xc8b872,0xa99a55], belly = [0xf1ead6,0xe8dfc6,0xf6f1e2]
const spot = 0x46512a, line = 0xf3eedb, gum = 0xd8574a, bone = 0xefe6cf, timber = 0x7a5a3c

/** The fish as a tube round the flight: half its width, its height over and under the car's path, along a share v from the lips to the way out. Behind the jaw its belly lies in the river. */
export function codBody(v:number, half:number, lift:number) {
  const swell = Math.sin(Math.PI*Math.min(1,v*1.18+.10))
  return {
    wide:half+2.0+3.0*swell-1.2*T.MathUtils.smoothstep(v,.72,1),
    over:9.2+3.4*swell-2.4*T.MathUtils.smoothstep(v,.6,1),
    under:T.MathUtils.lerp(3.8,Math.max(3.8,lift+2.2),T.MathUtils.smoothstep(v,.02,.34)),
  }
}

export function* codSteps(track:Track, spec:PieceSpec, ground:(x:number,z:number)=>number, seed:number, detail:boolean) {
  const y = new Yard(seed,detail), {random} = y, half = trickHalf(track), {span} = spec
  const mouth = cod.mouth*span, out = cod.out*span, frame = makeTrackFrame()
  // The road under it all, upright, every metre from before the bridge to past the tail.
  const lead = 14, tail = 46, rows:Row[] = []
  yield
  for(let i=-lead;i<=span+tail;i++) {
    yield
    const {position,right} = track.at(spec.start+i,frame), flat = new T.Vector3(right.x,0,right.z).normalize()
    rows.push({position:position.clone(),right:flat,up:new T.Vector3(0,1,0),forward:new T.Vector3(flat.z,0,-flat.x)})
  }
  const road = y.space = rowSpace(rows,-lead,1), here = new T.Vector3()
  const base = (s:number) => rows[Math.round(T.MathUtils.clamp(s+lead,0,rows.length-1))].position.y
  const floor = (x:number,s:number) => { road.point(x,0,s,here); return ground(here.x,here.z)-base(s) }
  // The path goes on as straight as an arrow behind the way out, for the tail.
  const path = (s:number) => codLift(spec,s)
  // What moves is built by itself and hangs on a point: its eyes, its two wings and its tail (src/cod-limbs.ts).
  const limbs:Limb[] = []
  const limb = (kind:Limb['kind'], side:number, at:P3, way:P3) => {
    const own = new Yard(seed+11+limbs.length,detail), pivot = road.point(at[0],at[1],at[2],new T.Vector3()).clone(), look = new T.Vector3()
    own.space = road
    road.turn(way[0],way[1],way[2],at[2],look)
    limbs.push({kind,side,yard:own,pivot,look:look.normalize().clone()})
    return own
  }

  // ——— The body ———
  // t runs round from the belly over the right side to the back: 0 down, .5 up, 1 down again.
  const bay = 4.2, bays = Math.round((out-mouth)/bay), long = out-mouth
  const skinAt = (v:number,t:number,inset = 0):P3 => {
    const s = mouth+v*long, {wide,over,under} = codBody(v,half,path(s)), a = 2*Math.PI*t
    const up = -Math.cos(a), x = Math.sin(a), h = up>0 ? over*Math.pow(up,.86) : under*up
    const k = 1-inset/wide
    // The lips: the snout reaches out over the car, the jaw hangs low and far forward, the corners lie back.
    const gape = 1-T.MathUtils.smoothstep(v,0,.17), reach = up>0 ? 8.2*Math.pow(up,1.3) : 7.0*Math.pow(-up,1.2)
    return [wide*x*k,path(s)+.9+h*k-(up<0 ? 2.6*gape*-up : -1.0*gape*up),s-gape*(reach-2.6)]
  }
  const strakes = 30
  const paintOf = (t:number,v:number,j:number,i:number) => {
    const up = -Math.cos(2*Math.PI*t), dice = Math.abs(Math.sin(i*127.1+j*311.7)*43758.5)%1
    if(up>.10 && up<.24) return line
    if(up<=-.25) return belly[(j+i)%3]
    if(dice<.20 && up>-.1) return spot
    return up>.24 ? back[(j*3+i)%4] : flank[(j+2*i)%3]
  }
  const cut = y.detail ? 2 : 1
  y.shade = (_x,h,s,up)=>T.MathUtils.clamp(.62+.05*(h-floor(0,s))+(up>0 ? .3 : 0),.3,1)
  yield
  for(let i=0;i<bays*cut;i++) for(let j=0;j<strakes;j++) {
    yield
    const v0 = i/(bays*cut), v1 = (i+1)/(bays*cut), t0 = j/strakes, t1 = (j+1)/strakes
    const p = [skinAt(v0,t0),skinAt(v0,t1),skinAt(v1,t1),skinAt(v1,t0)]
    // Down in the river there is nothing to see.
    if(p.every(([x,h,s])=>h<floor(x,s)-.6)) continue
    y.skin('board',{paint:paintOf((t0+t1)/2,v0,j,i),wear:.05+.05*random(),tone:.35+.4*random()})
    // Every plank overlaps the one below by a hand's breadth.
    const q = p.map((o,k)=>{ const [x,h,s] = o, lift = k===0 || k===3 ? .10 : 0, a = 2*Math.PI*(k===0 || k===3 ? t0 : t1); return [x+Math.sin(a)*lift,h-Math.cos(a)*lift,s] as P3 })
    y.quad(q[0],q[3],q[2],q[1])
  }
  // Inside: dark boards, and light between them where the sun gets in.
  y.shade = (_x,_h,s)=>.34+.55*Math.exp(-Math.max(0,s-mouth)/12)+.5*Math.exp(-Math.max(0,out-s)/12)
  yield
  for(let i=0;i<bays;i++) for(let j=0;j<strakes;j++) {
    yield
    const v0 = i/bays, v1 = (i+1)/bays, t0 = j/strakes, t1 = (j+1)/strakes
    const p = [skinAt(v0,t0,.34),skinAt(v0,t1,.34),skinAt(v1,t1,.34),skinAt(v1,t0,.34)]
    if(p.every(([x,h,s])=>h<floor(x,s)-.6)) continue
    y.skin('board',{paint:i===0 ? gum : j%2 ? 0xc77f62 : 0xb56a52,wear:.10,tone:.3+.4*random()})
    y.quad(p[0],p[1],p[2],p[3])
  }
  // Frames of oak every other bay with a string of lamps round each.
  y.shade = ()=>.8
  yield
  for(let i=1;i<bays;i++) {
    yield
    const v = i/bays, n = 18
    const at = (t:number,inset:number) => skinAt(v,t,inset)
    const pts:P3[] = Array.from({length:n+1},(_,k)=>at(.14+.72*k/n,.62))
    y.skin('oxide',{paint:bone,wear:.06,tone:.5})
    y.near(()=>y.pipe(pts,.26,7))
    y.far(()=>y.pipe(pts.filter((_,k)=>k%2===0),.28,4))
    const lamps = 14
    for(let k=0;k<lamps;k++) {
      const make = () => bulb(y,at(.17+.66*(k+.5)/lamps,1.0),.13,k%2 ? 0x5de8ee : lights.bulb,4.2,.02+.96*((i*.13+k*.02)%1))
      if(k%2) make(); else y.near(make)
    }
  }
  // Lips: a roll of red canvas, soft to look at.
  y.shade = ()=>1
  const lip = Array.from({length:41},(_,k)=>{ const [x,h,s] = skinAt(0,k/40); return [x,h,s-.1] as P3 }).filter(([x,h,s])=>h>floor(x,s)-1.2)
  y.skin('oxide',{paint:gum,wear:.02,tone:.6})
  yield
  y.near(()=>y.pipe(lip,.72,12))
  yield
  y.far(()=>y.pipe(lip.filter((_,k)=>k%2===0),.74,6))
  // Teeth as a cod has them: small, round, more for the look of it.
  yield
  for(let k=3;k<38;k++) {
    yield
    const [x,h,s] = skinAt(.012,k/40,.75), up = -Math.cos(2*Math.PI*k/40)
    if(h<floor(x,s) || Math.abs(up)<.25) continue
    y.skin('oxide',{paint:0xfbf7ea,wear:0,tone:.8})
    y.near(()=>y.lathe([x,h-(up>0 ? .35 : -.35),s-.25],[[.01,-.5],[.2,-.3],[.27,0],[.2,.3],[.01,.5]],8))
  }
  // Gill covers: three long arcs of rope on each cheek, and a plate behind them.
  yield
  for(const side of [-1,1]) for(let g=0;g<3;g++) {
    yield
    const v = .245+.022*g
    y.skin('rope',{paint:0xf3eedb})
    y.pipe(Array.from({length:13},(_,k)=>{ const t = .30+.17*k/12-.0, [x,h,s] = skinAt(v+.03*Math.sin(Math.PI*k/12),side>0 ? t : 1-t); return [x*1.012,h+.05,s] as P3 }),.13,y.detail ? 6 : 3)
  }

  // ——— Eyes ———
  yield
  for(const side of [-1,1]) {
    yield
    const v = .13, t = side>0 ? .405 : .595, [x,h,s] = skinAt(v,t), R = 2.5
    const c:P3 = [x*1.0,h+.55,s-.4], ax = side*.80, ay = .30, as = -.52
    const n = Math.hypot(ax,ay,as), d:P3 = [ax/n,ay/n,as/n]
    const gaze = limb('eye',side,c,d)
    const cap = (y:Yard, radius:number, off:number, paint:number, sides:number) => {
      y.skin('oxide',{paint,wear:0,tone:.8})
      // A ball seen from the way it looks: rings round the direction of its gaze.
      const up:P3 = Math.abs(d[1])>.9 ? [1,0,0] : [0,1,0]
      const u:P3 = [up[1]*d[2]-up[2]*d[1],up[2]*d[0]-up[0]*d[2],up[0]*d[1]-up[1]*d[0]], ul = Math.hypot(...u), uu = u.map(q=>q/ul) as unknown as P3
      const w:P3 = [d[1]*uu[2]-d[2]*uu[1],d[2]*uu[0]-d[0]*uu[2],d[0]*uu[1]-d[1]*uu[0]]
      return (lat0:number,lat1:number,rings:number) => y.net(Array.from({length:rings+1},(_,i)=>{
        const a = lat0+(lat1-lat0)*i/rings
        return Array.from({length:sides+1},(_,k)=>{
          const b = 2*Math.PI*k/sides, r = radius*Math.sin(a), f = off+radius*Math.cos(a)
          return [0,1,2].map(q=>c[q]+d[q]*f+r*(Math.cos(b)*uu[q]+Math.sin(b)*w[q])) as unknown as P3
        })
      }),(i,k)=>[k*.4,i*.4],{both:true})
    }
    const sides = y.detail ? 26 : 12
    cap(y,R,0,0xf8f4e8,sides)(0,2.3,y.detail ? 14 : 7)
    cap(gaze,R*1.015,.02,0xf0b429,sides)(0,.62,4)
    cap(gaze,R*1.03,.04,0x11151b,sides)(0,.42,4)
    // A spark in the pupil, lit at night.
    gaze.lamp(0xffffff,2.2)
    gaze.lathe([c[0]+d[0]*R*1.02-side*.1,c[1]+d[1]*R*1.02+.62,c[2]+d[2]*R*1.02-.25],[[.01,-.26],[.22,-.14],[.26,0],[.22,.14],[.01,.26]],9)
    // The lid gives it a kind look.
    y.skin('board',{paint:back[1],wear:.05,tone:.5})
    y.pipe(Array.from({length:9},(_,k)=>{ const a = Math.PI*(.12+.76*k/8); return [c[0]+side*.2-side*Math.cos(a)*.2,c[1]+R*1.06*Math.sin(a),c[2]-R*1.02*Math.cos(a)] as P3 }),.36,y.detail ? 8 : 4)
  }

  // ——— The barbel on its chin, a rope as thick as a leg with a lamp at its end ———
  const chin = skinAt(0,.0)
  if(chin[1]>floor(0,chin[2])) {
    y.skin('rope',{paint:0xc9b98a})
    const end:P3 = [1.2,Math.max(floor(0,chin[2]-4)+1.6,chin[1]-5),chin[2]-3.4]
    y.pipe(Array.from({length:9},(_,k)=>{ const f = k/8; return [chin[0]+(end[0]-chin[0])*f*f,chin[1]-.5+(end[1]-chin[1]+.5)*f,chin[2]+(end[2]-chin[2])*Math.sin(f*1.57)] as P3 }),.20,y.detail ? 7 : 4)
    bulb(y,[end[0],end[1]-.5,end[2]],.52,0xffc61a,3.4)
  }

  // ——— Fins ———
  // Three on the back, as only a cod has them: cloth on battens, dyed in bands.
  const fin = (y:Yard, points:readonly { root:P3, tip:P3 }[], dyes:readonly number[]) => {
    for(let k=0;k<points.length-1;k++) {
      const a = points[k], b = points[k+1]
      y.skin('cloth',{paint:dyes[k%dyes.length]})
      const mid = (p:P3,q:P3,f:number):P3 => [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f]
      y.net([1,.5,0].map(f=>[mid(a.root,a.tip,f),mid(b.root,b.tip,f)]),(i,j)=>[j*1.4,(2-i)*1.6],{both:true,tones:i=>i===0 ? .5 : i===1 ? .2 : .004})
      y.skin('oxide',{paint:timber,wear:.1})
      y.tube(a.root,a.tip,.11,y.detail ? 6 : 3,.5)
    }
    const z = points[points.length-1]
    y.skin('oxide',{paint:timber,wear:.1})
    y.tube(z.root,z.tip,.11,y.detail ? 6 : 3,.5)
  }
  yield
  for(const [v0,v1,high] of [[.24,.42,6.4],[.48,.66,5.2],[.72,.90,4.2]] as const) fin(y,Array.from({length:8},(_,k)=>{
    const f = k/7, v = v0+(v1-v0)*f, root = skinAt(v,.5), rise = high*Math.sin(Math.PI*Math.min(1,.22+f*.86))
    return {root,tip:[0,root[1]+rise,root[2]+1.6+2.2*f] as P3}
  }),[0x7d8a42,0xb9a85e])
  // And one like a wing on each side.
  yield
  for(const side of [-1,1]) fin(limb('wing',side,skinAt(.325,side>0 ? .26 : .74),[0,0,1]),Array.from({length:7},(_,k)=>{
    const f = k/6, root = skinAt(.30+.05*f,side>0 ? .25+.02*f : .75-.02*f)
    return {root,tip:[root[0]+side*(7.4-3.4*f),root[1]-2.2+6.4*(1-f)-1.5,root[2]+4.5+3.6*f] as P3}
  }),[0xc8b872,0x8b9450])

  // ——— The tail goes up over the road and stands against the sky ———
  const end = codBody(1,half,0), top = path(out)+.9+end.over, stalk = 15
  yield
  for(let i=0;i<stalk;i++) for(let j=0;j<14;j++) {
    yield
    const at = (f:number,t:number):P3 => {
      const g = T.MathUtils.smoothstep(f,0,1), a = 2*Math.PI*t, wide = T.MathUtils.lerp(7.2,1.1,Math.pow(g,.7)), high = T.MathUtils.lerp(1.2,2.1,g)
      return [wide*Math.sin(a),top-1.9+f*f*11-high*Math.cos(a),out-3+f*20]
    }
    const f0 = i/stalk, f1 = (i+1)/stalk, t0 = j/14, t1 = (j+1)/14
    y.skin('board',{paint:paintOf(.25+.5*((t0+t1)/2<.5 ? t0 : 1-t0),f0,j,i+40),wear:.07,tone:.3+.4*random()})
    y.quad(at(f0,t0),at(f1,t0),at(f1,t1),at(f0,t1))
  }
  const hub:P3 = [0,top+9.1,out+17], fan = limb('tail',0,[0,hub[1],hub[2]-1],[0,1,0])
  // Its lower lobe ends well above a tractor and the lens behind it.
  yield
  for(const way of [1,-1]) fin(fan,Array.from({length:7},(_,k)=>{
    const f = k/6, a = way*(.10+1.02*f), long = way>0 ? 1 : .78
    return {root:[0,hub[1]+way*1.9*f,hub[2]-1.0*f] as P3,tip:[0,hub[1]+long*Math.sin(a)*(9.2+2.6*f),hub[2]+Math.cos(a)*(6.4+4.8*f)] as P3}
  }),[0x5f7038,0xb9a85e,0x7d8a42])
  // Two legs of lattice carry the weight where it lets the road through.
  yield
  for(const side of [-1,1]) {
    yield
    const x = side*(end.wide+2.6), f = floor(x,out)
    y.skin('concrete')
    y.box([x,f,out],[2,1.2,2],'b')
    lattice(y,[x,f+.4,out],[side*5.5,top-1,out+1.5],.9,0xaeb7ba,{wear:.09})
    flood(y,[side*(end.wide+.4),6,out-1],1,lights.white,3)
  }

  // ——— The old bridge ———
  // What is left of it: heavy planks on sleepers, and broken off short at the river.
  const lipAt = jumpLip*span, deckOf = (s:number) => path(s)+.012
  y.shade = (x,h,s,up)=>h<deckOf(s)-.1 && Math.abs(x)<half ? T.MathUtils.clamp(.25+.6*(half-Math.abs(x)<1.5 ? 1 : 0)+(up<-.5 ? 0 : .1),.2,1) : 1
  const pitch = .30, planks = Math.floor(lipAt/pitch)
  yield
  for(let i=0;i<planks;i++) {
    yield
    const a = i*pitch, b = a+pitch-.025, ha = deckOf(a), hb = deckOf(b), edge = (random()-.5)*.9, other = (random()-.5)*.9
    // Weathered silver, with a new plank here and there, and one painted.
    const fresh = random()
    y.skin('board',{...(fresh<.05 ? {paint:gum,wear:.35} : fresh<.12 ? {paint:0xd9b98a,wear:.3} : {}),tone:.25+.5*random(),shift:[random()*2,.2*Math.floor(random()*4)]})
    const l = -half-.2+edge*.4, r = half+.2+other*.4
    y.quad([l,ha,a],[r,ha,a],[r,hb,b],[l,hb,b],[[0,0],[r-l,0],[r-l,.19],[0,.19]])
    y.near(()=>{
      y.quad([l,ha-.11,a],[r,ha-.11,a],[r,ha,a],[l,ha,a])
      y.quad([r,hb-.11,b],[l,hb-.11,b],[l,hb,b],[r,hb,b])
    })
  }
  // Ends of planks that broke off, some of them hanging.
  yield
  for(let i=0;i<15;i++) {
    yield
    const x = -half+.8+(2*half-1.6)*i/14, l = .7+1.5*random(), h = deckOf(lipAt)-.08
    y.skin('board',{tone:.2+.5*random()})
    y.member([x,h,lipAt-.3],[x+(random()-.5)*.3,h+.05-(random()<.3 ? .8 : .1),lipAt+l],bar(1.0,.10),{up:[0,1,0]})
  }
  // Main timbers, posts and braces.
  y.skin('sleeper',{tone:.4})
  yield
  for(const x of [-half+.6,-half*.5,0,half*.5,half-.6]) y.sweep(bar(.34,.44),Array.from({length:9},(_,k)=>{ const s = 9+(lipAt-9.2)*k/8; return {o:[x,deckOf(s)-.36,s] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3} }))
  yield
  for(let s=16;s<=lipAt+.1;s+=(lipAt-16)/4) {
    yield
    const h = deckOf(s)-.58
    y.skin('sleeper',{tone:.3+.3*random()})
    y.box([0,h-.16,s-.2],[2*half+1.2,.32,.34])
    for(const x of [-half+.4,-half*.5,0,half*.5,half-.4]) {
      const f = floor(x*1.08,s)-.4
      if(h-f<.8) continue
      y.skin('sleeper',{tone:.2+.5*random()})
      y.near(()=>y.tube([x*1.08,f,s-.2],[x,h,s-.2],.21,9,.92))
      y.far(()=>y.tube([x*1.08,f,s-.2],[x,h,s-.2],.22,5))
    }
    if(h-floor(0,s)>1.6) y.near(()=>{ for(const w of [-1,1]) y.member([w*half,floor(w*half,s)+.2,s-.42],[-w*half*.1,h-.1,s-.42],bar(.10,.26),{caps:false,up:[0,0,1]}) })
  }
  // Its railing leans outwards, a stretch of it is gone, and somebody strung lamps along what is left.
  yield
  for(const side of [-1,1]) for(let k=0;k<9;k++) {
    yield
    if(k===(side>0 ? 5 : 3)) continue
    const s = 4+(lipAt-6)*k/9, e = s+(lipAt-6)/9, x = side*(half+.35), lean = side*(.06+.16*random())
    y.skin('sleeper',{tone:.3+.4*random()})
    y.member([x,deckOf(s)-.4,s],[x+lean,deckOf(s)+1.25,s],bar(.17,.17))
    y.skin('board',{tone:.3+.5*random()})
    if(k!==(side>0 ? 4 : 2)) for(const h of [.62,1.15]) y.member([x+lean,deckOf(s)+h,s],[x+lean,deckOf(e)+h-.05*random(),e],bar(.05,.19),{up:[0,1,0]})
    bulb(y,[x+lean,deckOf(s)+1.42,s],.10,lights.bulb,3.8,.02+.96*(k/9))
  }
  // Two marker masts at the break, and rags of the old flags on them.
  yield
  for(const side of [-1,1]) {
    yield
    const x = side*(half+1.5), s = lipAt-1.4, f = floor(x,s)
    y.skin('concrete')
    y.box([x,f,s],[1.4,.9,1.4],'b')
    mast(y,x,s,f+.3,deckOf(s)+9,{w:.6,first:vermilionOf(side),second:paints.white})
    flag(y,[x+side*.06,deckOf(s)+9.4,s],3.2,2.1,side,side<0 ? cuts.iceland : cuts.crew)
    y.skin('zinc',{tone:.7})
    y.tube([x,deckOf(s)+9,s],[x,deckOf(s)+12,s],.05,y.detail ? 6 : 3,.6)
    bulb(y,[x,deckOf(s)+12.2,s],.18,lights.red,4)
  }
  pennants(y,[-half-1.5,deckOf(lipAt)+8.8,lipAt-1.4],[half+1.5,deckOf(lipAt)+8.8,lipAt-1.4],1.2,26,[0xff4c25,0xf7fafc,0xc8b872,0x1f4f86,0xf7fafc])
  // Piles that still stand out in the river, with what was the far end of it on them.
  yield
  for(let k=0;k<4;k++) for(const x of [-half*.8,-half*.25,half*.35,half*.86]) {
    yield
    const s = lipAt+9+k*9.5+random()*2, f = floor(x,s)-.8, h = Math.min(path(s)-3.4,f+1.6+3.2*random())
    if(s>mouth-7 || h<f+1) continue
    y.skin('sleeper',{tone:.2+.4*random()})
    y.tube([x,f,s],[x+(random()-.5)*.5,h,s+(random()-.5)*.5],.24,y.detail ? 9 : 5,.86)
    if(random()<.4) { y.skin('board',{tone:.4}); y.member([x-2.2,h-.1,s],[x+2.4,h-.3*random(),s+.6],bar(.8,.12),{up:[0,1,0]}) }
  }
  y.shade = ()=>1
  return {yard:y,half,road,mouth,out,path,limbs}
}
/** The same, whole. */
export const buildCod = (...plan:Parameters<typeof codSteps>) => drain(codSteps(...plan))
/** A part that moves: what it is, whose side, the point it hangs on and the way it looks or turns about. */
export interface Limb { readonly kind:'eye'|'wing'|'tail', readonly side:number, readonly yard:Yard, readonly pivot:T.Vector3, readonly look:T.Vector3 }
const vermilionOf = (side:number) => side<0 ? 0xe5452a : 0x1f4f86
