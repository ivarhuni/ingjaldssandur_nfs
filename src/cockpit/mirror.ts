import * as T from 'three'
import { activeGraphics } from '../graphics'
import { halves, samplesUpTo } from '../light-formats'
import { DisplayTarget } from '../multisample'
import { free, type Linking } from './bench'
import { inFront } from './material'

// What the mirrors show: the road behind, drawn small and only every other
// frame. All three share one picture and each looks at its own part of it.

const wide=1536, high=336, across=64*Math.PI/180

/** Where a mirror looks: the left and right end of its glass in the shared picture, the foot and the head. */
const looks={ inside:[.715,.285,.25,.73], left:[.96,.53,.10,.86], right:[.47,.04,.10,.86], camera:[.735,.265,.04,.96] } as const
export type Side=keyof typeof looks

const fragment=/* glsl */`
  varying vec2 onGlass;
  uniform sampler2D behind;
  uniform vec4 look;
  uniform float side;
  uniform vec3 paint;
  uniform float alarm;
  void main() {
    vec2 p = onGlass;
    vec3 seen = texture2D(behind,vec2(mix(look.x,look.y,p.x),mix(look.z,look.w,p.y))).rgb*vec3(.90,.93,.95);
    if (side == 2.) {
      // The camera under the tailgate: its guide lines, and a frame that beats while something comes.
      seen = pow(seen,vec3(.88))*1.08;
      vec2 c = vec2(abs(p.x-.5),p.y);
      float line = mix(.40,.17,smoothstep(.04,.62,c.y)), on = smoothstep(.011,.006,abs(c.x-line))*step(.05,c.y)*step(c.y,.60);
      for (int i = 0; i < 3; i++) { float y = .12+.19*float(i); on = max(on,smoothstep(.012,.006,abs(c.y-y))*step(line-.075,c.x)*step(c.x,line)); }
      seen = mix(seen,c.y < .20 ? vec3(1.,.16,.10) : c.y < .40 ? vec3(1.,.74,.10) : vec3(.20,.95,.35),on*.9);
      vec2 e = min(p,1.-p)*vec2(2.286,1.); float beat = .5+.5*sin(alarm*22.);
      seen = mix(seen,vec3(1.,.10,.05)*(.55+.6*beat),smoothstep(.085+.03*beat,.05,min(e.x,e.y)));
      gl_FragColor = vec4(seen,1.);
      return;
    }
    if (side == 0.) {
      // The rear window from inside: its frame, the heater wires and the seat backs.
      vec2 q = vec2(abs(p.x-.5)*2.,p.y);
      float wide = mix(.90,.82,q.y), frame = min(min((wide-q.x)*2.2,(q.y-.10)*.62),(.95-q.y)*.62);
      float wire = smoothstep(.10,.0,abs(fract(q.y*11.)-.5))*.10;
      vec2 rest = abs(vec2(q.x-.44,q.y-.12))-vec2(.115,.14); float seat = length(max(rest,0.)*vec2(2.6,1.))+min(max(rest.x,rest.y),0.)-.05;
      seen *= 1.-wire;
      seen = mix(vec3(.030,.031,.034),seen,smoothstep(.0,.022,frame)*smoothstep(-.012,.012,seat));
    } else {
      // A strip of the car's own flank, and its rear side window.
      float near = side < 0. ? p.x : 1.-p.x, edge = .80+.05*p.y;
      vec3 flank = p.y > .50 ? vec3(.055,.066,.078)+seen*.16 : paint*(.24+.42*p.y)+seen*.10;
      flank *= 1.-.55*smoothstep(.018,.0,abs(p.y-.50));
      seen = mix(seen,flank,smoothstep(edge-.006,edge+.006,near));
    }
    vec2 rim = min(p,1.-p);
    seen *= .72+.28*smoothstep(0.,.06,min(rim.x*2.2,rim.y));
    gl_FragColor = vec4(seen,1.);
  }
`

export class RearView {
  private readonly target:DisplayTarget
  private readonly camera=new T.PerspectiveCamera(2*Math.atan(Math.tan(across/2)*high/wide)*180/Math.PI,wide/high,.3,1400)
  private readonly behind={value:null as T.Texture|null}
  private readonly owned:T.Material[]=[]
  /** The clock of the camera's red frame. */
  readonly alarm={value:0}
  private turn=0
  constructor(private readonly height:number, private readonly tail:number) {
    this.target=new DisplayTarget(wide,high,{ samples:samplesUpTo(4), type:T.HalfFloatType, format:T.RGBAFormat, internalFormat:'RGBA16F',
      colorSpace:T.SRGBColorSpace, minFilter:T.LinearFilter, magFilter:T.LinearFilter })
    this.target.texture.name='The road behind'
    this.behind.value=this.target.texture
  }

  /** The glass of one mirror. The picture already carries the display's transfer curve. */
  glass(side:Side, paint:T.Color) {
    const [a,b,c,d]=looks[side]
    const m=inFront(new T.ShaderMaterial({ name:'Cockpit rear view', toneMapped:false,
      uniforms:{ behind:this.behind, look:{value:new T.Vector4(a,b,c,d)}, side:{value:side==='inside' ? 0 : side==='left' ? -1 : side==='camera' ? 2 : 1}, alarm:this.alarm, paint:{value:paint.clone().convertLinearToSRGB()} },
      vertexShader:`varying vec2 onGlass;
        void main() { onGlass = uv;
        #include <begin_vertex>
        #include <project_vertex>
        }`,
      fragmentShader:fragment }))
    this.owned.push(m)
    return m
  }

  /** Draw the road behind. own is the driver's car, which stays out of its mirrors. */
  draw(renderer:T.WebGLRenderer, scene:T.Scene, shell:T.Object3D, own:T.Object3D) {
    if (this.turn++%2) return
    const {camera,target}=this, shown=own.visible, before=renderer.getRenderTarget(), shadows=renderer.shadowMap, auto=shadows.autoUpdate, due=shadows.needsUpdate
    shell.updateWorldMatrix(true,false)
    camera.matrixAutoUpdate=true
    camera.position.set(0,this.height,this.tail).applyMatrix4(shell.matrixWorld)
    camera.quaternion.setFromRotationMatrix(shell.matrixWorld).multiply(about)
    camera.updateMatrixWorld()
    own.visible=false
    shadows.autoUpdate=shadows.needsUpdate=false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
    } finally {
      renderer.setRenderTarget(before)
      own.visible=shown
      shadows.autoUpdate=auto
      shadows.needsUpdate=due
    }
  }
  /** Start with a fresh picture: the car has been put somewhere else. */
  fresh() { this.turn=0 }

  dispose(programs?:Linking) {
    this.target.dispose()
    for (const m of this.owned) free(m,programs)
  }
}
const about=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)

/** Only High draws the road a second time, and only where the light of it can be kept. Other mirrors show the sky. */
export const liveMirrors=()=>typeof document!=='undefined' && activeGraphics().shader==='high' && halves
