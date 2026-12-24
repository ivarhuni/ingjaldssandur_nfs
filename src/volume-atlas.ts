import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Fire, smoke and dust as real volumes. A cloud of density is marched once, on
// the graphics card behind the loading screen, and kept as small pictures: how
// much light reaches the lens from each of six sides, how hot it burns and how
// dense it is. A sprite that shows one of them can then be lit by whatever sun
// the valley has, from any side, for the price of two texture reads.
//
// Nothing here is random: every visit bakes the same clouds.

export const fireTiles = { cols: 8, rows: 6 } as const
export const puffTiles = { cols: 4, rows: 4 } as const
export const sprayTiles = { cols: 4, rows: 2 } as const
const tile = 320, noiseSize = 128

const vertexShader = 'void main(){gl_Position=vec4(position,1.);}'

// Four tileable fields in one texture. r: folded turbulence, sharp creases
// between round tops. g: slow swells. b: cauliflower, round lumps on round
// lumps. a: fine wisps.
const noiseShader = /* glsl */`
  uniform float slice;
  layout(location=0) out vec4 field;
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
  void main() {
    vec3 p = vec3(gl_FragCoord.xy,slice)/${noiseSize.toFixed(1)};
    float fold = 0., slow = 0., fine = 0., a = 1.;
    for (int k=0;k<4;k++) { fold += a*abs(swell(p,4 << k,uint(11 + k))); a *= .5; }
    a = 1.;
    for (int k=0;k<3;k++) { slow += a*swell(p,3 << k,uint(31 + k)); a *= .5; }
    a = 1.;
    for (int k=0;k<2;k++) { fine += a*swell(p,16 << k,uint(51 + k)); a *= .6; }
    float round_ = .62*lump(p,4,71u) + .27*lump(p,9,72u) + .11*lump(p,19,73u);
    field = vec4(fold*.82,.5 + .55*slow,round_,.5 + .7*fine);
  }
`

