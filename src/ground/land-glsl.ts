import { freshlyCut, rowsGLSL } from '../hay-rows'
import { enlarged, farLand } from './far-land'

const moss = enlarged('moss', 'plants'), heath = enlarged('heath', 'plants'), scree = enlarged('scree', 'scree'), shingle = enlarged('shingle', 'shingle')

// What lies where in the valley. Everything is metres and linear reflectance, lit like the road.
// Colours are the art direction's swatches turned back through the game's own daylight (design-ground.md, section 3).
export const landBed = /* glsl */ `
  ${rowsGLSL}
  uniform float time;
  const mat2 askew = mat2(.819,.574,-.574,.819);
  // Lumps of one size: r height, gb slope in metres per metre. size is the picture's width, tall its height, both metres.
  vec3 lumps(vec2 p, float size, float tall, float level) {
    vec4 s = textureLod(swell, p / size, level - log2(size));
    return vec3(s.r * tall, s.gb * tall / size);
  }
  // A line of half width w seen by a pixel f metres wide: it thins out, it never flickers.
  float lineAt(float d, float w, float f) { f = max(f, .03); return (1. - smoothstep(max(0., w - .5 * f), w + .5 * f, abs(d))) * min(1., 1.6 * w / f); }
  Ground layAt(int id, vec2 q, vec2 dx, vec2 dy) { return ground(id, q, dx, dy); }
  ${farLand}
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
    // One pixel in metres: the longer of its two sides, both together, and the size of a noise that goes with it (levelOf). Measured once here for everything below.
    // crisp is for what must not go soft where the ground is seen at a slant: up to one size sharper. That is for the ground one drives past.
    // On a mountain it would swarm as the car goes by, so there everything rests: nothing is read sharper than its long side, and what is only grain (quiet) one size softer.
    float rest = isOrthographic ? 0. : smoothstep(90.,350.,range);
    float wide = sqrt(max(dot(dx,dx),dot(dy,dy))), pixel = sqrt(length(dx) * length(dy)), sharp = levelOf(wide), crisp = mix(max(levelOf(pixel), sharp - 1.), sharp, rest), quiet = crisp + rest, brimWide = fwidth(vCover.z);
    float bed = altitude + .015 * base.x - .022 * base.y;
    vec2 bedRise = vec2(dFdx(bed), dFdy(bed));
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
    vec3 tussock = lumps(base, 17., .66, crisp), hummock = lumps(askew * base, 71., 1.9, crisp);
    hummock.yz = hummock.yz * askew;
    float lump = tussock.x / .66 + .5 * hummock.x / 1.9;
    float ragged = .5 * (fine.r - .5) + .28 * (small.g - .5);

    vec4 plot = hayPlot(base, dx, dy);
    float level = smoothstep(.90,.97,up.y) * (1. - smoothstep(109.,156.,altitude));
    float edge = plot.x + .5 * (small.g - .5), field = level * smoothstep(-.15,.35,edge) * smoothstep(.02,.2,plot.w) * smoothstep(.8,2.2,vCover.y);
    float wild = 1. - field;
    float blurred = max(smoothstep(.10,1.2,wide), .75 * smoothstep(50.,240.,range));      // where a pixel holds more than one tussock, or the eye no longer tells them apart
    // From the air one looks down between the tussocks, and every dark dip would stand as a blotch of its own. (The grass map, drawn from straight above, asks for the soil as it is.)
    float above = isOrthographic ? 0. : smoothstep(.07,.24,(cameraPosition.y - p.y) / range) * smoothstep(18.,60.,range);
    // Under a moon or a sun close to the hills a mound of four metres has one bright and one dark side, and a slope full of them
    // becomes a sea of short strokes. Near the lens they stand; from there on only the broad swells of the ground take the light.
    float calm = 0.;
    vec3 broadly = vec3(0.);
    #if defined(AURORA) || defined(SUNSET)
      #ifdef AURORA
        calm = smoothstep(25.,80.,range);
      #else
        calm = smoothstep(40.,130.,range);
      #endif
      if (isOrthographic) calm = 0.;
      broadly = lumps(base * askew, 620., 5., crisp);
      broadly.yz = askew * broadly.yz;
    #endif
    blurred = max(blurred, .92 * max(above, calm));
    float bog = smoothstep(.40,.62, plan.r + ragged - .22 * lump * (1. - .8 * blurred)) * wild;
    float spring = smoothstep(.46,.86, plan.a + 1.2 * ragged) * wild * .8;
    float tended = smoothstep(.40,.86, plan.b + 1.2 * ragged + .7 * (mid.g - .5));
    float hill = smoothstep(70.,260., altitude + 90. * (mid.b - .5));

    // Stone and rock come first: where they cover all of it, nobody asks what grows underneath.
    vec4 run = vec4(.5), crag = vec4(0.);
    vec2 strike = vec2(0.);
    Flow flow = Flow(0., 0., 0., 0.);
    float stony = 0., ledge = 0., wall = 0.;
    if (mount > 0.) {
      // Loose rock comes down in streaks: noise laid out along the contour and stretched down the hill.
      if (cut.b > .04) {
        // Two fixed walls and a blend between them: turned with every slope the streaks would close into rings, like the grain of wood.
        float facing = smoothstep(.35,.65, abs(up.x) / (abs(up.x) + abs(up.z) + 1e-4)), streak = sharp + rest - 6.209;
        // Most of the hill looks one way or the other and needs only one of the two.
        run = vec4(0.);
        if (facing < 1.) run += (1. - facing) * textureLod(slowNoise, vec2(base.x / 74., altitude / 210.), streak);
        if (facing > 0.) run += facing * textureLod(slowNoise, vec2(base.y / 74. + .37, altitude / 210.), streak);
      }
      stony = smoothstep(.16,.42, cut.b + .34 * (run.b - .5) + (.30 - .10 * rest) * (fine.a - .5) + (.16 - .08 * rest) * (small.b - .5)) * mount;
      // Rock stands in blocks a few metres wide and taller than wide, laid out along the bed of each flow.
      strike = abs(up.x) > abs(up.z) ? vec2(base.y,bed) : vec2(base.x,bed);
      // Where the hill is steep enough the end of a flow stands bare. Low down most of them lie under what fell from above.
      float stands = smoothstep(.09,.20, steep + .12 * (fine.r - .5)) * smoothstep(110.,240., altitude + 90. * (mid.g - .5)) * (1. - .75 * smoothstep(.55,.72,hollowed));
      if (cut.b > .28 || stands > 0.) {
        crag = textureLod(swell, strike / vec2(64.,130.), max(crisp, levelOf(length(bedRise))) - 6.);
        flow = flowAt(strike + vec2(0.,3. * crag.r), sharp, length(bedRise) * (1. + 4. * rest), .5 * (fine.b + small.r));
        ledge = flow.face * flow.shows * stands;
      }
      // A wall ends at the lip of a flow, not anywhere on it.
      wall = max(smoothstep(.54,.68, cut.b + .30 * crag.r + .08 * (fine.g - .5) + .30 * flow.shows * (flow.face - .5)), ledge) * mount;
    }
    // Up on the heath the wind has left bare stone between the cushions of moss: Sandsheiði has its name from it.
    if (altitude > 175.) {
      float fell = smoothstep(230.,360., altitude + 110. * (mid.r - .5)) * (1. - smoothstep(.05,.13,steep)) * wild;
      stony = max(stony, .92 * fell * smoothstep(.40,.60, .5 * mid.b + .5 * fine.r + .16 * (small.b - .5) - .10 * lump));
    }

    vec3 grass = vec3(.150,.140,.076);
    if (field < 1. && max(stony, wall) < 1.) {
      // Heath: dwarf shrub in the dips, dead grass on the crowns, cushions of moss. Pasture: the same lumps, grazed green.
      // Where a pixel holds more than one tussock they have to add up to one calm colour, or a flat view turns them into brush strokes.
      float v = mix(fine.g + .55 * lump + .22 * (small.r - .5), .47 + .36 * (fine.g - .47) + .42 * (mid.a - .5), blurred);
      if (tended < 1.) {
        grass = mix(mix(LAND_SHRUB, vec3(.150,.140,.076), blurred), LAND_HEATH, smoothstep(.28,.54,v));
        grass = mix(grass, LAND_STRAW, .42 * smoothstep(.56,.84,v));
        grass = mix(grass, LAND_MOSS, (.50 + .40 * hill) * smoothstep(.50,.68, fine.a + .16 * lump + .22 * hill));
        grass = mix(grass, vec3(.150,.088,.050), .5 * smoothstep(.62,.74, small.b) * (1. - hill));            // red bearberry
      }
      if (tended > 0.) {
        vec3 pasture = mix(vec3(.128,.164,.060), vec3(.205,.232,.092), smoothstep(.28,.62,v));
        grass = mix(grass, mix(pasture, LAND_STRAW, .34 * smoothstep(.62,.84,v)), tended);
      }
      if (spring > 0.) grass = mix(grass, mix(vec3(.122,.166,.056), vec3(.214,.256,.092), smoothstep(-.2,.3,lump)), spring);
      if (bog > 0.) grass = mix(grass, mix(mix(vec3(.048,.046,.030), vec3(.146,.166,.082), smoothstep(-.16,.10,lump)), vec3(.112,.124,.062), .8 * blurred), bog);
      // From afar the eye sees the light on a slope, not every cushion on it: small patches keep their light and dark and
      // give up nearly half of their own colour, so a hillside reads as one form.
      float settled = .45 * smoothstep(.5,3.,wide);
      if (settled > 0.) {
        vec3 broad = mix(mix(vec3(.186,.169,.090), LAND_MOSS, .20 + .25 * hill), vec3(.176,.206,.080), smoothstep(.40,.86, plan.b + .7 * (mid.g - .5)));
        const vec3 seen = vec3(.2126,.7152,.0722);
        grass = mix(grass, broad * (dot(grass, seen) / dot(broad, seen)), settled * (1. - .6 * max(bog, spring)));
      }
    }
    if (field > 0.) {
      // Hay: bright where it grows back, pale where it was cut this week, tall and dark along the wire.
      vec3 crop = mix(mix(LAND_REGROWTH, LAND_HAY, smoothstep(.15,.45,plot.y)), LAND_STUBBLE, smoothstep(.50,.84,plot.y));
      crop = mix(vec3(dot(crop, vec3(.3,.6,.1))), crop, .90);
      grass = mix(grass, mix(vec3(.158,.250,.064), crop, smoothstep(.3,1.6,edge) * mix(.55,1.,plot.w)), field);
    }
    grass *= .86 + .28 * mid.a;

    // What the far land wears must not come and go under a plane: from the air it stays right up to the lens, on foot it gives way to the real plants and stones.
    float aloft = isOrthographic ? 0. : smoothstep(10.,28.,cameraPosition.y - p.y);
    float away = isOrthographic ? 0. : smoothstep(55.,130.,range), rooted = max(away, aloft);
    if (rooted * wild > .01 && max(stony, wall) < 1.) {
      // Out there the heath is thickets and pale grass, the hill a mat of moss with boulders in it.
      bool mossy = .8 * hill + .55 * tended + ragged > .5;
      if (away > 0.) grass *= mix(vec3(1.), blownUp(mossy ? ${moss.sheet} : ${heath.sheet}, mossy ? ${moss.lift} : ${heath.lift}, base, mid.rg, pixel, quiet), away * (1. - .3 * rest) * wild * (1. - .6 * bog) * mix(.60, .42, tended) * (1. - .6 * smoothstep(.5,1.6,pixel)));
      // Birch and willow like the hollows and the edge of the bog, leave the grazed land to the sheep and give up on the high ground.
      float grown = altitude > 280. || steep > .30 ? 0. : clamp(.62 * smoothstep(.34,.62, mid.b + .5 * (fine.r - .5)) + .30 * spring, 0., 1.) * (1. - .80 * tended) * (1. - .6 * bog) * (1. - smoothstep(120.,240., altitude + 80. * (mid.a - .5))) * (1. - smoothstep(.16,.30,steep));
      // Bare mountains ask for no picture of birch.
      if (grown > 0.) {
        vec3 birch = thickets(base, mid.rg, fine.g, grown, pixel * (1. + rest), normalize(sunWay.xz + 1e-4), quiet);
        grass *= 1. - (.34 - .12 * rest) * birch.z * rooted * wild;
        grass = mix(grass, mix(vec3(.066,.082,.032), vec3(.112,.132,.046), small.b) * (1. + .55 * birch.y) * mix(.62, 1.42, fine.a), birch.x * rooted * wild * (.92 - .30 * rest));
      }
    }

    float close = 1. - smoothstep(70.,125.,range), sunlit = 1., shade = 1.;
    Ground g = Ground(grass, 0., vec2(0.), .92, 1.);
    vec2 slope = mix(1.,.05,field) * (tussock.yz * mix(1.,.45,tended) * (1. - .5 * mount) * (1. - .6 * blurred) * (1. - .5 * above) * (1. - .9 * calm) + hummock.yz * (1. - .6 * mount) * (1. - .88 * calm) + broadly.yz * calm * (1. - mount));
    shade += clamp(lump, -.6, .6) * mix(.55,.08,field) * (1. - .7 * blurred);
    if (close > 0. && max(stony, wall) < 1.) {
      // One picture of plants near the lens. It brings blades and shade, the place brings the colour.
      int id = field > .5 ? (plot.y > .58 ? GROUND_STUBBLE : GROUND_TURF) : hill * .8 + ragged > .5 ? GROUND_MOSS : tended + .5 * ragged > .5 ? GROUND_TURF : GROUND_HEATH;
      Ground near = layAt(id, base, dx, dy);
      g.colour *= mix(vec3(1.), landTone(id, near), .9 * close);
      // The gaps between the blades swallow sun and sky. Both are given back on average, so the place keeps its colour: without
      // that a field was near black from fifteen metres up and turned green at a hundred, where the picture ends.
      vec2 even = evenLight(id, near, max(0., dot(up, sunWay)));
      sunlit = mix(1., even.x, close);
      g.height = near.height; g.rough = near.rough; g.open = mix(1., even.y, close);
      slope += near.slope * .5 * close;
    }

    // What the snow lets through of a field: the grass along its wire, its ditch, the passes of the mower.
    float alongWire = 0., inDitch = 0.; vec2 passes = vec2(0.);
    if (field > .01) {
      // Every pass of the mower lays the grass the other way: that is a slope, not a colour, so it turns with the sun.
      vec2 row = vec2(-sin(plot.z),cos(plot.z)), q = base + vec2(676.46,1917.8);
      float wide = 2.9 + .5 * plot.y, across = dot(q,row) + 1.1 * (mid.r - .5) + .25 * (fine.g - .5);
      float turns = smoothstep(7.,9.,edge), lay = mix(edge, across, turns) / wide;      // round the headland first, then up and down
      float span = length(vec2(dot(row,dx),dot(row,dy))) / wide, seen = 1. - smoothstep(.25,.75,span);
      float swing = smoothstep(-.3,.3, sin(lay * PI)) * 2. - 1.;
      passes = row * swing * seen * plot.w * field;
      slope += passes * .13;
      g.colour *= 1. + .07 * swing * seen * plot.w * field;
      // Raked rows of drying hay on the youngest cuts, where the meadow piles its blades into ridges and the baler has left bales (hay-rows.ts).
      vec2 rake = hayRidge(q, plot.z, plot.w, edge, small.r);
      float comb = abs(rake.y), hayrow = mix(rake.x, .16 * step(${freshlyCut.toFixed(3)}, plot.w), smoothstep(.10,.36,span)) * field;
      g.colour = mix(g.colour, vec3(.47,.39,.20) * (.75 + .5 * small.a), hayrow);
      slope -= row * sign(rake.y) * smoothstep(.0,.40,comb) * smoothstep(1.,.40,comb) * hayrow * .9;
    }
    // The verge round each plot, in two tones: dead grass bleached along the wire, and beside it the rank green of the old ditch.
    float wideVerge = fwidth(plot.x);
    if (level > 0. && plot.x > -4.4) {
      float loose = 1.4 * (fine.b - .5), ditch = lineAt(edge + 2.6 + loose, 1.1, wideVerge) * level, wire = lineAt(edge + .7 + loose, .9, wideVerge) * level;
      g.colour = mix(g.colour, vec3(.112,.146,.052) * (.8 + .4 * small.g), ditch * .75);
      g.colour = mix(g.colour, vec3(.316,.282,.140) * (.8 + .4 * small.r), wire * .60);
      shade *= 1. - .12 * ditch;
      alongWire = wire; inDitch = ditch;
    }

    // Sheep walk along the hill, never up it: narrow bare treads a few metres apart.
    float treads = (altitude + 2.6 * hummock.x + 5. * (mid.r - .5)) / 3.4, thin = fwidth(treads);
    if (steep > .05 && steep < .30 && thin < .22) {
      float path = (1. - smoothstep(.012, .050 + thin, abs(fract(treads) - .5))) * smoothstep(.05,.11,steep) * (1. - smoothstep(.20,.30,steep)) * smoothstep(.45,.62,mid.b) * (1. - smoothstep(.05,.22,thin)) * wild;
      g.colour = mix(g.colour, vec3(.190,.152,.106), path * .8);
      shade *= 1. - .3 * path;
    }
    vec2 soft = slope;

    if (stony > .01 && wall < 1.) {
      Ground t = Ground(LAND_SCREE, .08, vec2(0.), .88, .85);
      float blown = smoothstep(80.,210.,range);
      if (blown > 0.) t.colour *= mix(vec3(1.), blownUp(${scree.sheet}, ${scree.lift}, base, mid.gb, pixel, quiet + 1.2 * rest), blown);
      if (range < 210.) {
        Ground s = ground(GROUND_SCREE, base, dx, dy);
        float far = blown;
        t = Ground(mix(landTone(GROUND_SCREE, s) * LAND_SCREE, t.colour, far), mix(s.height, t.height, far), s.slope * .8 * (1. - far), mix(s.rough, t.rough, far), mix(s.open, t.open, far));
      }
      t.colour *= mix(vec3(.84,.82,.82), vec3(1.14,1.06,.98), mid.g) * (.66 + .44 * run.r + .24 * run.g) * (.86 + .28 * fine.r);
      g = groundMix(Ground(g.colour, g.height, slope, g.rough, g.open), t, stony, .05);
      slope = g.slope;
      shade = mix(shade, 1., stony);
    }
    vec3 bentUp = groundNormal(up, vec3(1.,0.,0.), vec3(0.,0.,1.), slope);
    if (wall > .01) {
      // The flows dip a little to the south-east; rain runs black down them, the red clay between two flows bleeds.
      vec3 bent = normalize(vec3(up.x, up.y * mix(1.,.45,ledge), up.z)), q = vec3(base.x, bed, base.y), face = bent;
      vec4 stain = texture(slowNoise, strike / vec2(110.,290.)), block = texture(slowNoise, strike / vec2(210.,120.) + .4);
      Ground c = Ground(LAND_BASALT, .2, vec2(0.), .80, .85);
      float far = smoothstep(120.,260.,range);
      vec3 side = abs(up.x) > abs(up.z) ? vec3(0.,0.,1.) : vec3(1.,0.,0.);
      if (far > 0.) {
        Ground s = farWall(strike, flow.id, vec2(abs(up.x) > abs(up.z) ? dx.y : dx.x, bedRise.x) * (1. + rest), vec2(abs(up.x) > abs(up.z) ? dy.y : dy.x, bedRise.y) * (1. + rest));
        vec3 tone = landTone(GROUND_CLIFF, s);
        c = Ground(LAND_BASALT * tone * mix(vec3(1.), tone, .6), .2 * s.height / .5, vec2(0.), s.rough, s.open);
        bent = groundNormal(face, side, vec3(0.,1.,0.), s.slope * .8);
      }
      if (far < 1.) {
        vec3 closer;
        Ground s = groundFace(GROUND_CLIFF, q, up, vec3(dx.x,bedRise.x,dx.y), vec3(dy.x,bedRise.y,dy.y), closer);
        c = Ground(mix(landTone(GROUND_CLIFF, s) * LAND_BASALT, c.colour, far), mix(s.height, c.height, far), vec2(0.), mix(s.rough, c.rough, far), mix(s.open, c.open, far));
        bent = normalize(mix(closer, bent, far));
      }
      bent = groundNormal(bent, side, vec3(0.,1.,0.), crag.gb * vec2(2.6 / 64., 2.6 / 130.));
      float w = smoothstep(.25,.75,wall + .8 * (c.height - .2));
      c.open *= clamp(1. + 1.5 * crag.r, .45, 1.2);
      c.colour *= (.62 + .56 * stain.r) * (.66 + .68 * block.g);
      // No two flows cooled alike, and each stands on a seam of soft clay that lies in the shade.
      c.colour *= mix(.76, 1.22, groundHash(vec2(flow.id, 11.)).x) * (1. - .42 * (1. - smoothstep(.03,.16,flow.up)) * flow.shows);
      c.colour = mix(c.colour, LAND_RED_BED, .55 * smoothstep(.62,.72,texture(slowNoise, strike / vec2(1300.,64.)).b));
      c.colour = mix(c.colour, LAND_LICHEN * .8, .5 * smoothstep(.60,.76,block.r) * smoothstep(.40,.60,stain.a));       // lichen
      g = Ground(mix(g.colour,c.colour,w), 0., vec2(0.), mix(g.rough,c.rough,w), mix(g.open,c.open,w));
      bentUp = normalize(mix(bentUp, bent, w));
      shade = mix(shade, 1., w);
    }
    if (mount > 0.) shade *= 1. - .42 * smoothstep(.52,.80,hollowed) + .16 * smoothstep(.46,.30,hollowed);

    // The river's own gravel and sand, and the stone that spills from the road.
    float brim = vCover.z + 4. * ragged, laid = .5, reaches = 0., spill = 0., drowned = 0., bar = 0., home = 0., bank = 0., cutIn = 0., sand = 0.;
    // Most of the valley is far from all of it.
    if (vCover.z < 8.2 || vCover.y < 3.5 || vCover.x > 0. || plan.g > .04 || p.y < .1) {
      spill = 1. - smoothstep(.0,1.5, vCover.y + 2.4 * (fine.g - .5) + 1.6 * (small.b - .5));
      // Under the sea lies sand, also where the river has cut its way out: neither gravel nor turf nor a bank, which shone through the water as a green trail.
      drowned = 1. - smoothstep(-.35,.1, p.y);
      // Gravel lies the way the water ran: its edge goes out into the grass in tongues along the stream, and what is left between them is tufts, never a torn line.
      laid = plan.g > .04 ? textureLod(slowNoise, vec2(vCover.z / 60. + .22 * mid.r, .5 * mid.a + .13 * fine.r), sharp - 5.907).g : .5;
      reaches = plan.g + .60 * (laid - .5) * smoothstep(.04,.25,plan.g) + .45 * ragged - .16 * lump * (1. - blurred);
      bar = max(smoothstep(.36,.64, reaches), 1. - smoothstep(1.2,3.6,brim));
      // The home field at Brekka runs down to the water: a cut bank of turf over earth, and shingle only at its foot.
      home = (1. - smoothstep(210.,435.,length(base - vec2(249.7,602.1)))) * smoothstep(2.,6.,vCover.y);
      bar = mix(bar, 1. - smoothstep(.3,1.5,brim), home);
      // Where the river has cut into the land the bank stands bare: brown earth full of stones under a lip of turf.
      bank = smoothstep(.045,.16,1. - up.y) * (1. - smoothstep(4.2,6.6,brim)) * smoothstep(.4,1.6,vCover.y) * (1. - drowned);
      // Where the river has laid gravel on both sides there is no soil to cut into: the edge is gravel too, only steeper.
      cutIn = bank * (1. - smoothstep(.16,.50,plan.g));
      sand = max(smoothstep(.04,.30, vCover.x + .1 * ragged), drowned);
    }
    #ifndef WINTER
      // Last winter's snow, grey and pitted, in the gullies under the rim where the sun does not come before August.
      if (altitude * mount > 260.) {
        float drifted = mount * smoothstep(.60,.76, hollowed + .16 * (fine.r - .5) + .10 * (mid.g - .5)) * smoothstep(330.,450., altitude + 120. * (mid.r - .5)) * smoothstep(.45,.70,up.y) * (1. - smoothstep(.93,.985,up.y)) * (1. - smoothstep(-.35,.30, dot(up.xz, normalize(vec2(.45,.9)))));
        // It melts from the rim inwards: thin and full of holes for a few metres, whole only where it lies deep.
        drifted = smoothstep(.20,.52, drifted + .26 * (small.g - .5) + .22 * (fine.a - .5));
        g.colour = mix(g.colour, vec3(.66,.69,.72) * (.80 + .30 * small.r), drifted);
        g.rough = mix(g.rough, .75, drifted); g.open = mix(g.open, 1., drifted); shade = mix(shade, 1., drifted);
        bentUp = normalize(mix(bentUp, up, .8 * drifted));
      }
    #endif
    float gravel = max(bar, spill) * (1. - drowned), pool = 0.;
    // On stony soil the grass is thin and pale before it ends.
    g.colour = mix(g.colour, vec3(.262,.236,.128) * (.8 + .4 * small.r), .55 * smoothstep(.10,.40,reaches) * smoothstep(.04,.20,plan.g) * (1. - wall));
    if (gravel > .01) {
      vec3 own = mix(vec3(.206,.196,.174), vec3(.318,.300,.262), smoothstep(.32,.74,fine.b + .7 * (small.a - .5))) * (.86 + .30 * small.r);
      // From the air the bars are what one sees: long tongues of pale sand and darker cobbles that lie the way the water ran, warm grey like all stone here.
      float seen = smoothstep(45.,140.,range);
      own = mix(own, mix(vec3(.196,.185,.160), vec3(.366,.344,.292), smoothstep(.36,.62, laid + .20 * (fine.b - .5))) * (.90 + .20 * small.r), seen);
      int stones = bar >= spill ? GROUND_SHINGLE : GROUND_GRAVEL_LOOSE;
      if (bar < spill) own = vec3(.290,.252,.206);
      Ground s = Ground(own, .03, vec2(0.), .85, .9);
      if (range < 260.) {
        Ground t = ground(stones, base, dx, dy);
        float far = smoothstep(140.,260.,range);
        // White pebbles would twinkle like stars from the road: they calm down before they shrink to a pixel.
        vec3 tone = min(landTone(stones, t), vec3(mix(2.6,1.35,smoothstep(12.,60.,range))));
        tone = mix(tone, vec3(1.), far);
        s = Ground(own * tone, t.height, t.slope * (1. - far), t.rough, mix(t.open, .9, far));
        // The river sorts its stones: beds of cobbles as big as loaves lie among the pebbles, and those one sees from the car.
        float cobbles = bar >= spill ? smoothstep(.44,.60, fine.g + .45 * (small.b - .5)) * (1. - smoothstep(60.,110.,range)) : 0.;
        if (cobbles > .01) {
          Ground big = ground(stones, base * .27 + .37, dx * .27, dy * .27);
          s = groundMix(s, Ground(own * 1.06 * min(landTone(stones, big), vec3(1.9)), big.height, big.slope, big.rough, big.open), cobbles, .06);
        }
      }
      if (seen > 0. && bar >= spill) s.colour *= mix(vec3(1.), blownUp(${shingle.sheet}, ${shingle.lift}, base, mid.gr, pixel, crisp), .8 * seen);
      if (cutIn > .01) {
        // Layers of old river stone and soil, the turf hanging over the top.
        float beds = texture(slowNoise, vec2(dot(base, vec2(.71,.70)) / 23., altitude / 5.)).g;
        vec3 soil = mix(LAND_EARTH * 2.1, vec3(.262,.212,.152), smoothstep(.42,.62,beds)) * (.7 + .7 * small.b);
        s.colour = mix(s.colour, soil * mix(1., s.colour.g / max(.05, own.g), .7), cutIn * smoothstep(.5,1.6,brim));
      }
      s.colour *= mix(1., .58, 1. - smoothstep(.2,3.4,vCover.z + 1.6 * ragged));        // wet stones by the water, drying outwards
      s.rough = mix(s.rough, .38, 1. - smoothstep(.2,1.2,vCover.z));
      float water = max(seen, aloft);
      if (plan.g > .3 && bar > .5 && sand < .5) {
        // The side arms, in the middle of broad level gravel, well inside its edge, and never on the bank that goes down to the stream. The gravel is damp there from wherever one looks; the water on it is only for the eye far off, because nobody has dug it and nobody shall stand beside painted water.
        float broad = smoothstep(.60,.86, plan.g + .10 * ragged) * (1. - smoothstep(.010,.026,1. - up.y)) * smoothstep(5.,9.,vCover.z) * smoothstep(1.,3.,vCover.y) * (1. - home) * (1. - sand);
        vec2 arms = broad > 0. ? armsOf(base, sharp, vCover.z, brimWide) * broad : vec2(0.);
        pool = arms.x * water;
        s.colour *= 1. - .20 * arms.y;
        #ifdef WINTER
          s.colour = mix(s.colour, vec3(.44,.53,.58) * (.86 + .28 * small.b), pool);
          s.rough = mix(s.rough, .30, pool);
        #else
          s.colour = mix(s.colour, mix(vec3(.040,.098,.094), vec3(.082,.150,.132), small.a)
          #ifdef SUNSET
            * 1.9
          #endif
          , pool);
          s.rough = mix(s.rough, .16, pool);
        #endif
        s.slope *= 1. - pool;
      }
      Ground b = Ground(g.colour, g.height, vec2(0.), g.rough, g.open);
      // Near by the stones and the tufts take turns; from afar the two run into each other.
      s = groundMix(b, s, gravel, mix(.06,.60,smoothstep(20.,110.,range)));
      bentUp = groundNormal(mix(bentUp, up, gravel), vec3(1.,0.,0.), vec3(0.,0.,1.), s.slope);
      g = s;
      shade = mix(shade, 1., gravel);
    }
    vec3 roads = valleyRoads(vLand.xz, dx, dy, ragged, fine.a) * vec3(smoothstep(.6,2.7,vCover.y) * smoothstep(1.,4.2,vCover.z),1.,1.);
    if (roads.x > .01) {
      Ground s = Ground(mix(vec3(.236,.210,.166), vec3(.392,.344,.264), roads.y) * (.88 + .24 * small.r) * (.90 + .20 * fine.b), .02, vec2(0.), .88, .95);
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
        // On a wall it finds no hold. Turf holds it on every bank, however steep.
        float catches = smoothstep(mix(.30,.50,mount),mix(.56,.80,mount),bentUp.y + .20 * (small.r - .5));
        // The wind sweeps the crowns of the gravel bars; between them the snow lies, and by the water it has melted.
        float windswept = max(smoothstep(.44,.62, fine.b + .5 * (mid.g - .5) + .3 * (small.a - .5)), 1. - smoothstep(1.,3.5,brim));
        iced = smoothstep(-.045,.055, lay - stands) * catches * (1. - .9 * bar * windswept) * (1. - .8 * bank * (1. - smoothstep(1.,4.,brim + 2. * (small.g - .5)))) * (1. - roads.x * (.25 + .6 * roads.y));
        // The sea melts what falls into it, and every tide what lies on the sand it reaches: a bare wet edge, never white ground under the water.
        iced *= min(smoothstep(.10,.45, p.y - .9 * (mid.g - .5) - .4 * (small.a - .5)), smoothstep(-.05,.20, p.y));
        // A field is mown and lies smooth and white. Round it the heath stands through the snow in straws, thickest along the wire where nobody mows. Beside the car the meadow's own straws stand there, and a drawn one would be a stain.
        float straws = wild * leafy * (1. - .7 * mount) * blurred * (.03 + .19 * smoothstep(.44,.66, fine.g + .5 * (mid.a - .5) + .25 * (small.b - .5)));
        iced *= 1. - max(straws, .60 * alongWire * smoothstep(12.,75.,range) * leafy * smoothstep(.36,.60, small.g + .5 * (fine.a - .5)));
        vec4 drift = texture(swell, base * mat2(.92,-.39,.39,.92) / vec2(24.,88.));
        Ground crust = Ground(vec3(1.), 0., vec2(0.), .62, 1.);
        if (range < 160.) { crust = ground(GROUND_SNOW, base, dx, dy); crust.slope *= 1. - smoothstep(90.,160.,range); }
        // Fresh snow gives back 86 % at the very most, old wind crust in the lee of things less.
        float crusted = smoothstep(.36,.66, fine.g + .5 * (mid.a - .5));
        vec3 white = mix(vec3(.70,.745,.80), vec3(.775,.80,.835), crusted) * (.96 + .06 * small.r);
        white *= mix(vec3(1.), vec3(.80,.86,.95), .55 * inDitch);
        vec3 bare = g.colour * mix(vec3(.82,.70,.62), vec3(.72,.73,.75), gravel * (1. - cutIn)) * (1. - .35 * cutIn);      // earth is brown, gravel stays grey
        bare = mix(bare, vec3(dot(bare,vec3(.33))) * vec3(1.45,1.15,.78), leafy);          // straw, not green
        g.colour = mix(bare, white, iced);
        // Sastrugi: the wind of the last storm has cut low steps, all the same way. Short and
        // shallow: long ones read as snow that is smeared when nothing moves. Near by there is grain.
        vec2 along = base * mat2(.92,-.39,.39,.92);
        vec4 comb = texture(swell, along / vec2(4.1,9.) + .3);
        float combed = (1. - smoothstep(60.,170.,range)) * (1. - .7 * mount);
        vec2 s = crust.slope * (.32 + .26 * (1. - smoothstep(6.,34.,range))) + drift.gb * vec2(.016,.005) + mat2(.92,-.39,.39,.92) * comb.gb * vec2(.024,.011) * combed + (hummock.yz * .5 + tussock.yz * .22) * (1. - mount);
        s += passes * .030;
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
    float landOpen = clamp(g.open * shade, .15, mix(1.15, 1.8, close)), landRough = g.rough;
  `,
  light: /* glsl */ `
    // Under a mountain or in a gully half the sky is hill. The sun is not asked: its own shadows are elsewhere (valley-light.ts).
    reflectedLight.indirectDiffuse *= landOpen * (.32 + .68 * vCover.w);
    #ifndef AURORA
      // A bank the river has cut looks at the water, the shore across and its own broken earth. Light goes to and fro there and
      // takes the colour of the soil: under the bare sky of an evening it would stand along the river as a blue black wall.
      float cutBank = cutIn * (1. - iced);
      if (cutBank > .01) {
        vec3 earth = max(diffuseColor.rgb, vec3(1e-3)), fall = reflectedLight.indirectDiffuse / earth;
        reflectedLight.indirectDiffuse = mix(fall, dot(fall, vec3(.24,.56,.20)) * vec3(1.26,1.06,.80), .8 * cutBank) * earth * (1. + .5 * cutBank);
      }
    #endif
    #if NUM_SPOT_LIGHTS == 2
      // The shade between the blades is the sun's. Lamps come from the side and find the tips.
      vec3 fromLamps = lampDiffuse * mix(1., landOpen, .6);
      reflectedLight.directDiffuse -= lampDiffuse;
    #endif
    reflectedLight.directDiffuse *= mix(1., landOpen, .35) * mix(1., sunlit, leafy);
    reflectedLight.indirectSpecular *= mix(mix(.30,.12,wall) * landOpen, .75, pool);
    #ifdef SUNSET
      // The low sun strikes every bank of the river square on. From afar that is a yellow line drawn round the water, so there it lies in the light of the meadow beside it.
      reflectedLight.directDiffuse *= mix(vec3(1.), vec3(.46,.52,.62), bank * smoothstep(80.,220.,range) * (1. - iced));
    #endif
    #ifndef AURORA
      // Grey stone under a blue sky turns blue, and between that and a red sun violet. Real gravel lies in dust and lichen and sees warm ground all round.
      if (gravel > 0.) {
        vec3 stone = max(diffuseColor.rgb, vec3(1e-3)), fall = reflectedLight.indirectDiffuse / stone;
        #ifdef SUNSET
          const vec4 round_ = vec4(1.10,1.06,.76,.85);
        #else
          const vec4 round_ = vec4(1.02,1.01,.94,.80);
        #endif
        reflectedLight.indirectDiffuse = mix(fall, dot(fall, vec3(.24,.56,.20)) * round_.rgb, round_.a * gravel * (1. - iced) * (1. - pool)) * stone;
      }
    #endif
    #ifdef AURORA
      // A low moon would run along every tussock like a wire. Only ice and wet stone may shine that hard.
      reflectedLight.directSpecular *= mix(.16,.7,max(max(iced,.5 * pool),1. - smoothstep(.2,.55,landRough)));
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
