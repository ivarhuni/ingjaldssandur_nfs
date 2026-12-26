// The sun comes through a gap in the shelf. The red outside edge is at
// roughly 42 degrees from the antisolar point, violet just inside 40.
// Keep one angular profile across air, rock and water. The far sky must
// continue the bow even where a dark cloud is behind the droplets.
const bowLight = /* glsl */`
  vec3 bowLight(vec3 ray, vec3 key) {
    float alignment = -dot(ray,key);
    if (alignment < .69) return vec3(0.);
    vec3 band = vec3(alignment)-vec3(.741,.755,.767);
    vec3 fine = max(vec3(0.),1.-abs(band)*47.);
    vec3 fringe = max(vec3(0.),1.-abs(band)*25.);
    vec3 arc = (.68*fine*fine+.32*fringe)*vec3(.146,.125,.144);
    arc += vec3(.013,.019,.021)*smoothstep(.765,.80,alignment);
    // A partial arc fades into the cloud base and low sea mist.
    return arc*smoothstep(-.018,.066,ray.y)*(1.-smoothstep(.265,.575,ray.y));
  }
`

// Three cross-sections through a shower give it depth as we drive.
// Explicit mip levels keep the filaments stable on a moving skyline.
// Reuse the terrain and water's noise tile, light direction and clock.
// The bow is an event, not a wallpaper: it comes when the gap in the clouds
// opens, stands for a while and goes.
export const bowTimes = { first: 34, stand: 26, round: 118 } as const
export const rainFront = /* glsl */`
  #ifdef RAIN
    // These surfaces draw the shower themselves, after their own fog (showerLight): the fog's chunk leaves it to them.
    #define SHOWER_SEEN
  #endif
  #if defined(RAIN) || (defined(SQUALL) && defined(HIGH_WEATHER))
  #ifndef AERIAL
    // A print of the ground from above, without any air: it pours, and no sun is out.
    const vec3 aerialVeil = vec3(0.,1.,0.);
    const vec4 aerialFront = vec4(0.);
  #endif
  // Metres up the valley from the lens: the sea lies the other way.
  float inland(vec2 away) { return dot(away,vec2(.24957,.96836)); }
  // The rain of a shower on its way, at a place seen from the lens.
  float rainThere(vec2 away) {
    float s = inland(away);
    return aerialFront.z*smoothstep(0.,260.,aerialFront.x - s)*smoothstep(0.,260.,s - aerialFront.y);
  }
  ${bowLight}
  float bowTime(float age) {
    float at = mod(age - ${bowTimes.first.toFixed(1)},${bowTimes.round.toFixed(1)})*step(${bowTimes.first.toFixed(1)},age);
    return smoothstep(0.,7.,at)*(1. - smoothstep(${bowTimes.stand.toFixed(1)},${(bowTimes.stand + 9).toFixed(1)},at));
  }
  vec2 wetColumn(vec3 p, float age) {
    // Trace a drop back up the prevailing crosswind.
    vec2 slant = p.xz - vec2(.384,.162)*p.y + vec2(4.8,2.03)*age;
    vec2 uv = mat2(.9205,-.3907,.3907,.9205)*slant;
    vec2 bulk = textureLod(noiseMap,uv/vec2(692.,1324.),2.).rg;
    // Wind shear frays the edge at different heights. The same
    // irregularity follows the ground and the sky as the camera turns.
    uv.x += (bulk.g-.52)*(.044*p.y+11.);
    vec2 stream = uv/vec2(108.,318.) + (bulk-.45)*.086;
    vec2 fine = textureLod(noiseMap,stream,1.75).rg;
    float mass = dot(bulk,vec2(.69,.15)) + dot(fine,vec2(.12,.04));
    // Pale rain at the leading edge catches the sun, then a denser
    // core darkens the mountain behind it. Rotate the fine field into
    // long streaks, which reach further down in the heavier shafts.
    float cover = smoothstep(.431,.541,mass);
    float core = smoothstep(.51,.623,mass);
    float edge = cover*(1.-core);
    float tail = smoothstep(-78.,121.,p.y+441.*(mass-.52));
    float threads = .25+.75*smoothstep(.31,.734,.32*fine.x+.68*fine.y);
    float foot = (.34+.66*tail)*(1.-smoothstep(275.,492.,p.y));
    return foot*vec2(core*(.76+.24*threads),edge*threads);
  }

  // The sun is out again behind the shower. Its light comes in fields that
  // move over the land, and most of it falls on the slopes that face it.
  vec3 sunAgain(vec3 surface, vec3 at, vec3 face, vec3 key, float age) {
    // Where the shower is not yet, or not any more, the sun shines while it pours here.
    float s = inland(at.xz - cameraPosition.xz);
    float out_ = max(aerialVeil.z,aerialFront.z*(1. - smoothstep(-300.,500.,aerialFront.x + 500. - s)*smoothstep(-60.,260.,s - aerialFront.y)));
    if (out_ <= 0.) return surface;
    float field = textureLod(noiseMap,(at.xz + vec2(15.,6.3)*age)*vec2(.00041,.00053),2.).r;
    float lit = out_*mix(.18,1.,smoothstep(.41,.57,field))*smoothstep(-.02,.42,dot(normalize(face),key));
    // Quieter on snow, where it would draw every drift as a lump.
    lit *= 1. - .8*smoothstep(.22,.48,min(surface.r,min(surface.g,surface.b)));
    return surface*(1. + lit*vec3(.86,.70,.43)) + lit*vec3(.010,.007,.0);
  }
  #ifdef moon
    // On the land itself (ground/land-air.ts) a lid of cloud covers the tops, and torn scarves hang below it. Both are taken
    // off again, by the very sum that laid them on, so that the mountain keeps its own sharp shapes: the scarves always,
    // the lid as far as the sun is out. test/rain-front.test.ts watches that sum.
    vec3 sunOnLand(vec3 surface, vec3 at, vec3 face, vec3 key, float age, float lid, float scarf, float blown) {
      float lies = clamp(.9*lid + .5*scarf,0.,.95);
      float stays = .72*lid*(1. - aerialVeil.z)*(1. - aerialFront.w);
      vec3 cloud = fogColor*mix(vec3(.50,.54,.58),vec3(1.02,1.03,1.05),clamp(1.6*blown - .3 + .3*scarf,0.,1.));
      surface = mix(max(vec3(0.),(surface - cloud*lies)/(1. - lies)),cloud,stays);
      return sunAgain(surface,at,face,key,age);
    }
    #define sunAgain(surface,at,face,key,age) sunOnLand(surface,at,face,key,age,lid,scarf,blown)
  #endif

  // Rain scatters light in front of the fogged ground. This keeps
  // the bow at the depth of the shower as the distant ridge recedes.
  vec3 throughRain(vec3 surface, vec3 hit, vec3 key, float age) {
    vec3 delta = hit-cameraPosition;
    float reach = length(delta);
    if (reach < 98.) return surface;
    vec3 ray = delta/reach;
    // The bow stands in the rain that has gone on, a long way behind the last drops.
    float bow = 1.3*max(bowTime(age)*rainThere(ray.xz*1900.),min(1.,3.4*aerialVeil.y*aerialVeil.z))*smoothstep(196.,661.,reach);
    #if defined(RAIN) && defined(AERIAL)
      // In front of the land the rain is one soft veil and no threads: what is drawn on a slope looks like a smear of the slope.
      return showerVeil(surface,delta) + bowLight(ray,key)*bow;
    #else
    #ifdef AERIAL
      // In front of the sky it hangs dark from the clouds, and its lit shafts stand in it.
      surface = mix(surface,showerVeil(surface,ray*5200.),(1. - aerialVeil.y)*(1. - smoothstep(.09,.27,ray.y)));
    #endif
    vec2 layer = .35*wetColumn(cameraPosition+ray*235.,age)*smoothstep(98.,350.,reach)*aerialVeil.y;
    float there = max(aerialVeil.y,rainThere(ray.xz*518.));
    if (reach > 260.) layer += .58*wetColumn(cameraPosition+ray*518.,age)*smoothstep(260.,756.,reach)*there;
    // The farthest stands where the shower itself does, as long as it is still out there or has gone on.
    float off = max(1.,(max(-aerialFront.x,aerialFront.y) + 340.)/932.);
    there = max(aerialVeil.y,rainThere(ray.xz*932.*off));
    if (reach > 600.*off) layer += .71*wetColumn(cameraPosition+ray*932.*off,age)*smoothstep(600.,1390.,reach/off)*there;
    // Let the upper ends dissolve into the low banks of cloud.
    layer *= .87*(1.-smoothstep(.148,.29,ray.y));
    float west = max(0.,dot(ray,key));
    float glow = west*west*west*west;
    layer *= mix(.4,1.,smoothstep(-.2,.6,dot(ray,key)));
    vec3 cold = mix(vec3(.181,.271,.36),vec3(.336,.391,.439),glow);
    vec3 sun = mix(vec3(.617,.728,.79),vec3(.983,.807,.597),glow);
    vec3 light = mix(surface,linearToOutputTexel(sRGBTransferEOTF(vec4(cold,1.))).rgb,1.-exp(-layer.x));
    light = mix(light,linearToOutputTexel(sRGBTransferEOTF(vec4(sun,1.))).rgb,1.-exp(-layer.y));
    return light + bowLight(ray,key)*bow*(.78+.21*smoothstep(.07,.41,layer.y));
    #endif
  }
  #endif
`

export const showerLight = /* glsl */`
  #ifdef RAIN
    gl_FragColor.rgb = throughRain(gl_FragColor.rgb,point,moon,time);
  #endif
`
