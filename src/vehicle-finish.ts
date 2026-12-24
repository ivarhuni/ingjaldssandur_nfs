import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, Vector4 } from 'three'
import { activeGraphics } from './graphics'
import { type Cabin, installCabin } from './cabin-glass'

const panels = new Set(['Bodywork', 'Motorsport wrap', 'Coach enamel', 'Rolled guards', 'Privacy glass', 'Polarized glass'])

// Match the two work strips, festoons and hay doors in workshop.ts.
// Only the workshop uses point lights. Three strips this block entirely
// from the outdoor programs, which use the local skyline instead.
const workshop = /* glsl */`
  #if NUM_POINT_LIGHTS > 0
  {
    vec3 eye = normalize(vViewPosition);
    vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
    mat2 room = mat2(.841901,.539632,-.539632,.841901);
    vec2 origin = room * point.xz;
    vec2 slope = room * ray.xz;
    float blur = roughnessFactor * roughnessFactor;

    vec2 roof = abs(origin + slope * ((3.745 - point.y) / max(.04,ray.y)));
    float d = (roof.x - 2.78) / (.09 + blur * 1.65);
    float ice = (1. - smoothstep(3.32,3.68,roof.y)) / (1. + d*d) * smoothstep(.06,.36,ray.y);

    // The nearer elevation reflects one string of bulbs. Use its real
    // spacing and a bigger footprint for the rougher enamel.
    vec2 reach = (vec2(4.88,7.14) - sign(slope)*origin) / max(abs(slope),vec2(.001));
    float distanceToWall = min(reach.x,reach.y);
    vec2 hit = origin + slope * distanceToWall;
    bool side = reach.x < reach.y;
    float x = side ? hit.y : hit.x;
    float y = point.y + ray.y * distanceToWall;
    float spacing = side ? .514 : .574;
    float drop = side ? .411 : .934;
    float u = side ? fract(x/7.2+.5) : clamp(.5+x/10.91,0.,1.);
    float wire = 3.48 - 4.*u*(1.-u)*drop;
    vec2 gap = vec2(mod(x+.5*spacing,spacing)-.5*spacing,y-wire)/(.052 + blur*1.48);
    float gold = 1./(1.+dot(gap,gap));
    float opening = smoothstep(6.,7.,hit.y)*(1.-smoothstep(.61,1.,abs(hit.x)))
                   *smoothstep(.32,2.94,y)*(1.-smoothstep(3.1,3.56,y));
    vec3 glint = vec3(.44,.68,.92)*ice + vec3(.13,.34,.52)*opening + vec3(1.,.416,.117)*gold;
    float rim = 1. - clamp(dot(eye,normal),0.,1.);
    #ifdef CABIN_GLASS
      if (panePoint.w > .5) {
        outgoingLight = cabinLight(outgoingLight,vec3(.073,.093,.12),.63*(1.-rim*rim));
      }
    #endif
    outgoingLight += glint * (.17 + .43*rim*rim) * (1. - smoothstep(.27,.56,roughnessFactor));
  }
  #endif
  #include <opaque_fragment>
`

export interface Wing { span: number, y: number, z: number, gt: boolean, foot: [number,number,number] }

// The outdoor cube and the garage lights cannot see the car itself. Trace
// the rear pane's reflection to the blade in sprung body coordinates. A
// single interpolator carries both the main plane and the GT's upper slot.
const bladeImage = /* glsl */ `
  #include <begin_vertex>
  wingHit = vec4(0.);
  postHit = vec2(0.);
  if (uv.x >= 1. && position.z > .5 && abs(normal.x) < .54) {
    vec3 sight = (modelViewMatrix * vec4(position,1.)).xyz * mat3(modelViewMatrix);
    vec3 ray = reflect(normalize(sight),normal);
    vec2 slope = ray.xz / max(.08,ray.y);
    float lift = wing.y - position.y;
    float u = (position.x + lift * slope.x) / wing.x;
    float sweep = min(1.,u*u);
    float z = position.z - wing.z - mix(.044,-.048,wing.w) * sweep;
    z += (lift + .031 * sweep * sweep) * slope.y;
    wingHit = vec4(u,z,z + .105 * slope.y - .159,
      smoothstep(.08,.27,ray.y) * smoothstep(.0,.035,lift));
    // Intersect the inclined support plane, from the roof or boot mount
    // to the underside of the blade or the bend in the GT swan neck.
    vec2 rise = wing.yz - wingFoot.yz + mix(vec2(-.027,-.022),vec2(.068,-.193),wing.w);
    float gap = rise.y - slope.y * rise.x;
    float base = wingFoot.y - position.y;
    float t = (position.z - wingFoot.z + base * slope.y) / (abs(gap) < .01 ? .01 : gap);
    postHit = vec2(position.x + (base + t * rise.x) * slope.x, t);
  }
`

