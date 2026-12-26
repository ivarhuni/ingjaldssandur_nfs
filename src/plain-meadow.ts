// The meadow of Medium and Low, where no blade stands. The ground was one even green there: two people on a carpet.
// What tells a field from a carpet is drawn in the paint itself, from the noise the ground has read already, so it asks
// for no further picture: moss in the damp hollows and straw on the dry crowns, darker tufts a stride apart that the sheep have
// left, and a few flowers in drifts near the lens.

/** Before main(), after tidyGLSL. The place of a flower in its square of the field, always the same one. */
export const plainMeadowGLSL = /* glsl */`
  vec3 flowerLots(vec2 cell) {
    vec3 q = fract(vec3(cell.xyx) * vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // green: the colour of the turf before any light falls on it. hay: x is 1 in a hayfield, y on the uncut strip round it. Where somebody
  // keeps a lawn (meadow-tidy.ts) it is short and of one tone, without a tuft or a flower, and frays into the meadow at its edge.
  vec3 plainMeadow(vec3 green, vec2 base, float range, float area, vec2 hay, vec4 broad, vec4 mottle, vec4 turf) {
    float pixel = max(.004,max(length(dFdx(base)),length(dFdy(base)))), field = hay.x;
    float near = area * (1. - smoothstep(120.,340.,range));
    if (near < .002) return green;
    float lawn = lawnAt(base,turf.r), rough = 1. - lawn;
    hay.y *= rough;
    // Patches a few strides wide, frayed by what is as broad as a hand: several of them lie in every view, and none fills it.
    float lie = .8*(mottle.g - .43) + .55*(mottle.a - .5) + .45*(turf.r - .5) + .2*(broad.g - .43);
    float damp = smoothstep(.02,.24,-lie) * rough, dry = smoothstep(.03,.26,lie) * rough;
    green *= mix(vec3(1.),vec3(.74,.88,.78),near * damp * mix(.85,.45,field));
    green *= mix(vec3(1.),vec3(1.12,1.06,.90),near * dry * mix(.85,.40,field));
    // The painted hay is a strong yellow. Near the lens it comes towards the green that High gives the same field.
    green = mix(green,dot(green,vec3(.3,.6,.1)) * vec3(.93,1.08,.62),near * mix(.30,.55,field) * rough);
    // Nobody mows the last metre: the edge of a hayfield stands dark and rank.
    green *= mix(vec3(1.),vec3(.66,.78,.62),near * hay.y);
    // Tufts the sheep have left stand dark on the grazed land.
    float tuft = smoothstep(.60,.72,turf.r + .22*(mottle.a - .5)) * (1. - smoothstep(30.,95.,range));
    green *= 1. - .26 * near * tuft * (1. - .8*field) * rough;
    // The lawn itself: the green High gives its short blades, lighter and darker as the turf is.
    green = mix(green,vec3(.415,.500,.245) * (.84 + .32*turf.r),.72 * near * lawn);
    // Buttercups where it is damp and cotton white where it is dry, a hand's breadth apart in the thick of a drift. A flower is
    // never smaller than a pixel: it pales instead of twinkling, and is gone before a hundred metres.
    float seen = near * (1. - smoothstep(26.,64.,range));
    if (seen > .01) {
      const float wide = .46;
      vec2 at = base / wide, cell = floor(at);
      vec3 lot = flowerLots(cell);
      float drift = smoothstep(-.02,.18,.7*(mottle.a - .5) + .6*(mottle.g - .43));
      if (lot.z < (.03 + .62*drift) * (1. - .85*field) * rough) {
        float size = .030 + .016*lot.x;
        float away = length((at - cell - .14 - .72*lot.xy) * wide), r = max(size,.6*pixel);
        float petal = (1. - smoothstep(r - .5*pixel,r + .5*pixel,away)) * min(1.,size*size/(r*r));
        vec3 bloom = mottle.r + .16*(lot.y - .5) > .5 ? vec3(1.02,.84,.12) : vec3(.93,.94,.86);
        green = mix(green,bloom * (.65 + .35*smoothstep(0.,.4*size,away)),petal * seen);
      }
    }
    return green;
  }
`
