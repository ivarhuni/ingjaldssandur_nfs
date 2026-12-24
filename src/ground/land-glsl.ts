import { freshlyCut, rowsGLSL } from '../hay-rows'

// What lies where in the valley. Everything is metres and linear reflectance, lit like the road.
// Colours are the art direction's swatches turned back through the game's own daylight (design-ground.md, section 3).
export const landBed = /* glsl */ `
  ${rowsGLSL}
  uniform float time;
  const mat2 askew = mat2(.819,.574,-.574,.819);
  // Lumps of one size: r height, gb slope in metres per metre. size is the picture's width, tall its height, both metres.
  vec3 lumps(vec2 p, float size, float tall) {
    vec4 s = texture(swell, p / size);
    return vec3(s.r * tall, s.gb * tall / size);
  }
  // A line of half width w seen by a pixel f metres wide: it thins out, it never flickers.
  float lineAt(float d, float w, float f) { f = max(f, .03); return (1. - smoothstep(max(0., w - .5 * f), w + .5 * f, abs(d))) * min(1., 1.6 * w / f); }
  Ground layAt(int id, vec2 q, vec2 dx, vec2 dy) { return ground(id, q, dx, dy); }
  // A picture's light and dark, with half of its own differences in colour.
  vec3 landTone(int id, Ground g) { vec3 t = g.colour / groundMean[id]; return clamp(mix(vec3(dot(t, vec3(.3,.6,.1))), t, .5), .15, 2.6); }
  // A plot of hay: x metres inside its edge, y how long ago it was cut, z the way the mower went, w how strongly it is cut.
  vec4 hayPlot(vec2 base, vec2 dx, vec2 dy) {
    vec2 p = base + vec2(676.46,1917.8);
    vec2 uv = (vec2(p.x - .32 * p.y, p.y) - vec2(-384.,-160.)) / vec2(1024.,4096.);
    if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) return vec4(-5.,0.,0.,0.);
    dx = vec2(dx.x - .32 * dx.y, dx.y) / vec2(1024.,4096.); dy = vec2(dy.x - .32 * dy.y, dy.y) / vec2(1024.,4096.);
    vec4 t = textureGrad(hay, uv, dx, dy);
    if (t.r < .02) return vec4(-5.,0.,0.,0.);
    return vec4(t.r * 25.5 - 5., t.b, (floor(textureLod(hay, uv, 0.).g * 255. + .5) / 127. - .5) * PI, t.a);
  }
`

