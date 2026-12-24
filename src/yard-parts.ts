import { angle, bar, ring, type P2, type P3, type Yard } from './yard-kit'

// Things the yard puts together more than once: lattice masts, flags on
// their halyards, strings of pennants, boards of lights, tyres, guy wires.
// All take places in the space the yard stands in at the time.

/** Paint as it comes out of the tins in the shed (sRGB). */
export const paints = {
  oxide:0x9c3a2a, red:0xc92f22, amber:0xf2b01a, blue:0x1f4f86, sea:0x2f7f86, green:0x3f8a4c, white:0xf2eee5,
  buoy:0xf26a1b, ink:0x15191e, galvanised:0x9aa3a8, creosote:0x4a3b30,
} as const
/** Light as it comes out of the bulbs. */
export const lights = { bulb:0xffb45c, amber:0xff9a1f, white:0xffe9c8, red:0xff2a1a, green:0x46ff8a, cyan:0x5de8ee } as const

const mixed = (p:P3,q:P3,f:number):P3 => [p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f]

/** A square lattice mast in bands of two paints. */
export function mast(y:Yard, x:number, s:number, foot:number, top:number, {w=.46,first=paints.red as number,second=paints.white as number,taper=.7} = {}) {
  const high = top-foot, bands = Math.max(3,Math.round(high/1.7)), corners = [[-1,-1],[1,-1],[1,1],[-1,1]]
  const at = (c:number,f:number):P3 => {
    const [i,j] = corners[c%4], k = w/2*(1-(1-taper)*f)
    return [x+i*k,foot+high*f,s+j*k]
  }
  for(let b=0;b<bands;b++) {
    const f = b/bands, g = (b+1)/bands
    y.skin('oxide',{paint:b%2 ? second : first,wear:.08+.16*y.random()})
    y.near(()=>{
      for(let c=0;c<4;c++) {
        y.member(at(c,f),at(c,g),angle(.07,.07,.012),{up:[1,0,0],caps:false})
        y.tube(at(c,f),at(c+1,(f+g)/2),.015,5)
        y.tube(at(c+1,(f+g)/2),at(c,g),.015,5)
        y.member(at(c,g),at(c+1,g),bar(.04,.04),{caps:false})
      }
    })
    y.far(()=>{
      for(let c=0;c<4;c++) y.tube(at(c,f),at(c,g),.045,3)
      for(const c of [0,2]) y.tube(at(c,f),at(c+1,g),.028,3)
    })
  }
}

/** A lattice leg between any two places: four angles and zigzag bracing. */
export function lattice(y:Yard, from:P3, to:P3, wide:number, paint:number, {wear=.12,bay=wide*1.5,tip=.6} = {}) {
  const d:P3 = [to[0]-from[0],to[1]-from[1],to[2]-from[2]], l = Math.hypot(d[0],d[1],d[2]), n = Math.max(2,Math.round(l/bay))
  // Two directions square to the leg.
  const flat = Math.hypot(d[0],d[2]), a:P3 = flat>.05*l ? [-d[2]/flat,0,d[0]/flat] : [1,0,0], e:P3 = [d[0]/l,d[1]/l,d[2]/l]
  const b:P3 = [a[1]*e[2]-a[2]*e[1],a[2]*e[0]-a[0]*e[2],a[0]*e[1]-a[1]*e[0]], corners = [[-1,-1],[1,-1],[1,1],[-1,1]]
  const at = (c:number,f:number):P3 => {
    const [i,j] = corners[c%4], k = wide/2*(1-(1-tip)*Math.abs(2*f-1)), p = mixed(from,to,f)
    return [p[0]+k*(i*a[0]+j*b[0]),p[1]+k*(i*a[1]+j*b[1]),p[2]+k*(i*a[2]+j*b[2])]
  }
  y.skin('oxide',{paint,wear,tone:.5})
  y.near(()=>{
    for(let k=0;k<n;k++) for(let c=0;c<4;c++) {
      y.member(at(c,k/n),at(c,(k+1)/n),angle(wide*.13,wide*.13,wide*.022),{caps:false})
      y.member(at(c,k/n),at(c+1,(k+1)/n),bar(wide*.06,wide*.06),{caps:false})
      if(k) y.member(at(c,k/n),at(c+1,k/n),bar(wide*.06,wide*.06),{caps:false})
    }
  })
  y.far(()=>{
    const m = Math.max(2,Math.round(n/2))
    for(let k=0;k<m;k++) {
      for(let c=0;c<4;c++) y.tube(at(c,k/m),at(c,(k+1)/m),wide*.08,3)
      for(const c of [0,2]) y.tube(at(c+k%2,k/m),at(c+1+k%2,(k+1)/m),wide*.05,3)
    }
  })
}

