import * as T from 'three'
import { bar, ring, standing, Yard, type P3 } from './yard-kit'
import { bulb, cuts, flag, flood, lights } from './yard-parts'
import { layRibbon } from './yard-ribbon'
import { trickHalf } from './trick-deck'
import type { PieceSpec } from './set-piece'
import type { Track, TrackFrame } from './types'
import { drain } from './steps'

// The whale on the shore of Sæbólsvík. A great whale came to rest here so long
// ago that only the bones are left, and people have built with them: the spine
// goes up, over on its back and down again, drift timber is laid across it for
// a road, and the ribs stand round whoever drives there. The way in is between
// the jaw bones, as at an old whaling station.

const bone = 0xefe5cb, old = 0xd9cba6, dark = 0xb9a67c

export function* whaleSteps(track:Track, spec:PieceSpec, pose:(d:number, frame:TrackFrame)=>void, ground:(x:number,z:number)=>number, seed:number, detail:boolean) {
  const y = new Yard(seed,detail), {random} = y, half = trickHalf(track), end = spec.start+spec.span
  const ribbon = layRibbon(track,spec.start,end,pose,ground,1.6), {long,step,rows} = ribbon, count = rows.length-1
  y.space = ribbon.space
  y.shade = (x,h,s)=>h>-.05 ? 1 : T.MathUtils.clamp(.36+.05*ribbon.clear(s)+.5*Math.max(0,(Math.abs(x)-half+2)/2),.24,1)
  const rowAt = (s:number) => rows[Math.max(0,Math.min(count,Math.round(s/step)))]
  // Where the ring itself is: from where the road stands steep to where it does again.
  const inRing = (s:number) => rowAt(s).up.y<.86
  const from = rows.findIndex(r=>r.up.y<.86)*step, to = (count-[...rows].reverse().findIndex(r=>r.up.y<.86))*step

  // ——— The road: drift timber, every board of another colour ———
  const boards = Math.round(long/.42), pitch = long/boards
  const drift = [0xb7b0a2,0x9f9688,0xc9c0ae,0xa8a294,0x8f8574,0xd3cab6]
  yield
  y.near(()=>{
    for(let i=0;i<boards;i++) {
      const a = i*pitch+.008, b = (i+1)*pitch-.008, dice = random(), joint = -half*.6+half*1.2*random(), h = (random()-.5)*.012
      for(const [l,r] of [[-half-.12*random(),joint-.006],[joint+.006,half+.12*random()]] as const) {
        y.skin('board',{...(dice<.05 ? {paint:0x2f7f86,wear:.42} : dice<.09 ? {paint:0xd9572f,wear:.45} : dice<.12 ? {paint:0xe9c23c,wear:.45} : {paint:drift[Math.floor(random()*6)],wear:.5}),tone:.3+.6*random(),shift:[random()*2.4,.2*Math.floor(random()*4)]})
        y.quad([l,h,a],[r,h,a],[r,h,b],[l,h,b],[[0,0],[r-l,0],[r-l,.196],[0,.196]])
      }
      y.skin('board',{tone:.1})
      y.quad([-half,-.05,a-.01],[half,-.05,a-.01],[half,-.05,b+.01],[-half,-.05,b+.01])
    }
  })
  yield
  y.far(()=>{
    for(let i=0;i<count;i++) {
      y.skin('board',{paint:drift[Math.floor(random()*6)],wear:.5,tone:.3+.6*random()})
      y.quad([-half,0,i*step],[half,0,i*step],[half,0,(i+1)*step],[-half,0,(i+1)*step],[[0,0],[2*half,0],[2*half,step],[0,step]])
    }
  })
  yield
  for(let i=0;i<count;i++) if(ribbon.clear(i*step)>.25) {
    y.skin('board',{paint:drift[(i*5+2)%6],wear:.35,tone:.35+.3*(i*7%5/5)})
    y.quad([half,-.14,i*step],[-half,-.14,i*step],[-half,-.14,(i+1)*step],[half,-.14,(i+1)*step],[[0,0],[2*half,0],[2*half,step],[0,step]])
  }
  // Kerbs are whole trunks, bleached by the sea, with ship's rope round them where they meet.
  yield
  for(const side of [-1,1]) {
    yield
    for(let s=1;s<long-3;s+=5.6) {
      const b = Math.min(long-1,s+5.5), r = .24+.07*random(), up = (q:number) => .16*T.MathUtils.smoothstep(Math.min(q,long-q),0,7)-.02
      y.skin('oxide',{paint:random()<.3 ? 0xcfc6b2 : 0xb9b09e,wear:.1,tone:.4+.4*random()})
      y.near(()=>y.sweep(ring(r,9),Array.from({length:5},(_,k)=>{ const q = s+(b-s)*k/4; return {o:[side*(half+.12),up(q),q] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3,k:1-.18*k/4} }),false,true))
      y.far(()=>y.sweep(ring(r,5),[s,(s+b)/2,b].map(q=>({o:[side*(half+.12),up(q),q] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false,true))
      y.near(()=>{
        y.skin('rope',{paint:0xd8c79a})
        for(const o of [-.12,0,.12]) y.sweep(ring(r+.05,9),[-.05,.05].map(e=>({o:[side*(half+.12),up(b),b+o+e] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3})),false,true)
      })
    }
    const n = Math.round((long-12)/1.7)
    for(let i=0;i<n;i++) {
      const s = 6+(long-12)*(i+.5)/n, make = () => bulb(y,[side*(half+.42),.42,s],.075,i%4 ? lights.bulb : lights.cyan,3.6,.02+.97*(i%9/9))
      if(i%2) make(); else y.near(make)
    }
  }

  // ——— The spine ———
  // A body as big as an oil drum for every joint, a long keel out of its back and two wings to the sides.
  const joints = Math.round(long/3.5)
  yield
  for(let i=1;i<joints;i++) {
    yield
    const s = long*i/joints
    if(ribbon.clear(s)<2.6) continue
    const big = inRing(s) ? 1 : .78, h = -1.75*big-.35, paint = [bone,old,bone][i%3]
    y.skin('oxide',{paint,wear:.03,tone:.35+.4*random()})
    const w = .92*big
    y.near(()=>y.lathe([0,h,s],[[.02,-w],[.95*big,-w*.98],[1.28*big,-w*.86],[1.06*big,-w*.4],[.98*big,0],[1.06*big,w*.4],[1.28*big,w*.86],[.95*big,w*.98],[.02,w]],16,{axis:'s'}))
    y.far(()=>y.lathe([0,h,s],[[1.2*big,-w],[1.0*big,0],[1.2*big,w]],8,{axis:'s'}))
    const blade = (a:P3,b:P3,wide:number,thick:number,flat:P3) => {
      y.near(()=>{ y.member(a,b,bar(thick,wide),{up:flat,taper:.62,cuts:2}) ; y.tube([b[0],b[1],b[2]-wide*.34],[b[0],b[1],b[2]+wide*.34],thick*.62,7) })
      y.far(()=>y.member(a,b,bar(thick,wide),{up:flat,taper:.7}))
    }
    blade([0,h-.8*big,s],[0,h-(inRing(s) ? 3.9 : Math.min(3.0,Math.max(.6,ribbon.clear(s)-3.2))),s+.5],1.35*big,.34,[0,0,1])
    for(const side of [-1,1]) blade([side*.8,h+.1,s],[side*(half*.62),h+.75*big,s+.35],1.15*big,.26,[0,0,1])
    // A lashing of rope where the timber lies on the bone.
    y.near(()=>{ y.skin('rope',{paint:0xd8c79a}); for(const x of [-half*.6,-half*.3,half*.3,half*.6]) y.box([x,-.32,s+.2],[.5,.36,.4]) })
  }

  // ——— Ribs ———
  // They spring from under the edge of the road, lean out, and close over the car, open at the top.
  const ribs = Math.round((to-from)/6.0)
  yield
  for(let i=-2;i<=ribs+2;i++) {
    yield
    const s = from+(to-from)*i/ribs
    if(s<8 || s>long-8 || ribbon.clear(s)<1.6) continue
    const size = i<0 || i>ribs ? .72 : 1
    for(const side of [-1,1]) {
      const n = 14, bend = (f:number):P3 => {
        const a = -.60+2.45*f, r = 11.6*size
        return [side*(half+1.5-r*.36+r*.64*Math.cos(a)*(1-.10*f)),3.2*size+r*.92*Math.sin(a)*(.98-.02*f)+1.6*f*size,s+1.8*Math.sin(f*2.2)-.4]
      }
      const points = Array.from({length:n+1},(_,k)=>bend(k/n))
      y.skin('oxide',{paint:i%3 ? bone : old,wear:.03,tone:.4+.3*random()})
      // One bone from root to tip, thick below and fine above.
      const lay = (every:number, sides:number) => y.sweep(ring(.72*size,sides),points.flatMap((o,k)=>{
        if(k%every && k!==n) return []
        const a = points[Math.max(0,k-1)], b = points[Math.min(n,k+1)], x = b[0]-a[0], h = b[1]-a[1], l = Math.hypot(x,h)
        return [{o,side:[0,0,1] as P3,up:[-h/l,x/l,0] as P3,k:1-.61*k/n}]
      }),false,true)
      y.near(()=>lay(1,9))
      y.far(()=>lay(3,5))
      const tip = points[n]
      bulb(y,[tip[0],tip[1]+.32,tip[2]],.16,i%2 ? lights.bulb : 0x7fe6ff,4.2,.02+.96*((i+2)/9%1))
      // Kelp hangs where the sea reached last.
      if(i%2) y.near(()=>{
        const p = points[8]
        for(let k=0;k<3;k++) {
          const o = (k-1)*.24, l = 1.2+1.4*random()
          y.skin('cloth',{paint:[0x55602a,0x7a6a28,0x3f5a34][k]})
          y.net([1,.5,0].map(f=>[[p[0]-side*.1,p[1]-l*f,p[2]+o-.10],[p[0]-side*.1,p[1]-l*f,p[2]+o+.12]] as P3[]),(a,b)=>[b*.22,a*l/2],{both:true,tones:a=>a===0 ? .8 : a===1 ? .4 : .004})
        }
      })
    }
  }

  // ——— What it stands on ———
  const middle = track.at((spec.start+end)/2), origin = middle.position.clone(), right = new T.Vector3(middle.right.x,0,middle.right.z).normalize()
  const site = standing(origin,right), here = new T.Vector3(), forward = new T.Vector3(right.z,0,-right.x)
  const local = (p:T.Vector3):P3 => { here.copy(p).sub(origin); return [here.dot(right),here.y,here.dot(forward)] }
  const floor = (x:number,s:number) => { site.point(x,0,s,here); return ground(here.x,here.z)-origin.y }
  const place = (s:number,x:number,h:number) => { const r = rowAt(s); return local(new T.Vector3().copy(r.position).addScaledVector(r.right,x).addScaledVector(r.up,h)) }
  y.space = site
  y.shade = ()=>1
  const probe = new T.Vector3()
  const free = (x:number,s:number,top:number) => {
    site.point(x,0,s,probe)
    return !rows.some(r=>{
      const dx = probe.x-r.position.x, dz = probe.z-r.position.z, flat = Math.hypot(r.right.x,r.right.z)
      return Math.abs(dx*r.forward.x+dz*r.forward.z)<=step && Math.abs(dx*r.right.x+dz*r.right.z)/flat<half+1 && r.position.y-origin.y<top-1 && r.position.y-origin.y>floor(x,s)-.5
    })
  }
  const trunk = (a:P3,b:P3,r:number) => {
    y.skin('oxide',{paint:random()<.4 ? 0xcfc6b2 : 0xa89e8c,wear:.08,tone:.3+.5*random()})
    y.near(()=>{ y.tube(a,b,r,11,.78,3) })
    y.far(()=>y.tube(a,b,r,5,.78))
  }
  // Pairs of trunks under the ways up and down.
  yield
  for(let s=8;s<long-8;s+=7) {
    yield
    if(inRing(s) || ribbon.clear(s)<1.5) continue
    for(const side of [-1,1]) {
      const head = place(s,side*(half-.9),-.3), x = head[0]+side*(.5+.10*ribbon.clear(s)), f = floor(x,head[2]+.6)
      if(!free(x,head[2]+.6,head[1])) continue
      trunk([x,f-.4,head[2]+.6],head,.34+.02*ribbon.clear(s))
      if(ribbon.clear(s)>3.4) trunk([x+side*2.2,f-.4,head[2]-2.0],place(s,side*(half-.6),-.7),.26)
      for(let k=0;k<3;k++) { y.skin('stone',{tone:random()}); y.stone([x+(random()-.5)*1.8,f+.1,head[2]+(random()-.5)*2.2],[1.0+random(),.8+.6*random(),1.0+random()],random()*3) }
    }
  }
  // Under the ring four great trees lean together on each side.
  yield
  for(const side of [-1,1]) {
    yield
    const s = side<0 ? from+(to-from)*.30 : from+(to-from)*.70
    for(const [out,along,at] of [[3.4,-7,-.9],[6.2,2.5,-1.6],[4.0,10,-1.1],[9.5,-2,-3.0]] as const) {
      const head = place(s,side*(half+.6),at), x = head[0]+side*out, z = head[2]+along, f = floor(x,z)
      if(!free(x,z,head[1])) continue
      trunk([x,f-.6,z],head,.62)
      for(let k=0;k<5;k++) { y.skin('stone',{tone:random()}); y.stone([x+(random()-.5)*3.4,f+.15,z+(random()-.5)*3.4],[1.2+1.6*random(),.9+1.1*random(),1.2+1.6*random()],random()*3) }
    }
    const lamp = place(s,side*(half+1.4),-1.2)
    flood(y,lamp,-side,lights.white,3)
  }

  // ——— The tail ———
  // Beyond the ring the spine comes out of the ground once more and ends in the flukes, high over the shore.
  {
    const root = place(long-16,half+15,0), f = floor(root[0],root[2]), n = 11
    const at = (k:number):P3 => { const q = k/n; return [root[0]+2.6*Math.sin(q*2.2)-1.2*q,f-1.2+21*Math.pow(q,.92),root[2]+9*q*q-4*q] }
    for(let k=0;k<n;k++) {
      const a = at(k), b = at(k+.72), r = 1.55-.95*k/n
      y.skin('oxide',{paint:k%3===1 ? old : bone,wear:.03,tone:.4+.3*random()})
      y.near(()=>{ y.tube(a,b,r,14,.94,2); for(const e of [a,b]) y.tube([e[0],e[1]-.12,e[2]],[e[0],e[1]+.12,e[2]],r*1.22,14) })
      y.far(()=>y.tube(a,b,r*1.1,6,.94))
      for(const side of [-1,1]) y.member([a[0]+side*r*.7,(a[1]+b[1])/2,a[2]],[a[0]+side*r*2.5,(a[1]+b[1])/2-.5,a[2]+.2],bar(.24,.95*r),{up:[0,1,0],taper:.6,caps:y.detail})
    }
    const top = at(n)
    for(const side of [-1,1]) {
      const blade = (off:number) => Array.from({length:y.detail ? 13 : 7},(_,i,)=>{
        const u = i/(y.detail ? 12 : 6), lead = 3.1*Math.sin(u*1.9)-1.0*u*u, deep = 3.7*Math.pow(1-u,.8)+.12
        return [0,.5,1].map(v=>[top[0]+side*10.5*u,top[1]+.4+lead-deep*v+(v===1 ? .7*Math.sin(u*Math.PI)*(1-u) : 0),top[2]+off*(1-Math.abs(2*v-1))*(1-.7*u)] as P3)
      })
      y.skin('board',{paint:0xe9dfc6,wear:.3,tone:.5})
      for(const off of [-.42,.42]) y.net(blade(off),(i,j)=>[i*.8,j*1.6],{both:true})
      for(let k=0;k<9;k++) { const u = (k+.5)/9; bulb(y,[top[0]+side*10.5*u,top[1]+.75+3.1*Math.sin(u*1.9)-u*u,top[2]],.15,k%2 ? lights.bulb : lights.cyan,4,.02+.96*(k/9)) }
    }
    for(let k=0;k<9;k++) { y.skin('stone',{tone:random()}); y.stone([root[0]+(random()-.5)*6,f+.2,root[2]+(random()-.5)*5],[1.4+1.8*random(),1.1+random(),1.4+1.8*random()],random()*3) }
    flood(y,[root[0]-4,f+.6,root[2]-5],1,lights.white,3)
  }

  // ——— The jaw bones ———
  const door = track.at(spec.start+5), gate = standing(door.position,door.right), base = door.position.y
  const low = (x:number,s:number) => { gate.point(x,0,s,here); return ground(here.x,here.z)-base }
  y.space = gate
  yield
  for(const [s0,size] of [[0,1],[-34,.62]] as const) for(const side of [-1,1]) {
    yield
    const foot = side*(half+2.8*size+.4), n = 20, f0 = low(foot,s0)-.6
    // The road falls away under the first pair, so each stands on its own ground.
    const at = (f:number):P3 => {
      const a = f*Math.PI*.5
      return [foot+side*2.6*size*Math.sin(f*Math.PI)-(foot-side*.55)*Math.pow(Math.sin(a),2.2),f0+(18.5*size+7*(1-size))*Math.pow(Math.sin(a*.98),1.0)*(1-.03*f),s0+1.6*Math.sin(f*3)*size]
    }
    y.skin('oxide',{paint:bone,wear:.025,tone:.6})
    // One bone from the ground to its tip.
    const lay = (steps:number, sides:number) => y.sweep(ring(size,sides),Array.from({length:steps+1},(_,k)=>{
      const f = k/steps, a = at(Math.max(0,f-.02)), b = at(Math.min(1,f+.02)), x = b[0]-a[0], h = b[1]-a[1], l = Math.hypot(x,h)
      return {o:at(f),side:[0,0,1] as P3,up:[-h/l,x/l,0] as P3,k:1.05-.55*f+.35*Math.sin(f*Math.PI)}
    }),false,true)
    y.near(()=>lay(n,14))
    y.far(()=>lay(7,6))
    for(let k=1;k<n;k++) { const p = at(k/n); bulb(y,[p[0]-side*.9*size,p[1]-.2,p[2]-.75*size],.13,k%2 ? lights.bulb : lights.cyan,4,.02+.96*(k/9%1)) }
    y.skin('stone',{tone:.4})
    for(let k=0;k<7;k++) y.stone([foot+(random()-.5)*4*size,f0+.8,s0+(random()-.5)*3.6*size],[1.4*size+random(),1.0+random(),1.4*size+random()],random()*3)
  }
  // The skull lies beside the way in and looks at whoever comes.
  {
    const side = -1, x = side*(half+9.5), f = low(x,4)
    y.skin('oxide',{paint:old,wear:.03,tone:.6})
    const cross = (k:number) => { const t = k/12, w = 3.6*(1-.80*t)+.25, h = 2.5*(1-.66*t)+.2; return {o:[x+1.4*Math.sin(t*2),f+h*.75,2-13*t] as P3,w,h} }
    const sides = y.detail ? 14 : 7
    y.net(Array.from({length:sides+1},(_,j)=>Array.from({length:13},(_,k)=>{ const {o,w,h} = cross(k), a = 2*Math.PI*j/sides; return [o[0]+w*Math.cos(a),o[1]+h*Math.sin(a)*(Math.sin(a)>0 ? 1 : .55),o[2]] as P3 })),(j,k)=>[k,j*.6],{both:true})
    y.skin('oxide',{paint:dark,wear:.05,tone:.2})
    for(const e of [-1,1]) y.lathe([x+e*2.7,f+2.7,.2],[[.02,-.5],[.7,-.35],[.95,0],[.7,.35],[.02,.5]],12,{axis:'x'})
  }
  // Flags on bent poles by the shore.
  yield
  for(const side of [-1,1]) {
    yield
    const x = side*(half+5.4), f = low(x,-7)
    y.skin('oxide',{paint:0xcfc6b2,wear:.1})
    y.tube([x,f-.3,-7],[x+side*.5,f+9.5,-7],.14,y.detail ? 8 : 4,.5)
    flag(y,[x+side*.5,f+7.2,-7],3.4,2.2,side,side<0 ? cuts.iceland : cuts.crew)
  }
  return {yard:y,half,long,rows,step,ribbon,from,to}
}
/** The same, whole. */
export const buildWhale = (...plan:Parameters<typeof whaleSteps>) => drain(whaleSteps(...plan))
