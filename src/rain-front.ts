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
export const rainFront = /* glsl */`
  #if defined(RAIN) || (defined(SQUALL) && defined(HIGH_WEATHER))
  ${bowLight}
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

  // Rain scatters light in front of the fogged ground. This keeps
  // the bow at the depth of the shower as the distant ridge recedes.
  vec3 throughRain(vec3 surface, vec3 hit, vec3 key, float age) {
    vec3 delta = hit-cameraPosition;
    float reach = length(delta);
    if (reach < 98.) return surface;
    vec3 ray = delta/reach;
    vec2 layer = .35*wetColumn(cameraPosition+ray*235.,age)*smoothstep(98.,350.,reach);
    if (reach > 260.) layer += .58*wetColumn(cameraPosition+ray*518.,age)*smoothstep(260.,756.,reach);
    if (reach > 600.) layer += .71*wetColumn(cameraPosition+ray*932.,age)*smoothstep(600.,1390.,reach);
    // Let the upper ends dissolve into the low banks of cloud.
    layer *= .87*(1.-smoothstep(.148,.29,ray.y));
    float west = max(0.,dot(ray,key));
    float glow = west*west*west*west;
    vec3 cold = mix(vec3(.181,.271,.36),vec3(.336,.391,.439),glow);
    vec3 sun = mix(vec3(.617,.728,.79),vec3(.983,.807,.597),glow);
    vec3 light = mix(surface,linearToOutputTexel(sRGBTransferEOTF(vec4(cold,1.))).rgb,1.-exp(-layer.x));
    light = mix(light,linearToOutputTexel(sRGBTransferEOTF(vec4(sun,1.))).rgb,1.-exp(-layer.y));
    return light + bowLight(ray,key)*smoothstep(196.,661.,reach)*(.78+.21*smoothstep(.07,.41,layer.y));
  }
  #endif
`

export const showerLight = /* glsl */`
  #ifdef RAIN
    gl_FragColor.rgb = throughRain(gl_FragColor.rgb,point,moon,time);
  #endif
`
