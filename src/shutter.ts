import * as T from 'three'
import { activeGraphics } from './graphics'
import type { TrackFrame } from './types'

// Project a short, centred exposure onto the tangent plane under the lens.
// The ground moves radially around the *travel* direction, which can differ
// from the optical axis in a slide. Leave the skyline, driver's line and
// chase vehicle in focus. The HUD is composited separately by the browser.
export function exposureUniforms() {
  return {
    horizon: new T.Uniform(new T.Vector3()),
    travel: new T.Uniform(new T.Vector3()),
    subject: new T.Uniform(new T.Vector3()),
    scale: new T.Uniform(new T.Vector2()),
  }
}
export type Exposure = ReturnType<typeof exposureUniforms>
// The world draw updates the camera matrices. Project afterwards, either
// into the linear-filtered presentation shader or onto the finished canvas.
export type Expose = (target?:Exposure)=>void

export const shutterShader = /* glsl */`
  uniform vec3 horizon;
  uniform vec3 travel;
  uniform vec3 subject;
  uniform vec2 scale;

  bool shutterTrail(vec2 uv, out vec2 trail, out float sceneInvZ) {
    // A positive inverse depth belongs to this exact output pixel. Share
    // it with contact reconstruction when motion also needs the sample.
    sceneInvZ = -1.;
    float invDepth = dot(horizon, vec3(uv, 1.0));
    if (invDepth <= 0.0) return false;
    vec2 diff = (uv - subject.xy) * scale;
    float clear = smoothstep(subject.z, subject.z + .125, length(diff));
    trail = (uv * travel.z - travel.xy) * invDepth;
    float reach = length(trail * scale);
    if (reach*clear < .00032) return false;
    #ifdef SMOOTH_EXPOSURE
    // Keep the driving line in focus all the way down to the bumper.
    // The near road widens in perspective. Open the shutter gradually
    // on either side so the verge still carries a strong sense of speed.
    float halfLane = .12 + .32 * clamp(.54 - uv.y, 0., .54);
    float verge = smoothstep(halfLane, halfLane + .37, abs(diff.x));
    float height = float(textureSize(colour,0).y);
    float span = min(.012, 11. / height);
    clear *= mix(.14, .91, verge);
    #ifdef ROAD_DEPTH
      // Depth rejection can only shorten a trail. Skip the depth read
      // if the unoccluded trail already falls below the 0.8 pixel cutoff.
      if (clear * reach * span * height < .8 * (span + reach)) return false;
      // Exclude plates, rivals and banks above the road plane.
      float z = texelFetch(relief, ivec2(gl_FragCoord.xy), 0).r;
      sceneInvZ = (1. - z) * lens.x + lens.y;
      float departure = abs(sceneInvZ - invDepth) / max(.018, invDepth);
      clear *= 1. - smoothstep(.042, .205, departure);
    #endif
    if (clear * reach * span * height < .8 * (span + reach)) return false;
    #else
    float span = .030;
    #endif
    trail *= clear * (span / (span + reach));
    return true;
  }
  vec3 shutterLight(vec2 uv, vec2 trail, vec3 centre) {
    #ifdef SMOOTH_EXPOSURE
    // Integrate along the road, not across it. A deterministic symmetric
    // shutter keeps gravel from sparkling between neighbouring pixels.
    vec3 sum = centre * centre * 1.28;
    float weight = 1.28;
    for (int i=1; i<=4; ++i) {
      float t = float(i)/4.5;
      float w = 1.0 - .87*t*t;
      vec2 delta = trail * (.5*t);
      vec3 a = textureLod(colour,uv+delta,0.).rgb;
      vec3 b = textureLod(colour,uv-delta,0.).rgb;
      sum += w*(a*a+b*b);
      weight += 2.*w;
    }
    return sqrt(sum/weight);
    #else
    // Keep the shorter interleaved kernel on the less expensive presets.
    float phase = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    vec3 sum = 2.0*centre*centre;
    for(int i=0; i<8; ++i) {
      float tap=(float(i)-3.5+phase*.64)*.125;
      vec3 c = texture2D(colour,uv+trail*tap).rgb;
      sum += c*c;
    }
    return sqrt(sum*.1);
    #endif
  }
`
const fragmentShader = /* glsl */`
  varying vec2 coord;
  uniform sampler2D colour;
  ${shutterShader}
  void main() {
    vec2 trail;
    float unusedDepth;
    if (!shutterTrail(coord,trail,unusedDepth)) discard;
    gl_FragColor = vec4(shutterLight(coord,trail,texture2D(colour,coord).rgb),1.);
  }
`