type Cut = { cols:readonly number[], rows:readonly number[], dye:(c:number,r:number)=>number }
const even = (n:number) => Array.from({length:n+1},(_,i)=>i/n)
export const cuts = {
  /** Blue, a white cross and a red one inside it. */
  iceland: {
    cols:[0,7,8,10,11,14.5,18,21.5,25].map(v=>v/25), rows:[0,7,8,10,11,18].map(v=>v/18),
    dye:(c,r)=>c===2 || r===2 ? 0xd72828 : c===1 || c===3 || r===1 || r===3 ? 0xf7fafc : 0x02529c,
  },
  chequers: { cols:even(7), rows:even(5), dye:(c,r)=>(c+r)%2 ? 0xf7fafc : 0x12161b },
  /** Orange and white, as the marker flags of the road crew. */
  crew: { cols:even(4), rows:even(3), dye:(c,r)=>(c+r)%2 ? 0xf7fafc : 0xf26a1b },
} satisfies Record<string,Cut>

/** A flag tied along a pole: at is its lower corner on the pole, way the side it flies to. */
export function flag(y:Yard, at:P3, w:number, h:number, way:number, {cols,rows,dye}:Cut) {
  for(let r=0;r<rows.length-1;r++) for(let c=0;c<cols.length-1;c++) {
    y.skin('cloth',{paint:dye(c,rows.length-2-r)})
    const place = (i:number,j:number):P3 => {
      const f = cols[c+j]
      // It hangs a little towards its free end.
      return [at[0]+way*w*f,at[1]+h*rows[r+i]-.10*h*f*f,at[2]+.05*w*Math.sin(f*7)]
    }
    y.net([[place(0,0),place(0,1)],[place(1,0),place(1,1)]],(i,j)=>[w*cols[c+j],h*rows[r+i]],{both:true,tones:(_i,j)=>cols[c+j]*.96})
  }
}

/** A line of pennants between two points. */
export function pennants(y:Yard, from:P3, to:P3, sag:number, count:number, dyes:readonly number[]) {
  const at = (f:number):P3 => { const p = mixed(from,to,f); return [p[0],p[1]-sag*4*f*(1-f),p[2]] }
  y.skin('rope',{paint:0xe8e2d2})
  y.near(()=>y.pipe(Array.from({length:17},(_,i)=>at(i/16)),.012,4))
  const wide = Math.hypot(to[0]-from[0],to[2]-from[2])/count
  for(let i=0;i<count;i++) {
    y.skin('cloth',{paint:dyes[i%dyes.length]})
    const p = at((i+.12)/count), q = at((i+.88)/count), m = at((i+.5)/count), drop = wide*.92
    const row = (f:number):P3[] => [p,q].map(e=>{ const t = mixed(e,m,f*.97); return [t[0],t[1]-drop*f,t[2]+.12*f] as P3 })
    y.near(()=>y.net([row(1),row(.5),row(0)],(a,b)=>[b*wide,(2-a)*drop/2],{both:true,tones:a=>a===0 ? .55 : a===1 ? .26 : .004}))
    y.far(()=>y.net([row(1),row(0)],(a,b)=>[b*wide,(1-a)*drop],{both:true,tones:a=>a===0 ? .55 : .004}))
  }
}

/** A steel cabinet with a board of lights in its face. at is the middle of its foot; way -1 looks back at who comes. A picture (4 and up) fills the height of the glass. */
export function board(y:Yard, at:P3, w:number, h:number, hex:number, kind:number, way = -1) {
  const [x,b,s] = at, deep = .20
  y.skin('oxide',{paint:paints.ink,wear:.10})
  y.box([x,b+h/2,s-way*deep/2],[w+.16,h+.16,deep])
  // A lip round the glass keeps the sun off.
  y.near(()=>{
    for(const i of [-1,1]) y.box([x+i*(w/2+.05),b+h/2,s+way*.05],[.05,h+.15,.12])
    y.box([x,b+h+.05,s+way*.09],[w+.15,.05,.20]); y.box([x,b-.05,s+way*.05],[w+.15,.05,.12])
    y.skin('zinc')
    for(let i=0;i<9;i++) y.box([x,b+h*(i+.5)/9,s-way*(deep+.03)],[w*.8,.02,.07])
  })
  y.led(hex,kind)
  const e = s+way*.012, l = x+way*w/2, r = x-way*w/2
  const k = kind<4 ? w/2 : w/h, v = kind<4 ? [0,h] : [-1,1]
  y.quad([l,b,e],[r,b,e],[r,b+h,e],[l,b+h,e],[[-k,v[0]],[k,v[0]],[k,v[1]],[-k,v[1]]])
}

