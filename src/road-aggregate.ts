// High gravel only. The loose banks, tyre cuts and scoured margins share
// the prefiltered samples already used by the road. Heights here affect the
// shading alone, keeping the ribbon and wheel contact exactly the same.
export const aggregateDetail = /* glsl */ `
  // A loaded tyre follows the curve but skips the bumps that scatter dust
  // sideways. Narrow cuts wander inside the wider, older wheel paths.
  #ifdef DESCENT
    float axle = abs(x - pair * (.23 * bend + .29 * (water.a - .5) + .024 * (tar.a - .5)));
    float cut = min(abs(axle - .8),abs(axle - .8 - 1.54 * pair));
  #else
    float axle = abs(x - 1.3 * bend - .42 * (water.a - .5) - .031 * (tar.a - .5));
    float cut = abs(abs(axle - 2.7) - .82);
  #endif
  float nearRoad = gravelMask * (1. - smoothstep(.027,.16,max(px,.68 * py)));
  float wear = (1. - dirt) * (.17 + .83 * smoothstep(.29,.69,.63 * chip.a + .37 * tar.a));
  // Differentiate only the physical profile. Pixel width already contains
  // derivatives, so use it to soften the colour and polish separately.
  float rutDepth = 1. - smoothstep(.085,.21,cut);
  float lip = 1. - smoothstep(.012,.15,abs(cut - .26 + .061 * (chip.a - .5)));

  // Gravel pushed up between the ruts breaks into pockets of basalt. Runoff
  // opens a shallow channel along the verge, filled in places by loose chips.
  float seam = edge + .28 + .42 * (chip.a - .5) + .24 * (grit.a - .5);
  float scour = (1. - smoothstep(.04,.29,abs(seam))) * (.91 - .73 * tar.a);
  float ridge = max(bank,dirt) * smoothstep(.31,.74,.48 * tar.a + .32 * chip.a + .20 * grit.a);
  float coarse = min(1.,.89 * ridge + .68 * lip * wear + .62 * dirt);
  float gritValue = (bedrock.b - .477) + .48 * (shards.b - .477);
  float flake = smoothstep(.28,.78,bedrock.a) * coarse * fragment;
  vec3 shale = mix(vec3(.66,.77,.88),vec3(1.19,1.12,.99),smoothstep(-.12,.23,gritValue));
  float chips = .54 * coarse * gritValue + .29 * fine * pack * (crumbs.b - .477) + .25 * (tar.b - .5);
  #ifdef WINTER
    float polish = .12 * rutDepth;
    float tint = 1. + nearRoad * (wear * (.17 * lip - .19 * rutDepth) - .35 * scour + chips);
    diffuseColor.rgb *= max(.29,tint) * mix(vec3(1.),shale,flake * nearRoad);
  #else
    // The polished bed remains visible as the lip falls below a pixel.
    // Use a single cut from the bumper to the far side of the bend.
    float trough = 1. - smoothstep(.085,.21 + 2. * px,cut);
    float polish = .16 * trough;
    float bedWear = gravelMask * wear * (1. - smoothstep(134.,192.,vViewPosition.z));
    float tint = 1. + nearRoad * (.14 * wear * lip - .17 * scour) - .21 * bedWear * trough;
    diffuseColor.rgb *= max(.65,tint);
    chipTone += nearRoad * (.46 * chips + .55 * flake * (shale - 1.));
  #endif
  roughnessFactor = clamp(roughnessFactor + nearRoad * (.09 * coarse - wear * polish),.17,.99);

  #if !defined(WINTER) && (defined(DAY_GRAVEL) || defined(RAIN))
    // Signed chip slopes carry the leading light and the contact cut on
    // opposite sides of each stone. Bring out the larger faces first,
    // retiring the narrow fractures before they alias at racing speed.
    float stoneSpan = 1. - smoothstep(.021,.117,max(px,.74 * py));
    float grains = 1. - smoothstep(.009,.042,footprint);
    vec2 stoneSlope = strata * (bedrock.rg-.502) + .69 * (shards.rg-.502);
    float facets = .79 * (bedrock.b-.477) + .91 * (shards.b-.477)
                 + .33 * grains * (crumbs.b-.477);
    float lightCut = dot(stoneSlope,gravelKey.xz);
    float reliefMask = (1. - max(verge,paint)) * (1. - snowCover);
    #ifdef DESCENT
      reliefMask *= (1. - grass) * (1. - deck);
    #endif
    #ifdef RAIN
      // The shoulders of a rut break the continuous sheet of reflected
      // sky. Keep deep puddles between the tracks, and let wet basalt
      // poke through the water where the largest chips stand proud.
      float lifted = smoothstep(.29,.73,.59 * bedrock.a + .41 * shards.a);
      float bed = reliefMask * (1. - smoothstep(39.,104.,vViewPosition.z));
      float exposed = bed * (.12 + stoneSpan * (.51 * lifted + .34 * lip));
      shine *= 1. - min(.92,exposed);
      roughnessFactor = mix(roughnessFactor,.68,.54 * min(1.,exposed));
      // The bed under shallow water returns a little of its own warm
      // colour. Grade diffuse light only, retaining the reflected sky.
      diffuseColor.rgb += vec3(.071,.041,.018) * bed * shine * (.49 + .51 * lifted);
      diffuseColor.rgb *= 1. + vec3(.45,.31,.17) * exposed;
    #endif
    float reliefGain = reliefMask * stoneSpan * (1. - .32 * pack) * (1. - .54 * shine);
    chipTone += reliefGain * (.53 * facets + .47 * lightCut - .08 * bedrock.a);
    chipNormal += .49 * reliefGain * stoneSlope;
  #endif

  float furrow = wear * (.013 * lip - .022 * rutDepth) - .032 * scour + .017 * ridge;
  // Washouts carry fans of loose stone across the turf. The larger silt
  // fields vary the reach of each deposit along the road. Only the close
  // edge resolves individual fractures and the dark soil beneath them.
  if (edge > -1.3 && edge < 1.55) {
    float margin = smoothstep(-1.3,-.42,edge) * (1. - smoothstep(.86,1.55,edge));
    margin *= (1. - snowCover) * (1. - paint) * (1. - smoothstep(.09,.27,footprint));
    #ifdef DESCENT
      margin *= 1. - deck;
    #endif
    float washout = 3.12 * (water.a - .5) + 1.77 * (chip.a - .5) + .55 * (grit.a - .5);
    float toe = edge - .68 - washout - .25 * (tar.a - .5);
    float apron = 1. - smoothstep(-.34,.27,toe);
    float hollow = 1. - smoothstep(.02,.26,abs(toe - .13));
    float silt = smoothstep(.19,.68,.6 * chip.a + .4 * tar.a);
    vec3 deposit = mix(soil,loose,silt) * (.91 + wash - .17 * wet);
    #ifdef WINTER
      deposit *= max(.34,1. + 1.48 * gritValue + 1.13 * (grain - .5));
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb,deposit,.85 * margin * apron);
    diffuseColor.rgb *= 1. - .29 * margin * hollow;
    furrow += margin * (.036 * apron - .026 * hollow);
  }

  #ifndef WINTER
    // A broad ridge of pale chips follows the slow wash of the shoulder
    // fan, 30–60 cm inboard. Keep it clear of chalk and the timing grid.
    float crest = abs(edge + .45 + .30 * shoulderDrift);
    float windrow = (1. - smoothstep(.035,.41 + px,crest)) * (1. - smoothstep(.11,.32,px));
    float clearOfGrid = smoothstep(.65,1.25,abs(s));
    float shoulderMask = gravelMask * (1. - coldBank) * clearOfGrid * (1. - step(.001,paint));
    windrow *= shoulderMask;
    #if defined(UNSEALED) && !defined(DESCENT) && !defined(DIM_GRAVEL)
      if (edge > -1.42 && edge < .87) {
        // The outer bend catches more loose stone. Keep the darker,
        // washed-out foot on the turf side of the same wandering crest.
        float pile = smoothstep(.28,.68,.72 * water.a + .28 * chip.a);
        float bankWeight = (.12 + .88 * pile) * (.77 - .23 * sign(x) * bend);
        float foot = abs(edge + .30 * shoulderDrift - .09 + .22 * (chip.a - .5));
        float earth = 1. - smoothstep(.07,.47,foot);
        float stones = 1. - smoothstep(.04,.48,crest);
        // Only the physical profile goes into the normal. Fade the pale
        // chips sooner than the broader earth to avoid a distant stripe.
        furrow += clearOfGrid * bankWeight * (.074 * stones - .028 * earth);
        float hem = earth * bankWeight * shoulderMask * (1. - smoothstep(.18,.42,footprint));
        windrow *= bankWeight * (1. - smoothstep(.09,.28,footprint));
        diffuseColor.rgb *= 1. + .30 * windrow - .42 * hem;
      }
    #endif
    vec3 paleStone = vec3(.349,.312,.261) * (1. - .25 * wet);
    diffuseColor.rgb = mix(diffuseColor.rgb,max(diffuseColor.rgb,paleStone),.67 * windrow);
    diffuseColor.rgb *= 1. + clamp(chipTone,-.35,.35);
  #endif

  // Convert screen derivatives of the shallow relief to a world-space slope
  // so the illuminated side of each rut follows the sun around a hairpin.
  vec2 dxz = dFdx(ground), dyz = dFdy(ground);
  float area = dxz.x * dyz.y - dxz.y * dyz.x;
  vec2 slope = vec2(dyz.y,-dyz.x) * dFdx(furrow) + vec2(-dxz.y,dxz.x) * dFdy(furrow);
  slope *= sign(area) / max(.000001,abs(area));
  chipNormal -= nearRoad * clamp(slope,vec2(-.41),vec2(.41));
`

