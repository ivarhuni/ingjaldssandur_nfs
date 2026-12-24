import * as T from 'three'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import type { BadgeMotif } from './course-cards'
import type { SkyLight } from './sky'

// The prizes of the road and of the ramps, as things that could be picked up
// and carried home: a steel-rimmed shield, a cut star, a brass cog, a small
// farmhouse with its windows lit. Every one is built of closed parts, so what
// a car runs into comes apart into them and falls on the gravel.

export interface Finish { hex:number, rough:number, metal?:number, glow?:number, dyed?:boolean }
type XY = readonly [number,number]
const tau = Math.PI*2

const steel:Finish = {hex:0xdfe6ea,rough:.28,metal:.9}, brass:Finish = {hex:0xffc24a,rough:.33,metal:.82,glow:.06}
const ink:Finish = {hex:0x14233b,rough:.34}, white:Finish = {hex:0xf7f2e6,rough:.32}, dyed:Finish = {hex:0xffffff,rough:.2,dyed:true}
const lamp:Finish = {hex:0xffffff,rough:.15,dyed:true,glow:1.5}, warm:Finish = {hex:0xffc36a,rough:.3,glow:2.1}
const grass:Finish = {hex:0x5f8f35,rough:.9}, soil:Finish = {hex:0x5a4030,rough:.95}, stone:Finish = {hex:0x6f726f,rough:.9}
const tone = (hex:number,rough = .34,metal = 0,glow = 0):Finish => ({hex,rough,metal,glow})

/** Gathers closed parts into one geometry. */
class Forge {
  private readonly position:number[] = []
  private readonly normal:number[] = []
  private readonly paint:number[] = []
  private readonly make:number[] = []
  private readonly piece:number[] = []
  private readonly rim:number[] = []
  private from = 0
  private parts = 0
  private kind = 1
  private readonly tint = new T.Color()