const marchShader = /* glsl */`
  uniform highp sampler3D noise;
  uniform vec2 corner;    // of this tile, in pixels
  uniform float size;     // of a tile, in pixels
  uniform float age;      // of a fire, 0 to 1
  uniform float seed;
  layout(location=0) out vec4 near_; // light from the right, above and the lens, and how dense
  layout(location=1) out vec4 far_;  // light from the left, below and behind, and heat
  float melt(float a, float b, float k) { float h = clamp(.5 + .5*(b - a)/k,0.,1.); return mix(b,a,h) - k*h*(1. - h); }

  // Slow eddies push the finer ones about. They are worked out once per step
  // and hold for the short way its shadow rays go.
  vec3 eddy(vec3 p) {
    return vec3(textureLod(noise,p*.23,0.).g,textureLod(noise,p.yzx*.23 + .37,0.).g,textureLod(noise,p.zxy*.23 + .71,0.).g) - .5;
  }

  #ifdef FIRE
    const float thick = 34.;
    // A ball of burning fuel: it bursts, rolls up over its own draught, goes
    // sooty from the outside in, and comes apart.
    float R() { return .23 + .40*(1. - exp(-10.*age)) + .17*age; }
    vec3 middle() { return vec3(0.,-.16 + .24*age,0.); }
    vec3 stirred(vec3 p) { vec3 s = (p - middle())/R(); return eddy(s + seed*vec3(.37,.71,.13))*(.35 + .5*age); }
    vec2 cloud(vec3 p, vec3 push) {
      vec3 s = (p - middle())/R(), o = vec3(seed*.37,seed*.71,seed*.13), w = s + push;
      float d = length(s*vec3(1.,1.10 - .12*age,1.)) - .92;
      // Its foot is torn and thin: the road is there.
      float foot = smoothstep(-.35,-1.05,s.y);
      if (d > .85) return vec2(0.);
      // The skin runs up the middle and over the top.
      w.y -= age*.7;
      vec4 big = textureLod(noise,w*.17 + o,0.), mid = textureLod(noise,w*.43 + o.zxy + vec3(0.,-age*.22,0.),0.), small = textureLod(noise,w*1.15 + o.yzx - vec3(0.,age*.4,0.),0.);
      d += foot*(.12 + .8*(1. - mid.b));
      d -= (big.b - .52)*1.15 + (mid.b - .5)*.56 + (small.b - .5)*.27;
      float edge = mix(.04,.36,age*age);
      float dense = smoothstep(edge,-edge*1.25,d);
      // Holes open and grow until nothing is left.
      float gone = smoothstep(.34,1.02,age);
      dense *= smoothstep(gone*.98 - .24,gone*.98 + .12,.26 + .60*mid.b + .50*(big.g - .5) + .32*(small.b - .5) - .25*max(d + .35,0.));
      dense *= mix(1.,.34,age);
      // Hot in the creases and inside, sooty on the round tops.
      float heat = 1.00 - 2.3*age + 1.5*(.56 - mid.b) + .95*(.5 - small.b) + .42*smoothstep(0.,-.7,d) + .16*s.y;
      return vec2(dense,clamp(heat,0.,1.5));
    }
  #else
    const float thick = 11.;
    vec3 stirred(vec3 p) { return eddy(p + seed*vec3(.173,.419,.291))*.75; }
    // Ground dust: torn heaps, thick in places and thin between them.
    vec2 cloud(vec3 p, vec3 push) {
      vec3 o = vec3(seed*.173,seed*.419,seed*.291), q = p + push;
      float d = length(p/vec3(.60,.50,.56)) - .96;
      if (d > 1.25) return vec2(0.);
      vec4 big = textureLod(noise,q*.19 + o,0.), mid = textureLod(noise,q*.47 + o.zxy,0.), small = textureLod(noise,q*1.23 + o.yzx,0.);
      d -= (big.b - .50)*1.65 + (mid.b - .5)*.95 + (small.b - .5)*.46;
      float dense = smoothstep(.42,-.75,d);
      dense *= smoothstep(.10,.62,.36 + .75*(big.g - .5) + .55*mid.b + .45*(small.a - .5) - .55*max(d + .25,0.));
      return vec2(dense*smoothstep(1.,.78,length(p)),0.);
    }
  #endif

  // What is left of light that comes from a side. A cloud scatters it on, so
  // its shadow is never as deep as one straight ray would make it.
  float reaches(vec3 p, vec3 push, vec3 way) {
    float sum = 0., at = .035, last = 0.;
    for (int i=0;i<4;i++) {
      sum += cloud(p + way*at,push).x*(at - last);
      last = at;
      at *= 2.1;
    }
    sum *= thick;
    return .68*exp(-sum) + .32*exp(-.22*sum);
  }
  void main() {
    vec2 q = (gl_FragCoord.xy - corner)/size*2. - 1.;
    near_ = far_ = vec4(0.);
    float left = 1.;
    const int steps = 112;
    const float dz = 2./float(steps);
    vec3 a = vec3(0.), b = vec3(0.);
    float hot = 0.;
    for (int i=0;i<steps;i++) {
      vec3 p = vec3(q*1.02,1. - (float(i) + .5)*dz);
      vec3 push = stirred(p);
      vec2 c = cloud(p,push);
      if (c.x < .004) continue;
      float stop = 1. - exp(-c.x*thick*dz), here = left*stop;
      a += here*vec3(reaches(p,push,vec3(1.,0.,0.)),reaches(p,push,vec3(0.,1.,0.)),reaches(p,push,vec3(0.,0.,1.)));
      b += here*vec3(reaches(p,push,vec3(-1.,0.,0.)),reaches(p,push,vec3(0.,-1.,0.)),reaches(p,push,vec3(0.,0.,-1.)));
      hot += here*c.y*c.y;
      left *= 1. - stop;
      if (left < .012) { left = 0.; break; }
    }
    float rim = 1. - smoothstep(.93,1.,max(abs(q.x),abs(q.y)));
    near_ = vec4(a,1. - left)*rim;
    far_ = vec4(b,hot*.5)*rim;
  }
`

