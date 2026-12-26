// The gravel bed. Heights are metres above the driven plane: a wheel path is
// near 0, loose stone stands up to 3 cm proud, potholes go 4 cm down.
export const roadBed = /* glsl */ `
  #ifndef TAP
    #define TAP(uv) texture(slowNoise, uv)
  #endif

  vec2 cellHash(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.xx + h.yz) * h.zy);
  }

  struct Plan {
    float height;   // of the fines, metres above the driven plane
    float fines;    // how far the stones are buried, 0 loose to 1 rolled
    float damp;     // where water stands longest
    float weeds;    // moss and couch grass
    float coarse;   // fist-sized verge stone instead of road stone
    float worn;     // polished by tyres
    float turned;   // dark ground a tyre has just turned up
  };
  // Where the driven lanes lie: they cut the bends and wander over tens of metres. Only the slowest part of the noise, or a wheel path wriggles.
  float roadBend(vec2 q, float curve) { return clamp(curve * 65., -1., 1.) + 1.2 * (textureLod(slowNoise, q * tiling(.0151,.0083), 4.6).r - .5); }
  // q: metres across and along the road.
  Plan roadPlan(vec2 q, float bend, float edge) {
    vec4 slow = TAP(q * tiling(.0151,.0083));
    vec4 mid = TAP(q * tiling(.061,.031) + .37);
    float ax = abs(q.x - 1.3 * bend - .07 * (mid.a - .5));
    float d = abs(abs(ax - 2.7) - .82);
    float worn = .45 + .55 * smoothstep(.30,.60,mid.g);
    float rut = exp(-d * d * 7.5) * worn;
    // What the tyres throw out ends in wind-rows: on the crown and outside either lane.
    float outside = ax - 4.5 - .9 * (mid.r - .5);
    float crown = exp(-ax * ax * 2.2) * (.35 + .65 * smoothstep(.36,.62,mid.b));
    float berm = exp(-outside * outside * 3.2) * (.55 + .45 * smoothstep(.35,.65,mid.a));
    float driven = 1. - smoothstep(-.5,.8,outside);
    float between = smoothstep(.12,.92,d + .62 * (mid.b - .5) + .3 * (slow.b - .5));
    float loose = mix(.74 + .7 * (mid.b - .5), max(between * .72, max(crown,berm)), driven);
    // Whoever overtakes or lets another by drives out here too. The stones lie thinner there in long soft places, never in two lines.
    float passed = smoothstep(.42,.60, .55 * slow.r + .45 * mid.a) * (1. - smoothstep(.6,1.9, abs(ax - 6. - 1.6 * (slow.g - .5)))) * (1. - driven);
    loose *= 1. - .68 * passed;
    float fines = clamp(.97 - 1.05 * loose - .25 * (mid.r - .5), .0, .96);
    float height = .016 * (1. - rut) + .014 * max(crown,berm) + .012 * (slow.g - .5) + .008 * (mid.r - .5);
    // Washboard where the cars brake and pull, only under the wheels.
    float board = smoothstep(.55,.72,slow.b) * exp(-d * d * 5.) * driven;
    height += .0065 * board * sin(6.28319 * q.y / (lap / floor(lap / .74)) + 5. * mid.a + .6 * q.x);
    // Potholes come in strings, in the driven band.
    float strings = smoothstep(.57,.70,slow.a) * driven, hole = 0.;
    if (strings > 0.) {
      vec2 cell = vec2(1.7, lap / floor(lap / 2.3)), id = floor(q / cell);
      vec2 seed = cellHash(id + vec2(17.,3.));
      vec2 off = (fract(q / cell) - .5 - .42 * (seed - .5)) * cell;
      float r = length(off * vec2(1.,.82)) / (.24 + .30 * seed.x) + .5 * (mid.g - .5);
      strings *= step(.45, seed.y);
      hole = strings * (1. - smoothstep(.25,1.05,r));
      height += .006 * strings * exp(-14. * (r - 1.15) * (r - 1.15));
    }
    height -= .042 * hole;
    fines = mix(fines, .93, hole);
    float weeds = smoothstep(-2.6,1.5, edge + 4.2 * (mid.g - .5) + 3.4 * (slow.r - .5)) * (1. - driven * .85);
    float coarse = smoothstep(-.1,1.3, outside + 1.6 * (mid.b - .5)) * (1. - driven) * (1. - .8 * passed);
    float turned = 0.;
    #ifdef GROUND_LIBRARY
      // The last minute of tyres. Soft ground takes a deep print, a rolled lane hardly any.
      vec4 past = remembered(q);
      float soft = mix(1., .34, smoothstep(.45,.9,fines));
      height += soft * (.015 * past.g - .019 * past.r);
      fines = clamp(fines + soft * (.38 * past.r - .22 * past.g), .02, .97);
      turned = past.b * mix(1.,.6,soft);
      weeds *= 1. - .8 * past.a;
      worn = max(rut, .8 * past.r);
    #else
      worn = rut;
    #endif
    return Plan(height, fines, clamp(rut * .55 + hole * 1.2 + .5 * (.5 - slow.g), 0., 1.), weeds, coarse, worn, turned);
  }
  #ifdef GROUND_LIBRARY
    float bedHeight(vec2 uv, vec2 gx, vec2 gy) { return textureGrad(groundColour, vec3(uv, float(GROUND_GRAVEL_LOOSE)), gx, gy).a; }
  #endif
`

