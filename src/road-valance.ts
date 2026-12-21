import type { Material } from 'three'
import { mix, smooth, type BodyMesh, type P } from './body-mesh'
import { lens, lensUV } from './road-lamps'

type Surfaces = Record<'carbon' | 'chrome' | 'paint' | 'black' | 'tail' | 'redLens' | 'accent', Material>
type Fascia = (end: number, x: number, t: number, out: number) => P

// A moulded outlet for the front brakes. The four walls end in a rolled
// edge and meet the same corner stations, including on the street kit.
export function brakeDuct(g: BodyMesh, at: (u:number,v:number,d:number)=>P,
    { carbon, paint, black, accent }: Pick<Surfaces, 'carbon'|'paint'|'black'|'accent'>, painted: boolean) {
  g.grid(black,8,4,(u,v) => at(u,v,.02))
  for (const edge of [0,1]) {
    const inset = (v: number) => mix(edge,.5,v*.14)
    const mouth = (v: number) => .022 + .055 * Math.sin(.62 * v * Math.PI)
    const lip = (v: number) => mix(mouth(1),.02,v)
    g.grid(painted ? paint : carbon,10,3,(u,v) => at(mix(u,.5,v*.14),inset(v),mouth(v)))
    g.grid(painted ? paint : carbon,7,3,(u,v) => at(inset(v),mix(u,.5,v*.14),mouth(v)))
    g.grid(carbon,10,1,(u,v) => at(mix(u,.5,.14),inset(1),lip(v)))
    g.grid(carbon,7,1,(u,v) => at(inset(1),mix(u,.5,.14),lip(v)))
  }
  for (let i = 0; i < 3; i++) {
    g.grid(carbon,8,2,(u,v) => at(.069 + u*.862, .17 + .215*i + .077*v + .047*u, .025 + .042*v))
  }
  g.grid(accent,10,1,(u,v) => at(.069+.862*u,.047+.026*v,.079))
}

// Separate the roof of the diffuser, the open centre channel and the
// two corner reflectors. The surface follows the stamped apron round to
// the wheel arch. Keep every return in front of the skin, above the
// pipe openings, and behind the upper number-plate moulding.
export function valance(g: BodyMesh, id: string, face: Fascia,
    { carbon, chrome, paint, black, tail, redLens, accent }: Surfaces) {
  const mazda = id === 'cx30' || id === 'cx3'
  const rally = id === 'lancer' || id === 'legacy03'
  if (id === 'volvo') return
  for (const s of [-1,1]) {
    // The lower edge curls down towards the centre light. A narrow
    // aluminium reveal on the Mazda follows the wing of the front intake.
    const ledge = (u: number,v: number): P => {
      const x = .122 + u * (mazda ? .743 : .449)
      const rise = mazda ? .183 + .094*smooth(u*1.54) + .048*u**4
        : rally ? .19 + .067*u - .038*u**4 : .17 + .068*u
      const depth = .093 + .021*Math.sin(Math.PI*u) - .046*u**6
      return face(1, s*x, rise - .039 + .041*v, depth - .022*v*v)
    }
    g.grid(mazda ? chrome : carbon,14,3,ledge)
    g.grid(carbon,14,1,(u,v) => {
      const p = ledge(u,0)
      p[2] -= .094*v
      p[1] -= .009*v
      return p
    })
    g.grid(mazda ? carbon : paint,14,1,(u,v) => {
      const p = ledge(u,1)
      p[2] -= .066*v
      p[1] += .028*v
      return p
    })

    for (const u of [0,1]) {
      const a = ledge(u,0), b = ledge(u,1)
      g.quad(carbon, a, b, [b[0],b[1]+.028,b[2]-.066], [a[0],a[1]-.009,a[2]-.094])
    }
    // The lens sits in a canted, carbon-lined scoop. The tail of the
    // moulding folds up under the wheel arch on the shorter saloons.
    const corner = (u:number,v:number,d:number) => {
      const x = mix(mazda ? .571 : .711, .976, u) + .049*(1-v)*(1-u)
      const base = mazda ? .289 + .015*u + .054*u**4 : .262 + (rally ? .119 : .076)*u
      return face(1,s*x,base + (.139 - .043*u)*v, d + (mazda ? .043 : .012)*(1-u*u))
    }
    g.grid(black,10,3,(u,v) => corner(u,v,.031))
    g.grid(redLens,10,2,(u,v) => corner(.056+.886*u,.171+.646*v,.046),
      (u,v) => lensUV(lens.fluted,u,v))
    g.grid(tail,10,2,(u,v) => corner(.087+.811*u, .348+.31*v, .054+.008*Math.sin(v*Math.PI)),
      (u,v) => lensUV(lens.ribbon,u,v))
    for (const e of [0,1]) {
      g.grid(carbon,10,2,(u,v) => corner(u,mix(e,.5,.31*v),.031+.025*v))
      g.grid(carbon,3,1,(u,v) => corner(mix(e,.5,.117*v),u,.031+.024*v))
    }
    // A painted upstand and a carbon return behind it give the outboard
    // corner a knife edge. Each blade falls short of the tyre sweep.
    const blade = (u:number,v:number,d:number): P => {
      const x = .819+.17*u + .016*v
      const t = -.019 + .046*u + v*(.08 + (rally ? .168 : .127)*u*u)
      return face(1, s*x, t, d*(.095-.043*u))
    }
    g.grid(rally ? accent : paint,6,3,(u,v) => blade(u,v,1-.46*v))
    g.grid(carbon,6,1,(u,v) => blade(u,0,v))
    g.grid(carbon,6,1,(u,v) => blade(u,1,.54*v))
    for (const e of [0,1]) g.grid(carbon,3,1,(u,v) => blade(e,u,(1-.46*u)*v))
  }
}
