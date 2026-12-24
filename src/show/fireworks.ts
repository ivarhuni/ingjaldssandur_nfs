import * as T from 'three'
import { addedLight, drawLate, lateGLSL, lateUniforms } from '../late-light'

// Fireworks over the valley, fountains of sparks beside the podium and paper in
// the air. Every star is worked out on the graphics card from the moment its
// shell burst, so a whole sky of them is one draw and a retry leaves nothing.

const shells = 12, stars = 300
/** Seconds a shell climbs before it opens. */
export const climb = 1.05

export type Burst = 'peony' | 'willow' | 'ring' | 'heart' | 'crackle' | 'star'
const kinds: readonly Burst[] = ['peony', 'willow', 'ring', 'heart', 'crackle', 'star']
/** How long each kind glows, in seconds. */
const glows: Record<Burst, number> = { peony: 2.1, willow: 3.6, ring: 1.9, heart: 2.6, crackle: 2.4, star: 2.4 }

const streak = /* glsl */`
  // A line of light from b to a, never thinner than a pixel or so.
  void drawStreak(vec3 a, vec3 b, float wide, out vec2 at, out float share) {
    vec4 va = viewMatrix*vec4(a,1.), vb = viewMatrix*vec4(b,1.);
    vec2 way = va.xy/max(.1,-va.z) - vb.xy/max(.1,-vb.z);
    float far = length(way);
    way = far > 1e-5 ? way/far : vec2(0.,1.);
    float least = max(.1,-va.z)*pixel*1.15, w = max(wide,least);
    share = wide/w;
    vec4 v = mix(vb,va,step(0.,position.y));
    v.xy += (way*sign(position.y) + vec2(-way.y,way.x)*position.x*2.)*w;
    at = vec2(position.x*2.,position.y + .5);
    gl_Position = projectionMatrix*v;
  }
`