export const roadLook = {
  surface: /* glsl */ `
    float x = vMapUv.x, y = vMapUv.y;
    float s = y - step(lap * .5, y) * lap;
    float width = mix(halfWidth, runwayHalf, vRoad.w), line = width - .48;
    float edge = abs(x) - width;
    float bend = roadBend(vMapUv, vRoad.z);
    float px = max(.005, .52 * fwidth(x)), py = max(.005, .52 * fwidth(y));
    vec3 upRoad = normalize(vNormal * mat3(viewMatrix));
    vec3 toEye = cameraPosition - vGround;
    float range = length(toEye);
    toEye /= range;
    float rise = max(.06, dot(toEye, upRoad));
    vec2 lean = toEye.xz / rise;   // ground metres towards the eye per metre of height

    // From world metres to road metres, constant over a triangle.
    vec2 wx = dFdx(vGround.xz), wy = dFdy(vGround.xz), rx = dFdx(vMapUv), ry = dFdy(vMapUv);
    float area = wx.x * wy.y - wx.y * wy.x;
    mat2 toRoad = mat2(rx,ry) * mat2(wy.y,-wx.y,-wy.x,wx.x) / (abs(area) < 1e-12 ? 1e-12 : area);

    float near = 1. - smoothstep(16.,34.,range);
    vec2 slide = vec2(0.);
    Plan plan = roadPlan(vMapUv, bend, edge);
    if (near > 0.) {
      // Settle on the broad shape first: ruts, wind-rows and holes are gentle, two steps find them.
      vec2 walk = lean * near * min(1., 5.5 / max(1.,length(lean)));
      plan = roadPlan(vMapUv + toRoad * (walk * plan.height), bend, edge);
      slide = walk * plan.height;
      plan = roadPlan(vMapUv + toRoad * slide, bend, edge);
    }
    vec2 spot = vGround.xz + slide;
    vec4 tint = texture(slowNoise, spot * .083);
    vec4 far = texture(slowNoise, spot * .0123 + .19);
    // The grader and the rain spread fresh gravel over yesterday's paths, five to fifteen metres at a time: more of it outside a bend, where the tyres throw it, less inside, where they press it.
    float regraded = smoothstep(.46,.58, .7 * far.r + .3 * tint.a - .06 * clamp(x * bend / width, -1., 1.));
    #ifndef WINTER
      // There the path is gone: its stones stand out of the fines like those beside it.
      plan.fines = mix(plan.fines, min(plan.fines,.36), .9 * regraded);
    #endif

    // Two sizes of the same stone: road gravel, and the coarse stuff that rolled to the verge.
    float tile = 1. / groundSize[GROUND_GRAVEL_LOOSE], coarser = .52;
    bool verge = plan.coarse + .55 * (textureGrad(groundColour, vec3(spot * tile * coarser, float(GROUND_GRAVEL_LOOSE)), wx * tile * coarser, wy * tile * coarser).a - .5) > .5;
    if (verge) tile *= coarser;
    float relief = groundDepth[GROUND_GRAVEL_LOOSE] * (verge ? 1.35 : .85);
    vec2 uvBed = spot * tile, gx = wx * tile, gy = wy * tile;

    // The stones: march from the highest cap down to the fines.
    // The stones reach from .14 to .80 of the picture's height; a rolled lane shows the tips of a few.
    const float roof = .80;
    float fines = mix(.14, .64, plan.fines);
    float close = 1. - smoothstep(9.,20.,range);
    float bed = bedHeight(uvBed, gx, gy);
    float shade = 1.;
    if (close > 0. && fines < .60) {
      float depth = (roof - fines) * relief * close;
      const float steps = 12.;
      vec2 stride = -lean * depth * tile / steps;
      vec2 at = uvBed - stride * steps;
      float level = roof, cap = bedHeight(at, gx, gy), last = level, lastCap = cap;
      float drop = (roof - fines) / steps;
      for (float i = 0.; i < steps && max(cap,fines) < level; i++) {
        last = level; lastCap = cap;
        level -= drop; at += stride;
        cap = bedHeight(at, gx, gy);
      }
      vec2 before = at - stride;
      // Close to the lens the last step is halved twice, or the side of a big stone falls into level lines.
      if (range < 8.) for (int i = 0; i < 2; i++) {
        vec2 middle = .5 * (before + at);
        float between = .5 * (last + level), here = bedHeight(middle, gx, gy);
        if (max(here,fines) < between) { before = middle; last = between; lastCap = here; }
        else { at = middle; level = between; cap = here; }
      }
      float over = max(cap,fines) - level, under = last - max(lastCap,fines);
      at = mix(at, before, clamp(over / max(1e-4, over + under), 0., 1.));
      uvBed = at;
      bed = bedHeight(uvBed, gx, gy);
      // Then towards the sun.
      vec2 sunStep = sunWay.xz / max(.12, sunWay.y) * (roof - fines) * relief * tile;
      float top = max(bed, fines), block = 0.;
      for (float i = 1.; i <= 5.; i++) {
        float t = i / 5.;
        t *= t;
        block = max(block, (bedHeight(uvBed + sunStep * t, gx, gy) - top - t * (roof - fines)) * (1.2 - t));
      }
      shade = 1. - close * smoothstep(.0,.13,block);
    }
    float high;
    Ground stone = groundRead(GROUND_GRAVEL_LOOSE, uvBed, gx, gy, high);
    const mat2 turned = mat2(.8,.6,-.6,.8);
    Ground silt = groundPlain(GROUND_GRAVEL_HARD, turned * spot, turned * wx, turned * wy);
    silt.slope = silt.slope * turned;
    // Fines bank up against each stone, never a straight waterline.
    float proud = bed - fines + 6. * (silt.height - .006);
    float bare = smoothstep(-.05,.07,proud);
    float rolled = mix(smoothstep(.35,.9,plan.fines), .50, .75 * regraded);
    // Rolled fines are pale with dust; between loose stones they stay dark and coarse. What tells them apart is mostly how smooth they are.
    vec3 earth = silt.colour / groundMean[GROUND_GRAVEL_HARD] * mix(vec3(.197,.169,.138), vec3(.258,.221,.178), rolled) * (.86 + .28 * tint.r) * mix(vec3(1.04,1.,.95), vec3(.95,.99,1.04), far.b);
    earth *= 1. - .30 * plan.turned;
    // Near the lens the fines are grit, 2 to 5 mm: the same gravel at a quarter of its size.
    float gritty = (1. - smoothstep(2.5,6.5,range)) * (1. - bare);
    if (gritty > .01) {
      float k = 4. / groundSize[GROUND_GRAVEL_LOOSE], top;
      Ground crumb = groundRead(GROUND_GRAVEL_LOOSE, turned * spot * k, turned * wx * k, turned * wy * k, top);
      earth *= mix(1., .37 + .67 * dot(crumb.colour, vec3(1.)) / dot(groundMean[GROUND_GRAVEL_LOOSE], vec3(1.)), gritty);
      silt.slope += .6 * gritty * (crumb.slope * turned);
      silt.open *= mix(1., .75 + .3 * crumb.open, gritty);
    }
    vec3 stones = stone.colour / groundMean[GROUND_GRAVEL_LOOSE] * vec3(.194,.172,.1535) * (.9 + .3 * tint.g);
    // A film of dust on everything that has not been turned lately, thinner where the gravel is fresh.
    stones = mix(stones, vec3(.260,.224,.180), mix(.30,.14,regraded) * (1. - plan.turned));
    diffuseColor.rgb = mix(earth, stones, bare);

    vec2 slope = mix(silt.slope, stone.slope * (verge ? .8 : 1.), bare);
    // The broad shape by differences in road metres, turned back to the world.
    float e = max(.035, .7 * max(px,py));
    vec2 q = vMapUv + toRoad * slide;
    vec2 fall = vec2(roadPlan(q + vec2(e,0.),bend,edge).height - plan.height, roadPlan(q + vec2(0.,e),bend,edge).height - plan.height) / e;
    slope += (fall * toRoad) * 1.5;
    float groundRough = mix(silt.rough - .16 * plan.worn, stone.rough, bare);
    float hollow = mix(silt.open, stone.open, bare) * mix(1., .72, smoothstep(.12,-.02,proud) * smoothstep(-.18,-.02,proud) * close);

    // Moss and couch grass take the ground the tyres leave alone.
    if (plan.weeds > .05) {
      Ground sward = groundPlain(GROUND_TURF, spot, wx, wy);
      vec4 tuft = texture(slowNoise, spot / 5.7);
      float grown = smoothstep(.50,.66, plan.weeds * .70 + .62 * (tuft.r - .5) + 9. * (sward.height - .025) - .75 * bed * (1. - .5 * fines) + .34 * (tint.a - .5));
      diffuseColor.rgb = mix(diffuseColor.rgb, dot(sward.colour / groundMean[GROUND_TURF],vec3(.3,.6,.1)) * mix(vec3(.150,.200,.058), vec3(.270,.240,.112), smoothstep(.35,.65,tuft.b)), grown);
      slope = mix(slope, sward.slope * .5, grown);
      groundRough = mix(groundRough, .9, grown);
      hollow = mix(hollow, sward.open, grown);
    }
    // The bed does not end at a line. Over the outer shoulder it thins out in tongues into the paler gravel of the land, which lies under it from there on (land-glsl.ts).
    float brink = edge / mix(2.,.75,vRoad.w), spent = smoothstep(.46,.80, brink + .50 * (tint.a - .5) + .34 * (tint.b - .5));
    if (spent > 0.) {
      vec3 grit = stone.colour / groundMean[GROUND_GRAVEL_LOOSE];
      grit = clamp(mix(vec3(dot(grit,vec3(.3,.6,.1))), grit, .5), .15, 2.);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.290,.252,.206) * grit, spent * (1. - .6 * smoothstep(.3,.8,plan.weeds)));
      // The last row of the ribbon leans over its own buried wall. The land it joins does not.
      upRoad = normalize(mix(upRoad, vec3(0.,1.,0.), smoothstep(.62,.88,brink)));
    }
    float surface = plan.height + max(0., bed - fines) * relief;   // metres above the driven plane
    float snowCover = 0., pool = 0., film = 0., ice = 0.;
    vec2 brokenSlope = vec2(0.);
    #ifdef WINTER
      // The third level: snow lies in the bed. The plough leaves two or three centimetres, tyres press it to ice and wear it through.
      float swept = 1. - smoothstep(-1.1,.5, edge + 1.8 * (tint.r - .5));
      float path = plan.worn;
      float deep = mix(.16, mix(.030, .004, smoothstep(.15,.75,path)), swept) + .022 * (far.r - .5) * swept + .020 * (tint.g - .5);
      deep = max(0., deep);
      float caps = (bed - fines) * relief + .003 * (silt.height - .006) / .006;
      snowCover = smoothstep(-.003,.004, deep - caps);
      Ground crust = groundPlain(GROUND_SNOW, spot * .8, wx * .8, wy * .8);
      ice = smoothstep(.35,.85,path) * swept;
      vec3 white = mix(vec3(.80,.83,.86), vec3(.60,.585,.56), swept * (.30 + .5 * tint.a));   // road snow is never clean
      white = mix(white, vec3(.40,.44,.47), ice);
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.,.62,swept), white, snowCover);
      slope = mix(slope, crust.slope * mix(.30, mix(.11,.05,ice), swept) + (fall * toRoad), snowCover);
      groundRough = mix(groundRough, mix(.78,.24,ice), snowCover);
      hollow = mix(hollow, mix(.92,1.,ice), snowCover);
      shade = mix(shade, 1., snowCover);
    #endif
    #ifdef RAIN
      // The second level: water finds the lowest ground by itself, ruts first, then holes, then the fines between the stones.
      vec4 low = texture(slowNoise, vMapUv * tiling(.021,.013) + .63);
      float table = -.006 + .040 * (low.r - .40) + .010 * (far.g - .5);
      pool = smoothstep(-.0012,.0022, table - surface) * (1. - snowCover);
      film = max(pool, smoothstep(.022,-.002, surface - table)) * (1. - snowCover);
      diffuseColor.rgb *= mix(vec3(.60,.59,.58), vec3(.34,.33,.32), film);
      groundRough = mix(mix(groundRough,.46,.75), .20, film);
      groundRough = mix(groundRough, .035, pool);
      // What breaks the picture of a lamp or a sill between the pools: the sides of the stones and of the silt.
      brokenSlope = clamp(mix(silt.slope, stone.slope, bare), -.8, .8) * (1. - pool);
      slope *= 1. - pool;
      hollow = mix(hollow, 1., pool);
    #endif
    vec3 bentUp = groundNormal(upRoad, vec3(1.,0.,0.), vec3(0.,0.,1.), slope);

    // What the chalk and lamps read from the older shader.
    vec4 shards = vec4(.5,.5,mix(.35,.62,bed),bare), grit = vec4(.5), chip = vec4(.5), tar = vec4(.5);
    float grain = mix(.4,.6,bed), dirt = 0., wet = max(plan.damp * .3, film), shine = film, pack = plan.fines, verge01 = 0.;
    float paint = 0.;
  `,
  // Rings and wind on standing water, then the painted sky and the ridge line in it.
  water: /* glsl */ `
    vec2 ripple = vec2(0.);
    #ifdef RAIN
      float ringDetail = 1. - smoothstep(.010,.05,max(px,py));
      if (ringDetail > 0. && pool > .02) for (int i = 0; i < 2; i++) {
        vec2 cells = spot * (i == 0 ? 2.6 : 4.3) + float(i) * 7.7;
        vec2 seed = cellHash(floor(cells)), more = cellHash(floor(cells) + 31.);
        float life = fract(more.x + rainTime * (1.1 + more.y));
        vec2 off = fract(cells) - .5 - .5 * (seed - .5);
        float r = length(off), ring = (r - .24 * life) * 46.;
        ripple += off / max(r,.01) * sin(clamp(ring,-3.14159,3.14159)) * (1. - life) * smoothstep(0.,.1,life) * .34 * ringDetail * pool;
      }
      float gustWave = sin(dot(spot, vec2(19.7,8.2)) + 4.1 * rainTime + 5. * tint.r) + sin(dot(spot, vec2(-9.1,23.)) + 5.3 * rainTime);
      ripple += .010 * gustWave * pool * ringDetail;
      bentUp = normalize(bentUp + vec3(ripple.x,0.,ripple.y));
    #endif
  `,
  mirror: /* glsl */ `
    float sheen = 1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.);
    vec3 skyReturn = vec3(0.);     // what comes off the water, what the bed under it loses for it, and how much of the surface is water
    float skyShare = 0., mirrored = 0.;
    #ifdef MIRROR_SKY
      {
        vec3 bounce = reflect(-toEye, bentUp);
        // The ridge as it stands over this pool, not over the car.
        float skyline = texture(ridgeAngles, vec2(atan(bounce.z,bounce.x) * .15915494, lapRow.x > 0. ? fract(y / lap) * lapRow.x + lapRow.y : roadStation)).r;
        float soft = mix(.10,.012,pool);
        float open = smoothstep(skyline - soft, skyline + soft, bounce.y);
        vec3 clouds = textureLod(paintedSky, bounce, mix(4.,.4,pool)).rgb;
        // Rain hangs in front of the hills, so what stands in the water is grey hillside, never black.
        vec3 image = mix(mix(vec3(.040,.055,.055), clouds, .36), clouds, open);
        float glance = .02 + .98 * pow(1. - clamp(dot(toEye,bentUp),0.,1.), 5.);
        mirrored = mix(.45 * film, 1., pool);
        skyShare = mirrored * mix(.55 * glance + .02, glance, pool);
        skyReturn = image * skyShare * mix(.6,1.,pool);
      }
    #endif
  `,
  light: /* glsl */ `
    #if NUM_SPOT_LIGHTS == 2
      // Lamps graze the bed: the caps of the stones are bright and what lies between them is black. The shade above is the sun's or the moon's.
      vec3 lampSpecularAll = lampSpecular;
      // A stone is bright on the side that looks at the lamp and black behind, stands in the shadow of the one before it, and no two are equally pale. Rolled fines have nothing before them.
      vec2 from = lampFrom.xz / max(1e-5, length(lampFrom.xz)), look = from * tile * .022;
      float hidden = 0., own = dot(stone.colour, vec3(1.)) / dot(groundMean[GROUND_GRAVEL_LOOSE], vec3(1.));
      if (close > 0.) for (float i = 1.; i <= 2.; i++) hidden = max(hidden, bedHeight(uvBed + look * i, gx, gy) - max(bed, fines) - .07 * i);
      float lit = .72 * clamp(.66 + 1.1 * dot(bentUp.xz, from), .14, .95) * (1. - .7 * smoothstep(.0,.15,hidden)) * clamp(mix(1., own, .6), .55, 1.25);
      float capped = mix(mix(mix(.32, .74, smoothstep(.35,.9,plan.fines) * (1. - film)), lit, smoothstep(-.03,.34,proud)), .84, 1. - close);
      #ifdef RAIN
        // Drops that burst on the stones throw a beam back at the driver, where still water swallows it.
        float home = smoothstep(-.1,.8,dot(normalize(lampData[0].xyz - vGround),toEye));
        capped *= mix(1., mix(5., 1.2, pool), home);
        lampSpecular *= .35 + .65 * home;
      #endif
      capped = mix(capped, .92, snowCover);
      // Powder throws the beam back at the driver, the ice the tyres have pressed lets a quarter of it slide on ahead.
      reflectedLight.directDiffuse = (reflectedLight.directDiffuse - lampDiffuse) * shade + lampDiffuse * capped * (1. - .24 * ice * snowCover);
      reflectedLight.directSpecular = max(vec3(0.), reflectedLight.directSpecular - lampSpecularAll) * shade + lampSpecular * capped;
    #else
      reflectedLight.directDiffuse *= shade;
      reflectedLight.directSpecular *= shade;
    #endif
    reflectedLight.indirectDiffuse *= hollow;
    reflectedLight.indirectSpecular *= hollow * .5;
    #if defined(WINTER) && NUM_SPOT_LIGHTS == 2
      if (ice * snowCover > .01 && lampData[5].y > 0.) {
        // The northern lights stand in the wheel paths, broad and soft: this is pressed snow, not glass.
        float glance = .05 + .70 * pow(1. - clamp(dot(toEye,bentUp),0.,1.), 3.);
        reflectedLight.indirectSpecular += auroraOn(reflect(-toEye, bentUp), vGround) * .6 * glance * ice * snowCover;
      }
    #endif
    #ifdef MIRROR_SKY
      // Light is spent once: what the water sends to the eye the ground beneath does not get, and the mirrored sky stands in for the soft one.
      reflectedLight.directDiffuse *= 1. - skyShare;
      reflectedLight.indirectDiffuse *= 1. - skyShare;
      reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1. - mirrored) + skyReturn;
    #endif
  `,
}