  /** What follows breaks off as one part, and belongs to this prize. */
  part(kind = this.kind) {
    const p = this.position, n = p.length/3-this.from
    if(n) {
      const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity]
      for(let i=this.from*3;i<p.length;i++) { const a = i%3; lo[a] = Math.min(lo[a],p[i]); hi[a] = Math.max(hi[a],p[i]) }
      const lot = (++this.parts*.61803)%1
      for(let i=0;i<n;i++) { this.piece.push((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,lot); this.rim.push(this.kind) }
      this.from = p.length/3
    }
    this.kind = kind
    return this
  }
  add(source:T.BufferGeometry,{hex,rough,metal = 0,glow = 0,dyed = false}:Finish) {
    const g = source.index ? source.toNonIndexed() : source
    const {position,normal} = g.attributes, {r,g:green,b} = this.tint.setHex(hex)
    const [a,s,t] = [new T.Vector3(),new T.Vector3(),new T.Vector3()]
    for(let i=0;i<position.count;i++) {
      // A fan meets in one point at a hub or a pole: leave its empty corners out.
      if(i%3===0) {
        a.fromBufferAttribute(position,i)
        s.fromBufferAttribute(position,i+1).sub(a)
        t.fromBufferAttribute(position,i+2).sub(a)
        if(s.cross(t).lengthSq()<1e-14) { i += 2; continue }
      }
      this.position.push(position.getX(i),position.getY(i),position.getZ(i))
      this.normal.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      this.paint.push(r,green,b,dyed ? 1 : 0)
      this.make.push(rough,metal,glow)
    }
    return this
  }
  /** Takes over what another forge made. */
  join(g:T.BufferGeometry) {
    const {position,normal,paint,make} = g.attributes
    this.position.push(...position.array)
    this.normal.push(...normal.array)
    this.paint.push(...paint.array)
    this.make.push(...make.array)
    return this
  }
  box(f:Finish,x:number,y:number,z:number,w:number,h:number,d:number,turn = 0) {
    return this.add(new T.BoxGeometry(w,h,d).rotateZ(turn).translate(x,y,z),f)
  }
  drum(f:Finish,x:number,y:number,z:number,top:number,foot:number,h:number,sides = 20) {
    return this.add(new T.CylinderGeometry(top,foot,h,sides).translate(x,y,z),f)
  }
  /** A turned part about the axis that looks at the driver. */
  turned(f:Finish,outline:XY[],sides:number) {
    return this.add(new T.LatheGeometry(outline.map(([r,z])=>new T.Vector2(r,z)),sides).rotateX(Math.PI/2),f)
  }
  /** Flat faces through these corners, counter-clockwise from outside. */
  face(f:Finish,...corners:(readonly [number,number,number])[]) {
    const p:number[] = []
    for(let i=2;i<corners.length;i++) p.push(...corners[0],...corners[i-1],...corners[i])
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    fastNormals(g)
    return this.add(g,f)
  }
  plate(f:Finish,outline:XY[],thick:number,bevel = .03,z = 0) {
    const g = new T.ExtrudeGeometry(new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y))),
      {depth:thick-2*bevel,bevelSize:bevel,bevelOffset:-bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:8})
    return this.add(g.translate(0,0,z-thick/2+bevel),f)
  }
  /**
   * A slice of a disc whose edge is any outline, the same on both faces. The
   * profile runs from the edge to the hub as [share of the way out, half the
   * thickness, finish up to the next step].
   */
  slice(edge:readonly XY[],profile:readonly (readonly [number,number,Finish])[],faceted = false,raise?:readonly number[]) {
    const n = edge.length, at = (i:number,k:number,s:number) => {
      const [share,z] = profile[k], [x,y] = edge[i]
      return [x*share,y*share,s*z*(1+(raise?.[i] ?? 0)*share)] as const
    }
    let k = 0
    while(k<profile.length-1) {
      // Steps of one finish run into each other, unless they are cut flat.
      let last = k+1
      while(!faceted && last<profile.length-1 && profile[last][2]===profile[k][2]) last++
      for(const s of [1,-1]) {
        const p:number[] = [], index:number[] = []
        for(let a=k;a<=last;a++) for(let i=0;i<n;i++) p.push(...at(i,a,s))
        for(let a=0;a<last-k;a++) for(let i=0;i<n-1;i++) {
          const o = a*n+i, u = o+n
          const quad = [o,o+1,u+1,o,u+1,u]
          if(s<0) quad.reverse()
          for(let j=0;j<6;j+=3) index.push(quad[j],quad[j+1],quad[j+2])
        }
        const g = new T.BufferGeometry()
        g.setAttribute('position',new T.Float32BufferAttribute(p,3))
        g.setIndex(index)
        const cut = faceted ? g.toNonIndexed() : g
        fastNormals(cut)
        this.add(cut,profile[k][2])
      }
      k = last
    }
    const back = profile[0][2]
    for(let i=0;i<n-1;i++) this.face(back,at(i,0,1),at(i,0,-1),at(i+1,0,-1),at(i+1,0,1))
    // The two cut sides only show once it has broken off.
    for(let a=0;a<profile.length-1;a++) {
      this.face(ink,at(0,a,1),at(0,a+1,1),at(0,a+1,-1),at(0,a,-1))
      this.face(ink,at(n-1,a,1),at(n-1,a,-1),at(n-1,a+1,-1),at(n-1,a+1,1))
    }
    return this
  }
  build() {
    this.part()
    const g = new T.BufferGeometry()
    const set = (name:string,a:number[],size:number) => g.setAttribute(name,new T.Float32BufferAttribute(a,size))
    set('position',this.position,3)
    set('normal',this.normal,3)
    set('paint',this.paint,4)
    set('make',this.make,3)
    set('piece',this.piece,4)
    set('rim',this.rim,1)
    return g
  }
}

const mirror = (f:(s:number)=>void) => { f(1); f(-1) }
const dotted = (points:XY[],every:number) => points.filter((_,i)=>i%every===0)