/** A worn tyre, lying (axis y) or hung (x, s). */
export function tyre(y:Yard, at:P3, radius:number, wide:number, axis:'x'|'y'|'s' = 'y', paint?:number) {
  const k = wide/2, hole = radius*.56
  y.skin('tyre',paint===undefined ? {} : {paint,wear:.1})
  y.near(()=>y.lathe(at,[[hole*1.12,-k*.3],[hole,-k*.72],[radius*.80,-k],[radius*.96,-k*.78],[radius,-k*.45],[radius,k*.45],[radius*.96,k*.78],[radius*.80,k],[hole,k*.72],[hole*1.12,k*.3]],18,{axis}))
  y.far(()=>y.lathe(at,axis==='y' ? [[radius,-k*.9],[radius,k*.8],[hole,k*.7]] : [[hole,-k*.7],[radius,-k*.8],[radius,k*.8],[hole,k*.7]],7,{axis}))
}

/** A wire from a mast to its anchor, with a bottle screw, and the block of concrete that holds it. */
export function guy(y:Yard, from:P3, to:P3) {
  y.near(()=>{
    y.skin('zinc')
    y.tube(from,to,.014,4)
    y.tube(mixed(from,to,.90),mixed(from,to,.955),.034,6)
    y.skin('concrete')
    y.box([to[0],to[1]-.06,to[2]],[.7,.42,.7],'b')
  })
}

/** A light in a wire cage or bare on its socket. Phase runs a chase, 0 burns steadily. */
export function bulb(y:Yard, at:P3, radius:number, hex:number, strength:number, phase = 0) {
  y.lamp(hex,strength,phase)
  y.near(()=>y.lathe(at,[[.01,-radius],[radius*.75,-radius*.6],[radius,0],[radius*.72,radius*.66],[.01,radius]],8))
  y.far(()=>{
    const [x,h,s] = at, r = radius*1.1
    y.quad([x-r,h,s],[x,h-r,s],[x+r,h,s],[x,h+r,s])
    y.quad([x+r,h,s],[x,h-r,s],[x-r,h,s],[x,h+r,s])
  })
}

/** A floodlight on its bracket, turned to face way along s and down. */
export function flood(y:Yard, at:P3, way:number, hex:number = lights.white, strength = 3) {
  const [x,b,s] = at, w = .34, h = .26
  y.skin('oxide',{paint:paints.ink,wear:.12})
  y.member([x,b,s-way*.02],[x,b-.07,s+way*.16],bar(2*w,2*h),{taper:1.1})
  y.lamp(hex,strength)
  const e = s+way*.175, d = way*.10, l = x+way*w*.94, r = x-way*w*.94
  y.quad([l,b-.07-h*.94,e-d],[r,b-.07-h*.94,e-d],[r,b-.07+h*.94,e+d*.6],[l,b-.07+h*.94,e+d*.6])
}