export const landLook = {
  surface: /* glsl */ `
    vec3 p = vLand, up = normalize(vUp);
    vec2 base = p.xz + origin;
    float altitude = p.y, range = length(cameraPosition - p);
    vec2 dx = dFdx(base), dy = dFdy(base);
    // What the plan says first: bog, river gravel, tended ground, springs. Noise only frays its edges.
    vec4 plan = coverAt(base);
    vec4 mid = texture(slowNoise, askew * base / 340.);
    vec4 fine = texture(slowNoise, base * askew / 47.);
    vec4 small = texture(slowNoise, base / 9.3);
    float mount = smoothstep(9.,14.,vCover.y) * smoothstep(34.,70.,altitude);
    vec4 cut = vec4(.5,.5,0.,.5);
    if (mount > 0.) {
      // The carved hill: its own slopes, a scale from turf over scree to standing rock, and hollows that hold snow and water.
      cut = carvedAt(base);
      vec3 face; face.xz = cut.rg * 2.00787 - 1.00394; face.y = sqrt(max(.02, 1. - dot(face.xz,face.xz)));
      up = normalize(mix(up, face, mount));
    }
    float hollowed = mix(.5, cut.a, mount), steep = 1. - up.y;
    // Tussocks a metre apart, old frost mounds: the swell picture loses the small ones by itself as they shrink below a pixel.
    vec3 tussock = lumps(base, 17., .66), hummock = lumps(askew * base, 71., 1.9);
    hummock.yz = hummock.yz * askew;
    float lump = tussock.x / .66 + .5 * hummock.x / 1.9;
    float ragged = .5 * (fine.r - .5) + .28 * (small.g - .5);

    vec4 plot = hayPlot(base, dx, dy);
    float level = smoothstep(.90,.97,up.y) * (1. - smoothstep(109.,156.,altitude));
    float edge = plot.x + .5 * (small.g - .5), field = level * smoothstep(-.15,.35,edge) * smoothstep(.02,.2,plot.w) * smoothstep(.8,2.2,vCover.y);
    float wild = 1. - field;
    float blurred = max(smoothstep(.10,1.2,max(length(dx),length(dy))), .75 * smoothstep(50.,240.,range));      // where a pixel holds more than one tussock, or the eye no longer tells them apart
    float bog = smoothstep(.40,.62, plan.r + ragged - .22 * lump * (1. - .8 * blurred)) * wild;
    float spring = smoothstep(.46,.86, plan.a + 1.2 * ragged) * wild * .8;
    float tended = smoothstep(.40,.86, plan.b + 1.2 * ragged + .7 * (mid.g - .5));
    float hill = smoothstep(70.,260., altitude + 90. * (mid.b - .5));

    // Heath: dwarf shrub in the dips, dead grass on the crowns, cushions of moss. Pasture: the same lumps, grazed green.
    // Where a pixel holds more than one tussock they have to add up to one calm colour, or a flat view turns them into brush strokes.
    float v = mix(fine.g + .55 * lump + .22 * (small.r - .5), .47 + .36 * (fine.g - .47) + .42 * (mid.a - .5), blurred);
    vec3 heath = mix(mix(LAND_SHRUB, vec3(.150,.140,.076), blurred), LAND_HEATH, smoothstep(.28,.54,v));
    heath = mix(heath, LAND_STRAW, .42 * smoothstep(.56,.84,v));
    heath = mix(heath, LAND_MOSS, (.50 + .40 * hill) * smoothstep(.50,.68, fine.a + .16 * lump + .22 * hill));
    heath = mix(heath, vec3(.150,.088,.050), .5 * smoothstep(.62,.74, small.b) * (1. - hill));            // red bearberry
    vec3 pasture = mix(vec3(.128,.164,.060), vec3(.205,.232,.092), smoothstep(.28,.62,v));
    pasture = mix(pasture, LAND_STRAW, .34 * smoothstep(.62,.84,v));
    vec3 grass = mix(heath, pasture, tended);
    grass = mix(grass, mix(vec3(.122,.166,.056), vec3(.214,.256,.092), smoothstep(-.2,.3,lump)), spring);
    grass = mix(grass, mix(mix(vec3(.048,.046,.030), vec3(.146,.166,.082), smoothstep(-.16,.10,lump)), vec3(.112,.124,.062), .8 * blurred), bog);
    // Hay: bright where it grows back, pale where it was cut this week, tall and dark along the wire.
    vec3 crop = mix(mix(LAND_REGROWTH, LAND_HAY, smoothstep(.15,.45,plot.y)), LAND_STUBBLE, smoothstep(.50,.84,plot.y));
    crop = mix(vec3(dot(crop, vec3(.3,.6,.1))), crop, .90);
    crop = mix(vec3(.158,.250,.064), crop, smoothstep(.3,1.6,edge) * mix(.55,1.,plot.w));
    grass = mix(grass, crop, field) * (.86 + .28 * mid.a);

    float close = 1. - smoothstep(70.,125.,range), sunlit = 1., shade = 1.;
    Ground g = Ground(grass, 0., vec2(0.), .92, 1.);
    vec2 slope = mix(1.,.05,field) * (tussock.yz * mix(1.,.45,tended) * (1. - .5 * mount) * (1. - .6 * blurred) + hummock.yz * (1. - .6 * mount));
    shade += clamp(lump, -.6, .6) * mix(.55,.08,field) * (1. - .7 * blurred);
    if (close > 0.) {
      // One picture of plants near the lens. It brings blades and shade, the place brings the colour.
      int id = field > .5 ? (plot.y > .58 ? GROUND_STUBBLE : GROUND_TURF) : hill * .8 + ragged > .5 ? GROUND_MOSS : tended + .5 * ragged > .5 ? GROUND_TURF : GROUND_HEATH;
      Ground near = layAt(id, base, dx, dy);
      g.colour *= mix(vec3(1.), landTone(id, near), .9 * close);
      // The gaps between the blades swallow sun: what is left of it on average is given back, so the place keeps its colour.
      sunlit = mix(1., 1.16 * groundShade(near, max(0., dot(up, sunWay))), close);
      g.height = near.height; g.rough = near.rough; g.open = mix(1., near.open, close);
      slope += near.slope * .5 * close;
    }

    if (field > .01) {
      // Every pass of the mower lays the grass the other way: that is a slope, not a colour, so it turns with the sun.
      vec2 row = vec2(-sin(plot.z),cos(plot.z)), q = base + vec2(676.46,1917.8);
      float wide = 2.9 + .5 * plot.y, across = dot(q,row) + 1.1 * (mid.r - .5) + .25 * (fine.g - .5);
      float turns = smoothstep(7.,9.,edge), lay = mix(edge, across, turns) / wide;      // round the headland first, then up and down
      float span = length(vec2(dot(row,dx),dot(row,dy))) / wide, seen = 1. - smoothstep(.25,.75,span);
      float swing = smoothstep(-.3,.3, sin(lay * PI)) * 2. - 1.;
      slope += row * swing * .13 * seen * plot.w * field;
      g.colour *= 1. + .07 * swing * seen * plot.w * field;
      // Raked rows of drying hay on the youngest cuts, where the meadow piles its blades into ridges and the baler has left bales (hay-rows.ts).
      vec2 rake = hayRidge(q, plot.z, plot.w, edge, small.r);
      float comb = abs(rake.y), hayrow = mix(rake.x, .16 * step(${freshlyCut.toFixed(3)}, plot.w), smoothstep(.10,.36,span)) * field;
      g.colour = mix(g.colour, vec3(.47,.39,.20) * (.75 + .5 * small.a), hayrow);
      slope -= row * sign(rake.y) * smoothstep(.0,.40,comb) * smoothstep(1.,.40,comb) * hayrow * .9;
      // Some plots are drained: a narrow cut across them every fifty metres, from hedge to hedge, between two lips of rush.
      float drained = step(.55, fract(plot.y * 5.7 + .31)) * smoothstep(3.,6.,edge) * field;
      float drain = (abs(fract(dot(q, vec2(row.y,-row.x)) / 52.) - .5)) * 52. - .2, wideDrain = length(vec2(dot(vec2(row.y,-row.x),dx), dot(vec2(row.y,-row.x),dy)));
      drain += .5 * (small.r - .5);
      float dug = lineAt(drain, .34, wideDrain) * drained;
      g.colour = mix(g.colour, vec3(.128,.168,.062), lineAt(drain, 1.3, wideDrain) * drained * .7);
      g.colour = mix(g.colour, LAND_PEAT * 1.5, dug * .8);
      shade *= 1. - .35 * dug;
    }
    // The ditch round each plot, and the uncut strip with its wire.
    float kept = level * step(-4.4,plot.x) * smoothstep(.34,.50,fine.b + .3 * (small.b - .5));       // half of them are grown over
    float round = lineAt(edge + 1.5, .50, fwidth(plot.x)) * kept, lips = lineAt(edge + 1.6, 1.8, fwidth(plot.x)) * level * step(-4.4,plot.x);
    g.colour = mix(g.colour, vec3(.128,.146,.062), lips * .7);
    g.colour = mix(g.colour, LAND_PEAT * 1.3, round * .85);
    shade *= 1. - .4 * round;

    // Sheep walk along the hill, never up it: narrow bare treads a few metres apart.
    float treads = (altitude + 2.6 * hummock.x + 5. * (mid.r - .5)) / 3.4, thin = fwidth(treads);
    float path = smoothstep(.050 + thin, .012, abs(fract(treads) - .5)) * smoothstep(.05,.11,steep) * (1. - smoothstep(.20,.30,steep)) * smoothstep(.45,.62,mid.b) * (1. - smoothstep(.05,.22,thin)) * wild;
    g.colour = mix(g.colour, vec3(.190,.152,.106), path * .8);
    shade *= 1. - .3 * path;
    vec2 soft = slope;

    // Loose rock comes down in streaks: noise laid out along the contour and stretched down the hill.
    vec4 run = vec4(.5);
    if (mount > 0. && cut.b > .04) {
      // Two fixed walls and a blend between them: turned with every slope the streaks would close into rings, like the grain of wood.
      vec2 grade = vec2(dFdx(altitude), dFdy(altitude)) / 520.;
      float facing = smoothstep(.35,.65, abs(up.x) / (abs(up.x) + abs(up.z) + 1e-4));
      run = mix(textureGrad(slowNoise, vec2(base.x / 95., altitude / 520.), vec2(dx.x / 95., grade.x), vec2(dy.x / 95., grade.y)),
                textureGrad(slowNoise, vec2(base.y / 95. + .37, altitude / 520.), vec2(dx.y / 95., grade.x), vec2(dy.y / 95., grade.y)), facing);
    }
    float stony = smoothstep(.16,.42, cut.b + .34 * (run.b - .5) + .16 * (fine.a - .5) + .12 * (small.b - .5)) * mount;
    if (stony > .01) {
      Ground t = Ground(LAND_SCREE, .08, vec2(0.), .88, .85);
      if (range < 420.) {
        Ground s = ground(GROUND_SCREE, base, dx, dy);
        float far = smoothstep(240.,420.,range);
        t = Ground(mix(landTone(GROUND_SCREE, s) * LAND_SCREE, t.colour, far), mix(s.height, t.height, far), s.slope * .8 * (1. - far), s.rough, mix(s.open, t.open, far));
      }
      t.colour *= mix(vec3(.84,.82,.82), vec3(1.14,1.06,.98), mid.g) * (.50 + .60 * run.r + .42 * run.g) * (.88 + .24 * fine.r);
      g = groundMix(Ground(g.colour, g.height, slope, g.rough, g.open), t, stony, .05);
      slope = g.slope;
      shade = mix(shade, 1., stony);
    }
    vec3 bentUp = groundNormal(up, vec3(1.,0.,0.), vec3(0.,0.,1.), slope);
    // Rock stands in blocks a few metres wide and taller than wide, laid out along the bed of each flow.
    float bed = altitude + .015 * base.x - .022 * base.y;
    vec2 strike = abs(up.x) > abs(up.z) ? vec2(base.y,bed) : vec2(base.x,bed);
    vec4 crag = vec4(0.);
    if (mount > 0. && cut.b > .38) crag = texture(swell, strike / vec2(64.,130.));
    float wall = smoothstep(.54,.70, cut.b + .34 * crag.r + .08 * (fine.g - .5)) * mount;
    if (wall > .01) {
      // The flows dip a little to the south-east; rain runs black down them, the red clay between two flows bleeds.
      vec3 bent = up, q = vec3(base.x, bed, base.y);
      vec4 stain = texture(slowNoise, strike / vec2(150.,1100.)), block = texture(slowNoise, strike / vec2(210.,120.) + .4);
      Ground c = Ground(LAND_BASALT, .2, vec2(0.), .80, .85);
      float far = smoothstep(420.,720.,range);
      if (range < 720.) {
        Ground s = groundFace(GROUND_CLIFF, q, up, dFdx(q), dFdy(q), bent);
        c = Ground(mix(landTone(GROUND_CLIFF, s) * LAND_BASALT, c.colour, far), mix(s.height, .2, far), vec2(0.), s.rough, mix(s.open, .85, far));
        bent = mix(bent, up, far);
      }
      vec3 side = abs(up.x) > abs(up.z) ? vec3(0.,0.,1.) : vec3(1.,0.,0.);
      bent = groundNormal(bent, side, vec3(0.,1.,0.), crag.gb * vec2(2.6 / 64., 2.6 / 130.));
      float w = smoothstep(.25,.75,wall + .8 * (c.height - .2));
      c.open *= clamp(1. + 1.5 * crag.r, .45, 1.2);
      c.colour *= (.56 + .66 * stain.r) * (.60 + .80 * block.g);
      c.colour = mix(c.colour, LAND_RED_BED, .55 * smoothstep(.62,.72,texture(slowNoise, strike / vec2(1300.,64.)).b));
      c.colour = mix(c.colour, LAND_LICHEN * .8, .5 * smoothstep(.60,.76,block.r) * smoothstep(.40,.60,stain.a));       // lichen
      g = Ground(mix(g.colour,c.colour,w), 0., vec2(0.), mix(g.rough,c.rough,w), mix(g.open,c.open,w));
      bentUp = normalize(mix(bentUp, bent, w));
      shade = mix(shade, 1., w);
    }
    shade *= 1. - .42 * smoothstep(.52,.80,hollowed) + .16 * smoothstep(.46,.30,hollowed);

    // The river's own gravel and sand, and the stone that spills from the road.
    float brim = vCover.z + 4. * ragged, spill = 1. - smoothstep(.0,1.5, vCover.y + 2.4 * (fine.g - .5) + 1.6 * (small.b - .5));
    float bar = max(smoothstep(.40,.60, plan.g + ragged - .10 * lump), 1. - smoothstep(1.2,3.6,brim));
    // The home field at Brekka runs down to the water: a cut bank of turf over earth, and shingle only at its foot.
    float home = (1. - smoothstep(210.,435.,length(base - vec2(249.7,602.1)))) * smoothstep(2.,6.,vCover.y);
    bar = mix(bar, 1. - smoothstep(.3,1.5,brim), home);
    // Where the river has cut into the land the bank stands bare: brown earth full of stones under a lip of turf.
    float bank = smoothstep(.045,.16,1. - up.y) * (1. - smoothstep(4.2,6.6,brim)) * smoothstep(.4,1.6,vCover.y);
    #ifndef WINTER
      // Last winter's snow, grey and pitted, in the gullies under the rim where the sun does not come before August.
      float drifted = mount * smoothstep(.60,.76, hollowed + .16 * (fine.r - .5) + .10 * (mid.g - .5)) * smoothstep(330.,450., altitude + 120. * (mid.r - .5)) * smoothstep(.45,.70,up.y) * smoothstep(.30,-.35, dot(up.xz, normalize(vec2(.45,.9))));
      drifted = smoothstep(.30,.42, drifted);
      g.colour = mix(g.colour, vec3(.66,.69,.72) * (.80 + .30 * small.r), drifted);
      g.rough = mix(g.rough, .75, drifted); g.open = mix(g.open, 1., drifted); shade = mix(shade, 1., drifted);
      bentUp = normalize(mix(bentUp, up, .8 * drifted));
    #endif
    float gravel = max(bar, spill), sand = smoothstep(.04,.30, vCover.x + .1 * ragged);
    if (gravel > .01) {
      vec3 own = mix(LAND_GRAVEL * .84, vec3(.330,.304,.256), smoothstep(.32,.74,fine.b + .7 * (small.a - .5))) * (.86 + .30 * small.r);
      int stones = bar >= spill ? GROUND_SHINGLE : GROUND_GRAVEL_LOOSE;
      if (bar < spill) own = vec3(.290,.252,.206);
      Ground s = Ground(own, .03, vec2(0.), .85, .9);
      if (range < 260.) {
        Ground t = ground(stones, base, dx, dy);
        float far = smoothstep(140.,260.,range);
        // White pebbles would twinkle like stars from the road: they calm down before they shrink to a pixel.
        vec3 tone = min(landTone(stones, t), vec3(mix(2.6,1.35,smoothstep(12.,60.,range))));
        s = Ground(own * mix(tone, vec3(1.), far), t.height, t.slope * (1. - far), t.rough, mix(t.open, .9, far));
      }
      if (bank > .01) {
        // Layers of old river stone and soil, the turf hanging over the top.
        float beds = texture(slowNoise, vec2(dot(base, vec2(.71,.70)) / 23., altitude / 5.)).g;
        vec3 soil = mix(LAND_EARTH * 1.25, vec3(.170,.140,.106), smoothstep(.42,.62,beds)) * (.7 + .7 * small.b);
        s.colour = mix(s.colour, soil * mix(1., s.colour.g / max(.05, own.g), .7), bank * smoothstep(.5,1.6,brim));
      }
      s.colour *= mix(1., .58, smoothstep(1.4,.3,vCover.z));        // wet stones by the water
      s.rough = mix(s.rough, .38, smoothstep(1.2,.2,vCover.z));
      Ground b = Ground(g.colour, g.height, vec2(0.), g.rough, g.open);
      s = groundMix(b, s, gravel, .02);
      bentUp = groundNormal(mix(bentUp, up, gravel), vec3(1.,0.,0.), vec3(0.,0.,1.), s.slope);
      g = s;
      shade = mix(shade, 1., gravel);
    }
    vec3 roads = valleyRoads(vLand.xz, dx, dy, ragged, fine.a) * vec3(smoothstep(.6,2.7,vCover.y) * smoothstep(1.,4.2,vCover.z),1.,1.);
    if (roads.x > .01) {
      Ground s = Ground(mix(LAND_STONE * 1.25, LAND_ROLLED, .25 + .75 * roads.y) * (.88 + .24 * small.r), .02, vec2(0.), .88, .95);
      if (range < 200.) {
        Ground t = ground(GROUND_GRAVEL_HARD, base, dx, dy);
        float far = smoothstep(90.,200.,range);
        s = Ground(s.colour * mix(landTone(GROUND_GRAVEL_HARD, t), vec3(1.), far), t.height, t.slope * (1. - far), t.rough, mix(t.open, .95, far));
      }
      float laid = roads.x * (1. - .8 * roads.z);
      s = groundMix(Ground(g.colour, g.height, vec2(0.), g.rough, g.open), s, laid, .02);
      bentUp = groundNormal(mix(bentUp, up, laid), vec3(1.,0.,0.), vec3(0.,0.,1.), s.slope + slope * .4 * (1. - laid));
      g = s;
      shade = mix(shade, 1., laid);
    }
    if (sand > .01) {
      Ground s = Ground(LAND_STRAND, .01, vec2(0.), .95, 1.);
      if (range < 240.) {
        Ground t = ground(GROUND_SAND, base, dx, dy);
        float far = smoothstep(90.,240.,range);
        s = Ground(LAND_STRAND * mix(landTone(GROUND_SAND, t), vec3(1.), far), t.height, t.slope * (1. - far), t.rough, mix(t.open, 1., far));
      }
      // The last swash: a dark smooth film behind every wave, drying in lobes, and a line of wrack above it.
      vec3 wave = surfWave(vLand.x, -altitude / .046, time);
      float shore = altitude + .30 * (fine.r - .5) + .16 * (small.r - .5), reach = 1. - smoothstep(450.,950.,range);
      float film = 1. - smoothstep(.02,.16, altitude - (.55 * wave.x - .08 * wave.z) * reach + .10 * (small.g - .5));
      float damp = max(film, smoothstep(1.05,.45,shore));
      s.colour = mix(s.colour * (.92 + .16 * fine.b), LAND_WET_SAND, damp);
      s.colour = mix(s.colour, vec3(.075,.052,.030), .75 * lineAt(shore - 1.32 - .2 * (mid.b - .5), .035, fwidth(shore)) * smoothstep(.40,.56,small.a));
      s.rough = mix(s.rough, mix(.42,.06,film), damp);
      // The bed lies under water: nothing but the air above a wet beach makes it shine, so no lamp or sky stands in the sea as a blue spot.
      s.rough = mix(s.rough, .95, smoothstep(-.10,-.45,altitude));
      s.slope *= 1. - .9 * damp;
      g = groundMix(Ground(g.colour, g.height, vec2(0.), g.rough, g.open), s, sand, .02);
      bentUp = groundNormal(mix(bentUp, up, sand), vec3(1.,0.,0.), vec3(0.,0.,1.), s.slope * sand); shade = mix(shade, 1., sand);
    }
    gravel = max(gravel, roads.x * (1. - roads.z));
    float iced = 0., frost = 0., leafy = (1. - gravel) * (1. - wall) * (1. - stony) * (1. - sand);
    #ifdef WINTER
      // Snow by weather: it leaves the walls and the wind-swept ribs, fills hollows and lies smooth on the fields. Tussocks and stones stand through it.
      {
        float lay = .33 + .16 * (mid.r - .5) + .9 * (hollowed - .5) * mount + .10 * smoothstep(40.,320.,altitude) - .10 * smoothstep(.3,.75,cut.b * mount) + .05 * (fine.a - .5);
        float stands = mix(.28 * (tussock.x / .66 + .5) + .10 * (hummock.x / 1.9 + .5), .05, field) + .06 * (g.height > 0. ? g.height / .19 : 0.) * stony;
        float catches = smoothstep(.50,.80,bentUp.y + .20 * (small.r - .5));
        iced = smoothstep(-.045,.055, lay - stands) * catches * (1. - .9 * bar) * (1. - .8 * bank) * (1. - roads.x * (.25 + .6 * roads.y));
        vec4 drift = texture(swell, base * mat2(.92,-.39,.39,.92) / vec2(24.,88.));
        Ground crust = Ground(vec3(1.), 0., vec2(0.), .62, 1.);
        if (range < 160.) { crust = ground(GROUND_SNOW, base, dx, dy); crust.slope *= 1. - smoothstep(90.,160.,range); }
        // Fresh snow gives back 86 % at the very most, old wind crust in the lee of things less.
        float crusted = smoothstep(.36,.66, fine.g + .5 * (mid.a - .5));
        vec3 white = mix(vec3(.70,.745,.80), vec3(.775,.80,.835), crusted) * (.96 + .06 * small.r);
        vec3 bare = g.colour * vec3(.82,.70,.62);
        bare = mix(bare, vec3(dot(bare,vec3(.33))) * vec3(1.45,1.15,.78), leafy);          // straw, not green
        g.colour = mix(bare, white, iced);
        // Sastrugi: the wind of the last storm has cut low steps, all the same way. Short and
        // shallow: long ones read as snow that is smeared when nothing moves. Near by there is grain.
        vec2 along = base * mat2(.92,-.39,.39,.92);
        vec4 comb = texture(swell, along / vec2(4.1,9.) + .3);
        float combed = (1. - smoothstep(60.,170.,range)) * (1. - .7 * mount);
        vec2 s = crust.slope * (.32 + .26 * (1. - smoothstep(6.,34.,range))) + drift.gb * vec2(.016,.005) + mat2(.92,-.39,.39,.92) * comb.gb * vec2(.024,.011) * combed + (hummock.yz * .5 + tussock.yz * .22) * (1. - mount);
        bentUp = normalize(mix(bentUp, groundNormal(normalize(mix(vec3(0.,1.,0.),up,.9)), vec3(1.,0.,0.), vec3(0.,0.,1.), s), iced));
        g.rough = mix(g.rough, .62, iced);
        g.open = mix(g.open, 1., iced);
        shade = mix(shade, .90 + .10 * crust.open - .22 * smoothstep(.55,.85,hollowed) * mount, iced);
        frost = iced;
      }
    #endif
    #ifdef RAIN
      // Wet grass goes dark and deep, rock and stone start to shine, dips hold water.
      g.colour *= mix(vec3(.58), vec3(.50,.50,.42), leafy);
      g.rough = mix(g.rough, .56, 1. - .75 * leafy);
      float pond = smoothstep(.14,.24, bog * .3 - lump * .5 - .06) * bog * mix(1., .35, blurred);
      g.colour = mix(g.colour, vec3(.030,.032,.026), pond); g.rough = mix(g.rough, .06, pond); bentUp = normalize(mix(bentUp, vec3(0.,1.,0.), pond));
    #endif
    diffuseColor.rgb = g.colour;
    float landOpen = clamp(g.open * shade, .15, 1.15), landRough = g.rough;
  `,
  light: /* glsl */ `
    reflectedLight.indirectDiffuse *= landOpen;
    #if NUM_SPOT_LIGHTS == 2
      // The shade between the blades is the sun's. Lamps come from the side and find the tips.
      vec3 fromLamps = lampDiffuse * mix(1., landOpen, .6);
      reflectedLight.directDiffuse -= lampDiffuse;
    #endif
    reflectedLight.directDiffuse *= mix(1., landOpen, .35) * mix(1., sunlit, leafy);
    reflectedLight.indirectSpecular *= mix(.30,.12,wall) * landOpen;
    #ifdef AURORA
      // A low moon would run along every tussock like a wire. Only ice and wet stone may shine that hard.
      reflectedLight.directSpecular *= mix(.16,.7,max(iced,smoothstep(.55,.2,landRough)));
    #endif
    #ifdef WINTER
      // What the sun does not reach is lit by the sky alone, and snow shows its colour as nothing else does.
      reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.80,.95,1.22), iced * .8);
      // Crystals: a few cells of each square metre mirror the sun towards this one eye. They grow with distance, so they never swarm.
      if (frost > .5 && range < 70.) {
        float size = .012 * exp2(floor(log2(max(1., range / 3.))));
        vec2 cell = floor(base / size), h = groundHash(cell), k = groundHash(cell + 71.);
        vec3 facet = normalize(vec3(h.x - .5, .55, h.y - .5)), mid_ = normalize(sunWay + normalize(cameraPosition - p));
        float hit = smoothstep(.9988,.9999, dot(facet, mid_)) * step(.6,k.x);
        vec2 in_ = fract(base / size) - .5;
        reflectedLight.directSpecular += vec3(9.,8.6,8.) * hit * smoothstep(.5,.15,length(in_)) * frost * (1. - smoothstep(45.,70.,range)) * step(.05, dot(reflectedLight.directDiffuse, vec3(1.)));
      }
    #endif
    #ifdef RAIN
      // A film of water on a thousand facets glitters, it does not lie there like snow.
      reflectedLight.directSpecular *= mix(.30, .55, leafy);
    #endif
    // Blades let the sun through when it stands behind them.
    {
      vec3 look = normalize(p - cameraPosition);
      float through = pow(max(0., dot(look, sunWay)), 3.) * leafy;
      reflectedLight.directDiffuse *= 1. + 1.1 * through;
    }
    #if NUM_SPOT_LIGHTS == 2
      reflectedLight.directDiffuse += fromLamps;
    #endif
  `,
}