/** Blue on the left: a knight's shield that keeps you safe. */
function shield(p:Forge,fine:boolean) {
  const shape = new T.Shape()
  shape.moveTo(0,.93)
  shape.quadraticCurveTo(-.36,.70,-.80,.70)
  shape.bezierCurveTo(-.90,.02,-.62,-.62,0,-1)
  shape.bezierCurveTo(.62,-.62,.90,.02,.80,.70)
  shape.quadraticCurveTo(.36,.70,0,.93)
  const n = fine ? 48 : 24, edge = shape.getSpacedPoints(n).map(({x,y})=>[x,y] as const)
  for(let i=0;i<6;i++) {
    p.part(1)
    const run = edge.slice(i*n/6,(i+1)*n/6+1)
    p.slice(run,[[1.03,.075,steel],[1.0,.135,steel],[.88,.15,steel],[.85,.09,dyed],[.76,.135,dyed],[.52,.185,dyed],[.26,.215,dyed],[0,.225,dyed]])
    // Bolts through the rim.
    if(fine) for(const [x,y] of dotted(run.slice(2),4)) mirror(s=>p.add(new T.SphereGeometry(.034,7,4).scale(1,1,.7).translate(x*.94,y*.94,s*.145),steel))
  }
  p.part()
  // A white cross band and the lit boss.
  const bar = (w:number,h:number,y:number) => mirror(s=>p.add(new T.BoxGeometry(w,h,.05).translate(0,y,s*.205),white))
  bar(.15,1.42,-.06)
  bar(1.32,.15,.14)
  p.part()
  p.add(new T.TorusGeometry(.26,.055,fine ? 8 : 5,fine ? 24 : 12).scale(1,1,4.4).translate(0,.14,0),steel)
  p.add(new T.SphereGeometry(.24,fine ? 20 : 10,fine ? 12 : 6).scale(1,1,1.32).translate(0,.14,0),lamp)
}

/** Red on the right: a star to throw. */
function star(p:Forge) {
  for(let i=0;i<5;i++) {
    p.part(3)
    const a = Math.PI/2+i*tau/5, polar = (r:number,o:number):XY => [r*Math.cos(a+o),r*Math.sin(a+o)]
    p.slice([polar(.53,-tau/10),polar(1.03,-.045),polar(1.03,.045),polar(.53,tau/10)],
      [[1.02,.06,steel],[1,.10,steel],[.90,.135,dyed],[0,.36,dyed]],true)
  }
}

/** Gold in the middle: a cog with a flash of speed in it. */
function cog(p:Forge,fine:boolean) {
  const teeth = 10
  for(let i=0;i<5;i++) {
    p.part(2)
    const edge:XY[] = []
    for(let j=0;j<2;j++) for(const [at,r] of [[0,.77],[.10,.77],[.20,1.0],[.60,1.0],[.70,.77]]) {
      const a = (i*2+j+at)/teeth*tau
      edge.push([r*Math.cos(a),r*Math.sin(a)])
    }
    const a = (i*2+2)/teeth*tau
    edge.push([.77*Math.cos(a),.77*Math.sin(a)])
    p.slice(edge,[[1.02,.13,brass],[.96,.19,brass],[.80,.19,brass]],true)
  }
  const n = fine ? 40 : 20
  p.part()
  p.turned(brass,[[.80,-.10],[.80,-.19],[.64,-.19],[.60,-.15],[.60,.15],[.64,.19],[.80,.19],[.80,.10]].reverse() as unknown as XY[],n)
  p.turned(ink,[[0,-.13],[.61,-.13],[.61,.13],[0,.13]],n)
  p.part()
  const bolt:XY[] = [[.17,.58],[-.33,-.05],[-.05,-.05],[-.17,-.58],[.33,.09],[.04,.09]]
  p.plate({...lamp,glow:1.9},bolt,.38,.02)
}

/** The three prizes of a row in one geometry. rim says whose each corner is. */
export function pickupModels() {
  const p = new Forge(), fine = activeGraphics().model!=='low'
  shield(p,fine)
  cog(p,fine)
  star(p)
  return p.build()
}

