import * as T from 'three'
import { freshlyCut } from './hay-rows'
import { front, gusts } from './meadow-gusts'
import { hayKind, herbGLSL, mostKinds } from './meadow-herbs'
import { tidy, tidyGLSL } from './meadow-tidy'

// The meadow and the new land (ground/land.ts) are one thing. The land says
// what lies where: heath, pasture, hay, bog, gravel, rock. From the same words,
// in the same shader, this says how tall the grass stands there. The map the
// blades grow from (meadow-plan.ts) is the land's own shader seen from above
// with an ending of its own, in the light of the real scene, so a blade has the
// colour of the ground it stands on at every hour and in every weather; and the
// ground below the blades lies in their shade.

/** sod: how much of the ground grass covers. tall: how high it stands, 1 is half a metre. ridge: cut hay in rows. Reads the names of landLook.surface. */
const standing = /* glsl */`
  float sod = leafy * smoothstep(.58,.79,up.y) * (1. - smoothstep(168.,262.,altitude)) * smoothstep(.5,1.5,vCover.z) * smoothstep(1.4,2.8,altitude);
  float tuft = clamp(.5 + .9*(small.r - .5) + .8*(fine.g - .5) + .6*(mid.g - .5),0.,1.), crown = smoothstep(-.12,.42,lump);
  // Heath is cropped to the root between its tussocks. Pasture is a carpet with tufts the sheep have left.
  float tall = mix(.11 + .12*tuft + .20*crown,.19 + .20*tuft + .12*crown,tended);
  tall = mix(tall,.42 + .22*tuft,spring);
  tall = mix(tall,.60 + .26*tuft,bog);
  // Nobody cuts the first metres beside the road.
  float rank = 1. - smoothstep(2.,7.,vCover.y + 5.*(mid.r - .5) + 2.*(fine.g - .5));
  tall = mix(tall,.50 + .42*tuft,rank * wild);
  // Hay: tall until the mower comes, stubble behind it, a rank strip along the wire.
  float mown = max(smoothstep(.44,.66,plot.y + .25*(mid.g - .5)),step(${(freshlyCut - .002).toFixed(3)},plot.w));
  float hayTall = mix(mix(.46,.88,smoothstep(.12,.42,plot.y)) + .16*(tuft - .5),.19 + .08*tuft,mown);
  tall = mix(tall,mix(.80 + .12*tuft,hayTall,smoothstep(.4,2.,edge)),field);
`

/** A lawn that somebody mows: young green, of one tone, lighter than what stands round it. */
const mownLawn = /* glsl */`
  float lawn = lawnAt(base,fine.r) * leafy;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.225,.290,.092) * (.90 + .20*fine.r),.72 * lawn);
  // Nobody plays on tussocks: the ground under a lawn has been levelled, and takes the light as one.
  bentUp = normalize(mix(bentUp,up,.65 * lawn));
  landOpen = mix(landOpen,1.,.5 * lawn);
`

/** The great gust (meadow-gusts.ts) runs over the slopes as well, where no blade stands: a pale wave as wide as the valley. */
const wave = /* glsl */`
  {
    float late = fract((.921*base.x + .39*base.y + time*${front.speed.toFixed(1)} + 60.*(mid.g - .5)) * ${(1 / front.apart).toFixed(10)}) * ${front.apart.toFixed(1)};
    float silver = smoothstep(0.,9.,late) * smoothstep(${front.deep.toFixed(1)},14.,late) * leafy * silvering;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))) * vec3(1.08,1.13,1.00),.30 * silver) * (1. + .40*silver);
  }
`

type Look = T.MeshStandardMaterial
const looks = new WeakMap<T.Material, { meadowDepth: T.IUniform<number> }>()
const before = 'float roughnessFactor = landRough;'
const swap = (source: string, from: string, to: string) => {
  if (source.split(from).length !== 2) throw Error('The shader of the land has changed: ' + from)
  return source.replace(from, () => to)
}

/** Lets the ground darken below standing blades. Call it before anything else touches the material. */
export function shadeBelow(material: Look) {
  const look = { meadowDepth: { value: 0 } }, { onBeforeCompile, customProgramCacheKey } = material
  looks.set(material, look)
  material.customProgramCacheKey = () => customProgramCacheKey.call(material) + '-below-meadow'
  material.onBeforeCompile = function(shader, renderer) {
    onBeforeCompile.call(this, shader, renderer)
    Object.assign(shader.uniforms, look, tidy.uniforms, { silvering: gusts.uniforms.silvering })
    shader.fragmentShader = 'uniform float meadowDepth, silvering;\n' + tidyGLSL + swap(shader.fragmentShader, before, /* glsl */`
      ${wave}
      if (meadowDepth > 0. && range < 92.) {
        ${mownLawn}
        ${standing}
        tall *= 1. - .85*lawn;
        diffuseColor.rgb *= 1. - meadowDepth * vec3(.96,.84,1.) * mix(.46,.10,smoothstep(3.,30.,range)) * smoothstep(.03,.26,sod * tall) * (1. - smoothstep(58.,92.,range)) * mix(1.,.45,smoothstep(.30,.85,(cameraPosition.y - p.y) / range) * smoothstep(2.,10.,range));
      }
      ${before}`)
  }
  return material
}
/** The switch for that shade, when the material has one. */
export const shadeOf = (material: T.Material) => looks.get(material)?.meadowDepth

