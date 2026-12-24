// What every water of High is made of (river.ts, sea.ts). Light is linear and in
// the same measure as the land beside it: the scene's own sun, its shadow, the
// clouds and the sky fall on the bed and the foam through Three's lights, and
// what comes off the surface is added at the end.

/** Slopes of the tile of waves (coastal-waves.ts) brought to a mean square of one. */
export const waterGLSL = /* glsl */ `
  uniform sampler2D waveTile, laceTile;
  uniform samplerCube skyCube;
  uniform vec3 sunWay;
  uniform float seconds;
  // xy: rise of the surface along x and y of the tile, z: height, w: how sharp a crest is.
  vec4 wavesAt(vec2 q, vec2 dx, vec2 dy, float span) { return (textureGrad(waveTile, q / span, dx / span, dy / span) - .502) * vec4(6.64,7.70,7.50,6.92); }
  // How much of a train of waves a pixel still shows; the rest becomes roughness.
  float shows(float pixel, float span) { return 1. - smoothstep(.012, .13, pixel / span); }
  // Light thrown back by a surface whose small waves have this much spread (Bruneton 2010).
  float mirrorShare(float facing, float spread) {
    float s = sqrt(spread);
    return .02 + .98 * pow(1. - facing, 5. * exp(-2.69 * s)) / (1. + 22.7 * pow(s, 1.5));
  }
  // The sun in all the small facets a pixel holds (Cox and Munk 1954).
  float sunPath(vec3 eye, vec3 light, vec2 slope, float spread) {
    vec3 h = normalize(eye + light);
    if (h.y <= .02) return 0.;
    vec2 miss = -h.xz / h.y - slope;
    float up = h.y * h.y, facing = .02 + .98 * pow(1. - max(0., dot(eye, h)), 5.);
    return min(260., facing * exp(-.5 * dot(miss, miss) / spread) / (6.2832 * spread * 4. * max(.07, eye.y) * up * up));
  }
  // Rings where drops of rain have struck, as a slope.
  vec2 dropRings(vec2 p, float t) {
    vec2 sum = vec2(0.);
    for (int i = 0; i < 2; i++) {
      float f = float(i);
      vec2 q = p * (1.7 + 1.1 * f) + f * 11.3, c = floor(q);
      vec3 h = fract(vec3(c.xyx) * vec3(.1031,.1030,.0973));
      h += dot(h, h.yzx + 33.33);
      h = fract((h.xxy + h.yzz) * h.zyx);
      float life = fract(t * (.75 + .5 * h.z) + h.z * 9.);
      vec2 o = fract(q) - (.32 + .36 * h.xy);
      float l = length(o), front = life * .32, d = (l - front) * 26.;
      sum += o / max(l,.02) * sin(d * 1.6) * exp(-d * d * .35) * (1. - life) * (1. - life);
    }
    return sum;
  }
  // Foam: how much of it there is cuts a pattern of threads, nets and sheets.
  float foamCover(float much, float field, float blurred) {
    float cut = 1. - .92 * much;
    float net = smoothstep(cut - .05, cut + .17, field) * smoothstep(.02, .12, much);
    return mix(net, much * much * (1.5 - .5 * much), blurred);
  }
`

/** Put behind Three's lights: what the lights did to a white sheet here, and how much of the sun gets through. */
export const waterLights = /* glsl */ `
    vec3 paper = max(diffuseColor.rgb * RECIPROCAL_PI, vec3(1e-4));
    vec3 sunFall = reflectedLight.directDiffuse / paper, skyFall = reflectedLight.indirectDiffuse / paper;
    vec3 sunColour = vec3(0.);
    float sunSeen = 0.;
    #if NUM_DIR_LIGHTS > 0
      sunColour = directionalLights[0].color;
      float slant = max(.03, dot(normal, directionalLights[0].direction));
      sunSeen = clamp(dot(sunFall, vec3(.3,.6,.1)) / (dot(sunColour, vec3(.3,.6,.1)) * slant + 1e-5), 0., 1.);
      sunSeen = smoothstep(.12, .9, sunSeen);
    #endif
`
