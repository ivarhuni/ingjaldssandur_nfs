import { transferGLSL } from './hdr'
import { aerialGLSL, skyBankGLSL } from './aerial-fog'
import { mirrorGLSL } from './cloudscape-field'
import { rainFront } from './rain-front'
import { across, tall, veilGLSL } from './aurora-field'
import { tableAcross, tableUp } from './sky-mood'
import { starsGLSL } from './sky-stars'

// The sky of High: light scattered by real air, high ice, marched clouds that
// drift and are passed under (cloudscape.ts), a sun nobody can look into, and
// at night a moon, stars and the aurora (aurora-veil.ts). It is written in
// linear light and leaves in the picture's own curve, without a ceiling.

export const grandVertex = /* glsl */`
varying vec3 vRay;
void main() {
  vRay = position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}
`

export const grandFragment = /* glsl */`
varying vec3 vRay;
uniform sampler2D airTable, cloudA, cloudB, awayA, awayB;
uniform highp sampler3D block;
uniform vec3 moveA, moveB, sunAt, glareTint, cloudLit, cloudDome, horizon;
uniform vec4 lens[6]; // clouds shaped like lenses that stand still in the wind over a ridge: middle, reach
uniform vec2 iceWind;
uniform float turn, domeSize, glare, disc, cirrus, clearTo, plain, time, clouded;
uniform vec4 flash;
uniform float lenses;
#ifdef SQUALL
  uniform sampler2D noiseMap;
  uniform vec3 lightDirection;
  uniform float showerAge;
#endif
${transferGLSL}
${aerialGLSL}
${skyBankGLSL}
${rainFront}
${mirrorGLSL}

float glow(float mu, float g) { return .1193662*(1. - g*g)*(1. + mu*mu)/((2. + g*g)*pow(1. + g*g - 2.*g*mu,1.5)); }

// Light of the air in a direction, for the bearing of this sun.
vec4 airLight(vec3 d) {
  float v = sqrt(asin(clamp(d.y,0.,1.))*.63661977), l = max(1e-4,length(d.xz)*length(sunAt.xz));
  float u = acos(clamp(dot(d.xz,sunAt.xz)/l,-1.,1.))*.31830989;
  return textureLod(airTable,vec2((u*${(tableAcross - 1).toFixed(1)} + .5)/${tableAcross.toFixed(1)},(v*${(tableUp - 1).toFixed(1)} + .5)/${tableUp.toFixed(1)}),0.);
}

// Four reads for a smooth curve through sixteen texels: a cloud's edge without the steps of its picture.
vec4 smoothRead(sampler2D map, vec2 uv, float lod) {
  if (lod > .4) return textureLod(map,uv,lod);
  vec2 p = uv*domeSize - .5, i = floor(p), f = p - i;
  vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f);
  // Catmull and Rom, folded into five bilinear reads without the corners.
  vec2 w12 = w1 + w2, a = (i - .5)/domeSize, b = (i + .5 + w2/w12)/domeSize, c = (i + 2.5)/domeSize;
  vec4 sum = textureLod(map,b,0.)*w12.x*w12.y + textureLod(map,vec2(b.x,a.y),0.)*w12.x*w0.y + textureLod(map,vec2(a.x,b.y),0.)*w0.x*w12.y
           + textureLod(map,vec2(c.x,b.y),0.)*w3.x*w12.y + textureLod(map,vec2(b.x,c.y),0.)*w12.x*w3.y;
  return max(sum/(w12.x*w12.y + w12.x*w0.y + w0.x*w12.y + w3.x*w12.y + w12.x*w3.y),0.);
}
vec4 cloudsOf(sampler2D cloud, sampler2D away, vec3 d, vec3 move, float lod, out float far) {
  // Where was the cloud that stands in this direction now, when its picture was made?
  far = textureLod(away,mirrorAt(d),1.).r;
  vec3 q = normalize(d*far + move);
  far = textureLod(away,mirrorAt(q),1.).r;
  q = normalize(d*far + move);
  return smoothRead(cloud,mirrorAt(q),lod);
}

// Ice ten kilometres up, drawn out by the wind in threads with hooked ends.
float ice(vec3 d) {
  float r = 9000./(d.y + .09*exp(-d.y*9.));
  vec2 p = (d.xz*r + iceWind*time)*mat2(.927,.375,-.375,.927);
  float patches = textureLod(block,vec3(p/74000.,.21),0.).g, curl = textureLod(block,vec3(p/52000. + .3,.63),0.).r - .6;
  vec2 q = p + vec2(900.,2600.)*curl;
  float threads = textureLod(block,vec3(q.x/58000.,q.y/9500.,.4),0.).g, fine = textureLod(block,vec3(q.x/30000.,q.y/3300. + .1,.8),0.).b;
  float body = smoothstep(.42,.74,patches + .55*curl);
  return body*body*(.12 + .88*smoothstep(.30,.74,threads*.62 + fine*.38))*(.45 + .55*fine)*smoothstep(.015,.16,d.y);
}

// A pile of lenses: smooth as pebbles, white where the sun strikes them, glowing where they are thin before it.
void pileAt(vec3 d, int first, vec3 air, float mu, inout vec3 sky, inout float lamp) {
  float most = 0., sum = 0., bright = 0., far = 0., thin = 0.;
  for (int i=first;i<first + 3;i++) {
    vec4 at = lens[i];
    vec3 size = vec3(at.w,at.w*(i == first ? .115 : .085),at.w*.60), eye = (cameraPosition - at.xyz)/size, way = d/size;
    float a = dot(way,way), b = dot(eye,way), c = dot(eye,eye) - 1.21, s = b*b - a*c;
    if (s <= 0. || b > 0.) continue;
    float mid = -b/a, near = mid - sqrt(s)/a, lot = float(i)*.37;
    vec3 p = eye + way*mid, front = normalize((eye + way*near)/size), q = cameraPosition + d*mid;
    // Torn a little where the wind leaves it, and laid in sheets.
    float wave = textureLod(block,vec3(q.x/9000. + lot,q.y/2600.,q.z/9000.),1.).g - .5, fine = textureLod(block,vec3(q.x/4200.,lot*7.,q.z/1700.),1.).b - .5;
    float body = 1. - smoothstep(.55,1.04,length(p) + wave*.22 + fine*.10*clamp(1. - p.x,0.,2.));
    if (body <= 0.) continue;
    float sheets = .5 + .5*sin(p.y*13. + 6.*wave), w = body*body + .001;
    // The low sun reaches under it; the high one lies on top.
    float lit = smoothstep(-.55,.85,dot(front,sunAt))*(.82 + .18*sheets);
    bright += w*lit; far += w*mid; sum += w; thin += w*(1. - body);
    most = max(most,body*(.90 + .10*sheets));
  }
  if (sum <= 0.) return;
  bright /= sum; far /= sum; thin /= sum;
  float cover = (1. - exp(-most*most*5.))*lenses;
  // Seen from below, most of its light has come through it, and least where it is thickest.
  float high = smoothstep(.04,.34,sunAt.y);
  vec3 glowing = cloudLit*(mix(.08,.40 - .20*most,high) + .54*bright + thin*(mix(.05,.30,high) + .9*glow(mu,.62))) + cloudDome*(.62 - .16*bright);
  float seen = exp(-far/(clearTo*1.4));
  sky = mix(sky,glowing*seen + air*(1. - seen),cover);
  lamp *= 1. - cover;
}

#ifdef NIGHT
uniform sampler2D tile, veil;
uniform vec3 moonlight;
uniform vec4 veilLook;  // how bright, how fine its threads, and how far two sorts of them have run
uniform vec2 veilRing;  // a ring of light that runs down from overhead: where, how strong
float speck(vec2 p) { return texture2D(tile, p / 256.).r; }
${starsGLSL}
${veilGLSL}
vec4 veilRead(vec2 uv) {
  const vec2 size = vec2(${across.toFixed(1)},${tall.toFixed(1)});
  vec2 p = uv*size - .5, i = floor(p), f = p - i;
  vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w12 = w1 + w2;
  vec2 a = (i - .5)/size, b = (i + .5 + w2/w12)/size, c = (i + 2.5)/size;
  vec4 sum = textureLod(veil,b,0.)*w12.x*w12.y + textureLod(veil,vec2(b.x,a.y),0.)*w12.x*w0.y + textureLod(veil,vec2(a.x,b.y),0.)*w0.x*w12.y
           + textureLod(veil,vec2(c.x,b.y),0.)*w3.x*w12.y + textureLod(veil,vec2(b.x,c.y),0.)*w12.x*w3.y;
  return max(sum/(w12.x*w12.y + w12.x*w0.y + w0.x*w12.y + w3.x*w12.y + w12.x*w3.y),0.);
}
float thread(vec2 p) { vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return textureLod(tile,(i + f + .5)/256.,0.).r; }
// The curtains, from their picture (aurora-veil.ts). Threads finer than its grain are drawn here, along the lines they fall down.
vec3 northern(vec3 d) {
  vec2 at = veilAt(d);
  vec4 a = veilRead(at);
  float apart = 1. - smoothstep(.55,.84,at.y);
  float one = thread(vec2(at.x*768. + veilLook.z,at.y*7. + veilLook.w*.21)), two = thread(vec2(at.x*2048. - veilLook.w,at.y*11. + veilLook.z*.17));
  vec3 light = a.rgb*max(0.,1. + veilLook.y*apart*a.a*((one - .5)*.70 + (two - .5)*.42));
  float ring = (at.y - veilRing.x)*7.;
  light *= 1. + veilRing.y*exp(-ring*ring);
  light *= veilLook.x*veilPath(max(d.y,0.))*smoothstep(-.002,.05,d.y);
  // The eye does not see the faintest of it: the night between the curtains stays black.
  float most = max(light.g,max(light.r,light.b));
  light *= most/(most + .16);
  // And what it does see has the pure colours of thin gas.
  return light*light*1.12/(light + .035);
}
#endif

void main() {
  vec3 d = normalize(vRay);
  bool display = linearToOutputTexel(vec4(.5)).r > .6;
  // The haze that meets the skyline, exactly as three's fog mixes it.
  vec3 edge = display ? toLight(aerialColour(horizon,d,1.)) : aerialColour(toLight(horizon),d,1.);
  vec3 sky = edge;
  if (d.y > -.004) {
    vec3 up = normalize(vec3(d.x,max(d.y,0.),d.z));
    float mu = dot(up,sunAt);
    vec4 air = airLight(up);
    vec3 shine = air.a*glareTint*glare;
    sky = air.rgb + shine*(.72*glow(mu,.76) + .28*glow(mu,.965));
    #ifdef NIGHT
      sky += stars(up);
    #endif
    float sunward = acos(clamp(mu,-1.,1.));
    vec3 lamp = vec3(0.);
    #ifdef NIGHT
      // A cold moon with its seas, and the ring its light makes in thin ice.
      vec3 side = normalize(cross(vec3(0.,1.,0.),sunAt)), top = cross(sunAt,side);
      vec2 face = vec2(dot(up,side),dot(up,top))/.0165;
      float rim = length(face);
      if (rim < 1.02 && mu > 0.) {
        vec2 on = face*(1. + .22*rim*rim);
        float seas = speck(on*9. + 71.)*.5 + speck(on*21. + 13.)*.3 + speck(on*47.)*.2;
        float spread = textureLod(block,vec3(on*.16 + .37,.3),0.).g;
        lamp = moonlight*(1.35 - .62*smoothstep(.34,.60,spread) - .30*seas)*(1. - .35*rim*rim)*(1. - smoothstep(.985,1.02,rim));
      }
      sky += moonlight*(.020*exp(-sunward*sunward*900.) + .0045*exp(-abs(sunward - .384)*95.));
    #else
      // A disc that burns white at its heart. Its edge is a little redder, as in any photograph.
      float rim = sunward/.0098;
      lamp = glareTint*disc*(rim < 1. ? 46.*(.55 + .45*sqrt(max(0.,1. - rim*rim))) : 0.)*smoothstep(-.012,.0,d.y);
      lamp += glareTint*disc*(1.6*exp(-sunward*58.) + .30*exp(-sunward*13.));
    #endif
    if (cirrus > 0.) {
      float veil_ = ice(up)*cirrus;
      vec3 lit = cloudLit*(.52 + 2.4*glow(mu,.62)) + cloudDome*.62;
      sky = mix(sky,mix(sky,lit,exp(-.16/max(up.y,.03))),clamp(veil_,0.,.92));
      lamp *= 1. - .55*veil_;
    }
    #ifdef NIGHT
      // Curtains of the aurora stand far behind the clouds.
      sky += northern(up);
    #endif
    if (lenses > 0. && d.y > .02 && d.y < .62) {
      float dim = 1.;
      pileAt(up,0,air.rgb + shine*glow(mu,.70)*.8,mu,sky,dim);
      pileAt(up,3,air.rgb + shine*glow(mu,.70)*.8,mu,sky,dim);
      lamp *= dim;
    }
    if (clouded > 0.) {
    vec2 at = mirrorAt(up), px = fwidth(at)*domeSize;
    float lod = log2(max(px.x,px.y)), farA, farB;
    vec4 a = cloudsOf(cloudA,awayA,up,moveA,lod,farA), b = cloudsOf(cloudB,awayB,up,moveB,lod,farB), cloud = mix(a,b,turn);
    float far = mix(farA,farB,turn), seen = exp(-far/clearTo), through = 1. - min(cloud.a,1.);
    // The sun behind a thin edge sets it alight.
    lamp *= mix(1.,through*through,1.);
    vec3 body = cloud.rgb;
    if (flash.w > 0.) {
      // Lightning inside a cloud a long way off.
      float near = max(0.,dot(up,flash.xyz));
      body += vec3(.62,.72,1.)*flash.w*cloud.a*(exp((near - 1.)*85.)*1.5 + exp((near - 1.)*15.)*.35)*(.25 + dot(cloud.rgb,vec3(.8)));
    }
    sky = sky*through + body*seen + (air.rgb + shine*glow(mu,.70)*.8)*min(cloud.a,1.)*(1. - seen);
    }
    sky += lamp*(1. - plain);
    sky = mix(edge,sky,smoothstep(-.002,.034,d.y));
    if (skyBank > 0.) sky = inBank(sky,edge,d.y);
  }
  gl_FragColor = vec4(max(sky,0.),1.);
  #include <colorspace_fragment>
  #ifdef SQUALL
    // The same shafts of rain and the same bow in front of the sky as in front of the ridges.
    if (d.y > -.03 && (d.y < .29 || dot(d,lightDirection) < -.69))
      gl_FragColor.rgb = throughRain(gl_FragColor.rgb,cameraPosition + d*1600.,lightDirection,showerAge);
  #endif
  gl_FragColor.rgb += (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))) - .5)/255.;
}
`