const second = 'layout(location = 1) out highp vec4 herb;\n'
/** Turn the land's fragment shader into the one that draws the map for the grass. */
export function landPlanFragment(source: string) {
  // The map is kept for minutes: no gust may be painted into it.
  source = source.replace(wave, '')
  source = swap(source, before, /* glsl */`
    ${standing}
    float ridge = field > .01 ? hayRidge(base + vec2(676.46,1917.8),plot.z,plot.w,edge,small.r).x * field : 0.;
    // The rank grass of the verge is greener than the heath behind it.
    float olive = rank * wild * (1. - bog) * leafy;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.190,.236,.080) * (.74 + .52*fine.r),.62 * olive);
    ${mownLawn}
    ${before}`)
  const from = '#include <opaque_fragment>', end = source.indexOf(from)
  if (end < 0) throw Error('The shader of the land has changed: ' + from)
  source = source.slice(0, end) + /* glsl */`
    float lot = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    herb = herbsOf(base,vCover.y,vCover.z,altitude,field,lot);
    herb.b = clamp(.6*herb.b + .5*(1. - tended)*wild*(.5 + .5*crown) - .3*bog,0.,1.);
    // Lupines shade the grass below them; cotton grass stands in short sedge.
    if (abs(herb.r * ${mostKinds}. - 9.) < .5) tall = mix(tall,.55,herb.a);
    if (abs(herb.r * ${mostKinds}. - 5.) < .5) tall = mix(tall,.40 + .2 * tuft,herb.a);
    if (abs(herb.r * ${mostKinds}. - 15.) < .5) tall = mix(tall,.13 + .10 * tuft,herb.a);
    // Cut hay is a kind of its own: it stands for how high the ridge is.
    if (ridge > .06) { herb = vec4(${(hayKind / mostKinds).toFixed(6)},0.,1.,ridge); tall = .5; }
    tall = tidied(base,tall,fine.r,herb);
    gl_FragColor = vec4(max(totalDiffuse,0.),sod * tall);
  }
  `
  return second + 'uniform sampler2D herbNoise;\n' + swap(source, 'void main() {', herbGLSL('herbNoise') + (source.includes(tidyGLSL) ? '' : tidyGLSL) + '\n  void main() {')
}

/** The land as the plan draws it: the same material with the ending above. */
export function landPlan(from: Look, herbNoise: T.Texture) {
  const turf = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  turf.name = 'Meadow plan'
  turf.toneMapped = false
  // Whatever has been hung on the land since it was made, the shadow of the mountains and the clouds, hangs on this too.
  turf.customProgramCacheKey = () => from.customProgramCacheKey() + '-meadow-plan'
  turf.onBeforeCompile = function(shader, renderer) {
    from.onBeforeCompile.call(this, shader, renderer)
    shader.uniforms.herbNoise = { value: herbNoise }
    Object.assign(shader.uniforms, tidy.uniforms)
    // No car's lamps shine here, so where they were a moment ago is of no matter.
    delete shader.uniforms.lampData
    shader.fragmentShader = landPlanFragment(shader.fragmentShader)
  }
  return turf
}

/** Copies of the lamps of a scene, for a scene of their own: its sun without a shadow, its sky, nothing that a car carries. */
export class Daylight {
  readonly scene = new T.Scene()
  private readonly pairs: { from: T.DirectionalLight | T.HemisphereLight, to: T.DirectionalLight | T.HemisphereLight }[] = []
  constructor(private readonly from: T.Scene) {
    // The land's shader names the fog, so there is one, as clear as glass.
    this.scene.fog = new T.FogExp2(0x000000, 0)
    for (const light of from.children) {
      const to = light instanceof T.DirectionalLight ? new T.DirectionalLight() : light instanceof T.HemisphereLight ? new T.HemisphereLight() : undefined
      if (!to) continue
      this.pairs.push({ from: light as T.DirectionalLight, to })
      this.scene.add(to)
    }
    this.follow()
  }
  follow() {
    const { scene, from, pairs } = this
    scene.environment = from.environment
    scene.environmentIntensity = from.environmentIntensity
    scene.environmentRotation.copy(from.environmentRotation)
    for (const { from, to } of pairs) {
      to.color.copy(from.color)
      to.intensity = from.visible ? from.intensity : 0
      to.position.copy(from.position)
      // The sun travels with the car. Only the way it shines counts here.
      if (from instanceof T.DirectionalLight) to.position.sub(from.target.position)
      if (from instanceof T.HemisphereLight) (to as T.HemisphereLight).groundColor.copy(from.groundColor)
      to.updateMatrixWorld()
    }
  }
}
