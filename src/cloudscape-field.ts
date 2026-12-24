// Where the clouds are. One field of density over the whole valley, in metres,
// that repeats every 32 km: a map of the weather (where it is thick, how high it
// towers) and a block of noise that gives a cloud its cauliflower tops and torn
// feet. The sky dome, the shadow on the fields and the light inside a cloud all
// ask this one field, so a shadow lies where its cloud is.

export const span = 32000, blockSize = 128, chartSize = 512

const chance = /* glsl */`
  uvec3 pcg(uvec3 v) {
    v = v*1664525u + 1013904223u;
    v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
    v ^= v >> 16u;
    v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
    return v;
  }
  vec3 lot(ivec3 c, int n, uint seed) {
    return vec3(pcg(uvec3((c % n + n) % n) + uvec3(seed,seed*7u,seed*13u)) & 0xffffu)/65535.;
  }
  float swell(vec3 p, int n, uint seed) {
    p *= float(n);
    ivec3 i = ivec3(floor(p));
    vec3 f = fract(p), u = f*f*f*(f*(f*6. - 15.) + 10.);
    float v[8];
    for (int k=0;k<8;k++) {
      ivec3 o = ivec3(k & 1,k >> 1 & 1,k >> 2 & 1);
      v[k] = dot(lot(i + o,n,seed)*2. - 1.,f - vec3(o));
    }
    return mix(mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y),mix(mix(v[4],v[5],u.x),mix(v[6],v[7],u.x),u.y),u.z);
  }
  float lump(vec3 p, int n, uint seed) {
    p *= float(n);
    ivec3 i = ivec3(floor(p));
    vec3 f = fract(p);
    float near = 9.;
    for (int z=-1;z<2;z++) for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) {
      vec3 d = vec3(x,y,z) + lot(i + ivec3(x,y,z),n,seed) - f;
      near = min(near,dot(d,d));
    }
    return 1. - min(1.,sqrt(near));
  }
  float shift(float v, float a, float b, float c, float d) { return c + (v - a)/(b - a)*(d - c); }
`

// r: swells filled with lumps, the body of a cloud. g, b, a: lumps on lumps, ever finer.
export const blockShader = /* glsl */`
  uniform float slice;
  layout(location=0) out vec4 field;
  ${chance}
  void main() {
    vec3 p = vec3(gl_FragCoord.xy,slice)/${blockSize.toFixed(1)};
    float soft = swell(p,4,3u) + .5*swell(p,8,5u) + .25*swell(p,16,9u) + .125*swell(p,32,17u);
    soft = clamp(soft*.62 + .5,0.,1.);
    float l4 = lump(p,4,21u), l8 = lump(p,8,23u), l16 = lump(p,16,27u), l32 = lump(p,32,31u), l24 = lump(p,24,41u), l48 = lump(p,48,43u);
    float low = l4*.55 + l8*.30 + l16*.15;
    field = vec4(clamp(shift(soft,low*.72 - .72,1.,0.,1.),0.,1.),low,l8*.52 + l16*.30 + l32*.18,l24*.62 + l48*.38);
  }
`

// r: how thick the weather is, spread evenly from 0 to 1. g: how high it towers. b: slow drifts. a: streets along the wind.
export const chartShader = /* glsl */`
  layout(location=0) out vec4 chart;
  ${chance}
  void main() {
    vec2 q = gl_FragCoord.xy/${chartSize.toFixed(1)};
    vec3 p = vec3(q,.37), bend = vec3(swell(p,5,101u),swell(p,5,103u),0.)*.035;
    float wide = swell(p,3,61u)*.9 + swell(p + .5,6,67u)*.6;
    float cell = lump(p + bend,10,71u)*.66 + lump(p + bend,21,73u)*.34, fine = swell(p + bend,34,79u);
    float thick = .47 + .46*wide + .74*(cell - .53) + .19*fine;
    float high = clamp(.5 + .8*swell(p + .23,7,83u) + .5*(lump(p + bend,10,71u) - .5),0.,1.);
    chart = vec4(clamp(thick,0.,1.),high,clamp(.5 + .9*swell(p + .61,4,89u) + .4*swell(p,9,91u),0.,1.),clamp(.5 + swell(p*vec3(1.,1.,1.) + bend*2.,18,97u),0.,1.));
  }
`

