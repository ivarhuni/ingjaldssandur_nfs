import { cardOf, layerOf, nearGrounds, type GroundId } from '../material-glsl'

// The land between 150 m and 1500 m from the lens. Close by, the pictures of the ground lie there in their own size;
// a few hundred metres away such a picture is one flat colour, and what is left of a hill is soft noise. Out here the
// same pictures are read many times larger: a tuft of heath stands for a thicket of dwarf birch, a chip of basalt for
// a block as big as a car, a joint of the cliff for a column. Each reading is one or two texture reads.

/** How much larger than life the pictures lie far away, and larger again beyond that. */
export const farScale = { plants: [6, 15], scree: [5, 14], shingle: [6, 17] } as const
/** Metres the lava bed of the whole valley is thick on average, and how far the wall picture is blown up. */
export const flowThickness = 14, wallScale = 4.5
/** Metres after which the stands of birch come round again. */
export const standSize = 150

const layer = (id: GroundId) => (layerOf(id) - nearGrounds) + '.'
/** What blownUp wants to know of a picture: its layer and one over its two sizes in metres, and one over its mean colour. Written out as numbers, for to look them up by an id is dear in every far pixel. */
export const enlarged = (id: GroundId, of: keyof typeof farScale) => ({
  sheet: `vec3(${layer(id)}, ${farScale[of].map(n => (1 / (cardOf(id).size * n)).toFixed(6)).join(', ')})`,
  lift: `vec3(${cardOf(id).colour.map(c => (1 / Math.max(.01, c)).toFixed(4)).join(', ')})`,
})

export const farLand = /* glsl */`
  const vec3 lightness = vec3(.3,.6,.1);
  // Which size of the noise a pixel this many metres wide wants, were the noise one metre across; whoever lays it out over n metres takes log2(n) off.
  // It has 256 points across. Measured once in front of all branches: one number to pass on instead of four, and cheap to read with.
  float levelOf(float wide) { return log2(max(wide, 1e-6)) + 8.; }
  // The light and dark of a picture blown up (sheet and lift from enlarged()). stray (noise round .5) bends its rows, so nothing repeats in line.
  vec3 blownUp(vec3 sheet, vec3 lift, vec2 q, vec2 stray, float pixel, float crisp) {
    // Few places need both sizes at once. The pictures are 1024 points across on High, where this ground lies: two sizes more than the noise.
    float share = smoothstep(.40, .55, pixel), layer = sheet.x;
    vec2 k = sheet.yz;
    q += 11. * (stray - .5);
    vec4 c = vec4(0.);
    if (share < 1.) c += (1. - share) * textureLod(groundColourFar, vec3(askew * q * k.x, layer), crisp + 2. + log2(k.x));
    if (share > 0.) c += share * textureLod(groundColourFar, vec3(q * k.y + .37, layer), crisp + 2. + log2(k.y));
    vec3 t = c.rgb * lift;
    return clamp(mix(vec3(dot(t, lightness)), t, .5), .3, 2.) * mix(.86, 1.14, c.a);
  }

  // Dwarf birch and willow stand in clumps with ragged edges, one bush or a stand of twenty metres, on the dry ground between the grass.
  // One field holds all their sizes. x how much of this pixel they cover, y the light on their crowns, z their shade on the grass.
  vec3 thickets(vec2 base, vec2 stray, float ragged, float grown, float pixel, vec2 sun, float sharp) {
    vec4 s = textureLod(swell, (askew * base + 40. * (stray - .5)) / ${standSize.toFixed(1)}, sharp - ${Math.log2(standSize).toFixed(3)});
    vec2 rise = s.gb / ${standSize.toFixed(1)};
    float edge = mix(.30, .02, grown) + .62 * (ragged - .5), soft = clamp(.6 * pixel * length(rise), .012, .16), begins = smoothstep(0., .12, grown), up = dot(askew * sun, rise);
    float there = smoothstep(edge - soft, edge + soft, s.r) * begins;
    // Whether something stands 1.7 m towards the sun: the slope of the field says it, without a second look.
    return vec3(there, clamp(-5. * up, -1., 1.), smoothstep(edge - soft, edge + 1.5 * soft, s.r + 1.7 * up) * begins * (1. - there));
  }

  // The hills are a pile of lava flows. Each ends in a step: a hard lip on top, the broken face under it, loose rock at its foot.
  struct Flow { float id; float up; float shows; float face; };   // which one, how far up in it (0 foot, 1 lip), whether it breaks out here, the face itself
  // Both this and the arms are read inside branches: how wide a pixel is (levelOf) comes from outside of them.
  Flow flowAt(vec2 strike, float sharp, float pixel, float frayed) {
    float level = strike.y / ${flowThickness.toFixed(1)} + 5. * (textureLod(slowNoise, vec2(strike.y / 900., .31), 4.).r - .5) + .10 * (frayed - .5);
    Flow f;
    f.id = floor(level); f.up = level - f.id;
    vec2 h = groundHash(vec2(f.id, 7.));
    // A flow dies out and comes back along the hill. Some hardly show at all.
    float along = textureLod(slowNoise, vec2(strike.x / 520. + h.x * 3.7, f.id * .173 + .4), sharp - ${Math.log2(520).toFixed(3)}).r;
    f.shows = smoothstep(.40, .56, along + .34 * (h.y - .5));
    float tall = mix(.16, .52, h.x) + .34 * (frayed - .5), soft = max(.05, pixel / ${flowThickness.toFixed(1)});
    f.face = smoothstep(1. - tall - soft, 1. - tall + soft, f.up) * (1. - smoothstep(1. - min(.5, soft), 1., f.up));
    return f;
  }
  // The wall itself, joint by joint. Every flow has its own piece of the picture, so no joint runs through two of them.
  Ground farWall(vec2 strike, float flow, vec2 dx, vec2 dy) {
    float k = 1. / (groundSize[GROUND_CLIFF] * ${wallScale.toFixed(1)});
    vec3 q = vec3(strike.x * k + groundHash(vec2(flow, 3.)).y * 5., strike.y * k, ${layer('cliff')});
    vec4 c = textureGrad(groundColourFar, q, dx * k, dy * k), r = textureGrad(groundReliefFar, q, dx * k, dy * k);
    return Ground(c.rgb, c.a, groundSlope(r.rg * 2.007843 - 1.003922), r.b, r.a);
  }

  // Áin divides on its gravel. Beside the stream that is built (water/river.ts) lie shallow arms that leave it and come back.
  // reach: metres from the edge of the stream, wide: how much of that one pixel covers. x water, y the damp gravel round it.
  vec2 armsOf(vec2 base, float sharp, float reach, float wide) {
    vec4 wander = textureLod(slowNoise, base * askew / 1300. + .21, sharp - ${Math.log2(1300).toFixed(3)}), curl = textureLod(slowNoise, base / 210., sharp - ${Math.log2(210).toFixed(3)});
    float near = reach - 9. - 34. * (wander.r - .5) - 7. * (curl.r - .5), far = reach - 25. - 38. * (wander.g - .5) - 8. * (curl.g - .5);
    float a = 1.1 + 2.6 * smoothstep(.38, .68, curl.b), b = (.6 + 1.9 * smoothstep(.42, .70, curl.a)) * smoothstep(.40, .52, wander.b);
    // The gravel dries slowly away from the water: no border.
    vec2 off = max(abs(vec2(near, far)) - vec2(a, b), 0.);
    return vec2(max(lineAt(near, a, wide), lineAt(far, b, wide) * step(.05, b)), max(1. - smoothstep(0., 7., off.x), (1. - smoothstep(0., 6., off.y)) * step(.05, b)));
  }
`
