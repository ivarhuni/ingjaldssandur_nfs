import { activeGraphics } from './graphics'
import { groundMeans } from './ground/means'
import { groundGLSL, groundUniforms, hasMaterial } from './material-library'
import type { SkyLight } from './sky'

// On High the yards and drives of the farms are made of the same photographed gravel as the road (material-library.ts),
// stone by stone: rolled hard under the wheels and loose beside them. It brings its light and dark, the colour stays that
// of the farm.

/** Are the pictures of the gravel here? Below High, and until they have come, a yard is painted. */
export const hasYardGravel = () => activeGraphics().shader === 'high' && hasMaterial('gravel-hard') && hasMaterial('gravel-loose')

/** How much of the light on a yard comes from the sun or the moon. */
export const sunnyYard = (light: SkyLight) => light === 'day' ? .62 : light === 'sunset' ? .55 : light === 'rain' ? .2 : .35

export const yardGravelUniforms = (light: SkyLight) => ({ groundColour: groundUniforms.groundColour,
  groundRelief: groundUniforms.groundRelief, sunny: { value: sunnyYard(light) } })

/** The gravel at `spot`, metres of the world, around 1. tread: how hard it is rolled. shade: what the sun leaves here. high: 0 in the soil, 1 on top of the stones. */
export const yardGravelGLSL = /* glsl */`
  #define GROUND_NEAR
  ${groundGLSL}${groundMeans}
  uniform float sunny;
  varying vec2 spot;
  #if NUM_DIR_LIGHTS > 0
    struct DirectionalLight { vec3 direction; vec3 color; };
    uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
  #endif
  vec3 yardGravel(float tread, float shade, out float high) {
    vec2 wide = dFdx(spot), deep = dFdy(spot);
    Ground rolled = ground(GROUND_GRAVEL_HARD,spot,wide,deep), loose = ground(GROUND_GRAVEL_LOOSE,spot,wide,deep);
    rolled.colour /= groundMean[GROUND_GRAVEL_HARD];
    loose.colour /= groundMean[GROUND_GRAVEL_LOOSE];
    high = clamp(mix(loose.height/groundDepth[GROUND_GRAVEL_LOOSE],rolled.height/groundDepth[GROUND_GRAVEL_HARD],tread),0.,1.);
    Ground gravel = groundMix(loose,rolled,clamp(.25+.75*tread,0.,1.),.012);
    float direct = sunny * smoothstep(.6,1.,shade), raking = 1.;
    #if NUM_DIR_LIGHTS > 0
      vec3 sun = (vec4(directionalLights[0].direction,0.)*viewMatrix).xyz;
      raking = clamp(1. - dot(gravel.slope,sun.xz)/max(sun.y,.3),.2,1.9);
    #endif
    return pow(clamp(gravel.colour*mix(1.12*gravel.open,1.06*raking*mix(gravel.open,1.,.6),direct),.05,2.6),vec3(.4545));
  }
  // A yard does not fade into the grass: its last stones lie in it one by one.
  float yardEdge(float worn, float high, float range) {
    float border = smoothstep(.02,.24,worn)*(1.-smoothstep(.7,1.,worn))*(1.-smoothstep(18.,60.,range));
    return mix(worn,smoothstep(.15,.85,worn + .62*(high-.5)),border);
  }
`
