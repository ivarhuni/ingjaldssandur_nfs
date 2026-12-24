import * as T from 'three'
import { angle, bar, channel, iBeam, rowSpace, Yard, type P3, type Row, type Space } from './yard-kit'
import { bale, board, bulb, container, cuts, dryWall, flag, flood, guy, lights, mast, paints, pennants, sign, tyre } from './yard-parts'
import { rampRise } from './race-jumps'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import { drain } from './steps'

// The jump ramp of the valley: a harbour trestle. Heavy planks across eight
// steel beams, a chequer plate to climb on by and another to leave from,
// deep riveted girders down the sides, old sleepers for kerbs, a net on the
// hand rail, and under it columns on concrete feet with crossed braces.
// Stone walls carry its low end, two lattice masts with flags stand at the lip.
//
// The driven surface follows the same curve as before to the millimetre;
// everything here hangs under it, stands beside it or lies flush in it.

/** A steel trestle under nets, a landing stage between stacked containers, or a bank of field stone with bales on it. */
export type RampStyle = 'harbour'|'boxes'|'farm'
export const rampStyles:readonly RampStyle[] = ['harbour','farm','boxes']
export interface RampPlan {
  readonly track:Track, readonly start:number, readonly length:number, readonly size:number
  /** Half the width of the deck. */
  readonly half:number
  /** How the deck is marked for the paint (silk.w). */
  readonly mark:number
  /** Lights in the lip that lead to the prize burn whiter. */
  readonly gilded:(x:number)=>boolean
  readonly seed:number
  readonly style?:RampStyle
  /** Height of the meadow; without it the ground falls away gently beside the road. */
  readonly ground?:(x:number,z:number)=>number
}
const trims = [paints.red,paints.amber,paints.blue,paints.sea,paints.oxide]

