import * as T from 'three'
import { lateUniforms } from './late-light'
import { volumes, volumeSky } from './volume-atlas'

// A blast's fireball and what becomes of it. One body from the first white
// moment to the last grey rag: it bursts out, rises because it is hot, rolls in
// over itself, drags a stem up from the ground, turns from fire to soot to dust
// and leans with the wind. The lens walks through it, so it has a lit and a
// dark side, burns from inside, and a car can drive out of it.
//
// Drawn into the picture of the dust (air-field.ts), at a quarter of the size,
// before the dust that may hang in front. Everything follows from its age.

const room = 10, stride = 16

const vertexShader = /* glsl */`
  in vec4 spot;  // its foot, and how far the blast reaches
  in vec4 life;  // its age, how long it lasts, a lot, how much of it is fuel
  in vec4 flame; // the colour of a hot shot's fire, and how much of it there is
  in vec4 under; // what the ground gives it, and 1 for a person's own car: he has to see the road through it
  uniform mat4 projection, viewing;
  uniform vec2 wind;
  flat out vec4 foot, ages, tint, soil;
  flat out vec4 ball; // round all of it: middle, how far
  flat out vec4 form; // the cap's radius and height, the stem's radius, how much is worn away
  flat out vec3 leans; // and how much of the view ahead all of it fills
  flat out float close; // 1 where it would fill more than a third of the picture
  void main() {
    float R = spot.w, a = life.x, u = a/life.y;
    float burst = 1. - exp(-13.*a), grown = 1. - exp(-1.15*a);
    float cap = R*(.20 + .40*burst + .34*grown), high = cap*.62 + R*(.08*burst + .62*grown) + .55*a*life.w;
    form = vec4(cap,high,cap*(.68 - .16*grown),smoothstep(.30,1.,u));
    leans = vec3(wind*a*.75,1.);
    foot = spot;
    ages = life;
    tint = flame;
    soil = under;
    vec2 lean = leans.xy*.6;
    float reach = max(high + cap*1.35,cap*1.9)*.56 + length(leans.xy)*.35;
    ball = vec4(spot.xyz + vec3(lean.x,(high + cap*1.2)*.46,lean.y),reach);
    vec3 v = (viewing*vec4(ball.xyz,1.)).xyz;
    float z = -v.z;
    gl_Position = vec4(2.,2.,2.,1.);
    close = 1.;
    if (u >= 1. || z < -reach) return;
    if (z < reach*1.05 + .4) { gl_Position = vec4(position.xy,0.,1.); return; }
    vec4 middle = projection*vec4(v,1.);
    vec2 wide = vec2(projection[0][0],projection[1][1])*reach/sqrt(z*z - reach*reach)*1.05;
    leans.z = smoothstep(.10,.42,wide.y);
    close = smoothstep(.38,.80,wide.y);
    gl_Position = vec4(middle.xy/middle.w + position.xy*wide*(1. + .3*length(middle.xy/middle.w)),0.,1.);
  }
`
const fragmentShader = /* glsl */`
  layout(location=0) out vec4 smoke;
  uniform highp sampler2D distances;
  uniform highp sampler3D noise;
  uniform vec4 box, divide, slope;
  uniform vec3 gaze;
  uniform mat4 lens;
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
  flat in vec4 foot, ages, tint, soil, ball, form;
  flat in vec3 leans;
  flat in float close;
  const int STEPS = 26;
  // What something this hot looks like, from the last red to white.
  vec3 burn(float t) { float c = t*t*t; return vec3(1.,.055 + .40*c,.001 + .055*c*t*t)*c*(4.6 + 2.4*t); }
  // How deep inside: 1 at its heart, 0 at its edge. p stands on the foot.
  float inside(vec3 p) {
    float up = clamp(p.y/form.y,0.,1.7);
    p.xz -= leans.xy*up*sqrt(up);
    vec3 c = p - vec3(0.,form.y,0.);
    c.y *= c.y > 0. ? 1.12 : 1.35;
    // Lesser billows round the great one. They sit where they like, so it is a heap and no mushroom.
    float cap = 1. - length(c)/form.x, r = length(p.xz);
    for (int i=0;i<4;i++) {
      float k = ages.z*6.28 + float(i)*1.93;
      cap = max(cap,.92 - length(c - vec3(cos(k)*.62,.34*sin(k*2.7 + 1.),sin(k)*.62)*form.x)/(form.x*(.62 + .12*sin(k*4.1))));
    }
    float stem = p.y < form.y ? 1. - r/(form.z*(1. + 1.5*exp(-max(p.y,0.)/(.30*form.x)))) : -1.;
    float skirt = 1. - length(vec3(p.x,p.y*2.6,p.z))/(form.x*1.25);
    float k = .22, m = max(cap,stem) + k*.25*pow(max(k - abs(cap - stem),0.)/k,2.);
    return max(m,skirt*.8);
  }
  void main() {
    smoke = vec4(0.);
    ivec2 half_ = ivec2(gl_FragCoord.xy)*2;
    if ((dot(vec2(half_*2) + 1.,divide.xy) + divide.z)*divide.w < 0.) return;
    float wall = texelFetch(distances,min(half_,textureSize(distances,0) - 1),0).r;
    vec2 q = (gl_FragCoord.xy - box.xy)/box.zw*2. - 1.;
    vec3 eye = lens[3].xyz, ray = mat3(lens)*vec3(q*slope.xy + slope.zw,-1.);
    float long_ = length(ray);
    vec3 way = ray/long_, o = eye - ball.xyz;
    float b = dot(o,way), h = b*b - dot(o,o) + ball.w*ball.w;
    if (h <= 0.) return;
    h = sqrt(h);
    float t0 = max(-b - h,.8), t1 = min(-b + h,wall*long_);
    if (t1 <= t0) return;
    int order = (half_.x/2 & 3) | ((half_.y/2 & 3) << 2);
    const float bayer[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
    float pace = (t1 - t0)/float(STEPS), jitter = (bayer[order] + .5)/16.;
    float a = ages.x, u = a/ages.y, R = foot.w, cap = form.x, lot = ages.z;
    vec3 sun = normalize(volumeSun);
    float c_ = dot(way,sun), phase = min(.40*(1. - .30)/pow(1.30 - 1.10*c_,1.5) + .62,2.2);
    // Everything in it grows with it, and rolls: up the middle and down its side.
    float grain = .62/cap, roll = .95*(1. - exp(-1.7*a)), coarse = log2(max(pace*grain*128.,1.));
    // What fills the picture is no wall of fire: the car and the road stay in it (order: a hit does not blind).
    float open = close*smoothstep(.02,.12,a);
    float hot = (.60*exp(-7.*a) + 1.85*exp(-2.2*a))*(1. - soil.w*smoothstep(.18,.30,a))*(1. - .94*open);
    // Burnt out, it may not stand before the next two seconds of the road. What fills
    // the view there is worn to rags; a column far off may be as thick as it likes.
    float key = gaze.z*leans.z*(1. - smoothstep(.75,1.7,length((q - gaze.xy)/vec2(.34,.27))))*smoothstep(.22,.75,a), worn = form.w*.75 + .26*key;
    vec3 dirt = soil.rgb;
    float left = 1.;
    vec3 light = vec3(0.);
    for (int i=0;i<STEPS;i++) {
      float t = t0 + (float(i) + jitter)*pace;
      vec3 p = eye + way*t - foot.xyz;
      float deep = inside(p);
      if (deep < -.55) continue;
      vec3 c = p - vec3(leans.x,form.y,leans.y);
      float side = length(c.xz)/cap;
      vec3 q1 = (p + vec3(lot*13.,(side - .62)*roll*cap*.85 - a*.35,lot*7.))*grain*.42, q2 = q1*3.0 + vec3(.31,-a*.05,.17);
      float big = textureLod(noise,q1,clamp(coarse - 1.2,0.,5.)).b, small = textureLod(noise,q2,clamp(coarse + .3,0.,6.)).b;
      float fine = textureLod(noise,q2*2.7 + .53,clamp(coarse + 1.7,0.,6.)).b;
      float body = deep + (big - .5)*1.55 + (small - .5)*.95 + (fine - .5)*.42;
      float dense = smoothstep(worn - .02,worn + .17,body);
      if (dense < .004) continue;
      float thick = dense*(1. - .82*form.w)*(3.4/cap)*smoothstep(1.,4.5,t);
      // Towards the sun it is lit, away from it it stands in its own shade.
      float next = inside(p + sun*cap*.34) + (textureLod(noise,q1 + sun*cap*.34*grain*.42,clamp(coarse - 1.2,0.,5.)).b - .5)*1.55 + (textureLod(noise,q2 + sun*cap*.16*grain*1.26,clamp(coarse + .3,0.,6.)).b - .5)*.95;
      float lit = clamp(.50 + 1.55*(body - next),.04,1.);
      float up = clamp(.5 + .5*c.y/cap,0.,1.);
      // Soot while it burns, then more and more of what the ground gave it.
      float low = exp(-max(p.y,0.)/(.45*cap));
      vec3 stuff = mix(mix(vec3(.050,.043,.038),mix(dirt,vec3(dot(dirt,vec3(.33))),.55)*.72,smoothstep(.22,1.,u)*.72),dirt,max(low*.75,1. - ages.w));
      vec3 here = stuff*(volumeKey*phase*lit*lit*1.25 + volumeDome*(.30 + .62*up)*mix(.55,1.,lit) + volumeGround*.42*(1. - up));
      // Fire burns where the smoke has not closed over it: in its folds.
      float heat = hot*ages.w*clamp(.40 + .80*deep + (3.1*(.52 - mix(big,small,.55)) + .9*(.5 - fine))*smoothstep(.03,.20,a),0.,1.5)*(1. - low*mix(.35,.85,smoothstep(.10,.55,a)));
      vec3 fire = burn(heat);
      fire = mix(fire,(fire.r*.75 + fire.g*.25)*tint.rgb*1.35,tint.a*(1. - .6*smoothstep(.7,1.4,heat)));
      here += fire + mix(vec3(1.,.20,.03),tint.rgb,tint.a)*stuff*hot*ages.w*1.5*clamp(.6 + deep,0.,1.);
      float stop = 1. - exp(-thick*pace);
      light += left*stop*here;
      left *= 1. - stop;
      if (left < .02) break;
    }
    float cover = 1. - left;
    // On his own car the smoke is thin after the first moment, and all the time where the lens stands in it.
    float thin = soil.w*max(smoothstep(.20,.45,a),1. - smoothstep(1.,1.5,length(o)/ball.w));
    smoke = vec4(light,cover)*mix(1.,.62,key)*mix(1.,.34,max(thin,open));
  }
`