const skyVertex = /* glsl */`
  uniform float seconds, pixel;
  uniform vec4 shell[${shells}];  // where it opens, and when
  uniform vec4 nature[${shells}]; // kind, speed, seconds it glows, a lot
  uniform vec3 first[${shells}], second[${shells}], facing[${shells}];
  attribute vec4 star; // a direction, and a lot
  varying vec2 at;
  varying vec3 colour;
  varying float sprite;
  ${streak}
  vec3 flight(vec3 dir, float speed, float fall, float drag, float a) {
    float run = (1. - exp(-drag*a))/drag;
    return dir*speed*run - vec3(0.,fall*(a - run)/drag,0.);
  }
  void main() {
    int burst = gl_InstanceID/${stars}, own = gl_InstanceID - burst*${stars};
    vec4 s = shell[burst], n = nature[burst];
    float a = seconds - s.w, share;
    sprite = 0.;
    colour = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (n.z <= 0. || a > n.z || a < -${climb.toFixed(2)}) return;
    vec3 across = normalize(cross(vec3(0.,1.,0.),facing[burst]));
    if (a < 0.) {
      // Climbing: a spark with a tail that sways a little.
      if (own > 26) return;
      float behind = float(own)*.011, u = clamp((a - behind)/${climb.toFixed(2)} + 1.,0.,1.), v = clamp(u - .03,0.,1.);
      vec3 from = s.xyz - vec3(0.,s.y - n.w,0.);
      vec3 p = mix(from,s.xyz,1. - (1. - u)*(1. - u)) + across*sin(u*19. + s.w)*.5*(1. - u);
      vec3 q = mix(from,s.xyz,1. - (1. - v)*(1. - v)) + across*sin(v*19. + s.w)*.5*(1. - v);
      drawStreak(p,q,.13,at,share);
      colour = vec3(1.,.62,.24)*(own == 0 ? 9. : 2.6*exp(-float(own)*.16))*share;
      return;
    }
    float kind = n.x, lot = star.w, life = n.z*(.72 + .28*lot), f = a/life;
    if (own == ${stars - 1}) {
      // The burst itself, a ball of light for a tenth of a second.
      sprite = 1.;
      vec4 v = viewMatrix*vec4(s.xyz,1.);
      v.xy += position.xy*2.*17.;
      at = position.xy*2.;
      colour = mix(vec3(1.),first[burst],.6)*3.*exp(-a*15.);
      gl_Position = projectionMatrix*v;
      return;
    }
    if (f >= 1.) return;
    vec3 dir = star.xyz;
    float speed = n.y*(.86 + .2*lot), fall = 5.4, drag = 1.75, tail = .10, wide = .2;
    vec3 tint = mix(first[burst],second[burst],step(.5,fract(lot*7.)));
    if (kind < .5) { speed *= mix(1.,.55,step(.62,fract(lot*3.3))); }
    else if (kind < 1.5) { speed *= .8; fall = 7.6; drag = 1.25; tail = .34; wide = .13; tint = mix(vec3(1.,.55,.16),first[burst],.16); }
    else {
      vec3 up = vec3(0.,1.,0.);
      float turn = 6.28318*(float(own)/${(stars - 1).toFixed(1)});
      if (kind < 2.5) {
        // Two rings, one inside the other, leaning.
        float inner = step(.66,fract(float(own)*.61803));
        dir = across*cos(turn*7.) + (up*.62 + facing[burst]*.78)*sin(turn*7.);
        dir = mix(dir,across*cos(turn*7.) + (up*.9 - facing[burst]*.43)*sin(turn*7.),inner);
        speed = n.y*mix(1.,.56,inner);
        tint = mix(first[burst],second[burst],inner);
      } else if (kind < 3.5) {
        float x = sin(turn), y = (13.*cos(turn) - 5.*cos(2.*turn) - 2.*cos(3.*turn) - cos(4.*turn))/16.;
        dir = across*x*x*x + up*(y + .12);
        speed = n.y*mix(1.,.62,step(.7,fract(float(own)*.61803)));
        fall = 2.6;
      } else if (kind < 4.5) { speed *= 1.05; tail = .05; }
      else {
        // Ten straight edges from tip to notch and back.
        float edge = turn/.6283185, from = floor(edge), a0 = from*.6283185, a1 = a0 + .6283185, odd = mod(from,2.);
        vec2 corner = mix(vec2(sin(a0),cos(a0))*mix(1.,.40,odd),vec2(sin(a1),cos(a1))*mix(.40,1.,odd),fract(edge));
        dir = across*corner.x + up*corner.y;
        speed = n.y;
        fall = 2.6;
      }
    }
    vec3 p = s.xyz + flight(dir,speed,fall,drag,a), q = s.xyz + flight(dir,speed,fall,drag,max(0.,a - tail*(1. + a)));
    drawStreak(p,q,wide*(1.1 - .5*f),at,share);
    float glow = exp(-2.3*f)*(1. - smoothstep(.72,1.,f));
    float twinkle = .62 + .38*sin(seconds*(31. + 23.*lot) + lot*90.);
    if (kind > 3.5 && kind < 4.5) twinkle = step(.55,fract(sin(floor(seconds*17.) + lot*911.)*437.))*2.2;
    vec3 heat = mix(vec3(1.,.95,.85),tint,smoothstep(.0,.09,f));
    colour = heat*mix(4.4,2.6,f)*glow*mix(1.,twinkle,smoothstep(.25,.6,f))*share;
  }
`
const fragment = /* glsl */`
  ${lateGLSL}
  uniform float strength;
  varying vec2 at;
  varying vec3 colour;
  varying float sprite;
  void main() {
    if (hidden()) discard;
    float light;
    if (sprite > .5) { float r = dot(at,at); light = exp(-r*9.) + .10*max(0.,1. - r); }
    else light = max(0.,1. - at.x*at.x)*(.22 + .78*at.y*at.y);
    gl_FragColor = vec4(colour*light*strength,1.);
    #include <colorspace_fragment>
  }
`

const fountainVertex = /* glsl */`
  uniform float seconds, pixel;
  uniform vec4 nozzle[4]; // where it stands, and how hard it blows
  attribute vec4 star;
  varying vec2 at;
  varying vec3 colour;
  varying float sprite;
  ${streak}
  void main() {
    vec4 from = nozzle[gl_InstanceID & 3];
    float life = .62 + .55*star.w, turn = seconds/life + star.w*31., a = fract(turn)*life, lot = fract(star.w*53. + floor(turn)*.37), share;
    sprite = 0.;
    colour = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (from.w <= .01) return;
    vec3 v0 = vec3(star.x*1.5,8.6 + 2.6*lot,star.z*1.5)*(.55 + .45*from.w);
    vec3 p = from.xyz + v0*a - vec3(0.,6.6*a*a,0.);
    float b = max(0.,a - .06);
    vec3 q = from.xyz + v0*b - vec3(0.,6.6*b*b,0.);
    drawStreak(p,q,.016,at,share);
    float f = a/life;
    colour = mix(vec3(1.,.82,.5),vec3(1.,.38,.07),f)*(1. - f)*8.*from.w*share;
  }
`

