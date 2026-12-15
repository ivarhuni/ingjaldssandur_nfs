import { rainFront } from './rain-front'

// View rays intersect two decks moving at different rates. The same tile
// used at sunset provides cloud mass, billows and the wind field.
export const rainSky = /* glsl */`
#ifdef HIGH_WEATHER
  uniform sampler2D noiseMap;
  uniform float showerAge;
  ${rainFront}
#endif
float squall(vec2 p) {
  vec4 body = texture2D(tile, p);
  vec4 scud = texture2D(tile, mat2(3.17,2.41,-2.41,3.17) * p);
  #ifdef HIGH_WEATHER
    // The same relief as fair-weather cumulus, compressed under the
    // front. Irregular windward edges catch the last daylight.
    return .56 * body.g + .184 * body.r + .148 * scud.g + .108 * scud.r + .042 * (body.b-.43);
  #else
    return .69 * body.g + .19 * scud.g + .12 * body.b + .055 * (scud.b - .62);
  #endif
}

vec3 storm(vec3 ray) {
  float h = ray.y;
  vec2 wind = vec2(.0048,.0017) * time;
  #ifdef HIGH_WEATHER
    // Round off the grazing projection to keep cloud structure visible
    // between the hilltops, including from the top of the pass.
    vec2 plane = ray.xz * (1.56 / (h + sqrt(h*h+.052)));
  #else
    vec2 plane = ray.xz / (.105 + h);
  #endif
  float facing = max(0.,dot(ray, lightDirection));
  float west = facing * facing * facing;
  float hot = west * west * west;
  float opening = exp(-abs(h-.126)*11.8);
  vec3 copper = vec3(1.,.536,.286);
  vec3 ice = vec3(.707,.854,.894);

  // Cloud-top light filters through a thin upper veil. A narrow band of
  // residual amber is visible through the clear air below the front.
  vec4 high = texture2D(tile, plane * vec2(.084,.232) + wind * .52);
  vec3 sky = mix(vec3(.643,.784,.817),vec3(.111,.234,.348),smoothstep(.04,.73,h));
  sky += (high.g-.5) * .173 + (high.a-.5) * .114;
  sky += vec3(.547,.103,-.155) * west * opening;
  sky += copper * .416 * hot * opening;

  vec2 p = plane * vec2(.15,.211) + wind;
  vec4 flow = texture2D(tile, p * .63 - wind * .086);
  p += (flow.ga - .5) * .133;
  float vapor = squall(p);
  float shoulder = squall(p + lightDirection.xz * .018);
  float shadow = squall(p + lightDirection.xz * .067);
  float fracture = smoothstep(.03,.155,h) * (1.-smoothstep(.15,.34,h));
  float base = .404 + (.48-cover)*.21 + fracture * (.038 + .098*west);
  float mass = smoothstep(base-.069,base+.096,vapor);
  float shade = smoothstep(.384,.712,.58*vapor+.29*shoulder+.13*shadow);
  float edge = smoothstep(-.024,.11,vapor-shoulder);
  float rim = edge * (1.-smoothstep(base-.031,base+.124,shoulder));
  vec3 bank = mix(vec3(.415,.568,.627),vec3(.063,.137,.207),shade);
  bank += ice * (.123 * (edge-.43) + .13 * (vapor-shadow));
  bank += mix(ice,copper,west*opening) * rim * (.186+.206*west);
  bank += copper * west * opening * (.129+.379*(1.-shade));
  #ifdef HIGH_WEATHER
    bank += vec3(.016,.012,.006) + ice * (.019 + winter * .078) * shade;
    bank += mix(ice,copper,west) * rim * (.096 + .27 * hot);
  #endif
  sky = mix(sky,bank,mass * (.64+.36*smoothstep(.026,.22,h)));

  // Torn low wisps cross the brighter gaps in the shelf.
  vec4 wisp = texture2D(tile, plane * vec2(.183,.49) + wind*1.64 + flow.ag*.12);
  #ifdef HIGH_WEATHER
    float rag = smoothstep(.502,.689,.62*wisp.g+.23*wisp.a+.15*wisp.r);
    sky = mix(sky,vec3(.164,.218,.278) + ice * wisp.b*.18 + copper * west * opening * .132,rag*.67);
  #else
    float rag = smoothstep(.514,.773,.77*wisp.g+.23*wisp.a);
    sky = mix(sky,vec3(.119,.198,.257) + ice * wisp.b*.126,rag*.57);
  #endif

  // Below the edge of the cloud, wind tilts the falling sheets. Project on
  // a cylinder so individual streamers keep their bearing and vanish into fog.
  vec2 azimuth = ray.xz / max(.12,length(ray.xz));
  #ifdef HIGH_WEATHER
    vec2 slant = azimuth - vec2(.432,.183)*h;
  #else
    vec2 slant = azimuth + vec2(.274,-.123)*h;
  #endif
  vec4 band = texture2D(tile,slant*.38 + wind*.48);
  float threads = texture2D(tile,slant*3.36 + wind*4.2 + band.ga*.03).g;
  float sheeting = texture2D(tile,slant*10.3 + wind*12.6 + band.ag*.073).g;
  float rain = smoothstep(.432,.653,band.g) * (.19+.69*threads+.31*sheeting);
  rain *= 1.-smoothstep(.095,.236+.15*band.a,h);
  vec3 sheets = mix(vec3(.212,.318,.415),horizon,1.-smoothstep(.032,.226,h));
  sheets += copper * opening * hot * .085;
  #ifdef HIGH_WEATHER
    // Sunlit shafts in the breaks, blue rain in the lee of the front.
    float gleam = hot * opening * (1.-shade) * (.26+.74*threads);
    sheets += copper * gleam * .43 + ice * winter * .077;
    sky += copper * gleam * (.16 - .14 * rain);
  #endif
  sky = mix(sky,sheets,min(.86,rain*.94));
  #ifdef HIGH_WEATHER
    // Sunbeams spread out from the horizon break behind the nearer
    // sheets. Reproject to the cloud base so their edges converge
    // towards the sun instead of sliding over the dome with the car.
    vec3 crosswind = cross(lightDirection,ray);
    float breadth = dot(crosswind.xz,lightDirection.zx * vec2(1.,-1.));
    vec2 fan = vec2(crosswind.y,max(.045,abs(breadth)+.083));
    fan = normalize(fan)*vec2(.462,.193)+wind*.19;
    vec2 shafts = texture2D(tile,fan).rg;
    vec2 fines = texture2D(tile,fan*3.13+wind*.07).rg;
    float beam = smoothstep(.308,.666,dot(shafts,vec2(.31,.56))+dot(fines,vec2(.11,.16)));
    float entry = smoothstep(.039,.121,h)*(1.-smoothstep(.19,.43,h));
    sky += vec3(1.,.619,.343)*hot*entry*beam*(.17+.16*gleam);
    sky = mix(sky,sheets,min(.36,rain*entry*.58));
  #endif
  return mix(horizon,sky,.58+.42*smoothstep(.015,.179,h));
}
`
