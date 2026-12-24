// Where the aurora is and what the sky sees of it.
//
// A curtain is light that falls down the lines of the earth's field: whatever
// stands on one line has one footprint. Seen from the ground every footprint
// slides along one straight line as the eye climbs, and all those lines meet at
// the point the field comes from, a little south of overhead. So the whole
// curtain sky is one picture in two numbers, the bearing round that point (a)
// and the logarithm of the distance (u): a ray of the eye is a column of the map
// of footprints, and its light is that column added up with the brightness of
// each height as weights. No ray is ever marched, nothing has grain, and where
// a fold is seen from its edge it burns by itself, as it does out there.
//
// One unit is 100 km, the height of the foot of the curtains.

/** Bearings all round, and steps of distance in the map. */
export const across = 2048, deep = 768, tall = 768
/** Logarithms of the distances the map holds, and of the slopes the picture holds. */
export const nearest = -2.70, farthest = 2.65, lowest = -2.46, highest = 2.62
/** The lines of the field lean south by this for each unit they climb. */
export const lean = [-.05, .23] as const
/** The earth in units of 100 km, and how the arcs lie: a little from the north of west. */
const earth = 63.7, bend = -.34

/** The map again and again, half as fine each time. The sum over the heights steps one texel of these at a time, so no part of a curtain is ever counted twice or not at all: that would show as rungs across the rays. */
export const floors = [deep / 2, deep / 4, deep / 8, deep / 16] as const
/** The flow is kept on a map that is finest overhead and runs out to the skyline. */
export const flowSize = 512

export const chartGLSL = /* glsl */`
  vec2 chartAt(vec2 p) { return .5 + .5*p/(length(p) + 3.); }
`
/** From a direction to the place in the picture. */
export const veilGLSL = /* glsl */`
  vec2 veilAt(vec3 d) {
    vec2 g = d.xz/max(d.y,1e-4) - vec2(${lean.map(n => n.toFixed(3)).join()});
    float rise = 1./max(length(g),1e-4), far = ${earth}*(sqrt(rise*rise + ${(2 / earth).toFixed(6)}) - rise);
    return vec2(atan(g.x,-g.y)*.15915494,(-log(max(far,1e-4)) - (${lowest}))/${(highest - lowest).toFixed(4)});
  }
  // The longer way through a curtain near the skyline, and the air in front of it.
  float veilPath(float up) { return exp(-.055/(up + .035))/sqrt(up*up + .035); }
`

// The flow that carries the curtains: long bends, folds and curls that run.
// What is kept is how far each piece has been carried from where it belongs; it
// is pulled back there within some seconds, so folds come and go for ever.
export const flowShader = /* glsl */`
  layout(location=0) out vec4 moved;
  uniform sampler2D was;
  uniform float dt, home;
  uniform vec4 waves[14]; // where to, phase, how fast
  ${chartGLSL}
  vec2 flow(vec2 p) {
    vec2 v = vec2(0.);
    for (int i=0;i<14;i++) {
      vec4 w = waves[i];
      v += vec2(-w.y,w.x)*inversesqrt(dot(w.xy,w.xy))*(w.w*cos(dot(w.xy,p) + w.z));
    }
    return v/(1. + .02*dot(p,p));
  }
  vec4 smoothly(vec2 uv) {
    vec2 p = uv*${flowSize.toFixed(1)} - .5, i = floor(p), f = p - i;
    vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w12 = w1 + w2;
    vec2 a = (i - .5)/${flowSize.toFixed(1)}, b = (i + .5 + w2/w12)/${flowSize.toFixed(1)}, c = (i + 2.5)/${flowSize.toFixed(1)};
    vec4 sum = textureLod(was,b,0.)*w12.x*w12.y + textureLod(was,vec2(b.x,a.y),0.)*w12.x*w0.y + textureLod(was,vec2(a.x,b.y),0.)*w0.x*w12.y
             + textureLod(was,vec2(c.x,b.y),0.)*w3.x*w12.y + textureLod(was,vec2(b.x,c.y),0.)*w12.x*w3.y;
    return sum/(w12.x*w12.y + w12.x*w0.y + w0.x*w12.y + w3.x*w12.y + w12.x*w3.y);
  }
  void main() {
    vec2 q = gl_FragCoord.xy/${(flowSize / 2).toFixed(1)} - 1.;
    float r = length(q);
    moved = vec4(0.);
    if (r > .97) return;
    vec2 p = q*3./(1. - r), v = flow(p), back = p - dt*flow(p - .5*dt*v);
    moved.xy = (smoothly(chartAt(back)).xy + back - p)*home*smoothstep(.97,.88,r);
  }
`