const paperVertex = /* glsl */`
  uniform float seconds, brief;
  uniform vec4 gun[2]; // where it stands, and when it fired
  uniform vec3 sun;
  attribute vec4 star, tint;
  varying vec3 colour;
  void main() {
    vec4 from = gun[gl_InstanceID & 1];
    float a = seconds - from.w, life = mix(5.2 + 2.6*star.w,1.1 + .4*star.w,brief);
    if (from.w <= 0. || a < 0. || a > life) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float lot = fract(star.w*37.), run = (1. - exp(-2.1*a))/2.1;
    vec3 p = from.xyz + vec3(star.x*9.,13. + 11.*lot,star.z*9.)*run;
    float fall = max(0.,a - run);
    p.y -= fall*(1.1 + .7*lot);
    p.xz += vec2(-.92,-.39)*fall*1.1 + .5*vec2(sin(a*2.6 + lot*40.),cos(a*2.1 + lot*70.))*min(1.,a);
    float turn = a*(5. + 7.*star.w) + lot*60., roll = a*(3. + 4.*lot) + star.w*50.;
    float c = cos(turn), s = sin(turn), d = cos(roll), e = sin(roll);
    vec3 x = vec3(c,0.,s), n = vec3(-s*e,d,c*e), y = cross(n,x);
    p += (x*position.x*.17 + y*position.y*.11)*smoothstep(0.,.25,a)*(1. - smoothstep(life - .6,life,a));
    float lit = abs(dot(n,sun)), sheen = pow(max(0.,abs(dot(n,normalize(sun + normalize(cameraPosition - p))))),24.);
    // A piece right before the lens would only be a coloured wall.
    p += (cameraPosition - p)*step(distance(p,cameraPosition),2.2)*-4.;
    colour = tint.rgb*(.34 + .9*lit) + vec3(1.)*sheen*1.6*tint.a;
    gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
  }
`

const lots = (seed: number) => () => (seed = Math.imul(seed, 48271) % 2147483647, seed < 0 && (seed += 2147483646), seed / 2147483647)

function scatter(count: number, seed: number) {
  const lot = lots(seed), out = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * ((i % stars) + .5) / stars, r = Math.sqrt(Math.max(0, 1 - y * y)), turn = i * 2.39996323 + lot() * .3
    out.set([r * Math.cos(turn), y, r * Math.sin(turn), lot()], i * 4)
  }
  return new T.InstancedBufferAttribute(out, 4)
}
function quads(count: number, seed: number) {
  const plane = new T.PlaneGeometry(1, 1), geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.getAttribute('position'))
  geometry.setAttribute('star', scatter(count, seed))
  geometry.instanceCount = count
  return geometry
}

const paints: Record<string, [number, number]> = {
  red: [0xff1404, 0xff8a06], gold: [0xff9606, 0xffd040], blue: [0x0a5cff, 0x28d8ff], green: [0x06e048, 0xb8ff18], pink: [0xff128c, 0xff7ad8], white: [0xbfe4ff, 0x4aa0ff],
}
export type Paint = keyof typeof paints

export class Fireworks {
  readonly root = new T.Group()
  /** Light the open shells throw on the ground, for whoever lights the valley. */
  readonly glow = new T.Color(0)
  private readonly seconds = { value: 0 }
  private readonly brief = { value: 0 }
  private readonly pixel = { value: .001 }
  private readonly strength = { value: 1 }
  private readonly shell = Array.from({ length: shells }, () => new T.Vector4(0, 0, 0, -99))
  private readonly nature = Array.from({ length: shells }, () => new T.Vector4())
  private readonly first = Array.from({ length: shells }, () => new T.Color())
  private readonly second = Array.from({ length: shells }, () => new T.Color())
  private readonly facing = Array.from({ length: shells }, () => new T.Vector3(0, 0, 1))
  private readonly nozzles = Array.from({ length: 4 }, () => new T.Vector4())
  private readonly guns = [new T.Vector4(), new T.Vector4()]
  private readonly sky
  private readonly fountain
  private readonly paper
  private next = 0
  /** Shells that open while this frame passes. */
  readonly opened: { readonly x: number, readonly y: number, readonly z: number, readonly kind: Burst }[] = []

