import { DataTexture, LinearFilter } from 'three'
import { elevation } from './elevation'
import { drain, type Steps } from './steps'

// Reconstruct illumination at the scale of the local survey even when the
// visible mountain uses 32–64 m triangles. The crop fits inside ÍslandsDEM
// (source and attribution in docs/elevation.md). X east, Z south, as in world.
const width = 896, height = 1088, spacing = 14
const east = width * spacing, south = height * spacing
let survey: Uint8Array<ArrayBuffer> | undefined

function* makeRelief(): Steps<Uint8Array<ArrayBuffer>> {
  const pad = 11
  const stride = width + 2 * pad
  const heights = new Float32Array(stride * (height + 2 * pad))
  for (let row = -pad; row < height + pad; row++) {
    if (row % 32 === 0) yield
    const latitude = 66.04 - ((row + .5) * spacing - south / 2) / 111500
    const offset = (row + pad) * stride + pad
    for (let x = -pad; x < width + pad; x++) {
      heights[offset+x] = elevation(latitude, -23.69 + ((x + .5) * spacing - east / 2) / 45400)
    }
  }

  // Signed rise along each axis, a narrow lip or recess, then the wider
  // ravine. A constant slope has zero curvature at both scales. A dark
  // crease can thus follow an actual gully for hundreds of metres without
  // repeating the normal map or engraving a line across a flat pasture.
  const pixels = new Uint8Array(width * height * 4)
  const encode = (v:number) => Math.round(Math.max(0,Math.min(255,127.5 + 127.5*v)))
  const crest = (k:number, d:number) => heights[k] - .25 * (heights[k-d] + heights[k+d]
      + heights[k-stride*d] + heights[k+stride*d])
  let p = 0
  for (let y = pad; y < height + pad; y++) {
    if (y % 32 === 0) yield
    const start = y * stride + pad
    for (let i = start; i < start + width; i++) {
      pixels[p++] = encode((heights[i-1] - heights[i+1]) / (3 * spacing))
      pixels[p++] = encode((heights[i-stride] - heights[i+stride]) / (3 * spacing))
      pixels[p++] = encode(crest(i,2) / 4)
      pixels[p++] = encode(crest(i,pad) / 28)
    }
  }
  return pixels
}

