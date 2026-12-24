// The green of an Icelandic meadow. The painted ground began as an emerald that
// no field up there has: grass in the sun is a warm yellow green, hue 72 to 88
// degrees, and only where the sun does not reach does it turn towards 95. The
// blades take their colour from the ground, so putting it right here puts both
// right, near the lens and on the far side of the valley.

/**
 * sward(): the colour of turf before any light falls on it, put right. Dry
 * ochre, moss and bare soil are left as they are: only what is greener than
 * yellow moves, and the farther it is from yellow the farther it moves.
 */
export const swardGLSL = /* glsl */`
  vec3 sward(vec3 turf) {
    // Red as a share of the way from blue to green tells the hue: .33 is 80 degrees, .67 is 100.
    float red = max(turf.r,.52*turf.g + .20*turf.b + .28*turf.r);
    float green = smoothstep(-.02,.09,turf.g - turf.b);
    // Never as strong as paint from a tube: some of the sky lies on every leaf.
    vec3 ripe = vec3(red,turf.g,mix(turf.b,.60*turf.g,.7));
    // Dead grass is straw, not clay.
    float ochre = smoothstep(0.,.12,turf.r - turf.g) * smoothstep(.02,.10,turf.g - turf.b);
    turf = mix(turf,dot(turf,vec3(.36,.54,.10)) * vec3(1.13,1.01,.67),.75 * ochre);
    #if defined(DAY)
      return mix(turf,ripe * vec3(1.36,1.30,1.22),green);
    #elif defined(RAIN)
      return mix(turf,ripe * vec3(1.06,1.04,.94),green);
    #else
      return mix(turf,ripe,.6 * green);
    #endif
  }
`
