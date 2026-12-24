import * as T from 'three'
import { Daylight, sideOf, type Lit } from './daylight'
import { cabinLight, inFront, trimMaterial, type CabinLight } from './material'
import { gaugeGlass } from './glazing'
import { maxPanes } from './panes'
import { Prints } from './prints'
import { solid, SunMap } from './sunlight'
import { Trim, type Pane } from './trim'

/** Programs, when given, collects the materials: the driver may still be linking them. */
export type Linking=Set<T.Material>|undefined
export type Asset={dispose(programs?:Linking):void}
export function free(asset:Asset, programs?:Linking) {
  if (programs && asset instanceof T.Material) programs.add(asset)
  else asset.dispose(programs)
}

/** Where an interior is put together: one root, one light, one trim material, and a list of what to clean up. */
export class Bench {
  readonly root=new T.Group()
  readonly light:CabinLight
  readonly trim:T.MeshStandardMaterial
  readonly sun:SunMap
  readonly prints:Prints
  private readonly day:Daylight
  private readonly parts:Lit[]=[]
  private readonly owned:Asset[]=[]

  constructor(panes:readonly Pane[], inside:T.Vector3) {
    this.root.name='Cockpit'
    this.root.visible=false
    this.light=cabinLight(panes,inside)
    this.day=this.own(new Daylight(panes,{panes:this.light.panes,facing:{value:Array.from({length:maxPanes},(_,i)=>panes[i] ? sideOf(panes[i],inside) : 0)}},inside))
    this.sun=this.own(new SunMap(inside.clone().setY(inside.y-.18)))
    this.prints=this.own(new Prints())
    this.light.print.value=this.prints.texture
    this.trim=this.own(trimMaterial(this.light,this.day,this.sun))
  }

  own<R extends Asset>(asset:R) { this.owned.push(asset); return asset }

  /** One mesh of trim. A still part throws shade on the others, a moving one only takes light, and a free one hangs in the open. */
  add(name:string, draw:(t:Trim)=>void, parent:T.Object3D=this.root, kind:'still'|'moving'|'free'='still') {
    const t=new Trim()
    draw(t)
    const mesh=new T.Mesh(this.own(t.geometry()),this.trim)
    mesh.name=name
    mesh.frustumCulled=false
    parent.add(mesh)
    if (kind!=='free') this.parts.push({mesh,still:kind==='still'})
    return mesh
  }

  /** Work out the light once everything stands in its place. */
  shine(renderer?:T.WebGLRenderer) {
    this.root.traverse(o=>{ if (o instanceof T.Mesh && o.material===this.trim) o.layers.enable(solid) })
    this.day.open(this.root,this.parts,renderer)
  }

  /** A flat face that shines by itself. */
  face(map:T.Texture, w:number, h:number, parent:T.Object3D=this.root) {
    const plane=new T.Mesh(this.own(new T.PlaneGeometry(w,h)),this.own(inFront(new T.MeshBasicMaterial({name:'Cockpit display',map,color:0xffffff}))))
    plane.frustumCulled=false
    parent.add(plane)
    return plane
  }

  /** A pane over the instruments. */
  glass(w:number, h:number, parent:T.Object3D=this.root, round=false) {
    this.pane??=this.own(gaugeGlass(this.light,this.sun))
    const mesh=new T.Mesh(this.own<T.BufferGeometry>(round ? new T.CircleGeometry(w*.51,40) : new T.PlaneGeometry(w,h)),this.pane)
    mesh.name='Gauge glass'
    mesh.frustumCulled=false
    mesh.renderOrder=57
    mesh.userData.castShadow=false
    parent.add(mesh)
    return mesh
  }
  private pane?:T.ShaderMaterial

  /** A mirror without a picture of its own shows the sky, the hills and the road the car has left. */
  silver() {
    return this.own(inFront(new T.ShaderMaterial({ name:'Cockpit mirror', lights:true, uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,{}]),
      vertexShader:`varying vec2 onGlass;
        void main() { onGlass = uv;
        #include <begin_vertex>
        #include <project_vertex>
        }`,
      fragmentShader:`
        #include <common>
        #include <lights_pars_begin>
        varying vec2 onGlass;
        void main() {
          vec2 p = onGlass;
          vec3 sky = vec3(.5), ground = vec3(.2);
          #if NUM_HEMI_LIGHTS > 0
            sky = hemisphereLights[0].skyColor*.3183; ground = hemisphereLights[0].groundColor*.3183;
          #endif
          float ridge = .56+.07*sin(p.x*5.+1.)+.03*sin(p.x*13.)+.10*abs(p.x-.5), land = .47;
          vec3 c = mix(sky*vec3(1.05,1.05,1.),sky*vec3(.62,.80,1.02),smoothstep(ridge,1.1,p.y));
          c = mix(c,mix(sky*.45,ground*.8+sky*.12,.6),smoothstep(ridge+.012,ridge-.012,p.y));
          c = mix(c,ground*vec3(.72,.92,.45)+sky*vec3(.05,.09,.03),smoothstep(land+.01,land-.01,p.y));
          float road = abs(p.x-.5)/max(.02,(land-p.y)*.9+.035);
          c = mix(c,ground*vec3(.95,.86,.74)+sky*.10,smoothstep(1.06,.94,road)*step(p.y,land));
          vec2 rim = min(p,1.-p);
          gl_FragColor = vec4(c*(.72+.28*smoothstep(0.,.06,min(rim.x*2.2,rim.y))),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })))
  }

  dispose(programs?:Linking) {
    this.root.removeFromParent()
    for (const asset of this.owned) free(asset,programs)
    this.owned.length=0
  }
}

/** A flat mirror with rounded ends, half its width and height given. */
export function silvered(w:number, h:number, corner:number) {
  const g=new T.CircleGeometry(1,48), at=g.attributes.position, uv=g.attributes.uv
  uv.setXY(0,.5,.5)
  for (let i=1;i<at.count;i++) {
    const x=at.getX(i), y=at.getY(i), k=1/Math.pow(Math.pow(Math.abs(x),corner)+Math.pow(Math.abs(y),corner),1/corner)
    at.setXY(i,x*k*w,y*k*h)
    uv.setXY(i,.5+.5*x*k,.5+.5*y*k)
  }
  return g
}