/** The survey print ahead of its first use, some rows at a time. */
export function* reliefSteps(): Steps<void> { survey ??= yield* makeRelief() }
export function mountainRelief() {
  // Cache the immutable DEM print, never a live scene's texture or source.
  const texture = new DataTexture(survey ??= drain(makeRelief()),width,height)
  texture.name = 'ÍslandsDEM · local relief and ravines'
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

export const mountainGLSL = /* glsl */`
  uniform sampler2D mountainRelief;
  vec4 landforms(vec2 metres) {
    vec2 offset = metres / vec2(${east}.,${south}.);
    float border = 1. - smoothstep(.469,.491,max(abs(offset.x),abs(offset.y)));
    return (texture2D(mountainRelief,.5 + offset) - .5) * (2. * border);
  }
`

// Sample once, in valley coordinates. Keep all road cuts, shorelines, farm
// pads and low banks shaded by their actual geometry rather than the survey.
// The terrain mesh caps the verge in coverage.y at 14 m and bank at 7 m.
export const hillsideNormal = /* glsl */`
    vec4 land = landforms(base);
    float reliefWeight = smoothstep(22.,136.,range) * smoothstep(22.,104.,altitude)
                       * smoothstep(4.,13.9,coverage.y) * smoothstep(2.9,6.8,coverage.z);
    vec3 surveyNormal = normalize(vec3(1.5 * land.x,1.,1.5 * land.y));
    vec3 faceNormal = normalize(mix(n,surveyNormal,.79 * reliefWeight));
    float gill = max(0.,-land.a) * reliefWeight;
    float shoulder = land.b * reliefWeight;
`

// The same vegetation warms on well-drained ground and cools in hollows.
// Mown areas retain the direction, headlands and age of their mapped fields.
export const pastureLight = /* glsl */`
    float loam = .52 * (broad.g - .43) - .43 * (mottle.r - .5) + .52 * veins;
    float wet = smoothstep(.035,.74,.29 + .71 * loam + .28 * bog + .31 * gill - .26 * shoulder);
    float dry = smoothstep(.47,.9,grass + .46 * (broad.r-.5) + .13 * shoulder - .21 * wet);
    vec3 greens = mix(vec3(.915,.989,.973),vec3(.775,.934,.982),wet);
    greens = mix(greens,vec3(1.061,.956,.899),dry);
    greens = mix(greens,vec3(.94,.966,.87),.67 * smoothstep(68.,192.,altitude));
    vec3 viewRay = (point - cameraPosition) / max(.01,range);
    // Darker grass on the wet lip. Keep sand, exposed shingle and the
    // actual river reflection independent of this grass tint.
    float margin = (1. - smoothstep(2.8,6.9,coverage.z)) * smoothstep(2.,7.,coverage.y)
                 * (1. - smoothstep(24.,81.,altitude));
    greens *= 1. - vec3(.26,.155,.095) * margin;
    float blade = smoothstep(.12,.95,1. + dot(n,viewRay));
    float backlight = max(0.,dot(viewRay,moon));
    float glancing = blade * (.31 + .69 * backlight) * (.44 + .56 * gust);
    // Close to the road the steep banks are too oblique for the plan-view
    // grass map. Project the stem clumps onto a tilted plane and let their
    // highlights disappear into a filtered rough sward beyond the first bend.
    vec2 tussockUV = (mat2(.81,-.586,.586,.81) * base + vec2(.35,.94)*altitude
                      + .83 * rubble.gr + .28 * mottle.rg) / vec2(19.,12.);
    vec2 stemX = dFdx(tussockUV), stemY = dFdy(tussockUV);
    float heathCover = (1. - smoothstep(42.,198.,range)) * (1. - .74 * pasture)
                      * (1. - rock) * smoothstep(1.,4.,coverage.y);
    if (heathCover > 0.) {
      vec2 heads = textureGrad(stems,tussockUV,stemX,stemY).rg - vec2(.387,.068);
      meadow *= 1. + heathCover * (.62 * heads.r + vec3(.42,.21,-.16) * heads.g);
    }
    // Dense coarse clumps are still visible after the individual stems
    // filter out. Keep their stipple low and stationary over the gusts.
    vec2 rug = (mat2(.43,.903,-.903,.43) * base + 9. * broad.rg + .89 * mottle.gr) / vec2(41.,49.);
    vec2 rugX = dFdx(rug), rugY = dFdy(rug);
    float groundCover = (1. - smoothstep(335.,910.,range)) * (1. - rock);
    if (groundCover > 0.) {
      vec4 clumps = textureGrad(erosion,rug,rugX,rugY) - .5;
      meadow *= 1. + groundCover * (.37 * clumps.b + .21 * clumps.a + .19 * clumps.g);
    }
    #if defined(DAY) || defined(SUNSET)
      // Wind and moisture shift colour over whole hummocks. Reserve the
      // high contrast, directional stem light for the nearest swaths.
      vec3 straw = mix(vec3(.278,.367,.229),vec3(.566,.506,.302),dry);
      meadow = mix(meadow,straw,.18 + .08 * wet);
      meadow *= greens * (.872 + .13 * (mottle.r - .5) + .15 * shoulder);
      meadow += vec3(.014,.017,.033) * wet;
      meadow += vec3(.092,.108,.043) * glancing * (.28 + .72 * sun);
    #else
      meadow *= mix(vec3(1.),greens,.47);
    #endif
`

// Mineral bands follow the existing tilted beds. Interrupt them at surveyed
// ravines, let talus descend across weaker layers, and light their upper edge.
export const escarpment = /* glsl */`
    // Channel axes follow the measured concavities. Stretched erosion
    // gives a different fall line on either side of the valley. Filtering
    // at a stable scale keeps long cuts legible over the fractured beds.
    vec2 scar = vec2(crossSlope + .12 * altitude + .31 * driftField.x,
                     altitude + .074 * base.y) / vec2(243.,1024.);
    #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
      // Widen the drainage on the lower face and turn it around the
      // surveyed spurs. Avoid stamping the same parallel cuts down a wall.
      float fanSpread = 1. - smoothstep(121.,418.,altitude);
      float deflection = driftField.y + 36. * (broad.r - .5);
      scar.x += ((.58 + .72 * fanSpread) * deflection + 19. * land.a) / 243.;
    #endif
    vec2 scarX = dFdx(scar), scarY = dFdy(scar);
    float walls = smoothstep(.018,.54,1. - faceNormal.y + .38 * rockCover.x)
                * smoothstep(32.,96.,altitude);
    #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
      // The erosion print has four times as many cuts along U as V.
      // Run U up the column to expose short broken shelves across the
      // fall line. The scar sample above retains the longer gullies.
      vec2 ribs = vec2(level + 3.7 * (gully.r - .5) + .17 * deflection,
                       .94 * base.y + .34 * base.x + .31 * driftField.y) / vec2(207.,232.);
      const float ribFilter = 1.28;
    #else
      vec2 ribs = vec2(.96 * base.y + .16 * base.x + .45 * driftField.y + 7. * broad.g,
                       altitude + .11 * base.x + .18 * driftField.x) / vec2(233.,510.);
      const float ribFilter = 1.91;
    #endif
    vec2 ribsX = dFdx(ribs), ribsY = dFdy(ribs);
    // A second projection of the split-stone print cuts across the ribs.
    // Use the unperturbed footprint so a seam cannot change the mip of
    // its neighbours as the camera moves along the valley floor.
    vec2 veinUV = vec2(base.y - .16 * base.x + .49 * driftField.y - .06 * altitude,
                      level + .12 * driftField.x) / vec2(218.,168.);
    vec2 veinX = dFdx(veinUV), veinY = dFdy(veinUV);
    // Sample the column at its projected height. Along a foreshortened
    // cliff the horizontal footprint can be huge while individual beds
    // still span several rows of pixels. Only the vertical span matters.
    // Broader upper flows and tighter runs of ledges between them. The
    // height mapping stays monotonic, so beds cannot fold over themselves.
    float horizon = level + 9. * (gully.r - .5) + 6. * (joint.r - .5)
                  + 3.7 * (scarp.g - .43) + 12. * (broad.g - .43);
    #if !defined(WINTER) && !defined(AURORA)
      // Expose successive beds on the projecting noses of the survey.
      // Offset before filtering so the bends share the column's mip.
      float scarpMask = reliefWeight * (1. - pasture) * smoothstep(58.,158.,altitude)
                      * smoothstep(.024,.194,1. - faceNormal.y);
      horizon += scarpMask * (6.4 * land.a - 3.2 * gill + 1.8 * shoulder);
    #endif
    #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
      // The column covers a kilometre of height but has just one texel
      // across the valley. Vary which beds reach the surface along strike.
      // Shift before measuring the derivatives so the lip stays filtered.
      float terrace = .42 * driftField.x - .27 * deflection;
      horizon += scarpMask * terrace;
    #endif
    float section = (horizon + 128. - 27. * smoothstep(112.,214.,horizon)
                   + 23. * smoothstep(218.,302.,horizon)
                   - 51. * smoothstep(309.,468.,horizon)) / columnHeight;
    vec2 sectionX = vec2(0.,dFdx(section)), sectionY = vec2(0.,dFdy(section));
    float bedSpan = columnHeight * (abs(sectionX.y) + abs(sectionY.y));
    float resolvedBeds = 1. - smoothstep(3.5,11.,bedSpan);
    float ravine = 0., bluff = 0., strata = 0., recess = 0., bench = 0.;
    #if defined(DAY) && !defined(WINTER)
      // Yellow-green grass below the scree in the Brekka marsh view.
      // Keep the wet banks, cultivated plots and bare rock independent.
      float hillside = reliefWeight * (1. - pasture) * (1. - rockCover.x)
                     * (1. - smoothstep(154.,287.,altitude)) * smoothstep(.14,.67,sun);
      col *= 1. + vec3(.041,.107,-.213) * hillside;
    #endif
    if (walls > 0.) {
      vec4 cuts = textureGrad(noiseMap,scar + vec2(.031,.014) * (mottle.gr - .5),scarX,scarY);
      // Leave a margin at grazing angles to avoid crawling lips.
      vec4 eroded = textureGrad(erosion,ribs + .013 * (mottle.gr - .5),ribFilter*ribsX,ribFilter*ribsY) - .5;
      #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
        // The signed slopes are stored in texture space.
        eroded.rg = eroded.gr;
      #endif
      vec4 cleft = textureGrad(brokenRock,veinUV + .006 * (mottle.gr - .5),2.12*veinX,2.12*veinY)
                   - vec4(.5,.5,.583,.5);
      // The cliff column fills the lower half of the shared tile.
      vec4 layerRock = textureGrad(basaltBeds,vec2(.5,.5 * min(section,1. - .5 / columnHeight)),.905*sectionX,.905*sectionY);
      #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER) && !defined(DESCENT)
        // At the scale of an entire face some flows have crumbled away.
        // Cut smaller breaks into the remaining rock at individual joints.
        float bedRun = smoothstep(-.19,.21,.019 * terrace + .51 * land.a
                     - .37 * (broad.g - .43) + .48 * (mottle.r - .5));
        float breach = smoothstep(-.075,.24,.66 * cleft.b + .43 * eroded.b
                     + .59 * (joint.r - .5) + .19 * shoulder);
        layerRock.rgb *= 1. - scarpMask * (1. - (.17 + .83 * bedRun) * (.43 + .57 * breach));
      #endif
      // Keep the lip, face and foot together before the vegetation
      // treatment softens the bed for the broad colour of the slope.
      vec3 bedProfile = layerRock.rgb;
      recess = .76 * eroded.b + .27 * eroded.a;
      float channel = .85 * (cuts.r - .5) + .65 * (cuts.g - .43) + .36 * (gully.r - .5)
                    + .42 * gill - .24 * shoulder - .45 * recess;
      ravine = smoothstep(.064,.304,channel) * walls;
      float dip = .28 * (mottle.r - .5) + .37 * (joint.r - .5) + .19 * (gully.g - .43);
      bluff = smoothstep(.20,.71,.38 * rockCover.y + .54 * steep + .48 * shoulder
                       + .38 * dip - .32 * ravine + .53 * recess) * walls;
      // A bed disappears into scree in the sheltered cuts, then emerges
      // on the next exposed nose. The same lip will hold a strip of snow.
      float hard = smoothstep(.19,.91,.46 * rockCover.y + .48 * steep + .29 * shoulder
                 + .12 * ledge + .47 * recess + .58 * dip) * walls;
      hard *= 1. - .91 * smoothstep(.01,.27,channel + .13 * gill - .18 * eroded.a - .55 * dip);
      // Expose the more resistant flows on steep parts of the survey.
      // A gully through one shelf can open onto the intact rock below it.
      float buttress = smoothstep(.068,.225,1. - faceNormal.y + .084 * shoulder + .034 * land.a)
                     * smoothstep(77.,167.,altitude) * reliefWeight;
      float intact = smoothstep(-.23,.27,.21 * shoulder + .74 * recess + .48 * dip
                   - .34 * channel + .25 * eroded.a + .37 * (joint.r - .5));
      float weathering = smoothstep(-.23,.2,recess + .81 * (gully.r - .5)
                       - .59 * (mottle.r - .5) + .71 * (cuts.g - .43));
      // Split a flow either side of the same drainage cut. Softer
      // sections crumble into a lighter fan streaked with darker gravel.
      // Some gullies open out into a rubble apron, others stay in
      // shade. Ease the curvature response where scattered sky light
      // reaches across both walls of the same cut.
      float openCut = smoothstep(-.12,.18,1.13 * (broad.r - .516) - .64 * (broad.g - .43)
                    + .51 * (gully.r - .5) + .31 * recess + .23 * gill - .22 * shoulder);
      float core = .64 * cleft.b + .39 * cleft.a + .46 * eroded.b + .50 * (joint.r - .5);
      float spurFace = smoothstep(-.117,.132,core);
      float cutLight = .48 * eroded.r * sideLight + .31 * eroded.g + .22 * eroded.a
                     + .93 * cleft.r * sideLight + .53 * cleft.g + .61 * cleft.a + .2 * core;
      #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER)
        // A resistant bed breaks through the grassy apron in patches.
        // Use the unweathered column for this mask before tinting the
        // upper cliff. Keep the cuts open and let unresolved beds fade.
        float fracture = .76 * core + .67 * recess - .40 * channel + .47 * (gully.r - .5);
        float exposedBed = resolvedBeds * smoothstep(.08,.44,max(layerRock.r,layerRock.b))
                         * smoothstep(.055,.33,.23 * shelf + fracture);
      #endif
      #if defined(DAY) && !defined(WINTER)
        // A broad upper wall above the apron. Where the survey dips
        // into a gully, the turf climbs and the exposed face recedes.
        float spur = (.53 * land.a + .42 * shoulder) * (1. - .86 * openCut)
                   + .68 * (broad.g - .43) + .39 * (broad.r - .5);
        float apronTop = altitude + 115. * spur - 72. * ravine + 36. * recess;
        apronTop += 90. * cleft.b + 101. * (joint.r - .5) + 54. * eroded.b;
        float capRock = smoothstep(247.,329.,apronTop) * smoothstep(.066,.218,1. - faceNormal.y);
        float rib = smoothstep(-.12,.29,spur + .83 * recess - .53 * channel);
        layerRock.rgb *= .064 + .087 * rib + capRock * (.26 + .46 * rib);
      #elif defined(SUNSET) && !defined(WINTER)
        layerRock.rgb *= .51 + .42 * spurFace;
      #else
        layerRock.rgb *= .41 + .56 * spurFace;
      #endif
      float opening = buttress * intact * resolvedBeds;
      float strength = smoothstep(.28,.81,layerRock.r + .48 * layerRock.b);
      float ledgeFace = opening * (.13 + .85 * strength) * layerRock.r;
      float ledgeFoot = opening * layerRock.b * (.33 + .67 * weathering);
      strata = max(layerRock.r * hard,ledgeFace);
      bench = layerRock.g * max(hard,.72 * opening) * (.22 + .54 * weathering);
      float undercut = max(layerRock.b * hard,ledgeFoot);
      exposedLedge = max(exposedLedge,min(1.,ledgeFace + .55 * ledgeFoot));
      bluff = max(bluff,.82 * ledgeFace + .23 * ledgeFoot);
      // Sheltered scree fans run between the bluffs. The pale iron and
      // olive lichen collect on gentler ground below the exposed basalt.
      float ironBed = smoothstep(.16,.74,.23 * secondary + .53 * (broad.g - .43) + .28 * recess
                    + .71 * (gully.r - .5) + .23 * iron);
      float lichen = (1. - smoothstep(116.,367.,altitude + 81. * dip))
                   * smoothstep(.61,.95,faceNormal.y - dip + .12 * ravine);
      ironBed = max(ironBed,layerRock.a * (.4 + .6 * hard));
      vec3 scree = mix(vec3(.362,.342,.323),vec3(.464,.346,.261),ironBed);
      scree = mix(scree,vec3(.349,.381,.214),lichen);
      vec3 basaltFace = mix(vec3(.20,.204,.214),vec3(.301,.229,.201),ironBed);
      vec3 mineral = mix(scree,basaltFace,.41 * bluff + .57 * strata);
      mineral *= .97 + .46 * dip + .29 * stoneLight + .34 * facets - .15 * cracks;
      // Project the key onto the eroded flanks, plus skylight on top of
      // each lip. Colour remains tied to the strata under changing light.
      float relief = .45 * eroded.a + .22 * eroded.b + .39 * eroded.g;
      float key = sideLight * eroded.r + moon.y * eroded.g;
      relief += key * (.39 + .68 * sun);
      mineral *= 1. + clamp(relief,-.48,.59) * (.64 + .36 * bluff);
      #ifdef AURORA
        mineral *= vec3(.501,.59,.697);
      #elif defined(RAIN)
        mineral *= vec3(.61,.733,.779);
      #endif
      // Preserve the mapped lower ledges and the upper limit of pasture.
      // A single key models both bare rock and snow. Cooler light in the
      // ravines opens the shadow without bleaching out the upper shelves.
      // Above the pasture, a long scree apron spreads through softer
      // ground. Keep it separate from a steep, exposed cliff band.
      float apronSlope = smoothstep(.017,.16,1. - faceNormal.y)
                       * (1. - smoothstep(.16,.33,1. - faceNormal.y)) * reliefWeight;
      float fan = smoothstep(-.06,.21,-recess + .24 * gill + .4 * (cuts.g - .43));
      float debris = apronSlope * fan * (1. - smoothstep(183.,382.,altitude));
      col = mix(col,mineral,clamp(walls * (.58 * rockCover.x + .24 * bluff + .14 * ravine)
               + .37 * debris,0.,1.));
      float ambient = .26 * shoulder + .18 * land.a * reliefWeight - .14 * gill;
      vec3 bounce = mix(vec3(.843,.917,1.051),vec3(1.076,.998,.914),smoothstep(.04,.59,sun));
      #ifdef SUNSET
        bounce = mix(vec3(.702,.789,1.122),vec3(1.227,1.023,.833),smoothstep(.01,.43,sun));
      #endif
      // Keep the steep flank out of direct light on the lee side. The
      // narrow foot of a resistant flow occludes the recess below it.
      float split = sideLight * eroded.r * .81;
      float flank = smoothstep(-.33,.46,dot(moon.xz,faceNormal.xz) + split + .16 * shoulder);
      float fold = clamp(.58 * shoulder + .34 * land.a - .47 * ravine + .76 * split,-.46,.2);
      float shelter = (.47 - .25 * flank) * ledgeFace + .41 * ledgeFoot;
      float lighting = 1. + ambient - .34 * strata - .38 * undercut - .28 * ravine;
      col *= mix(vec3(1.),bounce * clamp(lighting,.44,1.57),walls);
      col *= clamp(vec3(1. + buttress * fold) - shelter * vec3(1.,.97,.86),vec3(.39),vec3(1.2));
      #if defined(DAY) && !defined(WINTER)
        col += bench * vec3(.088,.081,.057) * (.22 + .75 * sun);
      #else
        col += bench * vec3(.163,.158,.142) * (.52 + .41 * sun);
      #endif
      #ifdef SUNSET
        col += vec3(.209,.088,.024) * bench * smoothstep(.036,.35,sun);
      #elif defined(RAIN)
        col += vec3(.05,.066,.081) * sun * walls;
      #endif
      col += vec3(.06,.067,.073) * smoothstep(.12,.48,relief) * (.45 + .44 * sun) * bluff;
      #if defined(DAY) && !defined(WINTER)
        // On Brekkufjall, grass reaches up the wet scree fans. The dark,
        // hard contacts stand clear where the same bed turns into a rib.
        float seep = .61 * gill - .43 * shoulder + .12 * ravine - .32 * recess
                   + .49 * (cuts.g - .43) - .37 * (gully.r - .5);
        float heather = altitude - 214. * seep - 198. * (broad.r - .5);
        float turfLine = 1. - smoothstep(314.,571.,heather);
        float lipRock = max(max(bluff,strata),exposedLedge);
        // Keep a dark stepped base, exposed only on the steepest fans.
        float foot = (1. - smoothstep(4.,13.,abs(horizon - 147. + 12. * spur - 15. * ravine)))
                   * smoothstep(.19,.69,.38 * lipRock + .35 * rib + .51 * buttress);
        float scoured = smoothstep(.078,.74,.31 * lipRock + .32 * shoulder - .28 * seep + .28 * recess);
        float cushion = smoothstep(.46,.814,faceNormal.y + .23 * seep);
        float apronRock = smoothstep(.051,.39,walls) * smoothstep(119.,260.,altitude)
                        * smoothstep(-.08,.21,.16 * lipRock - .23 * seep - .49 * core + .12 * scoured
                                    + .75 * (gully.r - .5) + .39 * eroded.r);
        foot *= .81 + .19 * spurFace;
        float bare = max(.84 * max(scoured,apronRock),max(foot,capRock));
        float mossCover = turfLine * cushion * (1. - bare);
        float mossLight = dot(col,vec3(.30,.59,.11));
        vec3 mossTone = mix(vec3(.955,1.115,.492),vec3(1.173,1.085,.50),dry);
        float patina = .95 + .31 * (gully.g - .43) + .38 * (cuts.r - .5) - .21 * recess;
        patina += .25 * eroded.a + .17 * (mottle.g - .43);
        vec3 greenFan = mossTone * (.141 + .86 * mossLight) * patina;
        greenFan *= 1. - .17 * smoothstep(.22,.66,sun);
        // The crest sees the sky. Earth colours return on the ledge below.
        vec3 dampRock = col * mix(vec3(.88,.764,.687),vec3(.751,.692,.617),capRock);
        dampRock = mix(dampRock,vec3(.15,.176,.203),.16 * capRock);
        dampRock = mix(dampRock,vec3(.363,.366,.30),.45 * apronRock * (1. - capRock));
        dampRock *= 1. - .41 * foot - .12 * scoured;
        dampRock *= 1. - .19 * resolvedBeds * capRock * smoothstep(.12,.36,layerRock.b);
        dampRock += vec3(.123,.119,.103) * capRock * (1. - .76 * undercut - .24 * strata)
                  * smoothstep(.16,1.02,flank + 1.13 * spur + .19 * eroded.a + .12 * split);
        // Cool skylight in the cut. Only sunward facets on an open
        // headwall catch the warm return above the last band of turf.
        float headwall = smoothstep(.02,.32,spur - .18 * gill + .51 * recess
                       + .78 * (cuts.g - .43) + .26 * core + .08 * (flank - .5));
        dampRock *= mix(vec3(.525,.665,.81),vec3(1.245,1.139,1.022),headwall);
        dampRock += vec3(.086,.082,.071) * (1. - .76 * layerRock.r)
                  * headwall * smoothstep(.18,.49,cutLight);
        dampRock *= clamp(.845 + .25 * spurFace + cutLight,.43,1.54);
        greenFan *= clamp(.94 + .11 * spurFace + cutLight * .25,.71,1.31);
        float openFan = smoothstep(-.14,.19,1.10 * spur + .21 * seep + .38 * (broad.r - .5) + .33 * core);
        float hollow = smoothstep(.12,.51,.58 * ravine + 1.05 * gill - .67 * shoulder
                     - .51 * (broad.g - .43) + .14 * (1. - flank));
        greenFan *= mix(vec3(.742,.799,.88),vec3(1.228,1.18,1.107),openFan);
        greenFan *= 1. - vec3(.193,.169,.086) * hollow;
        dampRock = mix(dampRock,vec3(.298,.289,.261) * (1. + .69 * cutLight + .37 * core),.69 * openCut);
        greenFan *= 1. + .32 * openCut * hollow;
        // Keep the close roadside and farm fields on their own palettes.
        float hillslope = reliefWeight * (1. - pasture) * smoothstep(0.,.041,walls)
                        * smoothstep(168.,486.,range);
        #ifndef DESCENT
          // Cool skylight reaches the deep cuts. Let the broad surveyed
          // spurs carry the light once individual basalt beds disappear.
          float upperWall = walls * smoothstep(260.,910.,range) * smoothstep(105.,255.,altitude)
                          * smoothstep(.024,.156,1. - faceNormal.y);
          float skyExposure = clamp(.46 + .63 * land.a + .61 * shoulder + .75 * cutLight,0.,1.);
          // At chase distance let the surveyed spurs control the skylight.
          // Keep a little of each short slope break inside the broader fold.
          float nearFace = smoothstep(265.,350.,altitude) * (1. - smoothstep(1830.,2710.,range));
          float reliefLight = smoothstep(-.50,.46,land.a + .14 * shoulder + .25 * cutLight);
          skyExposure = mix(skyExposure,reliefLight,nearFace);
          vec3 skyFill = mix(vec3(.094,.136,.17),vec3(.524,.52,.464),skyExposure);
          dampRock = mix(dampRock,skyFill,(.34 + .13 * nearFace) * upperWall);
          // Shade the joint beneath the same thin lip. Both vanish
          // together at grazing angles and on the far side of the fjord.
          float jointShade = min(1.,bedProfile.r + .56 * bedProfile.b);
          dampRock *= 1. - upperWall * (.11 + .61 * resolvedBeds * jointShade);
          dampRock += vec3(.176,.172,.128) * upperWall * resolvedBeds * bedProfile.g;
        #endif
        col = mix(col,mix(dampRock,greenFan,mossCover),hillslope);
      #else
        float fissure = clamp(.65 * cutLight + .26 * (spurFace - .5),-.47,.57);
        float exposedFace = walls * reliefWeight * (1. - pasture);
        col *= 1. + fissure * exposedFace;
        #if defined(SUNSET) && !defined(WINTER)
          // Preserve the shadow beneath a resistant bed as the last
          // sunlight breaks across the nose of a spur. Reuse the actual
          // eroded rock rather than washing the scree with a flat tint.
          float openWall = reliefWeight * (1. - pasture) * smoothstep(0.,.075,walls);
          float rimLight = smoothstep(.02,.36,.46 * land.a + .38 * shoulder + .53 * recess
                         + .79 * (cuts.g - .43) + .95 * (broad.g - .43) + .19 * core);
          vec3 rakeLight = mix(vec3(.472,.619,.813),vec3(1.185,1.109,.998),rimLight);
          float fanStone = (.35 * openCut + .36 * weathering) * (1. - .76 * strata);
          col = mix(col,mineral * (.77 + .43 * cutLight),fanStone * exposedFace);
          col *= mix(vec3(1.),rakeLight * (1. - .39 * exposedBed),openWall);
        #endif
      #endif
      #if (defined(DAY) || defined(SUNSET)) && !defined(WINTER)
        // The turf reaches the steeper fans too. Let the same low beds
        // surface beneath the moss, away from flat fields and road cuts.
        float toe = min(1.,9. * apronSlope) * smoothstep(0.,.003,walls)
                  * (1. - smoothstep(141.,279.,altitude));
        float splitStone = smoothstep(.053,.28,fracture + .31 * (joint.r - .5));
        vec3 lowerRock = mix(vec3(.159,.162,.173),mineral,.36)
                       * clamp(.49 + .52 * spurFace + 1.27 * cutLight,.27,1.71);
        col = mix(col,lowerRock,toe * max(exposedBed,splitStone));
      #endif

      // Loose stone hides a bed at the sides of an apron. The cut stays
      // dark in the lee while its sky-facing cap catches the last light.
      #if !defined(WINTER) && !defined(AURORA)
        float wetCut = smoothstep(.055,.28,.28 * gill - .35 * shoulder + .16 * ravine
                     + .29 * channel - .24 * recess + .39 * (gully.r - .5));
        #if (defined(DAY) || defined(SUNSET)) && !defined(DESCENT)
          // Light scattered off the scree opens parts of the shaded cut.
          wetCut *= .43 + .57 * bedRun;
        #endif
        float bareRock = smoothstep(-.06,.413,.36 * intact + .89 * recess - .34 * channel
                       + .26 * shoulder - .19 * wetCut + .92 * (mottle.r - .5)
                       + .98 * (broad.g - .43) - .22 * openCut);
        float ledges = scarpMask * (.11 + .89 * bareRock) * resolvedBeds;
        vec3 lipTone = vec3(.226,.233,.239);
        #if defined(DAY) || defined(SUNSET)
          float keyOnLip = smoothstep(.02,.63,moon.y + dot(moon.xz,faceNormal.xz) * .65);
          #ifdef VALLEY_LIGHT
            keyOnLip *= mountainLight;
          #endif
          #ifdef DAY
            lipTone += vec3(.191,.154,.097) * keyOnLip;
            col *= 1. + vec3(.211,.171,.076) * scarpMask * (1. - wetCut) * keyOnLip;
          #else
            lipTone += vec3(.453,.195,.059) * keyOnLip;
          #endif
        #endif
        float crag = smoothstep(.093,.59,.91 * bedProfile.r + .34 * bedProfile.b);
        float under = (.43 - .13 * flank) * crag + .61 * bedProfile.b;
        col *= 1. - vec3(.89,.85,.73) * ledges * under;
        col += lipTone * ledges * bedProfile.g;
        col *= 1. - vec3(.47,.38,.26) * wetCut * scarpMask * (1. - .66 * openCut);
      #endif
    }
`

// Aerial perspective supplements the height-dependent scene fog. Near walls
// retain their contrast. Across the valley mist gathers beneath the lit summits.
export const distanceLight = /* glsl */`
    float farSlope = smoothstep(340.,3050.,range);
    float mountain = smoothstep(32.,246.,altitude);
    float toward = backlight * backlight;
    float aureole = toward * toward;
    float lowAir = (1. - mountain) * smoothstep(4.,79.,altitude);
    float depth = 1. - exp(-.000274 * max(0.,range - 382.));
    float basinMist = depth * (.16 + .39 * mountain + .24 * lowAir) * (.39 + .61 * farSlope);
    basinMist += farSlope * (.046 * gill + .063 * lowAir);
    // A projected deck already attenuates the sun on this slope.
    #ifndef CLOUD_LIGHT
      float shadeMask = smoothstep(.407,.662,cloud + .17 * (broad.r-.5));
      float cloudShadow = (shadeMask - .37) * smoothstep(38.,124.,range)
                        * smoothstep(3.,16.,altitude) * (1. - .54 * farSlope);
    #endif
    mist *= .52;
    #ifdef DAY
      #ifndef CLOUD_LIGHT
        col *= 1. - cloudShadow * vec3(.286,.243,.158);
      #endif
      // Blue skylight between the headlands and a warm veil into the sun.
      // Keep contrast on the first slope before opening the next ridge.
      #ifdef WINTER
        basinMist *= .43;
      #else
        float clearWall = reliefWeight * (1. - smoothstep(1220.,2650.,range));
        basinMist *= 1. - .51 * clearWall;
        // Retreat to the valley floor in clear summer light.
        mist *= mix(.18,1.,smoothstep(1460.,2910.,range));
        basinMist += .052 * mountain * smoothstep(1050.,2450.,range);
      #endif
      vec3 air = mix(vec3(.469,.619,.759),vec3(.979,.906,.748),.47*toward + .53*aureole);
      col = mix(col,air,min(.68,basinMist * (1. + .61 * aureole)));
    #elif defined(SUNSET)
      #ifndef CLOUD_LIGHT
        col *= 1. - cloudShadow * vec3(.232,.139,.086);
      #endif
      // In the last sunlight the shaded slopes still see the blue vault.
      // Leave the road's fitted shoulder and the tide line on their own keys.
      float openShade = (1. - smoothstep(.023,.273,sun)) * smoothstep(12.,87.,altitude)
                      * smoothstep(4.,12.,coverage.y);
      col += vec3(-.009,.011,.047) * openShade;
      #ifndef WINTER
        // The first headwall is above the low mist. Keep warm air
        // along the valley floor and over the further ridgelines.
        float nearWall = reliefWeight * (1. - smoothstep(2210.,3870.,range));
        mist *= 1. - .67 * nearWall;
        basinMist *= 1. - .77 * nearWall;
        // The setting sun picks out shoulders on the backlit wall.
        col *= 1. + nearWall * aureole * clamp(1.1 * shoulder + .79 * land.a
             + 1.41 * (gully.r - .5) - .53 * ravine,-.52,.79);
      #endif
      vec3 air = mix(vec3(.392,.426,.601),vec3(.998,.633,.374),.39 * toward + .61 * aureole);
      col = mix(col,air,min(.66,basinMist * (.76 + .62 * aureole)));
    #elif defined(RAIN)
      // The wet air catches the pale light through the gap in the
      // clouds. Lift distant crags without greying out the near fields.
      float shower = smoothstep(360.,1480.,range) * mountain;
      vec3 air = mix(vec3(.388,.514,.602),vec3(.66,.737,.76),toward);
      col = mix(col,air,.59 * basinMist + shower * (.17 + .19 * rag));
    #endif
`


// Along Áin the steep cut exposes damp, ragged blocks just above the water.
// Use the same world-locked fragment print as the slope, stretched across
// the face instead of the flat riverbed. Road 624 has its own detailed cut.
export const riverFace = /* glsl */`
    #ifndef DESCENT
      vec2 bankUVHigh = vec2(dot(base,vec2(.76,.65)) + .21 * altitude,
                            altitude - .18 * dot(base,vec2(.65,-.76)));
      bankUVHigh = (bankUVHigh + .26 * rubble.gr + .1 * turf.rg) / vec2(17.,9.);
      vec2 bankX = dFdx(bankUVHigh), bankY = dFdy(bankUVHigh);
      float bankDetail = (1. - smoothstep(2.8,6.75,coverage.z))
                       * (1. - smoothstep(64.,233.,range)) * (1. - sand)
                       * smoothstep(.36,1.74,altitude);
      if (bankDetail > 0.) {
        vec4 stones = textureGrad(brokenRock,bankUVHigh,bankX,bankY) - vec4(.5,.5,.583,.5);
        float surface = .67 * stones.a + .54 * stones.b + .72 * stones.g
                      + stones.r * sideLight * .49;
        float damp = 1. - smoothstep(.37,2.97,coverage.z + .93 * stones.a + .87 * veins);
        float wall = (1. - smoothstep(.31,.83,n.y)) * bank;
        vec3 colour = vec3(.776,.793,.783) + .16 * sun - vec3(.49,.397,.288) * damp;
        vec3 rockTint = mix(vec3(.782,.89,.847),colour,wall);
        col *= mix(vec3(1.),rockTint * clamp(1. + (.69 + .83 * wall) * surface,.36,1.65),bankDetail);
      }
    #endif
`
