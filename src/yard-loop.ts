import * as T from 'three'
import { angle, bar, channel, iBeam, rowSpace, standing, Yard, type P3, type Row, type Space } from './yard-kit'
import { board, bulb, cuts, flag, flood, lattice, lights, mast, paints, pennants, tyre } from './yard-parts'
import { applyRaceLoop, loopHalfWidth, loopStations } from './race-loops'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'
import { drain } from './steps'

// The great loop, put up by the people who build piers. Ship's plate in ink
// blue enamel, welded every 2.4 metres and bolted along the seams, on ribs of
// rolled steel between two ring girders as deep as a man and a half. The road
// up to it stands on trestles, the ring on lattice legs with stays, and a row
// of bulbs runs round both rims. What a car drives on is the same ribbon as ever.

export const loopColumns = 7
export const loopKeyWidth = (half:number) => 2*(half-1.28)/loopColumns

export function* loopSteps(track:Track, start:number, end:number, ground:(x:number,z:number)=>number, seed:number, detail:boolean) {
  const y = new Yard(seed,detail), {random} = y, half = loopHalfWidth(track)
  // The ribbon stretches in the ring. Walk it finely, then lay rows at even steps of deck.
  const fine = 2400, frame = makeTrackFrame(), run = new Float64Array(fine+1), last = new T.Vector3()
  for(let i=0;i<=fine;i++) {
    if(!(i%300)) yield
    const d = start+(end-start)*i/fine
    track.at(d,frame)
    applyRaceLoop(track,d,frame)
    run[i] = i ? run[i-1]+frame.position.distanceTo(last) : 0
    last.copy(frame.position)
  }
  const long = run[fine], count = 2*Math.round(long/2.4), step = long/count, plate = 2*step
  const rows:(Row & {clear:number})[] = []
  yield
  for(let i=0,k=0;i<=count;i++) {
    const want = Math.min(long,i*step)
    while(k<fine-1 && run[k+1]<want) k++
    const d = i===count ? end : start+(end-start)*(k+(want-run[k])/(run[k+1]-run[k]))/fine
    track.at(d,frame)
    applyRaceLoop(track,d,frame)
    const {position,right,forward} = frame
    rows.push({position:position.clone(),right:right.clone(),up:right.clone().cross(forward),forward:forward.clone(),clear:position.y-ground(position.x,position.z)})
  }
  const ribbon = rowSpace(rows,0,step)
  // Kerbs sink into the road where the ribbon starts and ends.
  const taper = (s:number) => T.MathUtils.smoothstep(Math.min(s,long-s),0,7)
  const deck:Space = {point:(x,h,s,out)=>ribbon.point(x,h>0 ? h*taper(s) : h,s,out),turn:ribbon.turn}
  const clear = (s:number) => rows[Math.max(0,Math.min(count,Math.round(s/step)))].clear
  const path = (x:number,h:number,s0=0,s1=long,every=1) => {
    const n = Math.max(1,Math.round((s1-s0)/step/every))
    return Array.from({length:n+1},(_,i)=>({o:[x,h,s0+(s1-s0)*i/n] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3}))
  }
  y.space = deck
  // Under the deck it is dark near the ground, open where the ring stands free.
  y.shade = (x,h,s)=>h>-.05 ? 1 : T.MathUtils.clamp(.34+.05*clear(s)+.5*Math.max(0,(Math.abs(x)-half+2)/2),.2,1)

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
  // Smooth along the ribbon, so the enamel mirrors the sky in one piece.
  const smooth = y.count

  // ——— Kerbs: steel channels with blocks in red and white ———
  const blocks = Math.round(long/1.7), block = long/blocks
  yield
  for(const side of [-1,1]) {
    yield
    for(let i=0;i<blocks;i++) {
      const a = i*block, b = a+block, x = side*half, lip = side*(half-.26), mid = (a+b)/2
      y.skin('oxide',{paint:i%2 ? paints.white : 0xe2401f,wear:.09+.1*random(),tone:.5})
      const put = (x0:number,h0:number,x1:number,h1:number,p:number,q:number) => side>0
        ? y.quad([x0,h0,p],[x0,h0,q],[x1,h1,q],[x1,h1,p]) : y.quad([x0,h0,q],[x0,h0,p],[x1,h1,p],[x1,h1,q])
      const cutsTo = y.detail ? [[a,mid],[mid,b]] : [[a,b]]
      for(const [p,q] of cutsTo) { put(x,-.02,x,.18,p,q); put(x,.18,lip,.32,p,q); put(lip,.32,lip,0,p,q) }
    }
    // One lamp to a block runs up the rim; every second one from afar.
    const n = Math.round((long-12)/1.35)
    for(let i=0;i<n;i++) {
      const s = 6+(long-12)*(i+.5)/n, make = () => bulb(y,[side*(half+.10),.13,s],.055,lights.bulb,3.6,.02+.97*(i%9/9))
      if(i%2) make(); else y.near(make)
    }
  }

  // ——— Steel ———
  y.skin('oxide',{paint:0x1b2c49,wear:.045,tone:.4})
  yield
  for(let i=0;i<count;i+=1) {
    const a = i*step, b = a+step
    if(clear(b)<.2 && clear(a)<.2) continue
    y.quad([half,-.09,a],[-half,-.09,a],[-half,-.09,b],[half,-.09,b])
  }
  const bay = 2*plate, bays = Math.round(long/bay), deep = 2.5
  const inAir = (s:number) => clear(s)>.75
  let lo = 0, hi = long
  yield
  while(lo<long/2 && !inAir(lo)) lo += bay
  yield
  while(hi>long/2 && !inAir(hi)) hi -= bay
  // Beams along the deck, between the ribs.
  yield
  for(let k=0;k<7;k++) {
    yield
    const x = (half-1.2)*(k/3-1)
    y.skin('oxide',{paint:paints.oxide,wear:.16,tone:.5})
    y.near(()=>y.sweep(channel(.10,.26,.014),path(x,-.22,lo,hi),false))
  }
  const depth = (s:number) => Math.min(deep,Math.max(.5,clear(s)*.62))
  yield
  for(let i=0;i<=bays;i++) {
    yield
    const s = i*bay
    if(!inAir(s)) continue
    const d = depth(s)
    // A rib across, with a truss under it where there is room.
    y.skin('oxide',{paint:0xaeb7ba,wear:.10+.08*random(),tone:.6})
    y.near(()=>y.member([-half-.10,-.58,s],[half+.10,-.58,s],iBeam(.26,.46)))
    y.far(()=>y.member([-half-.10,-.58,s],[half+.10,-.58,s],bar(.22,.46),{caps:false}))
    if(d>1.6) y.near(()=>{
      y.member([-half+.1,-d+.12,s],[half-.1,-d+.12,s],bar(.14,.14),{caps:false})
      const n = 8, at = (k:number) => (half-.1)*(2*k/n-1)
      for(let k=0;k<n;k++) y.member([at(k),k%2 ? -.8 : -d+.16,s],[at(k+1),k%2 ? -d+.16 : -.8,s],bar(.09,.09),{caps:false})
    })
    const next = s+bay
    if(i===bays || !inAir(next)) continue
    const e = depth(next)
    for(const side of [-1,1]) {
      const x = side*(half+.02), top = -.34
      // Ring girder: upper and lower chord, posts and a crossed web, bolted plates in the corners.
      y.skin('oxide',{paint:0xd9421f,wear:.07+.06*random(),tone:.5})
      y.near(()=>{
        y.sweep(iBeam(.26,.44),path(x,top,s,next))
        y.sweep(bar(.24,.26),Array.from({length:5},(_,k)=>({o:[x,-(d+(e-d)*k/4),s+bay*k/4] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false)
      })
      y.far(()=>{
        y.sweep(bar(.24,.44),path(x,top,s,next,2),false)
        y.sweep(bar(.24,.26),[0,1].map(k=>({o:[x,-(k ? e : d),s+bay*k] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false)
      })
      y.skin('oxide',{paint:0xaeb7ba,wear:.09+.08*random(),tone:.6})
      y.near(()=>{
        y.member([x,-.5,s],[x,-d,s],iBeam(.16,.18),{up:[0,0,1],caps:false})
        y.member([x+side*.05,-.6,s+.1],[x+side*.05,-e+.05,next-.1],angle(.10,.10,.014))
        y.member([x-side*.05,-d+.05,s+.1],[x-side*.05,-.6,next-.1],angle(.10,.10,.014))
        y.skin('oxide',{paint:0xd9421f,wear:.14,tone:.5})
        y.box([x,-(d+e)/4-.28,s+bay/2],[.22,.36,.36])
        for(const h of [-.72,-d+.24]) {
          y.box([x+side*.10,h,s],[.03,.42,.62])
          y.skin('zinc',{tone:.3})
          for(const o of [-.2,0,.2]) y.bolt([x+side*.115,h,s+o],'x',side,.035,.03)
          y.skin('oxide',{paint:0xd9421f,wear:.14,tone:.5})
        }
      })
      y.far(()=>{
        y.member([x,-.5,s],[x,-d,s],bar(.13,.13),{caps:false})
        if(i%2) y.member([x,-.6,s],[x,-e,next],bar(.11,.11),{caps:false}); else y.member([x,-d,s],[x,-.6,next],bar(.11,.11),{caps:false})
      })
    }
  }

  // ——— What it stands on ———
  // From here on straight up and down, from the foot of the ring.
  const middle = track.at((start+end)/2,frame), origin = middle.position.clone(), right = new T.Vector3(middle.right.x,0,middle.right.z).normalize()
  const site = standing(origin,right), here = new T.Vector3(), forward = new T.Vector3(right.z,0,-right.x)
  const local = (p:T.Vector3):P3 => { here.copy(p).sub(origin); return [here.dot(right),here.y,here.dot(forward)] }
  const floor = (x:number,s:number) => { site.point(x,0,s,here); return ground(here.x,here.z)-origin.y }
  const from = (row:Row,x:number,h:number) => local(new T.Vector3().copy(row.position).addScaledVector(row.right,x).addScaledVector(row.up,h))
  y.space = site
  y.shade = ()=>1
  // Nothing may stand where a ribbon passes lower than its top.
  const probe = new T.Vector3()
  const free = (x:number,s:number,top:number) => {
    site.point(x,0,s,probe)
    return !rows.some(r=>{
      const dx = probe.x-r.position.x, dz = probe.z-r.position.z, flat = Math.hypot(r.right.x,r.right.z)
      if(Math.abs(dx*r.forward.x+dz*r.forward.z)>step) return false
      return Math.abs(dx*r.right.x+dz*r.right.z)/flat<half+.5 && r.position.y-origin.y<top-1 && r.position.y-origin.y>floor(x,s)-.5
    })
  }
  const pad = (x:number,h:number,s:number,size:number) => {
    y.skin('concrete')
    y.box([x,h-.1,s],[size,.9,size],'b')
    y.skin('oxide',{paint:0xd9421f,wear:.2})
    y.near(()=>{
      y.box([x,h+.38,s],[size*.62,.06,size*.62],'b')
      y.skin('zinc',{tone:.3})
      for(const i of [-1,1]) for(const j of [-1,1]) y.bolt([x+i*size*.24,h+.41,s+j*size*.24],'y',1,.05,.07)
    })
  }
  // Trestles carry the road up to the ring and down again.
  yield
  for(let i=1;i<bays;i++) {
    yield
    const s = i*bay, row = rows[Math.min(count,Math.round(s/step))]
    if(Math.abs(row.forward.y)>.42 || row.up.y<.8 || row.clear<1.7) continue
    const heads = [-1,-.34,.34,1].map(k=>from(row,k*(half-.35),-.80))
    const feet = heads.map(([x,,z],k)=>{ const u = x+(k===0 ? -1 : k===3 ? 1 : 0)*Math.min(1.3,.14*row.clear); return [u,floor(u,z),z] as P3 })
    const stands = heads.map((h,k)=>free(feet[k][0],feet[k][2],h[1]))
    for(let k=0;k<4;k++) {
      if(!stands[k]) continue
      const base:P3 = [feet[k][0],feet[k][1]+.3,feet[k][2]]
      pad(feet[k][0],feet[k][1],feet[k][2],1.0)
      y.skin('oxide',{paint:0xaeb7ba,wear:.10,tone:.6})
      y.near(()=>y.weathered((_x,h)=>h<base[1]+.6 ? 2.4 : .5,()=>y.member(base,heads[k],iBeam(.30,.30,.022,.016),{up:[0,0,1],caps:false,cuts:4})))
      y.far(()=>y.member(base,heads[k],bar(.26,.26),{up:[0,0,1],caps:false}))
      if(k===3 || !stands[k+1]) continue
      const other:P3 = [feet[k+1][0],feet[k+1][1]+.5,feet[k+1][2]]
      y.near(()=>{
        y.member([base[0],base[1]+.2,base[2]+.17],[heads[k+1][0],heads[k+1][1]-.1,heads[k+1][2]+.17],angle(.10,.10,.012))
        y.member([other[0],other[1],other[2]-.17],[heads[k][0],heads[k][1]-.1,heads[k][2]-.17],angle(.10,.10,.012))
      })
      y.far(()=>y.member(base,heads[k+1],bar(.10,.10),{caps:false}))
    }
  }
  // Two lattice legs outside each strand where it stands on end, tied together, and two more under its shoulder.
  yield
  for(const side of [-1,1]) {
    yield
    const wall = rows.reduce((a,b)=>side*a.forward.y<side*b.forward.y ? a : b), out = side*(half+.4)
    const head = from(wall,out,-1.2)
    const legs = [4,15,29].map(o=>{ const f = from(wall,out+side*(1.6+.10*o),-o); return [f[0],floor(f[0],f[2]),f[2]] as P3 }).filter(f=>free(f[0],f[2],head[1]))
    for(const [k,f] of legs.entries()) {
      pad(f[0],f[1],f[2],2.1)
      lattice(y,[f[0],f[1]+.4,f[2]],[head[0],head[1]-(k===1 ? 4 : 0),head[2]],1.25-.12*k,0xaeb7ba,{wear:.09})
      if(!k) continue
      // Ties from leg to leg.
      const g = legs[k-1]
      for(const t of [.25,.5,.72]) {
        const p:P3 = [f[0]+(head[0]-f[0])*t,f[1]+(head[1]-f[1])*t,f[2]+(head[2]-f[2])*t], q:P3 = [g[0]+(head[0]-g[0])*t,g[1]+(head[1]-g[1])*t,g[2]+(head[2]-g[2])*t]
        y.skin('oxide',{paint:0xd9421f,wear:.10})
        y.member(p,q,bar(.20,.20),{caps:false})
        y.skin('zinc',{tone:.4})
        const t2 = t+.22
        y.near(()=>{ y.tube(p,[g[0]+(head[0]-g[0])*t2,g[1]+(head[1]-g[1])*t2,g[2]+(head[2]-g[2])*t2],.04,5) })
      }
    }
    // A ladder with hoops up the outer edge of the strand that climbs.
    if(side<0) y.near(()=>{
      const base = legs[0]
      if(!base) return
      y.skin('oxide',{paint:paints.amber,wear:.08})
      const p = (f:number,o:number):P3 => [base[0]+(head[0]-base[0])*f+o,base[1]+.6+(head[1]-base[1]-.6)*f,base[2]+(head[2]-base[2])*f-.75*(1-f*.4)]
      const high = Math.round((head[1]-base[1])/.4)
      for(const o of [-.24,.24]) y.tube(p(0,o),p(1,o),.028,5)
      for(let i=1;i<high;i++) y.tube(p(i/high,-.24),p(i/high,.24),.016,4)
    })
  }
  // Stays from the crown, yellow sleeves where people walk.
  yield
  for(const x of [-1,1]) for(const s of [-1,1]) {
    yield
    const head = from(rows[Math.round(count/2)+s*4],x*(half+.1),-2.2)
    const u = head[0]+x*30, v = head[2]+s*(-17), low = floor(u,v)
    if(!free(u,v,low+3)) continue
    y.near(()=>{
      y.skin('zinc',{tone:.6})
      y.tube([u,low+.4,v],head,.032,5)
      y.skin('buoy',{paint:paints.amber})
      const f = 2.6/(head[1]-low)
      y.tube([u,low+.4,v],[u+(head[0]-u)*f,low+.4+(head[1]-low-.4)*f,v+(head[2]-v)*f],.075,7)
      y.skin('concrete')
      y.box([u,low+.1,v],[1.5,.9,1.5],'b')
    })
  }
  // Flags on the crown and a red lamp for whoever flies by.
  yield
  for(const x of [-1,1]) for(const [k,o] of [-14,-7,0,7,14].entries()) {
    yield
    const row = rows[Math.round(count/2)+o], p = from(row,x*(half-.1),-depth(count/2*step))
    y.skin('zinc',{tone:.7})
    y.tube([p[0],p[1]-.3,p[2]],[p[0],p[1]+4.6,p[2]],.055,y.detail ? 6 : 3,.6)
    flag(y,[p[0]+x*.06,p[1]+2.7,p[2]],2.7,1.75,x,k===2 ? cuts.iceland : k%2 ? cuts.chequers : cuts.crew)
    if(k===2) bulb(y,[p[0],p[1]+4.75,p[2]],.18,lights.red,4)
  }
  // Floodlights on the legs of the ring, aimed at the deck.
  yield
  for(const side of [-1,1]) for(const f of [.35,.65]) {
    yield
    const row = rows[Math.round(count*(side<0 ? .40 : .60))], p = from(row,side*(half+1.0),-1.4)
    flood(y,[p[0],p[1]-3*f,p[2]],-side,lights.white,3)
  }

  // ——— The way in ———
  const gate = rows[Math.round(5/step)], entry = standing(gate.position,gate.right)
  y.space = entry
  const lowAt = (x:number) => { entry.point(x,0,0,here); return ground(here.x,here.z)-gate.position.y }
  yield
  for(const side of [-1,1]) {
    yield
    const x = side*(half+1.15), base = Math.min(.1,lowAt(x))
    y.skin('concrete')
    y.box([x,base-.05,0],[1.3,.5,1.3],'b')
    mast(y,x,0,base+.15,11.5,{w:.55,first:0xd9421f})
    board(y,[x,3.0,-.42],1.5,4.2,0xffe9c8,1)
    flood(y,[x-side*.35,8.2,-.25],-1)
    y.skin('zinc',{tone:.7})
    y.tube([x,11.2,0],[x,14.6,0],.05,y.detail ? 6 : 3,.6)
    flag(y,[x+side*.05,12.4,0],3.2,2.1,side,side<0 ? cuts.chequers : cuts.iceland)
    bulb(y,[x,11.6,.18],.13,lights.red,3.4)
    for(const [n,o] of [[3,0],[2,1.05]] as const) for(let i=0;i<n;i++)
      tyre(y,[x+side*(.1+o*.3),base+.13+i*.235,-1.7-o*.6],.50,.24,'y',(i+n)%2 ? paints.white : 0xe2401f)
  }
  pennants(y,[-half-1.1,11.2,0],[half+1.1,11.2,0],1.1,26,[0xff4c25,0xf7fafc,0x1f4f86,0xffc61a,0xf7fafc])

  const stations = loopStations({start,end})
  const keys = stations.map(d=>{
    const at = fine*(d-start)/(end-start), i = Math.min(fine-1,Math.floor(at))
    return T.MathUtils.lerp(run[i],run[i+1],at-i)
  })
  return {yard:y,half,long,plate,keys,stations,smooth,rows,step}
}
/** The same, whole. */
export const buildLoop = (...plan:Parameters<typeof loopSteps>) => drain(loopSteps(...plan))

/** Lets the enamel mirror the sky in one sweep: the deck's corners take the ribbon's own up. */
export function polish(geometry:T.BufferGeometry, {smooth,rows,step}:{smooth:number,rows:readonly Row[],step:number}) {
  const {normal,uv} = geometry.attributes
  for(let i=0;i<smooth;i++) {
    const {up} = rows[Math.min(rows.length-1,Math.round(uv.getY(i)/step))]
    normal.setXYZ(i,up.x,up.y,up.z)
  }
}

export const loopHead = /* glsl */`
  uniform float loopWidth, loopLong, loopPlate, keyWidth;
  uniform vec3 keyAlong, keyPressure[${loopColumns}];
`
export const loopPaint = /* glsl */`
  if (lamps.a != 0.) {
    float side = abs(deckUV.x), along = deckUV.y, edge = loopWidth - side;
    float pixel = max(fwidth(deckUV.x),fwidth(along));
    float aa = clamp(.56 * pixel,.003,.16), fine = 1. - smoothstep(.010,.05,pixel);
    // Where wheels run: two dark bands up the middle, fainter ones beside.
    float grit = yardNoise(vec2(deckUV.x * 1.1 + 3.,along * .16)), smear = yardNoise(vec2(deckUV.x * 5.3,along * .19));
    float wheels = (exp(-pow((side - .95) / .52,2.)) + .75 * exp(-pow((side - 3.3) / .7,2.)) + .45 * exp(-pow((side - 5.4) / .7,2.))) * (.5 + .5 * grit);
    float rubber = clamp(wheels * smoothstep(.16,.8,smear) * 1.1,0.,1.);
    coated = 1.;
    gloss = .85 * (1. - .75 * clamp(wheels,0.,1.));
    paint = vec3(.0105,.0290,.0760) * (1. + .5 * (grit - .5));
    // Tyres keep the plate bright where they have taken the paint.
    base.rgb = mix(base.rgb,vec3(.30,.31,.32),.88);
    yardMetal = .78;
    yardRough = mix(yardRough,.40,.7);

    // Ship's plate: a weld between plates, a row of bolts on either side of it.
    vec2 off = vec2(mod(deckUV.x + 1.5,3.) - 1.5,mod(along + .5 * loopPlate,loopPlate) - .5 * loopPlate);
    float weld = min(abs(off.x),abs(off.y));
    wear = .004 + .24 * clamp(wheels,0.,1.) + .10 * exp(-pow(weld / .05,2.));
    vec2 bolt = vec2(mod(deckUV.x + .15,.3) - .15,abs(off.y) - .085);
    float head = 1. - smoothstep(.019 - .3 * aa,.021 + .3 * aa,length(bolt));
    float bead = 1. - smoothstep(.010,.017 + aa * .5,weld);
    yardTilt += fine * head * vec2(bolt.x,bolt.y * sign(off.y)) / .021 * .6;
    if (abs(off.x) < abs(off.y)) yardTilt.x += fine * bead * off.x / .016 * .55; else yardTilt.y += fine * bead * off.y / .016 * .55;
    yardShade *= 1. - .45 * fine * smoothstep(.034,.022,length(bolt)) * (1. - head);
    wear += .22 * head * fine;

    // White arrows climb it, red at the back.
    float lead = mod(along + side * .74,12.) - 6.;
    float reach = 1. - smoothstep(.62 * loopWidth - aa,.62 * loopWidth + aa,side);
    float arrow = reach * (1. - smoothstep(.78 - aa,.78 + aa,abs(lead)));
    vec3 enamel = mix(vec3(.80,.075,.022),vec3(.83,.82,.76),smoothstep(-.42 - aa,-.42 + aa,lead));
    paint = mix(paint,enamel,arrow);
    float line = 1. - smoothstep(.07 - aa * .5,.07 + aa * .5,abs(edge - 1.25));
    paint = mix(paint,vec3(.83,.82,.76),line);
    wear += .10 * arrow;
    gloss *= 1. - .5 * arrow;
    totalEmissiveRadiance += paint * max(arrow,line) * .34 * yardNight * (1. - .7 * rubber);

    // Seven brass tongues across the steel at three places light up under the tyres.
    vec3 gap = abs(keyAlong - along);
    if (min(gap.x,min(gap.y,gap.z)) < 1.7 && edge > 1.15) {
      int row = gap.x < 1.7 ? 0 : gap.y < 1.7 ? 1 : 2;
      float centre = clamp(floor(deckUV.x / keyWidth + .5),-3.,3.);
      int col = int(centre + 3.);
      vec2 key = vec2(deckUV.x - centre * keyWidth,along - keyAlong[row]);
      vec2 d = abs(key) - vec2(.5 * keyWidth - .34,1.24);
      float inset = .26 - length(max(d,0.)) - min(max(d.x,d.y),0.);
      float body = smoothstep(-aa,aa,inset), lip = body * (1. - smoothstep(.05,.11,inset));
      vec2 pin = key - vec2(0.,key.y < 0. ? -.96 : .96);
      float socket = 1. - smoothstep(.15 - aa,.15 + aa,length(pin));
      yardTilt = mix(yardTilt,lip * normalize(max(d,.001) * sign(key)) * .7 + vec2(0.,.34 * sin(key.y * 25.) * (1. - lip) * (1. - smoothstep(.03,.10,pixel))),body);
      base.rgb = mix(base.rgb,mix(vec3(.60,.37,.13) * (.72 + .28 * cos(key.y * 25.)) * (1. - .6 * lip),vec3(.10,.09,.08),socket),body);
      yardMetal = mix(yardMetal,.92,body);
      yardRough = mix(yardRough,.30 + .3 * smear,body);
      coated *= 1. - body;
      gloss *= 1. - body;
      totalEmissiveRadiance += vec3(3.2,1.45,.30) * keyPressure[col][row] * body * smoothstep(.05,.2,inset) * (1. - socket);
    }
    base.rgb *= 1. - .55 * rubber;
    paint = mix(paint,vec3(.017,.016,.015),.72 * rubber);
    float ends = min(along,loopLong - along);
    // Tyres carry the road in: a thin even film, drawn out the way they roll, that wears off up the steel.
    // Never in patches: pale dust in clouds on dark paint looks like holes in the deck.
    #if !defined(YARD_RAIN) && !defined(YARD_WINTER)
      patchy = 0.;
    #endif
    float drawn = yardNoise(vec2(deckUV.x * 6.3 + 9.,along * .45)), grains = yardNoise(yardPlace.xz * 21.);
    dirt = max((1. - smoothstep(4.,46.,ends + 16. * (grit - .5))) * (.38 + .16 * (drawn - .5) + .10 * (grains - .5) * fine),
      .20 * clamp(wheels,0.,1.) * smoothstep(.45,.8,smear) * smoothstep(-.1,.5,up));
    snowOnDeck = clamp(.62 - 1.6 * wheels - .35 * smear - .6 * max(arrow,line),0.,1.);
    // Bulbs along the rim light what is next to them.
    totalEmissiveRadiance += (paint + .02) * vec3(1.,.60,.28) * exp(-edge * 1.1) * mix(.10,1.6,yardNight);
  }
`
