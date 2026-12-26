import * as T from 'three'
import { activeGraphics } from './graphics'
import { moonlight, moonlit } from './toy-surface'

// Everything this mission lays and throws is snow, and the snow of the land lies
// right beside it. So it takes the light of the night as the land does: pale, a
// little blue in the shade and, on High, with the moon's sheen on it
// (ground/land-glsl.ts, snow-skin.ts). On Medium and Low the land is painted, and
// this snow comes out in the same paint (snow-edge.ts, paintedSnow). Of its own
// colour it keeps how light it is and nothing else. Stones and tyre prints in the
// lane are no snow and stay as they are, and a lamp keeps its own light.
const look = `
  float snowy=smoothstep(.10,.30,diffuseColor.b);
  const vec3 snowLuma=vec3(.2126,.7152,.0722);
  diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,snowLuma)*vec3(.976,1.003,1.040),snowy);
`
const onHigh = `
  reflectedLight.directDiffuse*=mix(1.,1.15,snowy);
  reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.84,.96,1.176),snowy);
  reflectedLight.directSpecular*=mix(.16,.7,snowy);
  reflectedLight.indirectSpecular*=.30;
  ${moonlit('snowy')}
  totalEmissiveRadiance=mix(totalEmissiveRadiance,dot(totalEmissiveRadiance,snowLuma)*vec3(.805,.985,1.28),snowy);
`
const painted = `
  {
    const vec3 pale=vec3(.655,.881,1.151);
    vec3 moon=reflectedLight.directDiffuse,sky=reflectedLight.indirectDiffuse;
    float cold=smoothstep(-.1,.1,(moon.b-moon.r)/max(1e-5,moon.b));
    reflectedLight.directDiffuse=mix(moon,dot(moon,snowLuma)*pale,snowy*cold);
    reflectedLight.indirectDiffuse=mix(sky,dot(sky,snowLuma)*pale,snowy);
    totalEmissiveRadiance=mix(totalEmissiveRadiance,dot(totalEmissiveRadiance,snowLuma)*pale,snowy);
    #ifdef TONE_MAPPING
      // The land's paint goes to the picture as it is. Lit snow goes through the toe
      // of hdr.ts, which takes .04 of every colour and most of all of the red: back with it.
      totalEmissiveRadiance+=snowy*.04/toneMappingExposure;
    #endif
  }
`

export type SnowMaterial = T.MeshStandardMaterial|T.MeshLambertMaterial
/** dress: what else the shader of this snow is told, before the light. */
export function ploughSnow(own:T.MeshLambertMaterialParameters,dress?:(material:SnowMaterial)=>void):SnowMaterial {
  const high=activeGraphics().shader==='high', moon=high?moonlight():undefined
  const material:SnowMaterial=high?new T.MeshStandardMaterial({roughness:.62,metalness:0,...own} as T.MeshStandardMaterialParameters):new T.MeshLambertMaterial(own)
  dress?.(material)
  const compile=material.onBeforeCompile,key=dress?material.customProgramCacheKey():''
  material.customProgramCacheKey=()=>key+'plough-snow-'+(high?'high':'painted')
  material.onBeforeCompile=function(shader,renderer) {
    compile.call(this,shader,renderer)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <emissivemap_fragment>',()=>'#include <emissivemap_fragment>\n'+look)
      .replace('#include <aomap_fragment>',()=>'#include <aomap_fragment>\n'+(high?onHigh:painted))
    if(moon) {
      Object.assign(shader.uniforms,moon)
      shader.fragmentShader='uniform vec4 moonShade;\nuniform vec3 moonFace;\n'+shader.fragmentShader
    }
  }
  return material
}