/** A wall of unmortared stones. It runs along s with its outer face at x, or across the road with its face at that s; side is where it looks. */
export function dryWall(y:Yard, face:number, side:number, u0:number, u1:number, foot:(u:number)=>number, top:(u:number)=>number,
    {thick=.46, pitch=.19, long=.30, batter=0, axis='s' as 's'|'x'} = {}) {
  const at = (u:number,h:number,deep:number):P3 => axis==='s' ? [face-side*deep,h,u] : [u,h,face-side*deep]
  y.near(()=>{
    for(let row=0;row<40;row++) {
      let laid = false
      for(let u=u0+(row%2 ? -.12 : 0);u<u1;) {
        const run = long*(1+1.15*y.random()), high = pitch*(1.02+.16*y.random()), m = u+run/2, low = foot(m)+row*pitch, up = top(m)
        if(low+high*.6<up) {
          laid = true
          const last = low+pitch+high*.6>=up, deep = last ? thick*1.12 : thick*(.86+.2*y.random()), tall = last ? up-low+.02 : high*1.12
          y.skin('stone',{tone:y.random()})
          y.stone(at(m,low+tall/2,thick/2-.02+(y.random()-.5)*.07*pitch/.19-batter*(up-low)),axis==='s' ? [deep,tall,run*1.10] : [run*1.10,tall,deep],(y.random()-.5)*.16)
        }
        u += run*.97
      }
      if(!laid) break
    }
  })
  y.far(()=>{
    y.skin('stone')
    const n = Math.max(2,Math.round((u1-u0)/2.5)), cut = (i:number) => u0+(u1-u0)*i/n
    for(let i=0;i<n;i++) {
      const a = cut(i), b = cut(i+1), [p,q] = (side>0)===(axis==='s') ? [a,b] : [b,a], out = (u:number) => -batter*(top(u)-foot(u))
      y.quad(at(p,foot(p),out(p)),at(q,foot(q),out(q)),at(q,top(q),0),at(p,top(p),0))
      if(axis==='x') continue
      const [l,r] = side>0 ? [thick,0] : [0,thick]
      y.quad(at(a,top(a),l),at(a,top(a),r),at(b,top(b),r),at(b,top(b),l))
    }
  })
}

/** A plank sign with three painted chevrons and a row of bulbs running round it. */
export function sign(y:Yard, at:P3, w:number, h:number) {
  const [x,b,s] = at
  y.near(()=>{ for(let i=0;i<4;i++) {
    y.skin('board',{paint:paints.white,wear:.26})
    y.box([x+w*((i+.5)/4-.5),b+h/2+(y.random()-.5)*.05,s],[w/4-.008,h,.045])
  } })
  y.far(()=>{ y.skin('board',{paint:paints.white,wear:.26}); y.box([x,b+h/2,s],[w,h,.045],'bt') })
  y.skin('sleeper')
  for(const f of [.16,.84]) y.box([x,b+h*f,s+.06],[w+.1,.12,.08])
  y.film(paints.buoy)
  const a = w*.36, k = w*.30, t = h*.13, e = s-.030
  for(let i=0;i<3;i++) {
    const c = b+h*(.10+.29*i)
    y.quad([x-a,c,e],[x,c+k,e],[x,c+k+t,e],[x-a,c+t,e])
    y.quad([x,c+k,e],[x+a,c,e],[x+a,c+t,e],[x,c+k+t,e])
  }
  const around = 2*(w+h), n = Math.round(around/.42)
  for(let i=0;i<n;i++) {
    let u = around*i/n
    const p:P3 = u<h ? [x-w/2+.07,b+u,s-.05] : (u-=h)<w ? [x-w/2+u,b+h-.07,s-.05] : (u-=w)<h ? [x+w/2-.07,b+h-u,s-.05] : [x+w/2-(u-h),b+.07,s-.05]
    if(i%2 || y.detail) bulb(y,p,.042,lights.bulb,3,.02+.96*(i/n*3%1))
  }
}

