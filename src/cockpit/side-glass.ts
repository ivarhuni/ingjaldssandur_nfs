import * as T from 'three'
import { foremost } from './material'
import { smears } from './smears'
import type { Pane } from './trim'
import type { Weather } from './weathering'
import { water } from './water'

// The windows in the doors. Dry ones are not drawn at all. In rain the drops
// stand on them and the wind draws threads of water towards the tail; in winter
// ice sits on the sill. Only what covers the view is drawn, and it goes
// into the depth of the picture: so the valley streaks by behind sharp drops.

const fragment=/* glsl */`
  #include <common>
  #include <lights_pars_begin>
  varying vec2 onGlass;
  varying vec3 seen;
  varying vec4 margin;
  uniform sampler2D smeared;
  uniform vec4 air;    // rain, ice, how far the wind has drawn the threads, how far the slow ones have run down
  uniform float pace;  // 0 standing .. 1 fast
  ${water}
  void main() {
    vec2 p = onGlass;
    float edge = min(min(margin.x,margin.y),min(margin.z,margin.w)), cover = 0.;
    vec3 sky = vec3(.35), ground = vec3(.1), sun = vec3(0.), colour = vec3(0.); float glare = 0.;
    #if NUM_HEMI_LIGHTS > 0
      sky = hemisphereLights[0].skyColor*.3183; ground = hemisphereLights[0].groundColor*.3183;
    #endif
    #if NUM_DIR_LIGHTS > 0
      sun = directionalLights[0].color*.3183; glare = max(0.,dot(normalize(seen),directionalLights[0].direction));
    #endif
    if (air.y > .01) {
      vec4 stuck = texture2D(smeared,p*vec2(.98,1.96));
      float reach = air.y*(.018+.07*smoothstep(.34,.04,min(margin.x,margin.y))+.05*stuck.g), ice = smoothstep(reach,reach*.25,margin.z);
      ice *= smoothstep(.06,.55,stuck.b+ice*ice*.75);
      colour = (sky*vec3(1.02,1.12,1.24)+sun*(.24+.40*pow(glare,5.)))*(.70+.45*stuck.b); cover = ice*.85;
    }
    if (air.x > .01) {
      vec3 w = beads(p,.0135,99.,5.), small = beads(p+vec2(.0061,.0037),.0068,99.,23.);
      if (small.z*.7 > w.z) w = small;
      // Fast air draws them back and a little down, slow ones run down.
      const vec2 way = vec2(.966,-.259);
      vec3 fast = runner(vec2(dot(p,vec2(-way.y,way.x)),dot(p,way)),99.,air.z,1.), slow = runner(p.xy,99.,-air.w,-1.);
      fast.xy = fast.x*vec2(-way.y,way.x)+fast.y*way;
      fast.z *= smoothstep(.25,.6,pace); slow.z *= smoothstep(.6,.25,pace);
      if (fast.z > w.z) w = fast;
      if (slow.z > w.z) w = slow;
      w.z *= air.x*smoothstep(.004,.012,edge);
      colour = mix(colour,throughDrop(w.xy,sky,ground,sun),max(w.z,step(cover,.01))); cover = max(cover,w.z*.88);
    }
    if (cover < .16) discard;
    gl_FragColor = vec4(colour*cover,cover);
  }
`

export class SideGlass {
  readonly mesh:T.Mesh
  readonly material:T.ShaderMaterial
  private readonly air=new T.Vector4()

  /** panes in the frame of the cabin: foot in front, foot behind, head behind, head in front. */
  constructor(panes:readonly Pane[]) {
    const at:number[]=[], glass:number[]=[], margin:number[]=[], index:number[]=[]
    panes.forEach((pane,i)=>{
      const [a,b,c,d]=pane.map(q=>new T.Vector3(...q)), wide=(a.distanceTo(b)+c.distanceTo(d))/2, tall=(a.distanceTo(d)+b.distanceTo(c))/2
      for (const [q,u,v] of [[a,0,0],[b,1,0],[c,1,1],[d,0,1]] as const) {
        at.push(q.x,q.y,q.z)
        glass.push(q.z+i*3.7,q.y)
        margin.push(u*wide,(1-u)*wide,v*tall,(1-v)*tall)
      }
      index.push(...[0,1,2,0,2,3].map(k=>4*i+k))
    })
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(at,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(glass,2))
    g.setAttribute('rim',new T.Float32BufferAttribute(margin,4))
    g.setIndex(index)
    this.material=new T.ShaderMaterial({
      name:'Cockpit side glass', transparent:true, premultipliedAlpha:true, side:T.DoubleSide, lights:true,
      uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,{ smeared:{value:null}, air:{value:null}, pace:{value:0} }]),
      vertexShader:`attribute vec4 rim; varying vec2 onGlass; varying vec3 seen; varying vec4 margin; void main() { onGlass = uv; margin = rim; vec4 at = modelViewMatrix*vec4(position,1.); seen = at.xyz; gl_Position = projectionMatrix*at; ${foremost} }`,
      fragmentShader:fragment,
    })
    this.material.uniforms.smeared.value=smears()
    this.material.uniforms.air.value=this.air
    this.mesh=new T.Mesh(g,this.material)
    this.mesh.name='Cockpit side glass'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=59
    this.mesh.userData.castShadow=false
  }

  update(dt:number, {wet,speed,cold}:Weather) {
    const {air}=this
    air.x=wet
    air.y=cold ? 1 : 0
    const pace=T.MathUtils.smoothstep(speed,4,34)
    this.material.uniforms.pace.value=pace
    air.z+=(.10+.75*pace)*dt
    air.w+=.05*dt
    this.mesh.visible=air.x>.01 || air.y>.01
  }

  /** The material goes with the others of the bench. */
  dispose() { this.mesh.geometry.dispose() }
}