export interface FireCloud { x: number, y: number, z: number, radius: number, age: number, life: number, seed: number,
  /** 1 for fuel, 0 for a heap of dust or straw. */ fuel: number, soil: number, /** Colour of a hot shot's fire. */ flame?: number, /** On a person's own car: he sees through it. */ mine?: boolean }

/** One mesh, drawn by the air for each lens in turn. */
export class FireClouds {
  private readonly lists: FireCloud[][] = [[], []]
  private seat: 0 | 1 = 0
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly buffer = new T.InstancedInterleavedBuffer(new Float32Array(room * stride), stride)
  private readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly tint = new T.Color()
  private known = false

  constructor(wind: T.Vector2) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.buffer.setUsage(T.DynamicDrawUsage)
    for (const [i, part] of ['spot', 'life', 'flame', 'under'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    const material = new T.ShaderMaterial({ name: 'Fire and its smoke', glslVersion: T.GLSL3, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
      uniforms: { ...volumeSky, distances: lateUniforms.distances, divide: lateUniforms.divide, noise: { value: volumes.noise.texture }, wind: { value: wind }, projection: { value: new T.Matrix4() }, viewing: { value: new T.Matrix4() },
        lens: { value: new T.Matrix4() }, box: { value: new T.Vector4() }, slope: { value: new T.Vector4() }, gaze: { value: new T.Vector3() } } })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  begin(seat: 0 | 1 = 0) { this.lists[this.seat = seat].length = 0 }
  add(cloud: FireCloud) {
    const list = this.lists[this.seat]
    if (cloud.age < cloud.life) list.push(cloud)
    // The oldest is the thinnest.
    if (list.length > room) { list.sort((a, b) => a.age / a.life - b.age / b.life); list.length = room }
  }
  any(seat: 0 | 1) { return this.lists[seat].length > 0 }
  /** 1 while something has just gone off, and nothing a second later. */
  fresh(seat: 0 | 1) { return this.lists[seat].reduce((most, c) => Math.max(most, Math.min(1, Math.max(0, 1.7 - 2 * c.age))), 0) }
  clear() { for (const list of this.lists) list.length = 0 }

  /** Into the target that is set, over whatever lies in it. */
  draw(r: T.WebGLRenderer, camera: T.PerspectiveCamera, seat: 0 | 1, box: T.Vector4, slope: T.Vector4, gaze: T.Vector3) {
    const list = this.lists[seat], data = this.buffer.array as Float32Array, e = camera.matrixWorld.elements, { uniforms: u } = this.mesh.material
    // The first time, behind the loading screen, an empty one far below the
    // valley: so its program is there before the first blast.
    if (!list.length && this.known) return
    if (!this.known) data[1] = -1e4
    this.known = true
    const far = (c: FireCloud) => (c.x - e[12]) ** 2 + (c.y - e[13]) ** 2 + (c.z - e[14]) ** 2
    list.sort((a, b) => far(b) - far(a))
    list.forEach((c, k) => {
      let i = k * stride
      data[i++] = c.x; data[i++] = c.y; data[i++] = c.z; data[i++] = c.radius
      data[i++] = c.age; data[i++] = c.life; data[i++] = c.seed; data[i++] = c.fuel
      this.tint.setHex(c.flame ?? 0)
      data[i++] = this.tint.r; data[i++] = this.tint.g; data[i++] = this.tint.b; data[i++] = c.flame === undefined ? 0 : .8
      this.tint.setHex(c.soil)
      data[i++] = this.tint.r; data[i++] = this.tint.g; data[i++] = this.tint.b; data[i] = c.mine ? 1 : 0
    })
    this.buffer.needsUpdate = true
    this.mesh.geometry.instanceCount = Math.max(1, list.length)
    u.projection.value.copy(camera.projectionMatrix)
    u.viewing.value.copy(camera.matrixWorldInverse)
    u.lens.value.copy(camera.matrixWorld)
    u.box.value.copy(box)
    u.slope.value.copy(slope)
    u.gaze.value.copy(gaze)
    r.render(this.scene, this.camera)
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
