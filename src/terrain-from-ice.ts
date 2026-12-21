// The same hollows hold the last drifts in summer and gather a deeper
// winter blanket. Relief is the local survey. Wind, accumulation and
// meltwater are surface treatments, independent of physics and road grade.
export const snowBasins = /* glsl */`
    // The broad ravine shelters snow. Raised lips and exposed rock noses
    // stand clear. Wind streaks follow the land for tens of metres while
    // the rolled edges disintegrate into finer tongues of packed snow.
    vec2 crosswind = mat2(.905,-.425,.425,.905) * base;
    crosswind += vec2(.27,-.11) * altitude + 27. * (broad.gr - .5) + 3.7 * (mottle.rg - .5);
    vec4 driftPack = texture2D(noiseMap,crosswind / vec2(91.,204.),.4);
    float windRoll = 1.17 * (driftPack.r - .5) + .57 * (driftPack.g - .43)
                   + .31 * (mottle.g - .43) + .18 * (scarp.r - .5);
    // Narrow rolled lips appear and disappear along the wind front.
    // Filter their edges before a grazing pixel spans more than one ridge.
    float crest = windRoll + .27 * (rubble.r - .5) + .19 * (turf.g - .43);
    float edgeSpan = min(.16,fwidth(crest));
    float lip = smoothstep(-.09-edgeSpan,-.013,crest) * (1. - smoothstep(.01,.084+edgeSpan,crest));
    float rollLight = lip * smoothstep(.36,.64,mottle.r) * (1. - smoothstep(.066,.159,edgeSpan));
    float lee = .51 * gill - .35 * shoulder + .43 * (coverage.w - .49) - .62 * recess;
    float snowBasin = lee + .59 * ravine + .71 * windRoll - .53 * bluff + .78 * bench - .39 * strata;
    float load = altitude + 145. * snowBasin + 154. * (broad.r - .5)
               + 64. * (gully.r - .5) + 314. * (faceNormal.y - .81);
    float melt = 1. - smoothstep(1340.,3460.,length(farm * vec2(.95,.82)));
    #ifdef WINTER
      // The home field's thaw is a summer look. In winter the faces round
      // the farm keep their full load, so cover grows with height there too.
      melt = 0.;
    #endif
    load -= melt * (255. - 72. * gill);
    #if defined(DESCENT) && !defined(WINTER)
      // The July gravel pass and the Guðnabúð photograph show exposed
      // stone at road height. Leave the deepest snow in the sheltered
      // cuts. The amount of thaw is an artistic seasonal choice.
      float pocket = smoothstep(.027,.43,.74 * gill - .46 * shoulder + .31 * ravine
                   + .49 * windRoll + .53 * (gully.r - .5) - .21 * recess);
      load -= 198. - 143. * pocket;
      load -= 34. * (1. - smoothstep(3.,13.,coverage.y));
    #endif
    float softness = clamp(.56 * fwidth(load),10.,32.);
    float retention = smoothstep(.42,.83,faceNormal.y + .16 * snowBasin - .13 * strata);
    snow = smoothstep(431.-softness,494.+softness,load) * retention;
    snow *= 1. - .51 * melt - .17 * bluff;
    #if defined(DESCENT) && !defined(WINTER)
      // Sparse heath threads through the brown talus on gentler shelves.
      // Let the existing broken rock relief show through both materials.
      float shelfCover = smoothstep(255.,371.,altitude) * (1. - smoothstep(524.,649.,altitude))
                       * smoothstep(.79,.97,faceNormal.y) * smoothstep(.51,3.4,coverage.y);
      float thaw = .84 * (mottle.r - .5) + .71 * (rubble.g - .43)
                 + .47 * (broad.g - .43) + .21 * (turf.r - .5) - .21 * spall;
      float lichen = smoothstep(.017,.235,thaw + .16 * pocket);
      float stoneValue = dot(col,vec3(.299,.587,.114));
      vec3 stoneTint = mix(vec3(1.077,.966,.897),vec3(.972,1.082,.739),lichen);
      vec3 upland = stoneTint * (.72 * stoneValue + .063 + .081 * lichen + .063 * spall);
      col = mix(col,upland,.89 * shelfCover);
    #endif
    // Stepped blue-grey shade below a lip, diffuse skylight in the lee,
    // then warm sun on the crown. Use the surveyed normal for these long
    // bands, keeping snow much smoother than the stone underneath it.
    float driftLight = smoothstep(.01,.76,sun + .18 * windRoll);
    float broadShade = .059 * rollLight + .11 * shoulder - .093 * gill + .13 * windRoll - .033 * ravine
                     + .13 * recess + .097 * (rubble.g - .43) + .049 * (driftPack.a - .5);
    vec3 snowTone = mix(vec3(.602,.729,.888),vec3(.899,.881,.849),driftLight);
    #ifdef SUNSET
      snowTone = mix(vec3(.576,.701,.781),vec3(.876,.826,.781),driftLight);
    #elif defined(AURORA)
      snowTone = mix(vec3(.477,.567,.75),vec3(.69,.826,.895),driftLight);
    #elif defined(RAIN)
      snowTone = mix(vec3(.519,.627,.708),vec3(.728,.789,.831),driftLight);
    #endif
    // A short, filtered flute on the windward side of each ripple. It
    // fades in metres per pixel so it also works from low chase cameras.
    vec2 rippleUV = (crosswind + .64 * rubble.rg) / vec2(13.,8.);
    vec2 snowDX = dFdx(rippleUV), snowDY = dFdy(rippleUV);
    float detailSnow = 1. - smoothstep(96.,351.,range);
    float ripple = 0.;
    #ifndef WINTER
      detailSnow *= snow;
    #endif
    if (detailSnow > 0.) {
      vec4 driftEdge = textureGrad(erosion,rippleUV,snowDX,snowDY);
      float roll = .69 * (driftEdge.b - .5) + .51 * (driftEdge.r - .5) + .31 * (turf.r - .5);
      ripple = (.167 * roll - .032 * smoothstep(.036,.178,-roll)) * detailSnow;
    }
    // A hooked wind lip casts a cool, narrow shadow on the lee side.
    // The packed ribs are fixed in the snow. Only the loose crystals
    // move, in the same direction as the low billows over the road.
    vec2 dune = (crosswind + 4. * mottle.gr + .82 * rubble.rg) / vec2(147.,196.);
    vec2 duneX = dFdx(dune), duneY = dFdy(dune);
    vec2 plume = vec2(crosswind.y, crosswind.x + time * 7.1) / vec2(85.,113.);
    vec2 plumeX = dFdx(plume), plumeY = dFdy(plume);
    float ribShade = 0., powderLight = 0.;
    float snowMask = 1.;
    #ifndef WINTER
      snowMask = snow;
    #endif
    if (snowMask > 0.) {
      vec4 crust = textureGrad(erosion,dune,1.48*duneX,1.48*duneY) - .5;
      float windward = .72 * crust.r + .47 * crust.g + .24 * crust.a;
      float drift = .47 * windRoll + .37 * crust.b + .43 * (broad.g - .43) + .19 * (gully.r - .5);
      float cornice = smoothstep(-.25,-.095,drift) * (1. - smoothstep(-.09,.05,drift));
      float ledgeLight = smoothstep(-.017,.107,drift) * (1. - smoothstep(.123,.32,drift));
      ribShade = .245 * windward + .14 * drift + .061 * ledgeLight - .088 * cornice;
      ribShade += .18 * shoulder - .12 * gill;
      #ifdef DESCENT
        // A snapped-off block projects from the blanket. The softer
        // drifts above it retain the same crest height as the survey.
        float spur = smoothstep(.023,.21,1. - faceNormal.y + .19 * shoulder) * reliefWeight;
        float splinter = smoothstep(.047,.31,-spall + .36 * shoulder + .22 * recess);
        float rim = smoothstep(.05,.39,spall + .26 * shoulder - .11 * recess);
        float slate = splinter * spur;
        snow *= 1. - .64 * slate;
        ribShade += spur * (.28 * rim - .38 * splinter);
      #endif
      #if defined(DESCENT) && !defined(WINTER)
        // The pass keeps a broken cornice over darker projecting noses.
        // Light the packed cap above the same fractured survey boundary.
        float nose = smoothstep(.06,.31,.59 * shoulder + .35 * land.a + .32 * recess
                   + .18 * crust.b + .27 * (gully.r - .5));
        float rimRock = smoothstep(.075,.302,1. - faceNormal.y + .18 * nose);
        snow *= 1. - .78 * nose * rimRock;
        ribShade += nose * (.09 - .19 * rimRock + .18 * crust.r);
      #endif
      float bowl = .74 * (broad.r - .5) - .34 * (broad.g - .43) + .39 * lee;
      ribShade -= .12 * smoothstep(.025,.29,bowl) * reliefWeight;
      if (range < 449.) {
        vec4 wisps = textureGrad(erosion,plume,1.71*plumeX,1.71*plumeY);
        powderLight = smoothstep(.57,.89,wisps.b + .16 * wisps.r)
                    * smoothstep(-.095,.11,drift) * (1. - smoothstep(173.,449.,range));
      }
    }
    ice = snowTone * (1. + clamp(broadShade,-.21,.18) + ripple);
    ice *= 1. + clamp(ribShade,-.43,.24) * vec3(1.12,1.,.73);
    ice += vec3(.143,.148,.157) * powderLight;
`