/**
 * The density at a place. deck: height of the flat feet, depth of the layer, how
 * much of the sky is covered (0..1), extinction per metre. mood: how torn the
 * feet are and how closed the deck is (rain), how fine the edge, the lean of
 * the tops with the wind in metres.
 */
export const fieldGLSL = /* glsl */`
  uniform highp sampler3D block;
  uniform sampler2D chart;
  uniform vec4 deck, mood;
  uniform vec3 drift;
  const float earth = 6.36e6;
  // How coarsely the noise may be read here: metres a texel of the picture covers.
  float coarse = 0.;
  float level(float round) { return max(0.,log2(max(1.,coarse*${blockSize.toFixed(1)}/round))); }
  float raised(vec3 p) { return p.y + dot(p.xz,p.xz)/(2.*earth); }
  vec4 weather(vec2 p) { return textureLod(chart,(p + drift.xz)/${span.toFixed(1)},0.); }
  // How far a column of cloud reaches, before the noise: x its body, y the share of the layer it fills.
  vec2 column(vec4 w) {
    float body = smoothstep(1. - deck.z - .10,1. - deck.z + .30,w.r);
    // Heaps grow with their body. A rain deck is thick in one place and thin in the next, and the light through it shows which.
    return vec2(body,mix(mix(.13,1.,body*body*(.30 + .70*w.g)),clamp(.44 + 1.05*(w.r - .34) + .60*(w.b - .5) + .50*(w.a - .5),.26*smoothstep(.02,.12,w.r),1.),mood.x));
  }
  float shape(float h, vec2 c) {
    float foot = smoothstep(0.,.055 + .16*mood.x,h);
    return c.x*foot*(1. - smoothstep(c.y*.08,c.y,h));
  }
  // Lumps sit on lumps, ever smaller: heads of cauliflower at the tops, torn rags at the feet.
  float lumped(vec4 n, float s, float h) {
    float most = mix(.74,.98,mood.x), up = clamp(h*mix(18.,5.,mood.x),0.,1.);
    float d = (n.r*.55 + n.g*.55 - (1. - s*most))/(s*most);
    return d - mood.y*(mix(n.b,1. - n.b,up) - .36)*mix(1.15,1.55,up);
  }
  // How soft an edge the light sees. The eye sees a sharper one.
  float veiled = 0.;
  // x: density 0..1. y: height in the layer. z: the column's reach.
  vec3 cloudAt(vec3 p, float detail, float near) {
    float h = (raised(p) - deck.x)/deck.y;
    vec4 w = weather(p.xz);
    // The feet of a rain deck hang in rags.
    if (mood.x > 0.) {
      vec4 v = textureLod(chart,(p.xz + drift.xz*1.05)/7100.,0.);
      h += mood.x*(.30*(w.b - .5) + .16*(w.a - .5) + .17*(v.r - .5) + .10*(v.a - .5) - .08)*(1. - h);
    }
    if (h <= 0. || h >= 1.) return vec3(0.);
    vec2 c = column(w);
    float s = shape(h,c);
    if (s <= .01) return vec3(0.,h,c.y);
    vec3 q = p + drift + vec3(mood.z*h,0.,mood.z*.42*h);
    vec4 n = textureLod(block,q/vec3(5200.,4300.,5200.),level(5200.));
    float d = lumped(n,s,h);
    if (d <= -.02) return vec3(0.,h,c.y);
    if (detail > 0.) {
      vec4 f = textureLod(block,(q + drift*.35)/1130. + (n.a - .5)*.05,level(1130.));
      float up = clamp(h*mix(22.,6.,mood.x),0.,1.), lumps = f.b*.62 + f.a*.38;
      // A small cloud is no small copy of a big one: the wind has it in shreds.
      float torn = 1. + 1.6*(1. - smoothstep(.10,.60,c.x))*(1. - mood.x) + .9*mood.x;
      d -= mood.y*detail*torn*(mix(lumps,1. - lumps,up) - mix(.30,.36,up))*mix(.62,1.25,up);
      if (near > 0.) {
        // Close by one sees the wool itself.
        vec4 g = textureLod(block,(q + drift*.6)/270. + (f.b - .5)*.12,level(270.));
        d -= near*mood.y*(mix(g.g,1. - g.g,up*.7) - .42)*(.36 + .12*mood.x);
      }
    }
    return vec3(smoothstep(0.,mix(.30,.09,clamp(h*mix(16.,4.,mood.x),0.,1.)) + veiled,d)*mix(.10,1.,max(mood.x,smoothstep(.08,.55,c.x))),h,c.y);
  }
`