// The map of footprints. r: the green cloth. g: rays that reach high up. b: the
// quick pink hem. a: the pale glow round it all.
export const mapShader = /* glsl */`
  layout(location=0) out vec4 light;
  uniform sampler2D flowA, flowB, dice;
  uniform float between, boil, curl, quick, high, crown, rays;
  uniform vec4 sway;
  uniform vec4 arcs[6];  // how far across, strength, its number, how far its rays have run
  uniform vec4 pulse[6]; // how far its patches, its pulses have run, width, glow
  ${chartGLSL}
  // Smooth chance with one read: the card's own mixing, eased.
  vec4 lot(vec2 p) { vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return textureLod(dice,(i + f + .5)/256.,0.); }
  void main() {
    float u = mix(${nearest},${farthest},gl_FragCoord.y/${deep.toFixed(1)}), a = gl_FragCoord.x*${(2 * Math.PI / across).toFixed(8)}, r = exp(u);
    vec2 f = r*vec2(sin(a),-cos(a)), q = chartAt(f);
    vec2 m = f + mix(textureLod(flowA,q,0.).xy,textureLod(flowB,q,0.).xy,between);
    m = mat2(${Math.cos(bend).toFixed(5)},${Math.sin(bend).toFixed(5)},${(-Math.sin(bend)).toFixed(5)},${Math.cos(bend).toFixed(5)})*m;
    // Ripples too small and too quick for the flow. By chance and never by a sine: a row of even folds, seen from its end, is a ladder.
    vec4 rough = lot(m*1.45 + sway.xy), small = lot(m*3.7 - sway.zw);
    m += curl*smoothstep(.02,.5,r)/(1. + .03*r*r)*(4.6*(rough.rg - .5) + 2.1*(small.gb - .5));
    vec2 mx = dFdx(m), my = dFdy(m);
    // One reading of the map reaches this far.
    float reach = r*${((farthest - nearest) / deep).toFixed(6)}, spanW = max(length(vec2(mx.y,my.y)),.6*reach);
    light = vec4(0.);
    // Rays that one looks along, or that stand closer than the map can hold, melt into one another.
    vec3 often = vec3(7.,19.,47.), fine = (1. - smoothstep(.30,.95,abs(mx.x)*often))*(1. - smoothstep(.07,.26,max(abs(my.x),.35*reach)*often));
    // Right overhead they come towards the eye, soft and broad.
    fine.yz *= smoothstep(.10,1.3,r);
    float overhead = .19*(1. - smoothstep(.04,.95,r));
    for (int k=0;k<6;k++) {
      vec4 arc = arcs[k], more = pulse[k];
      float w = m.y - arc.x;
      if (abs(w) > 1.9) continue;
      float s = m.x + arc.w, n = arc.z*17.;
      vec4 broad = lot(vec2(m.x*.31 + more.x,n + boil*.055)), middle = lot(vec2(m.x*1.05 + more.x*2.1,n + 5.5 + boil*.16));
      float there = smoothstep(.27,.70,broad.r*.66 + middle.r*.34)*arc.y;
      if (there <= .001) continue;
      vec4 one = lot(vec2(s*7.,n + 9.5 + boil*.8)), two = lot(vec2(s*19. + 3.*one.g,n + 13.5 + boil*1.5)), three = lot(vec2(s*47.,n + 21.5 + boil*2.6));
      float ray = mix(.46,one.r,fine.x)*.54 + mix(.46,two.r,fine.y)*.32 + mix(.46,three.r,fine.z)*.14;
      // Here the cloth is smooth, there it has split.
      ray = mix(.45,smoothstep(.24,.76,ray),rays*(.30 + .70*smoothstep(.30,.62,middle.a)));
      // Light that runs along the cloth, in packets.
      vec4 run = lot(vec2(m.x*.62 - more.y,n + 31.5 + boil*.22));
      float beat = smoothstep(.52,.86,run.r)*quick;
      // Never thinner than what two readings of the map can hold between them, or the sum would show its steps.
      float width = more.z*(.6 + .9*middle.b) + overhead, sig = sqrt(width*width + 1.7*spanW*spanW), sheet = width/sig*exp(-w*w/(sig*sig));
      // One side of the cloth is sharp, the other glows out.
      float soft = .05 + .10*broad.g + overhead, sigSoft = sqrt(soft*soft + 1.7*spanW*spanW), skirt = w < 0. ? exp(-w*w/(sigSoft*sigSoft)*.5) : exp(-w*w/(sig*sig));
      float lit = there*(1. + 2.2*beat);
      light.r += lit*(sheet*(.16 + 1.25*ray*ray) + .10*skirt*(.5 + ray));
      light.g += lit*(sheet*ray*ray*(.35 + .9*broad.b) + .05*skirt*ray)*high;
      light.b += there*sheet*beat*(.35 + ray);
      light.a += there*exp(-abs(w)/.42)*(.35 + .65*middle.g)*more.w*.7;
    }
    // The crown: threads of light round the point where all the lines meet.
    if (crown > .001) {
      float d = dot(f,f);
      vec4 a_ = lot(m*3.6 + 31.5), b_ = lot(m*9. + boil*.7);
      float thread = smoothstep(.52,.88,a_.g*.62 + b_.r*.38);
      light.rg += crown*exp(-d*.55)*(.012 + .62*thread*thread)*vec2(.9,1.2);
    }
    light *= smoothstep(${farthest},${(farthest - .55).toFixed(3)},u);
  }
`