// Both seasons use the same exposure. Compress highlights as a single
// colour so the warm crown of a drift can keep its hue and soft shadows.
export const snowLight = /* glsl */`
    vec3 irradiance = light * shade * (1.04 - .185 * shadow);
    col *= irradiance;
    ice *= irradiance;
    #if defined(DAY) || defined(SUNSET)
      float brightness = max(ice.r,max(ice.g,ice.b));
      float excess = max(0.,brightness - .806);
      ice *= 1. - excess * excess / ((.19 + excess) * max(brightness,.01));
    #endif
    #if defined(SUNSET) && defined(DESCENT)
      // Keep the warm tint where the exposed basalt points
      // straight into it. Compress the red shoulder after tinting.
      float glare = smoothstep(.29,.84,col.r - col.b) * reliefWeight;
      col = mix(col,vec3(dot(col,vec3(.32,.58,.1))),.67 * glare);
      float hot = max(0.,col.r - .527) * reliefWeight;
      col *= 1. - .82 * hot * hot / ((.15 + hot) * max(.01,col.r));
    #endif
    #ifndef WINTER
      col = mix(col,ice,snow);
    #endif
`

// Winter is selected by the season hook before program warmup. Reuse the
// survey, lights and wind samples above. No seasonal geometry or extra maps.
export const winterBasin = /* glsl */`
    #ifdef WINTER
    {
      float nearSnow = 1. - smoothstep(12.,83.,range);
      float flecks = nearSnow * (.24 * (turf.r - .5) + .092 * (grit.g - .43));
      float cover = faceNormal.y + .16 * snowBasin + .078 * (gully.r - .5)
                  + .28 * (mottle.r - .5) + flecks - .092 * strata - .13 * recess;
      float crag = smoothstep(.032,.22,1. - faceNormal.y - .17 * recess + .23 * shoulder)
                 * reliefWeight;
      // Leave the snow in sheltered hollows. Strip only exposed spurs.
      float scour = smoothstep(.015,.257,.57 * shoulder + .49 * recess - .28 * lee + .53 * (gully.r - .5));
      cover -= crag * (.022 + .127 * scour);
      float blanket = smoothstep(.685,.854,cover);
      float wetEdge = min(smoothstep(.31,2.7,altitude + .73 * flecks),
                          smoothstep(.25,2.83,coverage.z + 1.61 * flecks));
      // Wind strips the steep face, leaving a lip visible on the next
      // horizontal shelf. Filtered coverage keeps those distant seams calm.
      blanket *= 1. - .87 * exposedLedge;
      float drift = smoothstep(-.17,.17,windRoll + .21 * gill - .22 * shoulder);
      blanket = max(max(blanket,snow),bench * (.23 + .76 * drift));
      blanket *= wetEdge * (1. - sand * .87) * (1. - .42 * bank);
      float cleared = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5);
      blanket *= .43 + .57 * smoothstep(-.62,.72,cleared + flecks);
      #ifdef DESCENT
        blanket *= 1. - driveWear;
        blanket *= 1. - .52 * crag * smoothstep(.047,.31,-spall + .36 * shoulder + .22 * recess);
        // Filter the signed windward slopes instead of tracing every
        // height contour. Broken wind lips gather only in sheltered runs.
        vec2 strake = mat2(.905,-.425,.425,.905) * base;
        strake += 4. * mottle.gr + 1.4 * rubble.rg + altitude * vec2(.49,-.22);
        strake /= vec2(30.8,10.8);
        vec2 ridgeX = dFdx(strake), ridgeY = dFdy(strake);
        float gust = smoothstep(298.,431.,altitude) * smoothstep(.72,.94,faceNormal.y)
                   * (1. - smoothstep(97.,226.,range)) * smoothstep(-.08,.58,coverage.y);
        if (gust > 0.) {
          vec4 furrow = textureGrad(erosion,strake,1.28*ridgeX,1.28*ridgeY) - .5;
          float packedLip = smoothstep(-.13,.21,furrow.b + .74*(turf.g-.43) + .87*(rubble.r-.5));
          float ledge = dot(furrow.rga,vec3(.197,.213,.112)) * (.47 + .86*packedLip);
          ledge += .138 * packedLip * (furrow.b + 1.22*(rubble.g-.43));
          float hollow = 1. - smoothstep(.16,.91,abs(coverage.y-.57+.22*windRoll));
          ice *= 1. + gust * vec3(1.11,1.,.79) * clamp(ledge - .197*hollow,-.31,.23);
        }
      #endif
      // The pasture print already carries filtered grain at 8.1 m.
      // Its two soft channels become broad crust and fine crystals.
      // Retire the glints first, measuring the whole sloping footprint.
      float grainSpan = max(length(dFdx(point)),length(dFdy(point)));
      float crystalMask = (1. - smoothstep(.031,.236,grainSpan)) * smoothstep(.65,.89,faceNormal.y);
      float crustLight = .42*(turf.a-.5) + .49*(turf.b-.5) + .09*(turf.r-.5);
      float glint = smoothstep(.084,.141,turf.b-.5 + .25*(turf.a-.5))
                  * (1. - smoothstep(.016,.072,grainSpan)) * smoothstep(.025,.43,sun);
      ice *= 1. + crystalMask * crustLight * vec3(1.1,1.,.74);
      ice += crystalMask * glint * vec3(.178,.166,.143);
      vec3 pack = ice * contact;
      float grassLight = dot(col,vec3(.29,.58,.13));
      col = mix(col, grassLight * vec3(1.12,.997,.823), .59 * pasture);
      col = mix(col,grassLight * vec3(.807,.87,.949),.43 * crag);
      col = mix(col, pack, blanket * (.976 - .056 * pasture));
    }
    #endif
    #if defined(WINTER) || defined(DESCENT)
      // The ribbon stops at the outside of its two-metre shoulder.
      // Churned, darker grains cling to the lower lip of the ploughed bank.
      float pile = (1. - smoothstep(1.7,3.5,coverage.y)) * smoothstep(-.3,.57,coverage.y)
                 * (1. - smoothstep(79.,214.,range)) * smoothstep(3.,6.,coverage.z)
                 * (1. - sand) * smoothstep(3.,7.,altitude);
      float runwayEdge = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5);
      pile *= smoothstep(2.,6.,runwayEdge);
      #ifdef DESCENT
        pile *= 1. - driveWear;
        #ifndef WINTER
          pile *= smoothstep(431.,494.,altitude + 55.);
          pile *= smoothstep(.149,.406,windRoll + .17 * pocket + .19 * (rubble.r - .5));
        #endif
      #endif
      if (pile > 0.) {
        float pebbles = .77 * (grit.g - .43) + .64 * (turf.g - .43) + .38 * (rubble.r - .5);
        float lip = coverage.y + .87 * pebbles + .51 * (mottle.g - .43) + .37 * windRoll;
        float scatter = (1. - smoothstep(53.,154.,range)) * (1. - smoothstep(1.44,2.1,coverage.y));
        float gravelLight = (chip.b - .477) * scatter * smoothstep(4.,5.6,coverage.z);
        float grime = 1. - smoothstep(-.08,1.31,lip);
        float driftRim = smoothstep(.33,.71,lip) * (1. - smoothstep(.77,1.42,lip));
        float drop = smoothstep(.93,1.38,lip) * (1. - smoothstep(1.4,2.18,lip));
        float pileLight = .912 + .48 * pebbles + .218 * driftRim - .139 * drop - .26 * grime;
        vec3 shelfSnow = ice * clamp(pileLight + .69 * gravelLight,.28,1.15);
        shelfSnow *= 1. - vec3(.093,.041,.014) * drop;
        shelfSnow = mix(shelfSnow,packedStone,.58 * grime);
        col = mix(col,shelfSnow,pile);
      }
    #endif
`
