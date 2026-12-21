import type { Material } from 'three'
import { mix, type BodyMesh, type P } from './body-mesh'
import { lens, lensUV } from './road-lamps'

type Finishes = Record<'tail' | 'stop' | 'amber' | 'chrome' | 'black' | 'glass' | 'redLens', Material>
type Fascia = (end:number, x:number, t:number, out:number) => P

// Light guides follow the stamping in the same units as the fascia. Lift
// their centre above both bevels so the ridge catches the light side-on.
// All of these surfaces stay in the existing opaque shell and lamp draws.
export function rearSignature(g: BodyMesh, face: Fascia, id: string, side: number,
    { tail, stop, amber, chrome, black, glass, redLens }: Finishes) {
  type Station = [x:number, height:number, width:number]
  function guide(mat: Material, tile: number, depth: number, ...rail: Station[]) {
    const segments = rail.length-1
    g.grid(mat, segments*3, 2, (u,v) => {
      const i = Math.min(segments-1, Math.floor(u*segments))
      const f = u*segments-i
      const [x0,h0,w0] = rail[i], [x1,h1,w1] = rail[i+1]
      const x = mix(x0,x1,f)
      const h = mix(h0,h1,f) + (v-.5)*mix(w0,w1,f)
      return face(1, side*x, h, depth + (v === .5 ? .006 : 0))
    }, tile ? (u,v) => lensUV(tile,u,v) : undefined)
  }
  if (id === 'cx30') {
    // A razor of ruby light under the reverse spear feeds the open cup.
    // Leave the top of the arc dark, even under full braking.
    guide(tail,lens.ribbon,.052,[.293,.851,.013],[.415,.825,.033],[.55,.773,.038],[.682,.748,.044])
    guide(tail,lens.ribbon,.053,[.886,.861,.037],[.952,.884,.04],[.996,.899,.027])
    guide(chrome,0,.042,[.343,.88,.006],[.493,.89,.012],[.654,.907,.01])
  } else if (id === 'legacy01') {
    // Long split light bar on the wagon. A darker fluted return under
    // each shoulder turns down towards the indicator on the side.
    guide(redLens,lens.fluted,.022,[.138,.8,.156],[.344,.805,.169],[.673,.801,.213],[.991,.82,.194])
    guide(stop,lens.diodes,.034,[.485,.753,.045],[.656,.742,.087],[.83,.759,.103],[.966,.785,.094])
    guide(tail,lens.ribbon,.048,[.144,.804,.04],[.38,.817,.068],[.652,.829,.061],[.9,.868,.052],[.993,.897,.041])
    guide(glass,0,.033,[.149,.749,.019],[.361,.749,.037],[.454,.766,.018])
    guide(chrome,0,.044,[.137,.718,.012],[.369,.708,.021],[.47,.719,.012])
  } else if (id === 'legacy03') {
    // The sedan's lights sweep IN from the corner, folding around the
    // brake bank like the two ends of a drawn bow.
    guide(stop,lens.diodes,.034,[.558,.742,.029],[.685,.757,.091],[.802,.767,.123],[.958,.783,.128])
    guide(tail,lens.ribbon,.047,[.359,.707,.028],[.473,.753,.084],[.638,.83,.075],[.84,.87,.054],[.99,.89,.039])
    guide(tail,lens.ribbon,.046,[.479,.719,.029],[.592,.688,.053],[.822,.679,.036],[.928,.706,.018])
    guide(chrome,0,.038,[.355,.81,.009],[.461,.839,.018],[.664,.879,.011])
  } else if (id === 'lancer') {
    // Boxy twin stacks with a visible divide between the two red units.
    for (const a of [.348,.61]) {
      guide(black,0,.03,[a,.79,.227],[a+.24,.799,.221])
      guide(stop,lens.fluted,.039,[a+.016,.782,.113],[a+.226,.788,.122])
      guide(tail,lens.ribbon,.05,[a+.008,.864,.038],[a+.234,.873,.055])
      guide(tail,lens.ribbon,.05,[a+.008,.704,.023],[a+.234,.695,.042])
    }
    guide(amber,lens.prism,.04,[.865,.795,.192],[.987,.804,.195])
  } else if (id === 'corolla') {
    guide(stop,lens.fluted,.037,[.519,.794,.069],[.777,.79,.095],[.966,.821,.091])
    guide(tail,lens.ribbon,.045,[.446,.747,.023],[.503,.821,.094],[.623,.866,.053],[.856,.886,.052],[.985,.876,.056])
    guide(chrome,0,.041,[.489,.716,.033],[.711,.716,.045])
    guide(amber,lens.prism,.04,[.742,.709,.073],[.981,.723,.074])
  }
}
