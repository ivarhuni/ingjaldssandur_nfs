import { rainFront } from '../rain-front'

// The weather between the eye and the land: in rain cloud cuts the tops, and the showers bring their bow. A clear day or
// evening lays nothing over the mountains; their own face is what one sees. Everything here works on display values, after the light and around the fog.
export const landAir = /* glsl */`
  #ifdef RAIN
    uniform sampler2D noiseMap;
    #define moon sunWay
    #define point vLand
  #endif
  ${rainFront}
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
  ${fog.replace(/\bslope\b/g, 'bentUp')}
`