// The dry fines scatter light more broadly than a pressed wheel path.
// Grade the received sunlight before adding headlamps and brake lights.
// Keeping direct and indirect irradiance separate preserves the shadows.
export const gravelSunlight = {
  day: /* glsl */ `
    float chalk = gravelMask * (1. - snowCover) * (1. - .73 * pack);
    reflectedLight.directDiffuse *= 1. + .62 * chalk;
    reflectedLight.indirectDiffuse *= 1. + .46 * chalk;
  `,
  sunset: /* glsl */ `
    float stone = gravelMask * (1. - snowCover) * (1. - .32 * pack);
    reflectedLight.indirectDiffuse *= 1. + stone * vec3(.68,.67,.31);
    reflectedLight.directDiffuse *= 1. + stone * vec3(.95,1.53,.33);
    vec3 glancing = reflect(-normalize(vViewPosition),normal);
    float copper = smoothstep(.91,.995,dot(glancing,mat3(viewMatrix)*gravelKey));
    reflectedLight.directSpecular *= 1. + stone * copper * vec3(2.85,1.94,1.08);
    #ifdef DESCENT
      // At a low sun angle, reflected sky and direct light alternate on
      // adjacent chip normals. Scatter their colour over the slope while
      // preserving facet luminance. Snow carries the tint further.
      vec3 frostLuma = vec3(.2126,.7152,.0722);
      vec3 skylight = vec3(.86,1.01,1.31);
      float sunward = smoothstep(.01,.24,dot(nonPerturbedNormal,mat3(viewMatrix)*gravelKey));
      vec3 frostKey = mix(skylight,vec3(1.21,.96,.78),sunward);
      #ifdef WINTER
        float passTintWeight = .7 + .18 * buried;
      #else
        float passTintWeight = .61 * gravelMask;
      #endif
      float scattering = passTintWeight * (1. - max(max(grass,deck),max(verge,paint)));
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse,
        frostKey * dot(reflectedLight.directDiffuse,frostLuma),scattering);
      reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,
        skylight * dot(reflectedLight.indirectDiffuse,frostLuma),scattering);
    #endif
  `,
}
