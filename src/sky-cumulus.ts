import { bankCoordinates } from './cloud-deck'

// A periodic field of overlapping domes. On the detailed daytime sky the
// red channel is free (only the moon and stars use white noise). Bake the
// four scales into that channel, so they cost one filtered read in flight.
export function cloudCrowns(pixels: Uint8Array, noise: Uint8Array) {
  const size = 256
  const layer = new Uint8Array(size * size)
  let seed = 0
  const next = () => noise[seed++] / 255
  // Weights sum to 255. Start with a clean channel before accumulating.
  for (let i = 0; i < layer.length; i++) pixels[i * 4] = 0
  for (const [count, gain] of [[9, 124], [18, 72], [37, 39], [73, 20]]) {
    const step = size / count
    layer.fill(0)
    for (let i = 0; i < count * count; i++) {
      const cx = (i % count + next()) * step
      const cy = (Math.floor(i / count) + next()) * step
      const r = (.53 + .37 * next()) * step
      const falloff = gain / (r * r)
      // Splat each dome through both wrap boundaries into the same tile.
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
        const row = (y & 255) * size
        const peak = gain + .5 - (y - cy) * (y - cy) * falloff
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
          const at = row + (x & 255)
          layer[at] = Math.max(layer[at], peak - (x - cx) * (x - cx) * falloff)
        }
      }
    }
    for (let i = 0; i < layer.length; i++) pixels[i * 4] += layer[i]
  }
}