export class Shutter {
  private readonly size = new T.Vector2()
  private readonly normal = new T.Vector3()
  private readonly velocity = new T.Vector3()
  private readonly offset = new T.Vector3()
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly uniforms = {
    colour: { value: null as T.FramebufferTexture | null },
    ...exposureUniforms(),
  }
  private readonly mesh = new T.Mesh(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3)),
    new T.ShaderMaterial({
      uniforms:this.uniforms, depthWrite:false,depthTest:false,toneMapped:false,
      vertexShader:`varying vec2 coord;
        void main(){ coord = position.xy*.5+.5; gl_Position = vec4(position,1.); }`,
      fragmentShader,
    }),
  )

  constructor() {
    this.mesh.frustumCulled=false
    this.scene.add(this.mesh)
  }

  draw(renderer:T.WebGLRenderer,cam:T.PerspectiveCamera,frame:TrackFrame,position:T.Vector3,
       speed:number,sideSpeed:number,seconds:number,bumper:boolean,tractor:boolean,prime:boolean,target?:Exposure) {
    if (!prime && seconds<=0) return
    const u=target??this.uniforms
    const matrix=cam.matrixWorldInverse
    const projection=cam.projectionMatrix.elements
    const nx=2/projection[0], ny=2/projection[5]
    const up=this.normal.crossVectors(frame.right,frame.forward).normalize()
    const elevation=Math.max(1,this.offset.subVectors(cam.position,position).dot(up))
    up.transformDirection(matrix)
    const a=-up.x*nx/elevation, b=-up.y*ny/elevation
    u.horizon.value.set(a,b,up.z/elevation-(a+b)*.5)
    const direction=this.velocity.copy(frame.forward)
      .multiplyScalar(Math.sqrt(Math.max(0,speed*speed-sideSpeed*sideSpeed)))
      .addScaledVector(frame.right,sideSpeed).transformDirection(matrix)
    const advance=Math.max(0,-direction.z*speed*seconds)
    u.travel.value.set(.5*advance+direction.x*speed*seconds/nx,.5*advance+direction.y*speed*seconds/ny,advance)
    u.scale.value.set(cam.aspect,1)
    if(bumper) u.subject.value.set(.5,.5,.074)
    else {
      const focus=this.offset.copy(position)
      focus.y+=tractor?1.15:.8
      focus.project(cam)
      u.subject.value.set(.5+.5*focus.x,.5+.5*focus.y,.235)
    }
    if(target) {
      // A resize or a change of shader detail can restore the High path.
      this.uniforms.colour.value?.dispose()
      this.uniforms.colour.value=null
      return
    }
    renderer.getDrawingBufferSize(this.size)
    const { x:w, y:h } = this.size
    if (!w || !h) return
    let tex=this.uniforms.colour.value
    if (!tex || tex.image.width!==w || tex.image.height!==h) {
      tex?.dispose()
      tex=this.uniforms.colour.value=new T.FramebufferTexture(w,h)
      tex.minFilter=tex.magFilter=T.LinearFilter
    }
    const high=activeGraphics().shader==='high'
    const material=this.mesh.material
    if(high!==!!material.defines.SMOOTH_EXPOSURE) {
      if(high) material.defines.SMOOTH_EXPOSURE=1
      else delete material.defines.SMOOTH_EXPOSURE
      material.needsUpdate=true
    }
    // Sample only the current frame. No history can leak across a restart,
    // a camera cut or a resolution change. Preserve the scene draw counters.
    const clear=renderer.autoClear, reset=renderer.info.autoReset
    renderer.autoClear=false
    renderer.info.autoReset=false
    try {
      renderer.copyFramebufferToTexture(tex)
      renderer.render(this.scene,this.camera)
    } finally {
      renderer.autoClear=clear
      renderer.info.autoReset=reset
    }
  }

  dispose() {
    this.uniforms.colour.value?.dispose()
    this.uniforms.colour.value=null
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