// Little things of the valley for the five over a ramp, about two across.
const base = (p:Forge,w = .98,d = .72) => {
  p.add(new T.CylinderGeometry(1,.97,.10,24).scale(w,1,d).translate(0,-.72,0),grass)
  p.add(new T.CylinderGeometry(.965,.70,.22,24).scale(w,1,d).translate(0,-.88,0),soil)
}
const pane = (p:Forge,x:number,y:number,z:number,w:number,h:number) => {
  const s = Math.sign(z)
  p.box(white,x,y,z,w+.07,h+.07,.04)
  p.box(warm,x,y,z+s*.012,w,h,.04)
  p.box(white,x,y,z+s*.02,.022,h,.04)
}
const models:Record<BadgeMotif,(p:Forge)=>void> = {
  // White walls and a green hipped roof, as at Brekka: no chimney.
  roof(p) {
    base(p)
    p.box(stone,0,-.63,0,1.34,.10,.80)
    p.box(white,0,-.27,0,1.30,.66,.76)
    const a = .76, b = .49, y = .05, top = .60, r = .30
    const green = tone(0x1c8a52,.30,.25)
    p.box(tone(0x155f3c,.4),0,.035,0,2*a,.05,2*b)
    p.face(green,[-a,y,b],[a,y,b],[r,top,0],[-r,top,0])
    p.face(green,[a,y,-b],[-a,y,-b],[-r,top,0],[r,top,0])
    p.face(green,[a,y,b],[a,y,-b],[r,top,0])
    p.face(green,[-a,y,-b],[-a,y,b],[-r,top,0])
    // Standing seams, so that it is sheet and not cloth.
    const seam = tone(0x2ba567,.28,.3)
    for(let i=-7;i<=7;i++) mirror(s=>{
      const x = i*.10, end = Math.abs(x)<=r ? 1 : (a-Math.abs(x))/(a-r)
      if(end<.06) return
      const g = new T.BoxGeometry(.018,.02,Math.hypot(b,top-y)*end)
      p.add(g.rotateX(s*Math.atan2(top-y,b)).translate(x,y+(top-y)*end/2+.008,s*b*(1-end/2)),seam)
    })
    p.box(seam,0,top+.005,0,2*r,.035,.05)
    mirror(s=>{ for(const x of [-.46,.46]) pane(p,x,-.22,s*.38,.23,.27); pane(p,0,-.13,s*.38,.17,.17) })
    p.box(tone(0x7a2f22,.45),0,-.41,.385,.21,.36,.05)
    mirror(s=>{ p.box(white,s*.655,-.22,0,.03,.33,.29); p.box(warm,s*.665,-.22,0,.03,.26,.22) })
  },
  bunting(p) {
    const at = (u:number) => [u,.62-.42*(1-u*u)] as const
    const rope = new T.CatmullRomCurve3([-1,-.5,0,.5,1].map(u=>new T.Vector3(...at(u),0)))
    p.add(new T.TubeGeometry(rope,18,.035,7),tone(0xd9c9a2,.8))
    const cloth = [0xff4c25,0xf7f2e6,0x1f7fd0,0xffc61a]
    for(let i=0;i<4;i++) {
      const [x,y] = at(-.72+i*.48)
      p.plate(tone(cloth[i],.55),[[x-.215,y-.02],[x,y-.98],[x+.215,y-.02]],.13,.03)
      p.box(tone(i===1 ? 0x1f7fd0 : 0xf7f2e6,.5),x,y-.06,0,.44,.10,.15)
    }
    mirror(s=>p.add(new T.SphereGeometry(.085,12,8).translate(s,.62,0),brass))
  },
  shell(p) {
    const ribs = 9
    for(let i=0;i<ribs;i++) {
      const a = (i/ribs-.5)*2.5, b = ((i+1)/ribs-.5)*2.5, m = (a+b)/2
      const out = (t:number,r:number):XY => [r*Math.sin(t),r*Math.cos(t)]
      const reach = 1.52-.13*Math.abs(m)
      const g = new Forge()
      g.slice([out(b,reach*.95),out(m,reach),out(a,reach*.95)],[[1,.05,white],[.95,.12,tone(i%2 ? 0xff8f78 : 0xffe9da,.3)],[.62,.30,tone(i%2 ? 0xff7a62 : 0xffdccb,.3)],[.22,.22,tone(0xf0674f,.35)],[0,.10,tone(0xf0674f,.35)]],true,[0,.42,0])
      const cut = g.build().translate(0,-.72,0)
      p.join(cut)
    }
    mirror(s=>p.box(tone(0xffd9c8,.35),s*.20,-.70,0,.30,.17,.22,s*.35))
  },
  lava(p) {
    p.add(new T.IcosahedronGeometry(.66,2),{hex:0xff5a12,rough:.6,glow:3})
    // Twelve plates of cooled crust with the melt between them.
    const g = new T.DodecahedronGeometry(1,0), q = g.attributes.position
    for(let f=0;f<12;f++) {
      const corners = new Map<string,T.Vector3>()
      for(let i=f*9;i<f*9+9;i++) { const v = new T.Vector3().fromBufferAttribute(q,i); corners.set(v.toArray().map(x=>x.toFixed(3)).join(),v) }
      const points = [...corners.values()], centre = points.reduce((s,v)=>s.add(v),new T.Vector3()).divideScalar(points.length)
      const out = centre.clone().normalize(), u = points[0].clone().sub(centre).normalize(), v = out.clone().cross(u)
      const turn = (w:T.Vector3) => Math.atan2(w.clone().sub(centre).dot(v),w.clone().sub(centre).dot(u))
      points.sort((s,t)=>turn(s)-turn(t))
      const lump = .90+.13*Math.sin(f*2.4), at = (i:number,k:number,r:number) => points[i%5].clone().sub(centre).multiplyScalar(k).add(centre).multiplyScalar(r).toArray() as [number,number,number]
      const crust = tone(f%3 ? 0x3a3c42 : 0x4c4844,.78), top = [0,1,2,3,4].map(i=>at(i,.70,lump*1.06))
      p.face(crust,...top)
      for(let i=0;i<5;i++) {
        p.face(crust,at(i,.86,lump),at(i+1,.86,lump),at(i+1,.70,lump*1.06),at(i,.70,lump*1.06))
        p.face(ink,at(i,.78,.55),at(i+1,.78,.55),at(i+1,.86,lump),at(i,.86,lump))
      }
    }
  },
  // Holtasóley, the flower of the gravel plains: eight white petals.
  flower(p) {
    for(let i=0;i<8;i++) {
      const petal = new T.SphereGeometry(1,14,8).scale(.27,.40,.085).rotateX(-.22).translate(0,.56,.05).rotateZ(i*tau/8)
      p.add(petal,tone(i%2 ? 0xffffff : 0xf3f1ea,.42))
    }
    mirror(s=>p.add(new T.SphereGeometry(.30,18,10).scale(1,1,.62).translate(0,0,s*.07),tone(0xffb612,.5,0,.25)))
    for(let i=0;i<14;i++) mirror(s=>p.add(new T.SphereGeometry(.036,6,4).translate(.25*Math.cos(i*tau/14),.25*Math.sin(i*tau/14),s*.20),tone(0xffd84a,.5,0,.3)))
    for(let i=0;i<4;i++) p.add(new T.SphereGeometry(1,8,5).scale(.14,.30,.05).translate(0,.78,-.12).rotateZ((i+.5)*tau/4),tone(0x3f7a35,.6))
  },
  churn(p) {
    const can = new T.LatheGeometry(([[0,-1],[.52,-1],[.56,-.95],[.56,.12],[.50,.26],[.30,.46],[.28,.62],[.36,.66],[.36,.76],[.30,.80],[0,.82]] as XY[]).map(([x,y])=>new T.Vector2(x,y)),32)
    p.add(can,{...steel,rough:.32})
    for(const [y,h] of [[-.90,.10],[.10,.07]]) p.drum({...steel,rough:.2},0,y,0,.585,.585,h,32)
    p.drum(tone(0x1f7fd0,.3),0,-.42,0,.572,.572,.50,32)
    p.add(new T.SphereGeometry(.12,12,8).scale(1,1.35,.3).translate(0,-.42,.57),white)
    p.add(new T.SphereGeometry(.12,12,8).scale(1,1.35,.3).translate(0,-.42,-.57),white)
    p.add(new T.TorusGeometry(.13,.035,7,14,Math.PI).translate(0,.80,0),steel)
    mirror(s=>p.add(new T.TorusGeometry(.17,.04,7,14,Math.PI).rotateZ(-s*Math.PI/2).translate(s*.50,.28,0),steel))
  },
  lantern(p) {
    const red = tone(0xe8391f,.26)
    p.drum(red,0,-.86,0,.50,.60,.18,24)
    p.drum(red,0,-.70,0,.44,.50,.14,24)
    p.drum({hex:0xffb545,rough:.12,glow:2.4},0,-.18,0,.30,.36,.90,20)
    for(let i=0;i<6;i++) p.add(new T.CylinderGeometry(.028,.028,.98,6).translate(.42*Math.cos(i*tau/6),-.18,.42*Math.sin(i*tau/6)),steel)
    p.add(new T.TorusGeometry(.42,.028,6,24).rotateX(Math.PI/2).translate(0,-.18,0),steel)
    p.drum(red,0,.40,0,.24,.56,.26,24)
    p.drum(red,0,.60,0,.17,.20,.16,20)
    p.add(new T.TorusGeometry(.30,.035,7,20).translate(0,.80,0),steel)
  },
  // The yellow posts that lead cars home in snow.
  post(p) {
    base(p,.92,.62)
    for(const [x,y,k] of [[-.34,.12,1],[.42,-.08,.80]]) {
      p.box(tone(0xffc61a,.36),x,y,0,.30*k,1.62*k,.22*k)
      p.box(tone(0x15181c,.5),x,y+.46*k,0,.315*k,.34*k,.235*k)
      p.box(tone(0xffc61a,.36),x,y+.83*k,0,.24*k,.06,.17*k)
      mirror(s=>p.box({hex:0xffffff,rough:.15,glow:1.2},x,y+.46*k,s*.115*k,.16*k,.20*k,.03))
    }
  },
  // A house of turf: stone, timber and a roof that needs mowing.
  turf(p) {
    base(p)
    const roof = (x:number,w:number,h:number,d:number) => {
      const y = -.66, wall = .34, a = w/2, b = d/2, e = .07
      p.box(stone,x,y+wall/2,0,w,wall,d)
      mirror(s=>{
        const z = s*(b+.012), front:readonly [number,number,number][] = [[x-a+.05,y,z],[x+a-.05,y,z],[x+a-.05,y+wall,z],[x,y+h-.09,z],[x-a+.05,y+wall,z]]
        p.face(tone(0x8c4a2c,.7),...(s>0 ? front : [...front].reverse()))
        p.box(warm,x,y+wall+.13,s*(b+.02),.13,.13,.03)
        if(s>0) p.box(tone(0x2d4a68,.5),x,y+.19,b+.02,.17,.36,.04)
      })
      const slope = Math.atan2(h-wall,a+e), long = Math.hypot(h-wall,a+e)
      mirror(s=>p.add(new T.BoxGeometry(long+.04,.12,d+.02).rotateZ(-s*slope).translate(x+s*(a+e)/2,y+wall+(h-wall)/2+.03,0),grass))
    }
    roof(-.42,.72,.98,.80)
    roof(.40,.80,1.16,.92)
    for(let i=0;i<34;i++) {
      const x = -.42+((i*.618)%1-.5)*.62+(i%2 ? .82 : 0), z = ((i*.381)%1-.5)*.8, m = i%2 ? .40 : -.42, h = i%2 ? 1.16 : .98
      const y = -.66+h-Math.abs(x-m)*(h-.34)/(i%2 ? .47 : .43)+.11
      p.add(new T.ConeGeometry(.022,.13,4).translate(x,y,z),tone(i%3 ? 0x86b544 : 0x5f8f35,.9))
    }
  },
  kite(p) {
    const cut = (f:Finish,a:XY,b:XY) => p.slice([a,b],[[1,.02,white],[.95,.045,f],[0,.17,f]],true)
    const up:XY = [0,1.0], right:XY = [.68,.26], foot:XY = [0,-.62], left:XY = [-.68,.26]
    cut(tone(0xff4c25,.4),right,up)
    cut(tone(0xffc61a,.4),up,left)
    cut(tone(0x1f7fd0,.4),left,foot)
    cut(white,foot,right)
    const tail = new T.CatmullRomCurve3([[0,-.6,0],[.16,-.80,.05],[-.10,-1.02,-.04],[.14,-1.24,.05]].map(v=>new T.Vector3(...v as [number,number,number])))
    p.add(new T.TubeGeometry(tail,16,.02,6),white)
    for(const [i,u] of [.3,.62,.95].entries()) {
      const {x,y,z} = tail.getPoint(u)
      mirror(s=>p.plate(tone([0xff4c25,0xffc61a,0x1f7fd0][i],.5),[[x,y],[x+s*.17,y+s*.09],[x+s*.17,y-s*.09]],.07,.012,z))
    }
  },
  // A small bush plane, nose to the driver.
  plane(p) {
    const red = tone(0xe8391f,.24), body = new T.LatheGeometry(([[0,-1],[.05,-.98],[.09,-.6],[.20,.0],[.25,.40],[.24,.62],[.17,.74],[0,.76]] as XY[]).map(([x,y])=>new T.Vector2(x,y)),18)
    p.add(body.rotateX(Math.PI/2),white)
    p.add(new T.CylinderGeometry(.255,.245,.16,18).rotateX(Math.PI/2).translate(0,0,.42),red)
    p.add(new T.SphereGeometry(.19,14,8).scale(.92,1,1.5).translate(0,.17,.20),{hex:0x6fb7e6,rough:.08,metal:.35})
    p.box(red,0,.33,.18,1.96,.055,.36)
    mirror(s=>{
      p.box(white,s*.80,.335,.18,.18,.06,.37)
      p.add(new T.CylinderGeometry(.018,.018,.66,6).rotateZ(s*1.04).translate(s*.36,.14,.20),steel)
      p.add(new T.CylinderGeometry(.02,.02,.34,6).rotateZ(s*.5).translate(s*.22,-.28,.34),steel)
      p.add(new T.CylinderGeometry(.11,.11,.07,14).rotateZ(Math.PI/2).translate(s*.31,-.43,.34),ink)
    })
    p.box(red,0,.07,-.86,.70,.045,.20)
    p.box(red,0,.24,-.88,.045,.34,.22)
    p.add(new T.SphereGeometry(.07,10,6).translate(0,0,.78),steel)
    p.box(ink,0,0,.80,.09,.92,.025,.5)
  },
}
// Each comes down over the ramp under a small striped parachute.
function chute(p:Forge) {
  const gores = 10, rise:XY[] = [[0,1.98],[.34,1.94],[.64,1.80],[.86,1.56],[.95,1.30]]
  for(let i=0;i<gores;i++) {
    const cloth = tone(i%2 ? 0xf7f2e6 : 0xff4c25,.62), spread = (k:number,u:number,inside:number):readonly [number,number,number] => {
      // Between two lines the cloth is blown out, at a line it is drawn in.
      const [r,y] = rise[k], a = (i+u)/gores*tau, full = 1+.05*Math.sin(Math.PI*u)*(k/4)
      return [r*full*Math.cos(a)*(1-inside),y+(k===4 ? .07*Math.sin(Math.PI*u) : 0)-inside*.3,r*full*Math.sin(a)*(1-inside)]
    }
    for(let k=0;k<4;k++) for(let u=0;u<3;u++) {
      const a = u/3, b = (u+1)/3
      const quad = (inside:number) => [spread(k,a,inside),spread(k,b,inside),spread(k+1,b,inside),spread(k+1,a,inside)]
      p.face(cloth,...(k ? quad(0) : quad(0).slice(1)).reverse())
      p.face(cloth,...(k ? quad(.02) : quad(.02).slice(1)))
    }
    const [r,y] = rise[4], a = i/gores*tau
    const from = new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)), way = new T.Vector3(0,.60,0).sub(from)
    const line = new T.CylinderGeometry(.009,.009,way.length(),3)
    line.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),way.clone().normalize()))
    p.add(line.translate(...from.addScaledVector(way,.5).toArray()),white)
  }
}
export const badgeModel = (motif:BadgeMotif) => {
  const p = new Forge()
  models[motif](p)
  chute(p)
  return p.build()
}