// Half as many steps of distance, each the mean of two.
export const halveShader = /* glsl */`
  layout(location=0) out vec4 light;
  uniform sampler2D map;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    light = .5*(texelFetch(map,ivec2(p.x,p.y*2),0) + texelFetch(map,ivec2(p.x,p.y*2 + 1),0));
  }
`

// The picture: every column of the map added up, height by height.
export type Weight = readonly [log: number, floor: number, green: readonly number[], rays: readonly number[], hem: readonly number[], glow: readonly number[]]
const pairs = [6, 6, 7, 7]
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Colours of the light by height, linear: oxygen's green, nitrogen's violet, oxygen's red far up, the pink of quick electrons at the foot. */
const green = [.075, .92, .34], violet = [.34, .13, .92], red = [.62, .045, .24], pink = [1., .22, .50]
export function weights(): Weight[] {
  const out: Weight[] = [], unit = (farthest - nearest) / deep
  let at = Math.log(.945)
  pairs.forEach((n, floor) => {
    for (let i = 0; i < n; i++) {
      const wide = unit * 2 * 2 ** floor, log = at + wide / 2, h = Math.exp(log), dh = h * wide, up = h - 1
      at += wide
      const on = step(.968, 1.012, h), sum = (...parts: [readonly number[], number][]) => [0, 1, 2].map(c => dh * parts.reduce((s, [tone, much]) => s + tone[c] * much, 0))
      out.push([log, floor,
        sum([green, on * Math.exp(-Math.max(0, up) / .17)], [violet, .16 * step(.16, .55, up) * Math.exp(-up / .5)]),
        sum([green, .55 * on * Math.exp(-Math.max(0, up) / .42)], [violet, .50 * step(.22, .85, up) * Math.exp(-Math.max(0, up - .5) / .62)], [red, .20 * step(.8, 1.7, up) * Math.exp(-Math.max(0, up - 1.4) / .9)]),
        sum([pink, 2.2 * Math.exp(-(((h - .975) / .026) ** 2))]),
        sum([green, .20 * on * Math.exp(-(((up - .10) / .20) ** 2))], [red, .014 * step(.7, 1.5, up) * Math.exp(-Math.max(0, up - 1.7) / .8)])])
    }
  })
  return out
}
export const taps = pairs.reduce((a, b) => a + b, 0)
export const gatherShader = /* glsl */`
  layout(location=0) out vec4 light;
  uniform sampler2D map0, map1, map2, map3;
  uniform vec4 kernel[${taps * 4}]; // for each height: where; and what each kind of light gives there
  void main() {
    float x = gl_FragCoord.x/${across.toFixed(1)}, v = mix(${lowest},${highest},gl_FragCoord.y/${tall.toFixed(1)});
    vec3 sum = vec3(0.);
    float cloth = 0.;
    for (int i=0;i<${taps};i++) {
      vec4 at = kernel[i*4], r = kernel[i*4 + 1], g = kernel[i*4 + 2], b = kernel[i*4 + 3];
      vec2 row = vec2(x,(at.x - v - (${nearest}))/${(farthest - nearest).toFixed(4)});
      vec4 f = i < ${pairs[0]} ? textureLod(map0,row,0.) : i < ${pairs[0] + pairs[1]} ? textureLod(map1,row,0.) : i < ${pairs[0] + pairs[1] + pairs[2]} ? textureLod(map2,row,0.) : textureLod(map3,row,0.);
      vec3 here = vec3(dot(f,r),dot(f,g),dot(f,b));
      sum += here;
      cloth += (f.r*g.r + f.g*g.g)*step(0.,row.y);
    }
    // How much of it is cloth and not glow: the sky draws finer threads on that.
    light = vec4(sum,clamp(cloth/max(sum.g,1e-5),0.,1.));
  }
`