// Water in flight is no cloud: it is strands that wander and fork, that break
// into beads, and a haze between them. It flies towards the top of its picture.
// r: strands, g: beads, b: haze, a: how long each part of it holds together.
const sprayShader = /* glsl */`
  uniform highp sampler3D noise;
  uniform vec2 corner;
  uniform float size, seed;
  layout(location=0) out vec4 water;
  float ridge(vec3 p, float sharp) { return pow(clamp(1. - textureLod(noise,p,0.).r*1.55,0.,1.),sharp); }
  vec4 lot(vec2 c) {
    uvec3 v = uvec3(ivec3(c,seed*17.) + 512)*1664525u + 1013904223u;
    v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
    v ^= v >> 16u;
    v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
    return vec4(v & 0xffffu,(v.x >> 16u) & 0xffffu)/65535.;
  }
  // One bead or none in every cell, a little longer than it is wide.
  float bead(vec2 p, float share) {
    vec2 c = floor(p);
    float most = 0.;
    for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) {
      vec4 l = lot(c + vec2(x,y));
      if (l.z > share) continue;
      vec2 d = (p - c - vec2(x,y) - l.xy)*vec2(1.,.62);
      float r = .05 + .30*l.w*l.w;
      most = max(most,(1. - smoothstep(r*.55,r,length(d)))*(.55 + .45*l.w));
    }
    return most;
  }
  void main() {
    vec2 q = (gl_FragCoord.xy - corner)/size*2. - 1.;
    vec3 o = vec3(seed*.173,seed*.419,seed*.291);
    float bend = textureLod(noise,vec3(q*.21,.1) + o,0.).g - .5, sway = textureLod(noise,vec3(q.y*.33,q.x*.12,.6) + o,0.).g - .5;
    // They spread a little on their way.
    float across = (q.x + .42*bend + .20*sway)/(1. + .26*q.y);
    float a = ridge(vec3(across*.56,q.y*.085,.2) + o,3.2), b = ridge(vec3(across*1.27,q.y*.21,.5) + o.yzx,3.6), c = ridge(vec3(across*2.5,q.y*.46,.8) + o.zxy,3.);
    // Thick at its root, torn into fingers at its head.
    float width = .74 + .20*q.y, body = exp(-2.3*pow(abs(q.x + .3*bend)/width,2.4))*smoothstep(-1.,-.52,q.y)*(1. - smoothstep(.30 + .9*bend,.98,q.y));
    float fingers = smoothstep(-.35,.75,q.y);
    float strands = a*.62 + b*(.50 + .35*fingers) + c*.42;
    strands *= mix(1.,smoothstep(.16,.62,b + .55*a),fingers);
    vec4 beads = textureLod(noise,vec3(q.x*.35,q.y*.26,.35) + o.zxy,0.), small = textureLod(noise,vec3(q.x*.7,q.y*.5,.75) + o,0.);
    float dots = bead(q*vec2(7.,5.) + 3.*bend,.30 + .25*fingers) + .8*bead(q*vec2(16.,12.) + 5.*sway,.36 + .2*fingers) + .6*bead(q*vec2(31.,24.),.34);
    float rim = 1. - smoothstep(.90,1.,max(abs(q.x),abs(q.y)));
    float wide = exp(-1.6*dot(q*vec2(1.18,1.02),q*vec2(1.18,1.02)));
    water = vec4(min(strands*body,1.),min(dots*wide*1.25,1.),wide*(.55 + .9*(beads.g - .5) + .5*(small.a - .5)),clamp(.30 + .55*a + .35*b + .3*(small.g - .5),0.,1.))*vec4(vec3(rim),1.);
  }
`

/** The light the clouds stand in, in the same units as a white wall in the drawn world. */
export const volumeSky = {
  volumeSun: { value: new T.Vector3(0, 1, 0) }, volumeKey: { value: new T.Color(1.4, 1.3, 1.1) },
  volumeDome: { value: new T.Color(.4, .5, .6) }, volumeGround: { value: new T.Color(.15, .14, .12) },
}
export function lightVolumes(scene: T.Scene, dark = false) {
  const key = scene.children.find(o => o instanceof T.DirectionalLight) as T.DirectionalLight | undefined
  const fill = scene.children.find(o => o instanceof T.HemisphereLight) as T.HemisphereLight | undefined
  if (!key || !fill) return
  // The lamp travels with the car, and so does what it points at.
  const { value: sun } = volumeSky.volumeSun
  sun.copy(key.position).sub(key.target.position).normalize()
  // As the card keeps it, so that a long drive leaves nothing in the last digits.
  sun.set(Math.fround(sun.x), Math.fround(sun.y), Math.fround(sun.z))
  volumeSky.volumeKey.value.copy(key.color).multiplyScalar(key.intensity / Math.PI)
  // The dome's own light arrives twice in the world: from the lamp and from the picture of the sky.
  const both = (fill.intensity + scene.environmentIntensity) / Math.PI
  volumeSky.volumeDome.value.copy(fill.color).multiplyScalar(both)
  volumeSky.volumeGround.value.copy(fill.groundColor).multiplyScalar(both * .8)
  // On a dark valley (lamp-light.ts, nightShare) the moon finds little of what
  // floats. It is nearly black until a fire or a lamp lights it.
  if (dark) {
    volumeSky.volumeKey.value.multiplyScalar(.30)
    volumeSky.volumeDome.value.multiplyScalar(.45)
  }
}