const wingShade = /* glsl */ `
  // Attenuate the reflected image in linear light, after the local sky
  // and workshop strips have been added. Soften subpixel edges at range.
  {
    float feather = .021 + .62 * fwidth(wingHit.y);
    float chord = mix(.122,.139,wing.w);
    float mainBlade = 1. - smoothstep(chord-feather,chord+feather,abs(wingHit.y));
    float slot = 1. - smoothstep(.074-feather,.074+feather,abs(wingHit.z));
    float span = 1. - smoothstep(.95,1.05,abs(wingHit.x));
    float post = 1. - smoothstep(.012,.055,abs(abs(postHit.x) - wingFoot.x));
    post *= 1. - smoothstep(.43,.61,abs(postHit.y - .5));
    gl_FragColor.rgb *= 1. - .64 * wingHit.w * max(post,span * max(mainBlade,slot * wing.w));
  }
  #include <tonemapping_fragment>
`

// The near glass and its one-draw rival share the same seat and pillar
// stations. Keep an association only for as long as the car is in play.
export const cabinFor = new WeakMap<Group, Cabin>()

export function finishPanels(frame: Group, wing?: Wing, cabin?: Cabin) {
  // The driver's seat is built from it on every tier.
  if (cabin) cabinFor.set(frame, cabin)
  if (activeGraphics().shader !== 'high') return
  const finished = new Set<MeshStandardMaterial>()
  frame.traverse(node => {
    if (!(node instanceof Mesh)) return
    const mat = node.material
    if (!(mat instanceof MeshStandardMaterial) || finished.has(mat)) return
    if (cabin && mat.name === 'Polished alloy') {
      // The window beading and exhaust lips return a sharper horizon
      // than the painted panels. Keep the existing prefiltered sky.
      mat.roughness *= .79
      mat.envMapIntensity *= 1.49
      finished.add(mat)
      return
    }
    if (!panels.has(mat.name)) return
    finished.add(mat)
    // Real lacquer mirrors the room itself (src/lacquer.ts).
    if (mat.userData.lacquer) return
    // Keep the red base coat, wraps and oxidised enamel intact. Outdoor
    // reflections still pass through the valley, dust and rain treatments.
    const glass = mat.name.endsWith('glass')
    if (mat.map?.name !== 'Worn enamel') {
      mat.envMapIntensity *= glass ? 1.24 : 1.08
      mat.roughness *= glass ? .9 : .95
      if (mat instanceof MeshPhysicalMaterial) mat.clearcoatRoughness = .135
    }
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey()
    const blade = glass && wing ? new Vector4(wing.span,wing.y,wing.z,Number(wing.gt)) : undefined
    const interior = glass ? cabin : undefined
    const lacquer = cabin && (mat.name === 'Bodywork' || mat.name === 'Motorsport wrap')
    mat.customProgramCacheKey = () => key + '-workshop-tubes' + (blade ? '-wing' : '') + (interior ? '-cabin' : lacquer ? '-lacquer' : '')
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', workshop)
      if (interior) installCabin(shader, interior)
      if (lacquer) {
        const header = 'varying vec2 panelProfile;\n'
        shader.vertexShader = header + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          panelProfile = vec2(position.y,normal.y);
        `)
        shader.fragmentShader = '#define ROAD_LACQUER\n' + header + shader.fragmentShader
      }
      if (blade && wing) {
        const header = 'uniform vec4 wing; uniform vec3 wingFoot; varying vec4 wingHit; varying vec2 postHit;\n'
        shader.uniforms.wing = { value: blade }
        shader.uniforms.wingFoot = { value: new Vector3(...wing.foot) }
        shader.vertexShader = header + shader.vertexShader.replace('#include <begin_vertex>', bladeImage)
        shader.fragmentShader = header + shader.fragmentShader.replace('#include <tonemapping_fragment>', wingShade)
      }
    }
  })
}