// The dome is kept as the sky looks in a mirror ball: every direction above the
// ground has its place on a square, evenly sharp all along the skyline and with no seam.
export const mirrorSpread = .985
export const mirrorGLSL = /* glsl */`
  vec2 mirrorAt(vec3 d) { return d.xz/(1. + max(d.y,-.2))*${(mirrorSpread / 2).toFixed(5)} + .5; }
  vec3 mirrorRay(vec2 uv) {
    vec2 q = (uv - .5)*${(2 / mirrorSpread).toFixed(5)};
    float k = dot(q,q);
    return vec3(2.*q.x,1. - k,2.*q.y)/(1. + k);
  }
`

export const marchShader = /* glsl */`
  layout(location=0) out vec4 cloud;
  layout(location=1) out vec4 away;
  uniform float size;
  uniform vec3 eye, sun, sunlight, dome, bounce;
  uniform vec4 fall;  // rain below the deck: strength, slant in x and z, its brightness
  ${fieldGLSL}
  ${mirrorGLSL}
  float lobe(float mu, float g) { float k = 1. + g*g - 2.*g*mu; return (1. - g*g)/(k*sqrt(k)); }
  float grain(vec2 p) { return fract(52.982*fract(dot(p,vec2(.06711,.00584)))); }
  // Cloud between here and the sun, in optical depths.
  float shade(vec3 p, float first) {
    float sum = 0., at = 0., len = first;
    for (int i=0;i<6;i++) {
      vec3 q = p + sun*(at + len*.5);
      // Light that has come far through a cloud has been scattered wide: no hard shadow of one head on the next.
      veiled = .11*float(i);
      sum += cloudAt(q,i < 3 ? 1. : 0.,0.).x*len*(i < 3 ? 1. : .80);
      at += len; len *= 1.95;
    }
    veiled = 0.;
    return sum*deck.w;
  }
  void main() {
    vec3 d = mirrorRay(gl_FragCoord.xy/size);
    float up = max(d.y,.0008), low = deck.x - eye.y;
    float from = earth*(sqrt(up*up + 2.*low/earth) - up), to = earth*(sqrt(up*up + 2.*(low + deck.y)/earth) - up);
    away = vec4(from,0.,0.,1.);
    cloud = vec4(0.);
    if (d.y < -.02 || from > 90000.) return;
    to = min(to,from + 22000.);
    float mu = dot(d,sun), left = 1., sum = 0., far = 0.;
    // Light thrown forward makes the silver edge; what has bounced about inside is even.
    float forward0 = .70*lobe(mu,.80) + .30*lobe(mu,-.18), forward1 = .70*lobe(mu,.42) + .30*lobe(mu,-.10), forward2 = lobe(mu,.12);
    vec3 light = vec3(0.);
    float t = from + grain(gl_FragCoord.xy)*clamp(from*.0034,9.,70.);
    bool inside = false, wet = false;
    int calm = 0;
    for (int i=0;i<240;i++) {
      if (t > to || left < .012) break;
      vec3 p = eye + d*t;
      float leap = clamp(t*.0034,9.,85.), detail = 1.;
      coarse = t*.0011;
      if (!inside) {
        float h = (raised(p) - deck.x)/deck.y;
        vec2 c = column(weather(p.xz));
        if (mood.x > .5 || shape(clamp(h,.06,1.),c) > .01 || shape(clamp(h + leap*up*5./deck.y,.06,1.),c) > .01) { inside = true; calm = 0; }
        else { t += leap*5.; continue; }
      }
      vec3 c = cloudAt(p,detail,1. - smoothstep(3500.,9000.,t));
      if (c.x <= .002) { if (++calm > 5) inside = false; wet = false; t += leap; continue; }
      calm = 0;
      if (!wet) {
        // The skin of the cloud, found by halves: a step that begins anywhere would show as a pattern.
        wet = true;
        float a = max(from,t - leap), b = t;
        for (int k=0;k<4;k++) {
          float m = (a + b)*.5;
          if (cloudAt(eye + d*m,detail,1. - smoothstep(3500.,9000.,m)).x > .002) b = m; else a = m;
        }
        t = b + leap*.5;
        p = eye + d*t;
        c = cloudAt(p,detail,1. - smoothstep(3500.,9000.,t));
      }
      float thick = c.x*deck.w, pass = exp(-thick*leap);
      float s = shade(p,leap*.8 + 14.);
      vec3 here = sunlight*(forward0*exp(-s) + .52*forward1*exp(-s*.24) + .24*forward2*exp(-s*.06));
      // The sky above, through what is over it, and the ground below.
      float over = max(0.,c.z - c.y)*deck.y*deck.w, under = c.y*deck.y*deck.w;
      float crease = .55 + .45*(1. - c.x);
      here += (dome*(.42*exp(-over*.16) + .58*exp(-over*.022)) + bounce*(.25 + .75*exp(-under*.05)))*crease;
      light += left*(1. - pass)*here;
      float w = left*(1. - pass);
      sum += w; far += w*t;
      left *= pass;
      t += leap;
    }
    if (left < .012) left = 0.;
    float cover = 1. - left;
    if (sum > .001) away.r = far/sum;
    cloud = vec4(light,cover);
    if (fall.x > 0.) {
      // Rain that hangs from the thickest of it, blown aside as it falls.
      float rain = 0., near = min(from,16000.);
      for (int i=0;i<20;i++) {
        float a = (float(i) + .5)/20.*near;
        vec3 p = eye + d*a;
        float drop = deck.x - raised(p);
        vec4 w = weather(p.xz + fall.yz*drop), v = textureLod(chart,(p.xz + fall.yz*drop + drift.xz)/3100.,0.);
        rain += smoothstep(.52,.86,w.r + .10*(v.r - .5))*(.45 + .55*v.b)*near/20.*smoothstep(500.,2600.,a);
      }
      float veil = 1. - exp(-rain*fall.x);
      vec3 grey = (dome*.62 + bounce*.5)*fall.w + sunlight*.05*lobe(mu,.55);
      cloud.rgb = mix(cloud.rgb,grey,veil);
      cloud.a = mix(cloud.a,1.,veil);
      away.r = mix(away.r,min(away.r,7000.),veil);
    }
  }
`

// How much sun comes through above a point of the ground, laid out over the
// height of the feet of the clouds and repeating with the weather.
export const shadeShader = /* glsl */`
  layout(location=0) out vec4 through;
  uniform float size;
  uniform vec3 key;
  ${fieldGLSL}
  void main() {
    vec2 at = gl_FragCoord.xy/size*${span.toFixed(1)} - drift.xz;
    float sum = 0., len = deck.y/max(key.y,.12)/28.;
    for (int i=0;i<28;i++) {
      vec3 p = vec3(at.x,0.,at.y) + key*(float(i) + .5)*len;
      // Flat earth here: the map repeats.
      vec4 w = weather(p.xz);
      float h = p.y/deck.y;
      vec2 c = column(w);
      float s = shape(clamp(h,0.,1.),c);
      if (s <= .01) continue;
      vec4 n = textureLod(block,(vec3(p.x,p.y + deck.x,p.z) + drift + vec3(mood.z*h,0.,mood.z*.42*h))/vec3(5200.,4300.,5200.),0.);
      sum += smoothstep(0.,.26,lumped(n,s,h) - .06)*len;
    }
    sum *= deck.w;
    through = vec4(.80*exp(-sum*.55) + .20*exp(-sum*.07));
  }
`
