import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// One tile of four fields without a seam, for everything that lies on a surface:
// red clouds, green cushions (round heaps that grow into each other), blue what
// rain has drawn downwards, alpha fine grain. Drawn once on the graphics card.
const size = 512
const shader = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  float hash(vec2 p, vec2 n, float s) { p = mod(p, n); vec3 q = fract(vec3(p.xyx + s*17.13)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float noise(vec2 at, vec2 n, float s) { vec2 p = at*n, i = floor(p), f = p - i; f = f*f*f*(f*(6.*f - 15.) + 10.);
    return mix(mix(hash(i,n,s),hash(i + vec2(1,0),n,s),f.x),mix(hash(i + vec2(0,1),n,s),hash(i + vec2(1,1),n,s),f.x),f.y); }
  float cloud(vec2 at, vec2 n, float s, float fade) { float sum = 0., w = 1., all = 0.; for (int i = 0; i < 6; i++) { sum += w*noise(at,n,s + float(i)); all += w; w *= fade; n *= 2.; } return sum/all; }
  float spread(float x, float mid, float wide) { return clamp(.5 + (x - mid)*wide,0.,1.); }
  // Round heaps on scattered middles that grow into each other: soft valleys, no cracks.
  float heaps(vec2 at, float n, float s) { vec2 p = at*n, i = floor(p), f = p - i; float sum = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(x,y), o = c + .15 + .7*vec2(hash(i + c,vec2(n),s),hash(i + c,vec2(n),s + 5.)) - f; sum += exp(-9.*dot(o,o)); }
    return spread(1. + log(sum)/9.,.924,4.2); }
  void main() {
    vec2 at = vUv, bend = vec2(cloud(at,vec2(5.),40.,.5),cloud(at,vec2(5.),50.,.5)) - .5;
    float clouds = spread(cloud(at,vec2(4.),1.,.58),.5,2.7);
    float cushions = spread(.46*heaps(at + bend*.10,9.,3.) + .32*heaps(at + bend*.05,23.,8.) + .22*heaps(at,61.,13.),.5,1.5);
    float drawn = spread(.6*cloud(at + vec2(bend.x*.03,0.),vec2(24.,1.),21.,.62) + .4*cloud(at,vec2(60.,2.),31.,.6),.5,2.6);
    float grain = spread(.5*noise(at,vec2(128.),60.) + .5*noise(at,vec2(256.),61.),.5,1.4);
    gl_FragColor = vec4(clouds,cushions,drawn,grain);
  }
`
class CoatTile {
  readonly target = new T.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipMapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4 })
  private baked?: T.WebGLRenderer
  get map() { return this.target.texture }
  bake(r: T.WebGLRenderer) {
    if (this.baked === r) return
    this.baked = r
    const quad = new FullScreenQuad(new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: shader, depthTest: false, depthWrite: false, toneMapped: false }))
    r.setRenderTarget(this.target)
    quad.render(r)
    quad.material.dispose()
    quad.dispose()
  }
}
export const coatTile = new CoatTile()