// Keep the high wisps on a shallow shell. Looking out of the valley we
// see the vertical faces of two much lower cloud banks. Their azimuth
// coordinates run around the entire compass, without a seam at the wrap point.
export const cumulusSky = /* glsl */`
float cloudAngle(vec3 d) {
  float angle=(d.y>=1. ? 0. : atan(d.x,-d.z)) * .159154943;
  // At the wrap point two neighbours in one fragment quad can differ
  // by a full turn. Unwrap for correct mip selection in that quad.
  return fwidth(angle)>.5 ? fract(angle) : angle;
}

${bankCoordinates}

float body(vec2 p) {
  vec4 a=texture2D(tile,p);
  vec4 b=texture2D(tile,mat2(3.,2.,-2.,3.)*p);
  return .44*a.g + .287*a.r + .163*a.a + .11*b.r + .086*(b.g-.5);
}

// A shelf is flat along the bottom with a scalloped sunlit crown.
// Project the key light onto each bank to shade the front and the
// overhang separately. Thin water lights up at the edge facing the sun.
vec3 cloudLayer(vec3 sky, vec2 p, vec2 key, float level, float cutoff,
                float halo, float amount, out float absorption) {
  // The fine eddies grow and shear at a slightly different speed to the
  // bank. Integer turns keep this detail continuous across the meridian.
  vec4 flow=texture2D(tile,p*2.+.173+time*vec2(-.0007,.00042));
  vec4 turbulence=texture2D(tile,mat2(7.,-4.,4.,7.)*p+.636+flow.ga*.12);
  vec2 uv=p+.029*(flow.ga-.5)+.009*(turbulence.gr-.5);
  float d=body(uv);
  float crown=level+.22*(flow.g-.5);
  float pedestal=1.-smoothstep(-.32,.018,crown);
  float edge=cutoff+.103*crown*crown+.156*pedestal+.058*(.51-turbulence.g);
  float face=d-edge;
  float overhang=body(uv+vec2(.01,.024)*(1.-.36*crown))-edge-.024;
  float depth=max(face,overhang);
  float nearLight=body(uv+key*.011);
  float farLight=body(uv+key*.047);
  float slope=d-nearLight;
  float lip=d-farLight;
  float skyLight=smoothstep(-.15,.82,crown);
  float direct=smoothstep(-.048,.078,slope);
  float shelter=smoothstep(edge-.07,edge+.091,farLight-.03*skyLight);
  float shade=smoothstep(-.035,.139,depth)*(.59+.41*shelter);
  float lit=clamp(.47+.28*skyLight+.205*direct+.18*smoothstep(-.07,.094,lip)
    +.16*smoothstep(.0,.065,overhang-face)+.095*(turbulence.r-.5)
    -.563*shade-.14*shelter-.15*pedestal,0.,1.);
  vec3 shadow=mix(vec3(.382,.467,.57),vec3(.195,.203,.312),golden);
  vec3 light=mix(vec3(.998,.993,.962),vec3(.972,.626,.454),golden);
  vec3 tint=mix(vec3(.99,.97,.84),vec3(1.,.60,.218),golden);
  vec3 cloud=mix(shadow,light,lit);
  // Narrow forward-scattering rim, broader transmitted light and a
  // gentle lift at the base from snow reflecting back into the cloud.
  float rim=(1.-smoothstep(-.018,.032,depth))*(.22+.78*direct);
  cloud+=tint*(.156+.58*halo)*rim;
  cloud+=halo*tint*(.45-.35*shade);
  cloud+=(1.-skyLight)*(vec3(.14,.057,.012)*golden+vec3(.066,.082,.10)*winter);
  absorption=smoothstep(-.032,.028,depth)*amount;
  return mix(sky,cloud,absorption);
}

vec3 summer(vec3 ray) {
  float h=ray.y;
  #ifdef SUNSET
    vec3 sun=settingSun(lightDirection,sunAge);
  #else
    vec3 sun=lightDirection;
  #endif
  vec2 axis=ray.xz/max(.0001,length(ray.xz));
  float dist=length(ray-sun);
  float halo=exp(-dist*3.55);
  float facing=.5+.5*dot(ray.xz,normalize(sun.xz));
  float warm=golden*facing*facing;
  vec3 zenith=mix(vec3(.104,.303,.526),vec3(.081,.156,.295),golden);
  vec3 band=mix(vec3(.864,.959,.992),vec3(.847,.523,.48),golden);
  float horizonLight=exp(-h*mix(5.23,5.05,golden));
  vec3 sky=mix(zenith,band,horizonLight);
  sky+=warm*vec3(.253,.119,-.052)*exp(-h*3.61);
  sky+=halo*mix(vec3(.395,.329,.216),vec3(.461,.261,.105),golden);
  sky+=vec3(.159,.099,.064)*golden*exp(-abs(h-.118)*12.);
  sky+=winter*vec3(.035,.055,.077)*horizonLight;

  vec2 wind=bankWind(time);
  // Use a curved shell rather than projecting the upper deck onto
  // the bank cylinder. The zenith stays continuous as the camera turns.
  vec2 shell=ray.xz*(1.67/(h+sqrt(h*h+.19)));
  vec2 high=shell*vec2(.221,.422)+wind*.38;
  vec4 vapor=texture2D(tile,high);
  vec4 detail=texture2D(tile,high*vec2(3.9,4.7)+vapor.ga*.26);
  float cirrus=smoothstep(.451,.755,vapor.g*.56+.19*vapor.a+.25*detail.g);
  sky=mix(sky,mix(vec3(1.),vec3(1.,.609,.497),golden),
    (.21+.21*detail.g)*cirrus*smoothstep(.017,.21,h));

  float az=cloudAngle(ray);
  vec2 light=vec2(dot(sun.xz,vec2(-axis.y,axis.x)),sun.y-h*dot(axis,sun.xz));
  vec2 key=light+vec2(0.,.36);
  float shelf,bank;
  vec2 line=vec2(az*5.,h*1.62)+wind*.48+vec2(.29,.111);
  sky=cloudLayer(sky,line,key,(h-.043)*7.75,.486-coverBias,halo,
    smoothstep(.008,.1,h)*.586,shelf);
  vec2 p=bankPosition(tile,az,h,wind);
  sky=cloudLayer(sky,p,key,(h-.173)*2.53,.539-coverBias,halo,
    smoothstep(.036,.163,h)*(1.-smoothstep(.64,.82,h)),bank);

  // Use the same openings in the moving cumulus field as a light mask.
  // Rays passing through one opening share a bearing about the light.
  vec3 side=normalize(vec3(-sun.z,0.,sun.x));
  vec2 delta=vec2(dot(ray,side),dot(ray,cross(side,sun)));
  vec2 radial=delta/max(.001,length(delta));
  vec2 centre=bankPosition(tile,cloudAngle(sun),sun.y,wind);
  vec2 around=radial*vec2(.34,.53);
  vec4 a=texture2D(tile,centre+around*.167);
  vec4 b=texture2D(tile,centre+around*.26);
  vec4 c=texture2D(tile,centre+around*.405);
  float shade=.35*a.g+.23*b.g+.22*c.g+.11*b.r+.09*c.r;
  float shaft=smoothstep(.418,.564,shade);
  float air=exp(-dist*1.78)*smoothstep(.029,.128,dist)*(1.-smoothstep(.76,1.23,dist));
  float cloud=max(bank,shelf);
  float through=1.-.79*cloud;
  vec3 amber=mix(vec3(.96,.944,.812),vec3(1.,.781,.415),golden);
  sky+=amber*air*(.55-shaft)*(.29+.24*golden)*(1.-.68*cloud);
  sky+=amber*(.18*exp(-dist*6.)+.38*exp(-dist*18.))*through;
  #ifdef SUNSET
    float ember=exp(-h*8.34)*warm*(.88-.48*cloud);
    sky=mix(sky,vec3(1.13,.303,.075),ember);
    sky+=vec3(.227,.269,.109)*halo*through;
    vec3 core=mix(vec3(1.,.728,.254),vec3(1.,.997,.834),smoothstep(0.,.031,h));
    // Scatter the brightest limb into the sea haze. The inner glow
    // stays close to the disk and the outer one falls behind the clouds.
    float limb=max(0., dist-.017);
    float falloff=1./(1.+limb*limb*1760.);
    vec3 haze=vec3(.25,.128,.044)*falloff + vec3(.40,.325,.166)*falloff*falloff;
    sky+=haze*through;
    return mix(sky,core,(1.-smoothstep(.018,.024,dist))*(.86+.14*through));
  #else
    return mix(sky,vec3(1.,1.,.957),through*(1.-smoothstep(.018,.02,dist)));
  #endif
}
`