/** How a sprite reads them. at is the tile's own 0..1, sun points to the light in the sprite's frame: right, up, towards the lens. */
export const volumeGLSL = /* glsl */`
  uniform sampler2D volumeNear, volumeFar;
  // Light from one side (rgb is unused), as a share of an open white wall.
  float volumeLight(vec4 n, vec4 f, vec3 sun) {
    vec3 w = sun*sun;
    return (sun.x > 0. ? n.r : f.r)*w.x + (sun.y > 0. ? n.g : f.g)*w.y + (sun.z > 0. ? n.b : f.b)*w.z;
  }
  vec2 volumeTile(vec2 at, float index, vec2 grid) {
    index = floor(index + .5);
    return (vec2(mod(index,grid.x),floor(index/grid.x)) + clamp(at,.004,.996))/grid;
  }
`

function sheet(name: string, { cols, rows }: { cols: number, rows: number }, count = 2) {
  const target = new T.WebGLRenderTarget(cols * tile, rows * tile, { count, depthBuffer: false, generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter, magFilter: T.LinearFilter })
  target.textures.forEach((t, i) => { t.name = name + (i ? ', far light and heat' : ', near light and cover') })
  return target
}

/** The pictures. They are empty until bake() has run on the renderer that shows them. */
class Volumes {
  readonly fire = sheet('Fire', fireTiles)
  readonly puff = sheet('Dust', puffTiles)
  readonly spray = sheet('Water', sprayTiles, 1)
  /** The four fields themselves, for clouds that are walked through while the race runs (air-field.ts). */
  readonly noise = new T.WebGL3DRenderTarget(noiseSize, noiseSize, noiseSize, { depthBuffer: false, minFilter: T.LinearMipMapLinearFilter, magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping })
  private baked?: T.WebGLRenderer

  /** Once a visit: later calls return at once. */
  bake(r: T.WebGLRenderer) {
    if (this.baked === r) return
    this.baked = r
    const target = r.getRenderTarget(), clear = r.autoClear, { noise } = this
    const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>, defines = {}) => new FullScreenQuad(new T.ShaderMaterial({ glslVersion: T.GLSL3,
      vertexShader, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }))
    const field = pass(noiseShader, { slice: { value: 0 } })
    const at = { noise: { value: noise.texture }, corner: { value: new T.Vector2() }, size: { value: tile }, age: { value: 0 }, seed: { value: 0 } }
    const fire = pass(marchShader, at, { FIRE: 1 }), puff = pass(marchShader, at), spray = pass(sprayShader, at)
    r.autoClear = false
    try {
      for (let z = 0; z < noiseSize; z++) {
        (field.material as T.ShaderMaterial).uniforms.slice.value = z + .5
        r.setRenderTarget(noise, z)
        field.render(r)
      }
      // Three would make them for a flat picture.
      const gl = r.getContext() as WebGL2RenderingContext, kept = r.properties.get(noise.texture) as { __webglTexture: WebGLTexture }
      r.setRenderTarget(target)
      r.state.bindTexture(gl.TEXTURE_3D, kept.__webglTexture)
      gl.generateMipmap(gl.TEXTURE_3D)
      r.state.unbindTexture()
      for (const [sheet, quad, { cols, rows }] of [[this.fire, fire, fireTiles], [this.puff, puff, puffTiles], [this.spray, spray, sprayTiles]] as const) {
        const n = cols * rows
        sheet.scissorTest = true
        for (let i = 0; i < n; i++) {
          at.corner.value.set(i % cols * tile, Math.floor(i / cols) * tile)
          at.age.value = fireAge(i)
          at.seed.value = quad === fire ? 3 : i + 1
          sheet.viewport.set(at.corner.value.x, at.corner.value.y, tile, tile)
          sheet.scissor.copy(sheet.viewport)
          // One set of mipmaps, after the last tile.
          for (const t of sheet.textures) t.generateMipmaps = i === n - 1
          r.setRenderTarget(sheet)
          quad.render(r)
        }
        sheet.scissorTest = false
        sheet.viewport.set(0, 0, sheet.width, sheet.height)
      }
    } finally {
      r.setRenderTarget(target)
      r.autoClear = clear
      for (const quad of [field, fire, puff, spray]) { quad.material.dispose(); quad.dispose() }
    }
  }
}

/** The age a frame of the fire shows. The first moments get most of the frames. */
export const fireAge = (frame: number) => (frame / (fireTiles.cols * fireTiles.rows - 1)) ** 1.45
/** And the frame for an age. */
export const fireFrame = (age: number) => Math.min(1, Math.max(0, age)) ** (1 / 1.45) * (fireTiles.cols * fireTiles.rows - 1)

export const volumes = new Volumes()