/** How high above the road a prize hangs, and how wide it is from the middle out. */
export const prizeHeight = 1.1, prizeRadius = .78

/**
 * How the parts of a broken prize leave the bumper: out to their own side in
 * metres a second, and ahead as a share of the car's speed. Never slower than
 * the car, so none comes back over its bonnet or into the lens behind it.
 */
export const prizeThrow = {side:3.4,wide:3.2,ahead:1,far:.26}

/**
 * Enamel, brass and lamps under the light of the race. With rows, an instance
 * says in silhouette which prize it is, its phase, how long ago it broke (0 is
 * whole; the phase is then the way it faced) and how fast the car was that hit it.
 */
export function prizeFinish(light:SkyLight,rows = false) {
  const material = new T.MeshStandardMaterial({roughness:.4,metalness:0})
  material.name = 'Prize'
  const night = {value:light==='aurora' ? .42 : light==='rain' ? .16 : light==='sunset' ? .10 : .05}
  material.customProgramCacheKey = () => rows ? 'prize-rows' : 'prize'
  material.onBeforeCompile = shader => {
    if(rows) shader.defines = {...shader.defines,PRIZE_ROWS:1}
    shader.uniforms.prizeNight = night
    shader.vertexShader = /* glsl */`
      attribute vec4 paint; attribute vec3 make;
      varying vec4 vPaint; varying vec3 vMake;
      #ifdef PRIZE_ROWS
        attribute vec4 silhouette, piece; attribute float rim;
        // Where a part is and how it has turned, some moments after the crash.
        void scatter(out mat3 tumble, out vec3 centre, out float left) {
          float age = silhouette.z, size = length(instanceMatrix[1].xyz), ca = cos(silhouette.y), sa = sin(silhouette.y);
          float k = fract(piece.w * 7.31), m = fract(piece.w * 13.7), q = fract(piece.w * 29.1);
          vec3 c = piece.xyz * size, w = vec3(ca * c.x + sa * c.z,c.y,ca * c.z - sa * c.x);
          float away = w.x + .3 * (k - .5) < 0. ? -1. : 1.;
          vec3 v = vec3(w.x * 1.6 + away * (${prizeThrow.side.toFixed(2)} + ${prizeThrow.wide.toFixed(2)} * k),3.2 + w.y * 2.2 + 3.4 * m,
            -silhouette.w * (${prizeThrow.ahead.toFixed(2)} + ${prizeThrow.far.toFixed(2)} * q));
          float g = 17., high = max(.05,${prizeHeight.toFixed(2)} + w.y - .12), land = (v.y + sqrt(v.y * v.y + 2. * g * high)) / g;
          float t = min(age,land), after = age - t, hop = .34 * (g * land - v.y), u = min(after,2. * hop / g);
          float along = t + .55 * after;
          vec3 at = vec3(w.x + v.x * along,w.y + v.y * t - .5 * g * t * t + hop * u - .5 * g * u * u,w.z + v.z * along);
          centre = vec3(ca * at.x - sa * at.z,at.y,sa * at.x + ca * at.z) / size;
          float a = (t + .45 * after) * (6. + 11. * k);
          vec3 n = normalize(vec3(sin(piece.w * 40.),cos(piece.w * 71.) * .7,sin(piece.w * 93. + 1.)));
          float co = cos(a), si = sin(a), o = 1. - co;
          tumble = mat3(co + n.x * n.x * o,n.x * n.y * o + n.z * si,n.x * n.z * o - n.y * si,
            n.x * n.y * o - n.z * si,co + n.y * n.y * o,n.y * n.z * o + n.x * si,
            n.x * n.z * o + n.y * si,n.y * n.z * o - n.x * si,co + n.z * n.z * o);
          // What does come close to a lens is gone before it fills the picture.
          vec3 there = (modelMatrix * instanceMatrix * vec4(centre,1.)).xyz;
          left = (1. - smoothstep(.60,.88,age)) * smoothstep(2.4,5.,distance(there,cameraPosition));
        }
      #endif
      ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>',/* glsl */`
        vPaint = paint; vMake = make;
        #include <beginnormal_vertex>
        #ifdef PRIZE_ROWS
          mat3 tumble = mat3(1.); vec3 centre = piece.xyz; float left = 1.;
          if (silhouette.z > 0.) { scatter(tumble,centre,left); objectNormal = tumble * objectNormal; }
        #endif`)
      .replace('#include <begin_vertex>',/* glsl */`
        #include <begin_vertex>
        #ifdef PRIZE_ROWS
          if (rim != silhouette.x) transformed = vec3(0.);
          else if (silhouette.z > 0.) transformed = tumble * (position - piece.xyz) * left + centre;
        #endif`)
    shader.fragmentShader = 'uniform float prizeNight; varying vec4 vPaint; varying vec3 vMake;\n' + shader.fragmentShader
      .replace('#include <color_fragment>',/* glsl */`
        diffuseColor.rgb = vPaint.rgb;
        #if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )
          diffuseColor.rgb *= mix(vec3(1.),vColor,vPaint.a);
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * (vMake.z * (1. + 1.6 * prizeNight) + prizeNight * (.5 + vPaint.a));`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = vMake.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vMake.y;')
  }
  return material
}