  constructor(sun: T.Vector3, bright: number) {
    this.strength.value = bright
    const shared = { ...lateUniforms, seconds: this.seconds, pixel: this.pixel, strength: this.strength }
    this.sky = new T.Mesh(quads(shells * stars, 77), new T.ShaderMaterial({ ...addedLight, name: 'Fireworks', vertexShader: skyVertex, fragmentShader: fragment,
      uniforms: { ...shared, shell: { value: this.shell }, nature: { value: this.nature }, first: { value: this.first }, second: { value: this.second }, facing: { value: this.facing } } }))
    this.fountain = new T.Mesh(quads(1000, 1234), new T.ShaderMaterial({ ...addedLight, name: 'Spark fountains', vertexShader: fountainVertex, fragmentShader: fragment,
      uniforms: { ...shared, nozzle: { value: this.nozzles } } }))
    const paper = quads(900, 4321), lot = lots(99), tints = new Float32Array(900 * 4), tint = new T.Color()
    for (let i = 0; i < 900; i++) {
      tint.set([0xff3a1f, 0xffc21f, 0x2fd6ff, 0xffffff, 0xf0489a, 0x58e06c][Math.floor(lot() * 6)])
      tints.set([tint.r, tint.g, tint.b, lot() > .5 ? 1 : .2], i * 4)
    }
    paper.setAttribute('tint', new T.InstancedBufferAttribute(tints, 4))
    this.paper = new T.Mesh(paper, new T.ShaderMaterial({ name: 'Paper', side: T.DoubleSide, toneMapped: false, vertexShader: paperVertex,
      fragmentShader: /* glsl */`
        varying vec3 colour;
        void main() {
          gl_FragColor = vec4(colour,1.);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { seconds: this.seconds, brief: this.brief, gun: { value: this.guns }, sun: { value: sun.clone().normalize() } } }))
    for (const [mesh, name] of [[this.sky, 'Fireworks'], [this.fountain, 'Spark fountains'], [this.paper, 'Paper in the air']] as const) {
      mesh.name = name
      mesh.frustumCulled = mesh.visible = false
      this.root.add(mesh)
    }
    drawLate(this.sky, 'light', 'fireworks')
    drawLate(this.fountain, 'light', 'fireworks')
    this.root.name = 'Celebration'
  }

  /** Send one up. It climbs from ground and opens at the given place. */
  launch(at: T.Vector3, ground: number, kind: Burst, paint: Paint, facing: T.Vector3, size = 1, soon = climb) {
    const i = this.next
    this.next = (i + 1) % shells
    this.shell[i].set(at.x, at.y, at.z, this.seconds.value + soon)
    this.nature[i].set(kinds.indexOf(kind), 44 * size, glows[kind], ground)
    this.first[i].set(paints[paint][0])
    this.second[i].set(paints[paint][1])
    this.facing[i].copy(facing).setY(0).normalize()
  }
  /** Four fountains at most, each 0 to 1. */
  spout(i: number, at: T.Vector3, power: number) { this.nozzles[i].set(at.x, at.y, at.z, power) }
  /** A cannon of paper. brief: gone after a second and a half, before any of it comes down. */
  paperFrom(i: 0 | 1, at: T.Vector3, brief = false) { this.brief.value = +brief; this.guns[i].set(at.x, at.y, at.z, Math.max(.001, this.seconds.value)) }

  update(dt: number, camera: T.PerspectiveCamera, height: number) {
    const before = this.seconds.value, now = this.seconds.value = before + dt
    this.opened.length = 0
    this.glow.setScalar(0)
    let aloft = false
    for (let i = 0; i < shells; i++) {
      const { w } = this.shell[i], age = now - w
      if (age > this.nature[i].z || this.nature[i].z <= 0) continue
      aloft = true
      if (age >= 0 && before < w) this.opened.push({ x: this.shell[i].x, y: this.shell[i].y, z: this.shell[i].z, kind: kinds[this.nature[i].x] })
      if (age >= 0) this.glow.r += this.first[i].r * Math.exp(-age * 2.6), this.glow.g += this.first[i].g * Math.exp(-age * 2.6), this.glow.b += this.first[i].b * Math.exp(-age * 2.6)
    }
    this.sky.visible = aloft
    this.fountain.visible = this.nozzles.some(n => n.w > .01)
    this.paper.visible = this.guns.some(g => g.w > 0 && now - g.w < 8)
    this.pixel.value = 2 * Math.tan(T.MathUtils.degToRad(camera.fov * .5)) / Math.max(1, height)
  }

  reset() {
    this.seconds.value = 0
    this.next = 0
    for (const n of this.nature) n.set(0, 0, 0, 0)
    for (const n of this.nozzles) n.set(0, 0, 0, 0)
    for (const g of this.guns) g.set(0, 0, 0, 0)
    this.glow.setScalar(0)
    this.sky.visible = this.fountain.visible = this.paper.visible = false
  }
}