export function* rampSteps({track,start,length,size,half,mark,gilded,seed,ground,style='harbour'}:RampPlan, detail:boolean) {
  const y = new Yard(seed,detail), {random} = y
  const trim = trims[seed%trims.length]
  // The road under it, every half metre from before the toe to past the masts.
  const before = 8, step = length/Math.ceil(length*2), rows:Row[] = [], frame = makeTrackFrame()
  const lead = Math.ceil(before/step)
  yield
  for(let i=-lead;i*step<length+14;i++) {
    yield
    const {position,right} = track.at(start+i*step,frame)
    rows.push({position:position.clone(),right:new T.Vector3(right.x,0,right.z),up:new T.Vector3(0,1,0),forward:new T.Vector3(right.z,0,-right.x)})
  }
  const road = rowSpace(rows,-lead*step,step)
  const rise = (s:number) => rampRise(Math.max(0,s),length)*size
  const seat = (s:number) => .006-.009*T.MathUtils.smoothstep(s,.8,2)
  const deck:Space = {
    point:(x,h,s,out)=>road.point(x,h+rise(s)+seat(s),s,out),
    turn:road.turn,
  }
  const spot = new T.Vector3()
  const floor = (x:number,s:number) => {
    if(Math.abs(x)<track.width/2+.6) return -.02
    if(!ground) return -.03-.05*Math.max(0,Math.abs(x)-half)
    road.point(x,0,s,spot)
    return T.MathUtils.clamp(ground(spot.x,spot.z)-spot.y,-6,3)
  }
  // Under the deck light comes in from the open sides and past the lip.
  const open = (h:number,d:number) => h/Math.hypot(h,Math.max(.05,d))
  const below = (x:number,h:number,s:number,up:number) => {
    const top = rise(s)-.05
    if(Math.abs(x)>half+.12 || s>length+.02 || h>top) return 1
    const high = Math.max(.15,top), side = Math.max(open(high,half-x),open(high,half+x))
    return T.MathUtils.clamp((.07+.62*side+.42*open(rise(length),length-s))*(up<-.5 ? .72 : 1)*(.8+.2*Math.min(1,(top-h)/1.2)),.05,1)
  }
  const onDeck = (make:()=>void) => {
    y.space = deck
    y.shade = (x,h,s,up)=>h<-.012 ? below(x,h+rise(s),s,up) : 1
    make()
  }
  const onRoad = (make:()=>void) => {
    y.space = road
    y.shade = below
    make()
  }
  const paintOn = (i:number|undefined,corners:readonly (readonly [number,number])[]) => {
    if(i!==undefined) corners.forEach(([x,s],k)=>y.deckAt(i+k,(x/half+1)/2,s/length))
  }
  // A flat piece of the driven surface.
  const top = (x0:number,x1:number,s0:number,s1:number,h=0,wide=s1-s0) =>
    paintOn(y.quad([x0,h,s0],[x1,h,s0],[x1,h,s1],[x0,h,s1],[[0,0],[x1-x0,0],[x1-x0,wide],[0,wide]]),[[x0,s0],[x1,s0],[x1,s1],[x0,s1]])

  const toe = 1.7, nose = length-1.5
  const beams = Array.from({length:8},(_,i)=>(half-.5)*(i/3.5-1))

  onDeck(()=>{})
  {
    // ——— What the wheels touch ———
    // Tarred boards close the joints from below, so no daylight comes up through them.
    y.skin('tyre',{tone:.2})
    const lengths = Math.ceil(length)
    yield
    for(let i=0;i<lengths;i++) {
      yield
      const a = length*i/lengths, b = length*(i+1)/lengths
      y.quad([-half,-.013,a],[half,-.013,a],[half,-.013,b],[-half,-.013,b])
    }
    const count = Math.round((nose-toe)/.235), pitch = (nose-toe)/count
    let used = -1
    yield
    for(let r=0;r<count;r++) {
      const a = toe+r*pitch+.006, b = a+pitch-.012
      // Boards end on a beam, never two rows running on the same one.
      let first = 1+Math.floor(random()*3)
      if(first===used) first = 1+first%3
      used = first
      const ends = [-half+.02-.03*random(),beams[first],beams[first+3],half-.02+.03*random()]
      for(let k=0;k<3;k++) {
        const x0 = ends[k]+(k ? .004 : 0), x1 = ends[k+1]-(k<2 ? .004 : 0), h = (random()-.5)*.006, c = .006
        // One board of the picture on each plank: they are drawn four abreast, 20 cm each.
        y.skin('board',{paint:paints.white,wear:.3,shift:[random()*2.4,.2*Math.floor(random()*4)+.002]})
        y.deck(mark)
        if(k<2) y.far(()=>top(k ? ends[k]+.004 : x0,k ? ends[3] : x1,a,b,-.002,.196))
        y.near(()=>{
          top(x0,x1,a+c,b-c,h,.196)
          paintOn(y.quad([x0,h-c,a],[x1,h-c,a],[x1,h,a+c],[x0,h,a+c]),[[x0,a],[x1,a],[x1,a],[x0,a]])
          paintOn(y.quad([x1,h-c,b],[x0,h-c,b],[x0,h,b-c],[x1,h,b-c]),[[x1,b],[x0,b],[x0,b],[x1,b]])
          y.deck(0)
          y.quad([x0,-.02,a],[x1,-.02,a],[x1,h-c,a],[x0,h-c,a])
          y.quad([x1,-.02,b],[x0,-.02,b],[x0,h-c,b],[x1,h-c,b])
        })
        y.deck(0)
      }
    }
    // Chequer plates to climb on by and to leave from, bolted down along their joints.
    const plates = (s0:number,s1:number,across:number,along:number) => {
      const w = 2*half/across, l = (s1-s0)/along
      for(let j=0;j<along;j++) for(let i=0;i<across;i++) {
        const x0 = -half+i*w+(i ? .005 : 0), x1 = -half+(i+1)*w-(i<across-1 ? .005 : 0)
        const a = s0+j*l+(j ? .005 : 0), b = s0+(j+1)*l-(j<along-1 ? .005 : 0)
        y.skin('chequer',{paint:paints.white,wear:.3})
        y.deck(mark)
        top(x0,x1,a,b)
        y.deck(0)
        y.near(()=>{
          y.skin('zinc',{tone:.3})
          for(const x of [x0+.09,(x0+x1)/2,x1-.09]) for(const s of [a+.07,b-.07]) y.lathe([x,0,s],[[.026,.0005],[.021,.005],[.001,.006]],6)
        })
      }
    }
    plates(0,toe,7,2)
    plates(nose,length,7,2)
    // The plate bends down into the gravel.
    y.skin('chequer',{wear:.5})
    y.quad([-half,-.16,-.42],[half,-.16,-.42],[half,0,0],[-half,0,0])

    // ——— Edge of the lip ———
    // A heavy steel nosing in warning paint, and lamps let into the plate as on a runway.
    const teeth = 24
    yield
    for(let i=0;i<teeth;i++) {
      yield
      const x0 = half-2*half*i/teeth, x1 = half-2*half*(i+1)/teeth, slant = .16
      y.skin('oxide',{paint:i%2 ? paints.ink : paints.amber,wear:.22})
      const x = (v:number) => T.MathUtils.clamp(v,-half,half)
      y.quad([x(x0+slant),-.46,length+.012],[x(x1+slant),-.46,length+.012],[x1,-.004,length+.012],[x0,-.004,length+.012])
    }
    y.skin('zinc',{tone:.5})
    y.quad([-half,-.004,length-.03],[half,-.004,length-.03],[half,-.004,length+.012],[-half,-.004,length+.012])
    y.skin('oxide',{paint:paints.ink,wear:.2})
    y.quad([-half,-.46,length+.012],[half,-.46,length+.012],[half,-.46,length-.2],[-half,-.46,length-.2])
    const lamps = (half-.52)/8
    yield
    for(let i=-8;i<8;i++) {
      yield
      const x = (i+.5)*lamps, s = length-.30, gilt = gilded(x), w = lamps*.62
      y.near(()=>{
        y.skin('zinc',{tone:.4})
        y.box([x,.002,s],[w+.10,.014,.24],'b')
      })
      y.lamp(gilt ? 0xffeebe : lights.amber,gilt ? 3.4 : 2.4)
      y.near(()=>y.box([x,.006,s],[w,.018,.15],'b'))
      y.far(()=>y.quad([x-w/2,.004,s-.10],[x+w/2,.004,s-.10],[x+w/2,.017,s+.08],[x-w/2,.017,s+.08]))
    }

    // ——— Under the boards ———
    y.skin('board',{tone:.35})
    yield
    for(let i=0;i<lengths;i++) {
      yield
      const a = length*i/lengths, b = length*(i+1)/lengths
      y.quad([half,-.06,a],[-half,-.06,a],[-half,-.06,b],[half,-.06,b])
    }
    // Beams run up under the deck from where there is room for them.
    const from = Math.sqrt(.42*2*length/.41/size), run = (n:number,x:number,h:number,s0=from,s1=length-.16) =>
      Array.from({length:n+1},(_,i)=>({o:[x,h,s0+(s1-s0)*i/n] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3}))
    yield
    for(const [i,x] of beams.entries()) {
      yield
      y.skin('oxide',{paint:paints.oxide,wear:.24+.1*random()})
      y.near(()=>y.sweep(iBeam(.17,.30),run(9,x,-.21)))
      if(i%2) y.far(()=>y.sweep(bar(.15,.30),run(4,x,-.21)))
    }
    // The girders you see: plate web, wide flanges, a stiffener every metre and a half, bolted joints.
    yield
    for(const side of [-1,1]) if(style==='farm') {
      yield
      // Squared logs, one after the other.
      const n = Math.ceil(length/5.2)
      for(let i=0;i<n;i++) {
        y.skin('sleeper',{tone:.4+.5*random()})
        const a = .1+(length-.12)*i/n+.01, b = .1+(length-.12)*(i+1)/n-.01
        y.sweep(bar(.32,.36),run(3,side*(half+.17),-.185,a,b))
      }
    } else {
      const x = side*(half+.12), deep = .66
      y.skin('oxide',{paint:trim,wear:.16,tone:.5})
      // Rust starts where water stands on the lower flange and creeps up the web.
      y.near(()=>y.weathered((_x,h)=>h<-deep+.1 ? 2.3 : h>-.06 ? .8 : .12,()=>y.sweep(iBeam(.24,deep,.03,.02),run(18,x,-deep/2+.01,.25,length))))
      y.far(()=>y.sweep(bar(.2,deep),run(8,x,-deep/2+.01,.25,length)))
      y.near(()=>{
        for(let s=1.2;s<length-.3;s+=1.45) y.box([side*(half+.185),-deep/2+.01,s],[.105,deep-.06,.016])
        for(let s=5.4;s<length-1;s+=6.1) {
          y.skin('oxide',{paint:trim,wear:.30})
          y.box([side*(half+.14),-deep/2+.01,s],[.03,deep-.16,.62])
          y.box([side*(half+.12),.022,s],[.20,.02,.7])
          y.skin('zinc',{tone:.3})
          for(let i=0;i<5;i++) for(let j=0;j<4;j++) y.bolt([side*(half+.155),-.12-.13*i+.0,s-.225+.15*j],'x',side,.026,.022)
        }
      })
    }
    // Old sleepers for kerbs, red and white, on packers so the rain runs out under them.
    const blocks = Math.round((length-.6)/2.35), long = (length-.6)/blocks
    yield
    for(const side of [-1,1]) for(let i=0;i<blocks;i++) {
      yield
      const s = .35+(i+.5)*long, x = side*(half-.155), h = .16+.012*random(), tilt = (random()-.5)*.02
      y.skin('sleeper',{paint:i%2 ? paints.white : paints.red,wear:.24+.14*random()})
      y.far(()=>y.box([x,.03+h/2,s],[.29,h,long-.04],'b'))
      y.near(()=>y.member([x+tilt,.03+h/2,s-long/2+.02],[x-tilt,.03+h/2,s+long/2-.02],[[-.145,-h/2],[.145,-h/2],[.145,h/2-.02],[.125,h/2],[-.125,h/2],[-.145,h/2-.02]],{cuts:2}))
      y.near(()=>{
        y.skin('sleeper')
        for(const o of [-.8,0,.8]) y.box([x,.015,s+o],[.26,.03,.18])
        y.skin('zinc',{tone:.4})
        for(const o of [-.45,.45]) {
          y.box([x+side*.152,.10,s+o],[.012,.17,.10])
          y.bolt([x+side*.158,.14,s+o],'x',side,.02,.016)
          y.lathe([x,.03+h,s+o],[[.035,0],[.033,.006],[.014,.008],[.012,.022],[.001,.024]],8)
        }
      })
    }
    // Small lamps on the kerb run up towards the lip.
    const runs = Math.round((length-3)/1.6)
    yield
    for(const side of [-1,1]) for(let i=0;i<runs;i++) {
      yield
      const s = 2+(length-3)*i/runs
      bulb(y,[side*(half-.155),.215,s],.05,i%2 ? lights.white : lights.amber,2.4,.02+.97*((i%8)/8))
    }

    // ——— Hand rail with a trawl net ———
    const r0 = 3.2, r1 = length-1.1, posts = Math.round((r1-r0)/2.15)
    if(style==='farm') for(const side of [-1,1]) {
      // Bales on top of the stone bank, with a rope of bulbs over them.
      const n = Math.round((length-3.4)/2.5), at = (i:number) => 2.6+(length-3.6)*(i+.5)/n, x = side*(half+.98)
      y.skin('earth')
      for(let i=0;i<n*2;i++) {
        const a = .7+(length-.8)*i/n/2, b = .7+(length-.8)*(i+1)/n/2, l = side*(half+.33), r = side*(half+1.5)
        y.quad([Math.min(l,r),-.10,a],[Math.max(l,r),-.10,a],[Math.max(l,r),-.10,b],[Math.min(l,r),-.10,b])
      }
      for(let i=0;i<n;i++) {
        bale(y,x+(random()-.5)*.08,-.13,at(i),'s',[0xe9ece6,0xb9d6b0,0xe9ece6][i%3],.58+.03*random(),1.22)
        if(i%2) continue
        y.skin('sleeper')
        y.tube([x+side*.1,-.3,at(i)+1.25],[x+side*.16,1.75,at(i)+1.25],.06,y.detail ? 7 : 3,.8)
      }
      const rope = (f:number):P3 => { const u = f*(n-1)/2, i = Math.floor(Math.min(u,(n-1)/2-.001)), g = u-i; return [x+side*.16,1.70-.34*4*g*(1-g),at(0)+1.25+(at(2)-at(0))*u] }
      y.skin('rope',{paint:0x2a2622})
      y.near(()=>y.pipe(Array.from({length:4*n},(_,i)=>rope(i/(4*n-1))),.014,4))
      for(let i=0;i<2*n;i++) { const p = rope(i/(2*n-1)); bulb(y,[p[0],p[1]-.07,p[2]],.055,lights.bulb,2.8) }
    } else for(const side of [-1,1]) {
      const lean = (h:number) => side*(half+.26+.24*h), at = (i:number) => r0+(r1-r0)*i/posts
      y.skin('zinc',{tone:.6})
      y.near(()=>{ for(let i=0;i<=posts;i++) y.tube([lean(-.25),-.25,at(i)],[lean(1.12),1.12,at(i)],.032,6) })
      y.far(()=>{ for(let i=0;i<=posts;i++) y.tube([lean(-.25),-.25,at(i)],[lean(1.12),1.12,at(i)],.036,3) })
      const rail = (h:number,radius:number,n:number,sides:number) => y.sweep(Array.from({length:sides},(_,k)=>[radius*Math.cos(2*Math.PI*k/sides),radius*Math.sin(2*Math.PI*k/sides)] as const),
        Array.from({length:n+1},(_,i)=>({o:[lean(h),h,r0-.15+(r1-r0+.3)*i/n] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false,true)
      y.near(()=>{ rail(1.12,.034,posts,7); rail(.62,.024,posts,6) })
      y.far(()=>{ rail(1.12,.04,5,3) })
      if(style==='boxes') for(let i=0;i<posts;i++) {
        // Roofing sheets screwed to the rail, one colour after the other.
        y.skin('sheet',{paint:i%2 ? paints.white : trim,wear:.18+.2*random()})
        const a = at(i)+.03, b = at(i+1)-.03, lo = .10, hi = 1.06, d = side*.045
        const inner:[P3,P3,P3,P3] = [[lean(lo)-d,lo,a],[lean(lo)-d,lo,b],[lean(hi)-d,hi,b],[lean(hi)-d,hi,a]], [p,q,r,t] = inner
        const uv = [[a,0],[b,0],[b,1],[a,1]] as const
        if(side>0) { y.quad(q,p,t,r,[uv[1],uv[0],uv[3],uv[2]]); y.quad(p,q,r,t,uv) }
        else { y.quad(p,q,r,t,uv); y.quad(q,p,t,r,[uv[1],uv[0],uv[3],uv[2]]) }
      } else y.near(()=>{
        // The net hangs slack between the posts.
        const cut = 4, grid = Array.from({length:4},(_,a)=>Array.from({length:posts*cut+1},(_,b)=>{
          const f = b/cut%1, s = at(Math.floor(b/cut))+f*(at(1)-at(0)), h = .04+1.05*(1-a/3), slack = Math.sin(Math.PI*f)
          return [lean(h)-side*(.05+.10*slack*Math.sin(Math.PI*a/3)),h-.09*slack*(1-a/3),s] as P3
        }))
        y.skin('net',{paint:[0xe8541c,0x2f8f8a,0x3b6fb5][seed%3]})
        y.net(grid,(a,b)=>[b*2.15/cut,a*.36],{both:true})
        y.skin('rope',{paint:0xe6dcc0})
        y.pipe(grid[0],.014,4)
        for(let i=0;i<posts;i++) if(random()<.62) {
          const s = at(i)+(.3+.4*random())*(at(1)-at(0)), big = .13+.05*random()
          y.skin('buoy',{paint:random()<.6 ? paints.buoy : random()<.5 ? paints.amber : 0xe9ece6})
          y.lathe([lean(.32)+side*big*.9,.30,s],[[.02,-big*1.15],[big*.62,-big*.86],[big*.97,-big*.25],[big*.97,big*.25],[big*.62,big*.86],[.05,big*1.15],[.05,big*1.4],[.01,big*1.42]],10)
        }
      })
      // Bulbs over the rail, one between every two posts.
      for(let i=0;i<posts;i++) bulb(y,[lean(1.12),1.215,(at(i)+at(i+1))/2],.048,lights.bulb,3)
    }
  }

  onRoad(()=>{})
  {
    // ——— Trestles ———
    const stations:number[] = []
    if(style!=='farm') for(let s=length-.55;rise(s)>1.25;s-=3.3) stations.push(s)
    const legs = [-1,-.5,0,.5,1], foot = (k:number,h:number) => legs[k]*(half-.22)+(Math.abs(legs[k])===1 ? legs[k]*.11*h : 0)
    yield
    for(const [b,s] of stations.entries()) {
      yield
      const cap = rise(s)-.36, under = cap-.34
      y.skin('oxide',{paint:trim,wear:.2})
      y.near(()=>y.member([-half-.02,cap-.17,s],[half+.02,cap-.17,s],iBeam(.30,.34)))
      y.far(()=>y.member([-half-.02,cap-.17,s],[half+.02,cap-.17,s],bar(.26,.34)))
      const feet = legs.map((_,k)=>{ const x = foot(k,under); return [x,floor(x,s),s] as P3 })
      for(let k=0;k<5;k++) {
        const head:P3 = [foot(k,0),under,s], base:P3 = [feet[k][0],feet[k][1]+.12,s]
        y.skin('oxide',{paint:trim,wear:.16+.14*random()})
        y.near(()=>y.weathered((_x,h)=>h<base[1]+.6 ? 2.6 : h>under-.3 ? 1.2 : .3,()=>y.member(base,head,iBeam(.24,.24,.018,.014),{up:[0,0,1],caps:false,cuts:4})))
        y.far(()=>y.member(base,head,bar(.22,.22),{up:[0,0,1],caps:false}))
        y.near(()=>{
          y.skin('concrete')
          y.box([feet[k][0],feet[k][1]-.03,s],[.78,.26,.78],'b')
          y.skin('oxide',{wear:.4})
          y.box([feet[k][0],feet[k][1]+.112,s],[.44,.025,.44],'b')
          y.skin('zinc',{tone:.3})
          for(const i of [-1,1]) for(const j of [-1,1]) y.bolt([feet[k][0]+.16*i,feet[k][1]+.124,s+.16*j],'y',1,.026,.04)
          // Knee plates where the column meets the beam.
          y.skin('oxide',{paint:trim,wear:.3})
          for(const i of [-1,1]) y.box([head[0]+i*.2,under-.1,s],[.18,.20,.016])
        })
      }
      // Crossed angles in each bay, back to back, bolted where they pass.
      for(let k=0;k<4;k++) {
        const lo = .34, hi = under-.16
        if(hi-lo<.7) continue
        const a0:P3 = [feet[k][0],feet[k][1]+lo,s+.13], a1:P3 = [foot(k+1,0),hi,s+.13], b0:P3 = [foot(k,0),hi,s-.13], b1:P3 = [feet[k+1][0],feet[k+1][1]+lo,s-.13]
        y.skin('oxide',{paint:paints.white,wear:.14+.1*random()})
        y.near(()=>{
          y.member(a0,a1,angle(.09,.09,.011))
          y.member(b0,b1,angle(.09,.09,.011))
          y.skin('oxide',{paint:trim,wear:.3})
          y.box([(a0[0]+a1[0])/2,(a0[1]+a1[1])/2,s],[.26,.26,.3])
        })
        y.far(()=>{ if((k+b)%2) y.member(a0,a1,bar(.09,.09),{caps:false}); else y.member(b0,b1,bar(.09,.09),{caps:false}) })
      }
      // Tie rods from bent to bent.
      const next = stations[b+1]
      if(next!==undefined) y.near(()=>{
        y.skin('zinc',{tone:.4})
        for(const k of [0,1,3,4]) {
          const h = rise(next)-.36-.34, far:P3 = [foot(k,0),h-.12,next]
          y.tube([feet[k][0],feet[k][1]+.4,s],far,.022,5)
          y.tube([foot(k,0),under-.12,s],[foot(k,h),floor(foot(k,h),next)+.4,next],.022,5)
        }
        y.skin('oxide',{paint:trim,wear:.2})
        for(const k of [0,4]) y.member([foot(k,under/2)+.0,under/2+.1,s],[foot(k,(rise(next)-.7)/2),(rise(next)-.7)/2+.1,next],channel(.08,.16,.012))
      })
    }

    // ——— Its low end sits in stone ———
    const reach = Math.sqrt(1.15*2*length/.41/size)
    if(style==='farm') {
      // Field stone all the way up, both sides and under the lip, with logs to hold it.
      const wall = {thick:.62,pitch:.36,long:.52,batter:.10}
      for(const side of [-1,1]) {
        const x = side*(half+1.42)
        dryWall(y,x,side,.5,length-.35,s=>floor(x,s)-.15,s=>Math.max(.24,rise(s)-.06),wall)
      }
      dryWall(y,length-.95,1,-half-1.2,half+1.2,x=>floor(x,length-.95)-.15,()=>rise(length)-.52,{...wall,batter:.06,axis:'x'})
      for(let i=0;i<8;i++) {
        const x = (half-.5)*(i/3.5-1)
        y.skin('sleeper',{tone:random()})
        y.tube([x,floor(x,length)-.2,length-.12],[x+(random()-.5)*.1,rise(length)-.46,length-.22],.17,y.detail ? 10 : 4,.86)
      }
      y.skin('sleeper',{tone:.5})
      y.near(()=>{ for(const f of [.36,.70]) y.member([-half,rise(length)*f,length+.05],[half,rise(length)*f+.1,length+.05],bar(.16,.24),{cuts:3}) })
    } else for(const side of [-1,1]) {
      const x = side*(half+.80), low = (s:number) => floor(x,s)-.12
      dryWall(y,x,side,.7,reach,low,s=>Math.max(.26,Math.min(.92,rise(s)+.02))*(1-.55*T.MathUtils.smoothstep(s,reach-1.6,reach)),{thick:.50})
    }

    // ——— Masts at the lip ———
    const s = length-.45, high = rise(length)+7.6
    yield
    for(const side of [-1,1]) if(style==='farm') {
      yield
      // Two old telegraph poles with a sign on each.
      const x = side*(half+2.35), base = floor(x,s), p = rise(s)
      y.skin('sleeper',{tone:.7})
      y.tube([x,base-.3,s],[x-side*.05,high+.4,s],.17,y.detail ? 10 : 5,.72,y.detail ? 4 : 1)
      y.near(()=>{
        y.member([x-side*.05-.9,high-.35,s-.14],[x-side*.05+.9,high-.35,s-.14],bar(.10,.12))
        y.skin('zinc',{tone:.5})
        for(const o of [-.75,.75]) y.lathe([x-side*.05+o,high-.29,s-.14],[[.05,0],[.055,.05],[.03,.08],[.045,.12],[.01,.16]],8)
        for(const h of [p+1.6,p+4.2]) y.tube([x,h,s-.3],[x,h,s+.2],.02,6)
      })
      sign(y,[x-side*.35,p+1.35,s-.28],1.5,3.2)
      flood(y,[x-side*.25,p+5.3,s-.2],-1)
      flood(y,[x-side*.25,p+5.3,s+.2],1)
      flag(y,[x-side*.05+side*.1,high-1.9,s],2.7,1.8,side,seed%2 === (side>0 ? 1 : 0) ? cuts.iceland : cuts.crew)
      bulb(y,[x-side*.05,high+.50,s],.12,lights.red,3.4)
      guy(y,[x,high-.5,s],[x+side*4.6,floor(x+side*4.6,s+3),s+3])
    } else if(style==='boxes') {
      // A tower of containers, doors to whoever comes.
      const x = side*(half+1.66), c = length-.35-3.03, base = Math.min(floor(x,c-3),floor(x,c+3),floor(x,c)+.1), n = Math.ceil((rise(length)+2.9-base)/2.46)
      const dyes = [paints.blue,paints.oxide,paints.amber,paints.sea,0x7c8288,paints.red]
      for(let i=0;i<n;i++) container(y,x+(random()-.5)*.05,base+i*2.46,c+(random()-.5)*.10,'s',dyes[(seed+i*(side>0 ? 1 : 5))%6])
      const roof = base+n*2.46, front = c-3.03
      board(y,[x,rise(front)+1.7,front-.34],1.5,3.4,0xffa21c,1)
      y.near(()=>{ y.skin('zinc'); for(const h of [2.2,4.6]) for(const o of [-.4,.4]) y.box([x+o,rise(front)+h,front-.10],[.07,.07,.14]) })
      mast(y,x,c+1.6,roof,roof+3.4,{w:.40,first:paints.white,second:paints.red})
      y.skin('zinc',{tone:.7})
      y.tube([x,roof+3.2,c+1.6],[x,roof+6,c+1.6],.045,y.detail ? 6 : 3,.6)
      flag(y,[x+side*.05,roof+3.9,c+1.6],3.0,2.0,side,seed%2 === (side>0 ? 1 : 0) ? cuts.iceland : cuts.chequers)
      bulb(y,[x,roof+3.5,c+1.8],.12,lights.red,3.4)
      flood(y,[x-side*.8,roof+.35,front+.3],-1)
      flood(y,[x-side*.8,roof+.35,front+5.6],1)
      // Another two lie across behind it where the meadow is level.
      const far = side*(half+1.66+1.22+3.5), low = floor(far,c+1)
      if(Math.abs(low-base)<1.1 && Math.abs(floor(far+side*3,c+1)-base)<1.4) {
        container(y,far,low-.12,c+1.6,'x',dyes[(seed+4)%6])
        y.near(()=>{ for(let i=0;i<3;i++) bale(y,far-1.6+i*1.5,low+2.32,c+1.6,'x',[0xe9ece6,0xb9d6b0,0xe9ece6][i],.62,1.25) })
      }
    } else {
      const x = side*(half+1.28), base = floor(x,s)
      y.skin('concrete')
      y.box([x,base-.05,s],[1.2,.5,1.2],'b')
      mast(y,x,s,base+.18,high,{first:trim===paints.red ? paints.red : trim})
      // Arms tie it to the girder.
      y.skin('oxide',{paint:trim,wear:.2})
      y.near(()=>{ for(const o of [-.2,.2]) y.member([side*(half+.12),rise(s)-.3,s+o],[x,rise(s)-.3,s+o],channel(.08,.12,.012)) })
      // The board tells from afar: this goes up.
      const foot = rise(s)+1.35
      board(y,[x,foot,s-.42],1.12,3.1,0xffa21c,1)
      y.near(()=>{
        y.skin('zinc')
        for(const h of [.4,2.7]) for(const o of [-.18,.18]) y.box([x+o,foot+h,s-.24],[.05,.05,.12])
        // A ladder up the back.
        for(const o of [-.17,.17]) y.tube([x+o,base+.6,s+.40],[x+o*.8,high-.6,s+.33],.017,5)
        for(let h=base+.9;h<high-.7;h+=.34) y.tube([x-.16,h,s+.38],[x+.16,h,s+.38],.011,4)
      })
      flood(y,[x-side*.30,rise(s)+5.1,s-.25],-1)
      flood(y,[x-side*.30,rise(s)+5.1,s+.25],1)
      // The flag flies from a pole on top.
      y.skin('zinc',{tone:.7})
      y.tube([x,high-.4,s],[x,high+2.9,s],.045,6,.6)
      flag(y,[x+side*.05,high+.75,s],3.0,2.0,side,seed%2 === (side>0 ? 1 : 0) ? cuts.iceland : cuts.chequers)
      y.skin('zinc',{tone:.9})
      y.lathe([x,high+2.92,s],[[.01,-.07],[.075,0],[.01,.08]],6)
      bulb(y,[x,high+.05,s+.16],.12,lights.red,3.4)
      guy(y,[x,high-.5,s],[x+side*5.2,floor(x+side*5.2,s+3.2),s+3.2])
      guy(y,[x,high-.5,s],[x+side*5.2,floor(x+side*5.2,s-3.6),s-3.6])
    }
    if(style!=='boxes') pennants(y,[-half-(style==='farm' ? 2.3 : 1.2),high-.25,s],[half+(style==='farm' ? 2.3 : 1.2),high-.25,s],1.0,26,[0xf26a1b,0xf7fafc,0x1f6fb5,0xffc61a,0xf7fafc,0xd72828])

    // ——— Old tyres: bumpers under the lip, painted stacks at the toe ———
    if(style!=='farm') y.near(()=>{
      const drop = rise(length)-1.12
      for(let i=0;i<7;i++) {
        const x = (half-1.2)*(i/3-1)+(random()-.5)*.3, big = .52+.12*random()
        tyre(y,[x,drop-.1,length+.17],big,.26,'s')
        y.skin('zinc',{tone:.3})
        for(const o of [-.12,.12]) y.tube([x+o,drop+big*.6,length+.16],[x+o*.5,rise(length)-.45,length+.03],.012,4)
      }
    })
    yield
    for(const side of [-1,1]) for(const [n,o] of [[3,0],[2,1.05]] as const) {
      yield
      const x = side*(half+.62+o*.35), at = -.9-o*.55
      for(let i=0;i<n;i++) tyre(y,[x+(random()-.5)*.05,floor(x,at)+.13+i*.235,at],.50,.24,'y',(i+n)%2 ? paints.white : paints.red)
      if(!o) bulb(y,[x,floor(x,at)+.92,at],.10,lights.amber,3)
    }
  }
  return y
}
/** The same, whole. */
export const buildRamp = (...plan:Parameters<typeof rampSteps>) => drain(rampSteps(...plan))

// ——— Paint on the boards ———
// Chevrons in road paint. Tyres have worn it off where cars run, the grain
// comes through in flakes, rubber and gravel lie in the tracks.
/** Fraction of the half width the chevrons reach. */
export const chevronSpan = .73
export const deckHead = 'uniform vec2 silkLane;\n'
export const deckPaint = /* glsl */`
  if(lamps.a!=0.) {
    float across=deckUV.x*2.-1.;
    float x=abs(across);
    float along=deckUV.y;
    float ax=clamp(fwidth(x)*.5,.0004,.04);
    vec3 black=vec3(.012,.013,.016);
    vec3 amber=vec3(.86,.35,.012);
    vec3 white=vec3(.83,.80,.70);

    // Where wheels run: a pair of tracks up the middle, fainter ones beside.
    float lane=x*10.5;
    float grit=yardNoise(vec2(across*9.+3.,along*4.)), smear=yardNoise(vec2(across*46.,along*5.));
    float wheels=(exp(-pow((lane-.95)/.48,2.))+.7*exp(-pow((lane-3.2)/.62,2.))+.45*exp(-pow((lane-5.1)/.6,2.)))*(.5+.5*grit);
    float rubber=clamp(wheels*smoothstep(.18,.8,smear)*1.15,0.,1.);

    // Broad climbing chevrons, white in front and amber behind.
    float stripe=along*4.+x*.54;
    float w=clamp(fwidth(stripe)*.5,.001,.095);
    float line=fract(stripe)-.705;
    float span=1.-smoothstep(${chevronSpan}-ax,${chevronSpan}+ax,x);
    float frame=span*(1.-smoothstep(.172-w,.172+w,abs(line)));
    float face=span*(1.-smoothstep(.146-w,.146+w,abs(line)));
    float tip=smoothstep(.052-w,.052+w,line);
    paint=mix(amber,white,tip);
    // The side that leads to the outer pins is painted in gold leaf.
    float gleam=smoothstep(abs(lamps.a)-ax,abs(lamps.a)+ax,across*sign(lamps.a));
    vec3 gilt=mix(vec3(1.,.56,.06),vec3(1.,.90,.62),smoothstep(-.13-w,-.078+w,line));
    paint=mix(paint,gilt,gleam);
    // Film with glass beads in it: throws light back at night.
    totalEmissiveRadiance+=paint*face*mix(.42*yardNight,.34+.7*yardNight,gleam)*(1.-.7*rubber);
    paint=mix(black,paint,face);
    coated=max(frame,face);
    wear=mix(.20+.42*clamp(wheels,0.,1.)*(1.-.6*gleam),.03,.0);

    // The last plate wears warning stripes across its whole width.
    if(layer>1.5 && layer<2.5) {
      coated=0.;
      if(along>.5) {
        float hatch=across*9.+sign(across)*along*13.;
        float hw=clamp(fwidth(hatch)*.6,.002,.3);
        paint=mix(black,amber*vec3(1.,1.15,1.),smoothstep(.25-hw,.25+hw,abs(fract(hatch)-.5)));
        coated=1.;
        wear=.26+.30*clamp(wheels,0.,1.);
      }
    }

    // Only the plain apron has lamps.a == 1. Keep the knots in the
    // last open panel between arrows.
    if(silkLane.y>=0. && lamps.a>.999 && x<.77 && stripe<3.55) {
      float split=silkLane.x;
      float lane=sign(across)*step(split,x);
      float bit=lane<0.?1.:lane>0.?4.:2.;
      float won=mod(floor(silkLane.y/bit),2.);
      float centre=lane*(split+.77)*.5;
      // Two lanes split the deck at the centre line and share it out.
      float radius=.90*(split>0. ? min(split,(.77-split)*.5) : .23);
      float full=split>0. ? 7. : 5.;
      vec2 p=vec2((across-centre)/radius,(stripe-3.205)/.29);
      float blur=clamp(max(ax/radius,w/.29),.009,.21);
      vec3 dye=lane<0.?vec3(.98,.008,.138):lane>0.?vec3(.004,.76,.88):vec3(1.,.62,.009);
      if(silkLane.y==full) {
        vec3 pearl=.57+.43*cos(3.8*p.x+2.*stripe+vec3(.1,2.2,4.3));
        dye=mix(dye,pearl,.52);
      }
      // From the second approach, follow the broad, bright threads
      // to the missing colours. Keep a cream tick on each collected bow.
      bool choosing=silkLane.y>0. && silkLane.y<full;
      bool openBow=choosing && won==0.;
      bool kept=choosing && won==1.;
      float stem=.12+.22*(1.-cos((3.2-stripe)*3.6));
      float thread=abs(abs(p.x)-stem);
      float strand=openBow ? .105 : .064;
      float tail=(1.-smoothstep(strand-blur,strand+blur,thread))*
        smoothstep(.05,openBow ? .4 : 1.8,stripe)*(1.-smoothstep(3.05,3.2,stripe))*(1.-frame);
      vec3 yarn=kept ? .42*dye : mix(dye,white,.8*won*smoothstep(.04,.22,p.x));
      paint=mix(paint,yarn,tail);
      coated=max(coated,tail);
      totalEmissiveRadiance+=yarn*tail*(kept ? 0. : openBow ? .45 : .12);

      if(stripe>2.86) {
        // Rounded loops, folded diamonds and double petals. Each
        // silhouette works without colour, including at night.
        float wing=abs(p.x);
        vec2 q=vec2((wing-.53)*2.12,(p.y-.14*wing)/(.49+.48*wing));
        float bow=length(q);
        if(lane==0.) bow=abs(q.x)+.86*abs(q.y);
        if(lane>0.) bow=length(vec2(q.x,(abs(q.y)-.46)*1.85));
        float braid=abs(bow-.67)-.31;
        // Stretch the inset along the slope so it still reads as a
        // check when the low bumper view foreshortens the apron.
        vec2 inset=p*mix(vec2(1.),vec2(1.25,.65),won);
        float knot=length(inset)-mix(.335,.57,won);
        float shape=min(braid*.54,knot);
        float border=(1.-smoothstep(.112-blur,.112+blur,shape))*(1.-frame);
        float hem=(1.-smoothstep(.06-blur,.06+blur,shape))*(1.-frame);
        float fill=1.-smoothstep(-blur,blur,shape);
        float fold=smoothstep(-.16,.16,p.y+.18*p.x);
        vec3 cloth=dye*mix(.59,1.,fold);
        cloth=mix(cloth,mix(dye*(openBow ? .9 : .56),black,.87*won),1.-smoothstep(-blur,blur,knot));
        float tick=abs(inset.y+.23-abs(inset.x+.118));
        float check=won*(1.-smoothstep(.136-blur,.136+blur,tick))*
          (1.-smoothstep(.418-blur,.418+blur,length(inset)));
        vec3 print=kept ? mix(dye,cloth,fill)*.42 : mix(white,cloth,fill);
        print=mix(print,white,check);
        paint=mix(mix(paint,black,border),print,hem);
        coated=max(coated,max(border,hem));
        wear*=1.-.7*max(border,hem);
        totalEmissiveRadiance+=print*hem*(kept ? .1*check : .22+.30*check)*(1.+yardNight);
      }
    }

    // Rubber in the tracks, gravel carried up from the road.
    base.rgb*=1.-.62*rubber;
    paint*=1.-.70*rubber;
    dirt=(1.-smoothstep(.02,.34,along+.12*(grit-.5)))*smoothstep(.25,.75,patchy+.35*clamp(wheels,0.,1.))*.72;
    dirt=max(dirt,.34*smoothstep(.55,.9,grit)*smoothstep(.72,.9,x));
    snowOnDeck=clamp(.80-1.6*wheels-.35*smear-.42*face,0.,1.);
  }
`
