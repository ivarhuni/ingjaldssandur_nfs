/**
 * Three's lights, and with them vec3 sunHere: the sun or the moon as it reaches this place, after the shadows of hills, clouds and
 * things. What the sunlit ground throws back at a stone is a share of this; a share of the lamp itself would light up stones that lie in shade.
 * Goes in place of '#include <lights_fragment_begin>' and leaves that line standing, because the valley's light and the road's shadows look for it.
 */
export const lightsWithSunHere = /* glsl */ `
  vec3 sunHere = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    #undef RE_Direct
    #define RE_Direct(light, p, n, v, c, m, r) { if (light.direction == directionalLights[0].direction) sunHere = light.color; RE_Direct_Physical(light, p, n, v, c, m, r); }
  #endif
  #include <lights_fragment_begin>
`
