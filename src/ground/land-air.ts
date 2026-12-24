import { highlandMist } from '../highland-mist'
import { rainFront } from '../rain-front'

// The weather between the eye and the land: wisps under the cloud deck, cloud that cuts the tops in rain, and the
// showers with their bow. Everything here works on display values, after the light and around the fog.
export const landAir = /* glsl */`
  // One texture less by day: every shader has sixteen.
  #ifdef RAIN
    uniform sampler2D noiseMap;
  #else
    #define noiseMap slowNoise
  #endif
  #define moon sunWay
  #define point vLand
  #ifdef CLOUD_LIGHT
    #define VALLEY_LIGHT
  #endif
  ${rainFront}
  ${highlandMist}
`
export const landHaze = (fog: string) => /* glsl */`
  #ifdef RAIN
    // The cloud base lies at 300 to 400 m, torn where the wind comes over the ridges.
    vec4 torn = texture(slowNoise, askew * base / 1450. + vec2(.0011,.0004) * time);
    float blown = texture(noiseMap, (base + altitude * .18 + vec2(6.4,2.7) * time) / 980., 3.).r;
    float rag = smoothstep(.25,.64,blown + .37 * (torn.g - .5));
    float ceiling = 318. + 190. * (torn.r - .5) + 90. * (blown - .5);
    float lid = smoothstep(ceiling - 105., ceiling + 60., altitude) * smoothstep(260.,900.,range);
    float scarf = (1. - smoothstep(0.,70.,abs(altitude - ceiling + 150. + 60. * torn.b))) * rag * smoothstep(300.,1000.,range);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(.50,.54,.58), vec3(1.02,1.03,1.05), clamp(1.6 * blown - .3 + .3 * scarf, 0., 1.)), clamp(.9 * lid + .5 * scarf, 0., .95));
  #endif
  lowCloud(gl_FragColor.rgb, normalize(vLand - cameraPosition), range, altitude, smoothstep(4.,13.,vCover.y));
  ${fog.replace(/\bslope\b/g, 'bentUp')}
`