/** A shipping container on its base, long axis along s or across the road, its doors at the near end. */
export function container(y:Yard, cx:number, base:number, cs:number, along:'x'|'s', paint:number, long = 6.06, high = 2.44, wide = 2.44) {
  const L = long/2, W = wide/2
  // Turned, not mirrored, so every face keeps its front.
  const m = (a:number,h:number,b:number):P3 => along==='x' ? [cx+a,base+h,cs+b] : [cx-b,base+h,cs+a]
  const block = (a:number,h:number,b:number,sa:number,sh:number,sb:number,skip = '') => {
    const p = m(a,h,b)
    y.box(p,along==='x' ? [sa,sh,sb] : [sb,sh,sa],skip)
  }
  const wall = (from:P3,to:P3,h0:number,h1:number,u = 0) => {
    const v = u+Math.hypot(to[0]-from[0],to[2]-from[2])
    y.quad([from[0],base+h0,from[2]],[to[0],base+h0,to[2]],[to[0],base+h1,to[2]],[from[0],base+h1,from[2]],[[u,h0],[v,h0],[v,h1],[u,h1]])
  }
  y.skin('oxide',{paint,wear:.042,tone:.5})
  // Water stands on the bottom rail and under the roof's edge.
  y.weathered((_x,h)=>h-base<.5 ? 2.4 : .3,()=>y.near(()=>{
    // Pressed walls: flat, slope, flat, slope, thirty centimetres to a wave.
    const waves = (n:number,at:(f:number,d:number)=>P3) => {
      const cut = [0,.26,.5,.76,1], deep = [0,0,.036,.036,0]
      for(let i=0;i<n;i++) for(let k=0;k<4;k++) wall(at((i+cut[k])/n,deep[k]),at((i+cut[k+1])/n,deep[k+1]),.16,high-.12,(i+cut[k])*.31)
    }
    const n = Math.round((long-.3)/.29), e = Math.round((wide-.3)/.27), l = L-.13, w = W-.13
    waves(n,(f,d)=>m(-l+2*l*f,0,-W+.03+d))
    waves(n,(f,d)=>m(l-2*l*f,0,W-.03-d))
    waves(e,(f,d)=>m(L-.03-d,0,-w+2*w*f))
    // Doors with their bars.
    wall(m(-L+.04,0,w),m(-L+.04,0,.012),.16,high-.12)
    wall(m(-L+.04,0,-.012),m(-L+.04,0,-w),.16,high-.12)
    y.skin('zinc',{tone:.5})
    for(const b of [-.86,-.32,.32,.86]) {
      y.tube(m(-L-.0,.22,b*W),m(-L-.0,high-.2,b*W),.019,6)
      block(-L-.0,.95,b*W-.08,.03,.035,.24)
      for(const h of [.3,1.5,high-.35]) block(-L+.01,h,b*W,.05,.06,.10)
    }
    y.skin('oxide',{paint,wear:.10,tone:.45})
    for(const a of [-1,1]) for(const b of [-1,1]) block(a*(L-.07),high/2,b*(W-.07),.14,high-.2,.14)
    for(const b of [-1,1]) for(const h of [.08,high-.06]) block(0,h,b*(W-.05),long-.3,h<1 ? .15 : .12,.10)
    for(const a of [-1,1]) for(const h of [.08,high-.06]) block(a*(L-.05),h,0,.10,h<1 ? .15 : .12,wide-.3)
    y.skin('zinc',{tone:.25})
    for(const a of [-1,1]) for(const b of [-1,1]) for(const h of [.06,high-.06]) block(a*(L-.08),h,b*(W-.08),.18,.125,.18)
    y.skin('oxide',{paint,wear:.22,tone:.55})
    block(0,high-.05,0,long-.2,.03,wide-.2,'b')
  }))
  y.far(()=>block(0,high/2,0,long,high,wide,'b'))
}

/** Railway sleepers stacked crosswise. */
export function crib(y:Yard, x:number, s:number, foot:number, top:number, wide = 2.2) {
  const n = Math.max(1,Math.round((top-foot)/.17)), h = (top-foot)/n
  y.near(()=>{
    for(let i=0;i<n;i++) for(const o of [-1,0,1]) {
      y.skin('sleeper')
      const at = o*(wide/2-.16)+(y.random()-.5)*.06, e = (y.random()-.5)*.08, m = foot+(i+.5)*h
      if(i%2) y.box([x+at,m,s+e],[.25,h-.01,wide]); else y.box([x+e,m,s+at],[wide,h-.01,.25])
    }
  })
  y.far(()=>{ y.skin('sleeper'); y.box([x,(foot+top)/2,s],[wide,top-foot,wide],'tb') })
}

/** A round bale in its wrap, rolled along s or across. */
export function bale(y:Yard, x:number, foot:number, s:number, axis:'x'|'s', paint:number, radius = .60, wide = 1.2) {
  const k = wide/2
  // Stretched film, tight and a little glossy.
  y.skin('oxide',{paint})
  y.near(()=>y.lathe([x,foot+radius,s],[[.01,-k*.94],[radius*.34,-k*.97],[radius*.70,-k*1.0],[radius*.92,-k*.94],[radius*1.0,-k*.80],[radius*1.01,-k*.3],[radius*.99,k*.3],
    [radius*1.0,k*.80],[radius*.92,k*.94],[radius*.70,k*1.0],[radius*.34,k*.97],[.01,k*.94]],18,{axis}))
  y.far(()=>y.lathe([x,foot+radius,s],[[.01,-k],[radius,-k*.94],[radius,k*.94],[.01,k]],7,{axis,smooth:false}))
}

/** Outline of a round bar or pipe, for whoever sweeps one along a path. */
export const round = (radius:number,sides = 6):P2[] => ring(radius,sides)
