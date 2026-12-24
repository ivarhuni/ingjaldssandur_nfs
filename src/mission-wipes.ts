import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { LensLight } from './mission-lens'

// The valley's own ways of changing a scene. Each covers the picture at some
// point of its way (covered), and can stand there while a set is changed (hold).
// Soft ones (water, snow, dust, cloud, light) are one pass over the picture;
// solid ones (a bale, a door, a page) are models before the lens.

export const wipes = ['bale', 'door', 'page', 'wave', 'bubbles', 'snow', 'dust', 'cloud', 'aurora', 'flag', 'paint', 'fade', 'surface'] as const
export type Wipe = typeof wipes[number]
export const wipeSeconds: Record<Wipe, number> = { bale: 1.5, door: 2.3, page: 1.55, wave: 2.4, bubbles: 2.2, snow: 1.9, dust: 1.9, cloud: 1.9, aurora: 2.4, flag: 1.7, paint: 2.3, fade: .4, surface: .75 }

export interface WipePose {
  u: number, seconds: number, held: number, way: 1 | -1, aspect: number, size: T.Vector2, light: LensLight
  /** The picture that was there before, when it was kept. */
  still?: T.Texture
  /** The picture under it now. */
  live?: T.Texture
}
export interface WipeModel {
  readonly kind: Wipe
  readonly root: T.Group
  /** From here on nothing of the old picture shows, and here it can wait. */
  readonly covered: number
  readonly hold: number
  readonly solid: boolean
  readonly refracts: boolean
  /** Full-screen passes on the canvas, before and after the models. */
  readonly under?: FullScreenQuad
  readonly over?: FullScreenQuad
  pose(p: WipePose): void
  dispose(): void
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const smooth = (a: number, b: number, v: number) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u) }
const mix = (a: number, b: number, u: number) => a + (b - a) * u
/** Half the height of the picture, in metres, at a distance before the lens (theatreFov). */
const half = (at: number) => at * Math.tan(20 * Math.PI / 180)
export function lots(seed: number) {
  return () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) / 4294967296 }
}

// ---------- the soft ones ----------
// One tile of noise that repeats: broad, middle and fine billows, and white.
let billows: T.DataTexture | undefined
function noise() {
  if (billows) return billows
  const n = 256, data = new Uint8Array(n * n * 4), lot = lots(7)
  const lattice = (size: number) => Float32Array.from({ length: size * size }, lot)
  const read = (g: Float32Array, size: number, x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy)
    const at = (i: number, j: number) => g[(j % size) * size + i % size]
    return mix(mix(at(x0, y0), at(x0 + 1, y0), a), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), a), b)
  }
  const grids = [4, 8, 16, 32, 64, 128].map(size => [size, lattice(size)] as const)
  const fbm = (from: number, count: number, x: number, y: number) => {
    let sum = 0, all = 0
    for (let i = 0; i < count; i++) { const [size, g] = grids[Math.min(5, from + i)], w = .55 ** i; sum += w * read(g, size, x / n * size, y / n * size); all += w }
    return sum / all
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4
    data[i] = 255 * clamp((fbm(0, 5, x, y) - .5) * 1.7 + .5)
    data[i + 1] = 255 * clamp((fbm(2, 4, x, y) - .5) * 1.6 + .5)
    data[i + 2] = 255 * clamp(1 - Math.abs(fbm(1, 5, x, y) * 2 - 1) * 2.6)
    data[i + 3] = 255 * lot()
  }
  billows = new T.DataTexture(data, n, n)
  billows.wrapS = billows.wrapT = T.RepeatWrapping
  billows.minFilter = T.LinearMipmapLinearFilter
  billows.magFilter = T.LinearFilter
  billows.generateMipmaps = true
  billows.needsUpdate = true
  return billows
}

const head = /* glsl */`
  uniform sampler2D still, live, noise;
  uniform float kept, u, seconds, aspect, way;
  uniform vec3 sun, key, dome;
  varying vec2 at;
  float hash(vec2 p) { p = fract(p*vec2(123.34,456.21)); p += dot(p,p + 45.32); return fract(p.x*p.y); }
  // The old picture, still drifting a little, so that it never freezes.
  vec3 was(vec2 p) { return texture2D(still,(p - .5)*(1. - .05*u) + .5).rgb; }
  vec3 now(vec2 p) { return texture2D(live,p).rgb; }
  vec3 through(vec2 p, float old) { return mix(now(p),was(p),old*kept); }
`
// Every soft wipe writes: colour, how much of it, and how much of the old picture shows where it does not cover.
const tail = /* glsl */`
  void lay(vec3 colour, float cover, float old) {
    old *= kept;
    gl_FragColor = vec4(mix(was(at)*old,colour,cover),mix(old,1.,cover));
  }
`
const soft: Partial<Record<Wipe, { covered: number, hold: number, refracts?: boolean, body: string }>> = {
  // The sea climbs over the glass, stands there green and full of light, and runs off in rivers and drops.
  wave: { covered: .46, hold: .5, refracts: true, body: /* glsl */`
    float calm(vec2 p, float blur) { return texture2D(noise,p,blur).r; }
    void main() {
      vec2 p = vec2((at.x - .5)*aspect*way,at.y);
      float rising = step(u,.5), climb = smoothstep(.02,.44,u), fall = smoothstep(.54,.92,u);
      float swell = calm(vec2(p.x*.21 + seconds*.06,.31),2.), tongue = calm(vec2(p.x*.55 - seconds*.10,.77),1.6), tear = texture2D(noise,vec2(p.x*1.7 + seconds*.05,at.y*.35 - seconds*.25),.8).g;
      // Up: a front that leans, with tongues that run ahead. Off: it sinks, and leaves in rivers.
      float front = mix(-.40,1.45,climb*climb*(1.6 - .6*climb)) + .42*(swell - .5) + .24*(tongue - .5) + .10*sin(p.x*1.7 + .6) + .05*(tear - .5);
      float river = calm(vec2(p.x*.95,at.y*.07 - seconds*.02),1.4), left = mix(1.55,-.55,fall) + (river - .5)*1.5*fall + .25*(swell - .5) + .03*(tear - .5);
      float d = (rising > .5 ? front : left) - at.y, body = smoothstep(0.,.010,d);
      vec2 g = vec2(calm(p*.36 + vec2(seconds*.05,-seconds*.13),3.),calm(p*.36 + vec2(.37 - seconds*.04,.5 - seconds*.10),3.)) - .5;
      // Long smooth streaks up its face, as in every wave that stands.
      float streak = calm(vec2(p.x*.9 + g.x*.25 + .06*sin(d*4.),d*.16 - seconds*.07),1.6);
      vec2 bent = at + vec2(way*(g.x*.16 + (streak - .5)*.03),g.y*.10 + .09*exp(-d*16.))*body;
      vec3 seen = through(clamp(bent,0.,1.),rising);
      float bright = dot(key,vec3(.33)), sky = dot(dome,vec3(.33));
      // Nets of light: where two smooth swells cross.
      float net = 1. - abs(calm(p*.34 + g*.30 + vec2(seconds*.05,0.),2.2) - calm(p*.31 - g*.26 + vec2(.5,.2 - seconds*.06),2.2))*7.;
      net = pow(clamp(net,0.,1.),4.);
      float thin = exp(-max(0.,d)*2.3), up = clamp(at.y + .35*(swell - .5),0.,1.);
      vec3 water = mix(vec3(.010,.085,.125),vec3(.055,.36,.38),up*.62 + .30*streak)*(.45 + .75*sky) + thin*vec3(.07,.33,.27)*(.35 + .65*bright);
      water += net*vec3(.16,.34,.30)*bright*(.25 + .75*up);
      water += pow(clamp(streak*1.25 - .1,0.,1.),4.)*vec3(.10,.20,.19)*sky;
      float murk = clamp(d*(rising > .5 ? 1.9 : 1.1)*(rising > .5 ? climb + .25 : 1.15 - fall),0.,1.);
      murk = max(murk,smoothstep(.36,.45,u)*(1. - smoothstep(.55,.74,u)));
      vec3 c = mix(seen*vec3(.80,.98,.98) + net*.06*bright,water,murk*.97);
      // Foam: a thick white lip that breaks into lace, and the lace is dragged up the face.
      vec2 q = vec2(p.x*1.25 + g.x*.4,d*.8 - seconds*.12);
      float lace = 1. - abs(texture2D(noise,q,.6).r*2. - 1.)*2.3, froth = texture2D(noise,q*3.1 + 3.,.4).g;
      float lip = exp(-max(0.,d)*(rising > .5 ? 13. : 40.))*body;
      float foam = clamp(lip*1.9*(.55 + .75*froth),0.,1.);
      foam = max(foam,smoothstep(.30,.95,lace + .55*exp(-d*3.2))*exp(-d*1.7)*body*(rising > .5 ? .92 : .30*(1. - fall)));
      foam = max(foam,smoothstep(.62,.98,lace)*.16*murk);
      c = mix(c,vec3(.86,.94,.97)*(.50 + .32*sky + .26*bright)*(.86 + .20*froth),foam);
      // The sun on the wet face.
      float glint = pow(clamp(1. - abs(g.x*9. + sun.x*.5 + (streak - .5)*1.6),0.,1.),14.)*smoothstep(.02,.2,d)*(1. - foam);
      c += glint*vec3(1.,.97,.88)*bright*.30*(rising > .5 ? 1. : 1. - fall*.7);
      // Spray thrown ahead of the lip.
      float spray = 0.;
      if (rising > .5) for (int k = 0; k < 3; k++) {
        float size = 9. + 9.*float(k);
        vec2 s = vec2(p.x*size,(at.y - front)*size - seconds*(2.2 + float(k)) + 2.*sin(p.x*3. + float(k)*2.)), cell = floor(s);
        vec2 o = fract(s) - vec2(.25) - .5*vec2(hash(cell + 1.7),hash(cell + 8.3));
        float rad = .05 + .17*hash(cell + 4.4);
        spray = max(spray,(1. - smoothstep(rad*.6,rad,length(o)))*step(.55 + 1.5*max(0.,-d),hash(cell + float(k)*13.))*step(d,.01));
      }
      // Drops stay on the glass, and the last ones roll.
      float wet = smoothstep(.60,.74,u)*(1. - smoothstep(.90,1.,u)), drop = 0.;
      vec2 push = vec2(0.);
      if (wet > 0.) for (int k = 0; k < 2; k++) {
        float size = k == 0 ? 7. : 14.;
        vec2 r = vec2((at.x - .5)*aspect,at.y)*size;
        float lane = hash(vec2(floor(r.x),3.7 + float(k)));
        r.y += lane > .6 ? seconds*(lane - .5)*5. : 0.;
        vec2 cell = floor(r);
        float lot = hash(cell + float(k)*31.);
        vec2 c0 = vec2(hash(cell + 3.1),hash(cell + 7.7))*.5 + .25, o = fract(r) - c0;
        float rad = (.07 + .22*lot*lot)*step(.42,lot);
        float in_ = 1. - smoothstep(rad*.84,rad,length(o*vec2(1.,lane > .6 ? .62 : .85)));
        if (in_ > drop) { drop = in_; push = o/max(rad,.01); }
      }
      drop *= wet*(1. - body);
      vec3 bead = now(clamp(at - push*.06,0.,1.))*(.74 + .42*push.y + .12) + pow(clamp(1.1 - length(push - vec2(.35*sign(sun.x),.42))*1.5,0.,1.),3.)*bright*.8;
      float cover = max(max(body,drop),spray*.9);
      vec3 whole = body > .5 ? c : mix(bead,vec3(.90,.97,1.)*(.6 + .4*bright),spray);
      lay(whole,cover,rising);
    }` },
  // The lens goes through the surface, down (1) or up again (-1): the line of the water runs over the glass. Up, a few drops stay low on it.
  surface: { covered: 0, hold: 1, refracts: true, body: /* glsl */`
    void main() {
      float x = (at.x - .5)*aspect, t = smoothstep(0.,.62,u), run = way > 0. ? t : 1. - t;
      float line = mix(-.05,1.05,run) + .016*sin(x*4.1 + seconds*5.) + .009*sin(x*9.7 - seconds*7.), d = at.y - line;
      // Over the line is the air and under it the water. One of the two is the old picture.
      float air = smoothstep(-.0015,.0015,d), old = way > 0. ? air : 1. - air;
      float edge = exp(-d*d*9000.), lit = exp(-(d + .010)*(d + .010)*40000.);
      vec3 c = through(at,old);
      c = mix(c,vec3(.03,.17,.19)*(.4 + .6*dome),.62*edge) + lit*.22*key;
      float drop = 0.;
      vec2 push = vec2(0.);
      if (way < 0.) for (int k = 0; k < 10; k++) {
        vec2 lot = vec2(hash(vec2(float(k),1.3)),hash(vec2(float(k),7.1)));
        vec2 o = vec2(x - (lot.x - .5)*aspect*.94,at.y - .03 - .14*lot.y + .02*u);
        float rad = .007 + .013*hash(lot), inside = 1. - smoothstep(rad*.82,rad,length(o*vec2(1.,.84)));
        if (inside > drop) { drop = inside; push = o/rad; }
      }
      drop *= smoothstep(.12,.2,u)*(1. - smoothstep(.8,1.,u))*air;
      vec3 bead = now(clamp(at - push*.05,0.,1.))*(.86 + .34*push.y) + pow(clamp(1.1 - length(push - vec2(-.3,.42))*1.5,0.,1.),3.)*key*.5;
      lay(mix(c,bead,drop),max(max(edge,lit),drop),old);
    }` },
  // Nothing passes: the old picture goes over into the new one.
  fade: { covered: 1, hold: 1, body: /* glsl */`
    void main() { float old = (1. - smoothstep(0.,1.,u))*kept; gl_FragColor = vec4(was(at)*old,old); }` },
  // Under the surface: a cloud of air goes up past the glass.
  bubbles: { covered: .44, hold: .5, refracts: true, body: /* glsl */`
    void main() {
      vec2 p = vec2((at.x - .5)*aspect,at.y);
      float old = 1. - step(.5,u), swell = texture2D(noise,vec2(p.x*.3,seconds*.06)).r;
      float up = u < .5 ? mix(-.3,1.5,smoothstep(0.,.46,u)) - at.y : at.y - mix(-.45,1.3,smoothstep(.54,1.,u));
      float thick = clamp(up*1.7 + .8*(swell - .5),0.,1.), rim = 0., shine = 0.;
      vec2 push = vec2(0.);
      for (int k = 0; k < 4; k++) {
        float size = 3.2*pow(1.75,float(k));
        vec2 q = p*size + vec2(.35*sin(at.y*9. + float(k)*2.1 + seconds*3.),-seconds*(5.2 - .7*float(k))), cell = floor(q);
        float lot = hash(cell + float(k)*17.);
        vec2 c0 = vec2(hash(cell + 2.3),hash(cell + 9.1))*.44 + .28, o = fract(q) - c0;
        float rad = (.10 + .19*lot)*step(1. - thick*1.1,hash(cell + 5.5)), r = length(o)/max(.001,rad);
        if (r < 1. && rad > .02) {
          float edge = pow(r,5.);
          rim = max(rim,edge*(1. - smoothstep(.93,1.,r)));
          push = o/rad*(1. - .3*float(k));
          shine = max(shine,pow(clamp(1. - length(o/rad - vec2(-.38,.42))*1.7,0.,1.),2.));
        }
      }
      float full = smoothstep(.34,.44,u)*(1. - smoothstep(.56,.70,u));
      float fizz = texture2D(noise,p*2.6 - vec2(0.,seconds*1.4)).g*texture2D(noise,p*5.3 - vec2(.2,seconds*2.1)).g;
      vec3 deep = mix(vec3(.01,.12,.20),vec3(.09,.46,.52),at.y)*(.6 + .6*dome);
      vec3 seen = through(clamp(at - push*.05*thick,0.,1.),old);
      vec3 c = mix(seen,deep,.35*thick) ;
      c = mix(c,deep + fizz*vec3(.55,.85,.9)*1.2,clamp(thick*smoothstep(.10,.42,fizz + full*.9),0.,1.));
      c = mix(c,vec3(.75,.95,1.)*(.7 + .4*key),rim*.8*max(thick,.2)) + shine*key*.8;
      lay(c,clamp(max(thick*1.6,full),0.,1.),old);
    }` },
  snow: { covered: .45, hold: .5, body: /* glsl */`
    void main() {
      vec2 p = vec2((at.x - .5)*aspect*way,at.y);
      float old = 1. - step(.5,u), run = seconds*2.6;
      float edge = p.x + .32*p.y + .75*(texture2D(noise,vec2(p.x*.2 - run*.16,p.y*.42)).r - .5) + .28*(texture2D(noise,vec2(p.x*.7 - run*.5,p.y*1.3)).g - .5);
      float reach = aspect*.5 + .9, inn = mix(-reach,reach,smoothstep(0.,.47,u)) - edge, gone = edge - mix(-reach,reach,smoothstep(.53,1.,u));
      float c = clamp(smoothstep(-.5,.42,u < .5 ? inn : gone),0.,1.);
      float veil = texture2D(noise,vec2(p.x*.34 - run*.42,p.y*.95 + .06*sin(p.x*3. - run))).g, wisp = texture2D(noise,vec2(p.x*.9 - run*1.1,p.y*2.6)).b;
      float cover = clamp(c*1.5 - (1. - c)*(1. - veil)*1.4,0.,1.);
      float sky = dot(dome,vec3(.33)), bright = dot(key,vec3(.33));
      vec3 shade = mix(vec3(.58,.68,.82),vec3(.97,.98,1.),clamp(.25 + .9*veil + .3*(at.y - .5),0.,1.))*(.42 + .42*sky + .20*bright);
      shade += wisp*.10*bright;
      // Flakes that come at the glass, drawn out by their speed.
      float flake = 0.;
      for (int k = 0; k < 3; k++) {
        float size = 5. + 6.*float(k);
        vec2 q = vec2(p.x*size*.42 - run*(3.4 - .6*float(k)),p.y*size + run*(.7 - .2*float(k)) + .4*sin(p.x*2. + float(k))), cell = floor(q);
        vec2 o = fract(q) - vec2(.5,.25 + .5*hash(cell + 4.2));
        flake = max(flake,(1. - smoothstep(.02,.13,length(o*vec2(.42,1.))))*step(.62,hash(cell + float(k))));
      }
      float air = clamp(smoothstep(-.9,.1,u < .5 ? inn : gone),0.,1.);
      cover = max(cover,flake*air*.92);
      lay(mix(shade,vec3(.97,.985,1.)*(.60 + .42*bright),flake*.8),cover,old);
    }` },
  // What a lorry leaves behind it: billows with a lit side, grit, and a little sun through them.
  dust: { covered: .45, hold: .5, body: /* glsl */`
    float heap(vec2 q, float blur) {
      return texture2D(noise,q*.15 + vec2(-seconds*.13*way,seconds*.02),blur).r*.62 + texture2D(noise,q*.40 + vec2(-seconds*.25*way,seconds*.05),blur).r*.27 + texture2D(noise,q*1.1 + vec2(-seconds*.5*way,seconds*.10),blur).g*.11;
    }
    void main() {
      vec2 p = vec2((at.x - .5)*aspect,at.y);
      float old = 1. - step(.5,u), h = heap(p,.4), reach = aspect*.5 + .95;
      float x = p.x*way, tall = .50*(1. - at.y);
      float edge = u < .5 ? mix(-reach,reach,smoothstep(0.,.47,u)) - x + tall*.6 : x - mix(-reach,reach,smoothstep(.52,1.,u)) - tall*.4;
      float cover = smoothstep(.30,.66,h*.95 + edge*.95);
      // The side towards the sun is lit, and what lies deep between two billows is not.
      vec2 toward = normalize(vec2(sun.x,max(.25,sun.y)));
      float lit = clamp(.52 + (h - heap(p + toward*.16,1.6))*1.9 + (h - heap(p + toward*.05,.8))*1.3,0.,1.);
      float bright = dot(key,vec3(.33)), sky = dot(dome,vec3(.33));
      vec3 c = mix(vec3(.40,.325,.255),vec3(.87,.765,.625),lit*lit*(3. - 2.*lit))*(.30 + .30*sky + .40*bright)*(.80 + .28*at.y);
      c += pow(clamp(1. - length(p - vec2(sun.x*.7,.6 + sun.y*.4))*.75,0.,1.),2.)*bright*vec3(.22,.17,.10);
      float grit = 0.;
      for (int k = 0; k < 2; k++) {
        float size = 15. + 13.*float(k);
        vec2 q = vec2(p.x*size - way*seconds*(26. - 7.*float(k)),p.y*size + sin(p.x*5. + float(k)*3.)*.8 - seconds*3.), cell = floor(q);
        vec2 o = fract(q) - .3 - .4*vec2(hash(cell + 2.2),hash(cell + 6.1));
        float lot = hash(cell + float(k)*9.);
        grit = max(grit,(1. - smoothstep(.04 + .10*lot,.09 + .13*lot,length(o*vec2(.42,1.))))*step(.90,lot));
      }
      c = mix(c,vec3(.24,.19,.15)*(.5 + .5*bright),grit*.7);
      cover = max(cover,grit*smoothstep(-.35,.1,edge)*.9);
      lay(c,cover,old);
    }` },
  // Straight through a cloud: it opens from the middle.
  cloud: { covered: .44, hold: .5, body: /* glsl */`
    void main() {
      vec2 p = vec2((at.x - .5)*aspect,at.y - .48);
      float old = 1. - step(.5,u), r = length(p*vec2(.72,1.)), a = atan(p.y,p.x);
      float rush = log(r + .08)*.62 - seconds*.85;
      float h = texture2D(noise,vec2(a*.4774,rush)).r*.55 + texture2D(noise,vec2(a*1.1141 + .3,rush*1.9)).g*.30 + texture2D(noise,p*.8 + seconds*.07).g*.15;
      float inn = smoothstep(0.,.45,u), gone = smoothstep(.54,1.,u);
      float edge = u < .5 ? mix(-1.25,1.7,inn) - r*.55 : r - mix(-.45,1.55,gone);
      float cover = smoothstep(.30,.72,h*.8 + edge);
      float side = dot(p,normalize(sun.xy + .0001))*1.3, heart = smoothstep(.02,.34,r);
      // The middle is only light: far off there everything runs together.
      float lit = mix(1.,clamp(.66 + .30*side + 1.1*(h - .5),0.,1.),heart), sky = dot(dome,vec3(.33)), bright = dot(key,vec3(.33));
      vec3 c = mix(mix(vec3(sky),dome,.30)*vec3(.62,.69,.78),vec3(1.,.995,.98)*(.62 + .38*bright),lit);
      lay(c,cover,old);
    }` },
  // The northern lights are drawn across like the curtain of a theatre, and opened again.
  aurora: { covered: .45, hold: .5, body: /* glsl */`
    vec4 curtain(float x, float y, float s) {
      float fold = texture2D(noise,vec2(x*.11 + s,.17 + seconds*.018)).r*6.2832*2.2 + x*3.1;
      float lean = sin(fold), ray = texture2D(noise,vec2(x*1.9 + .05*lean + s*3.,seconds*.05)).g*.6 + texture2D(noise,vec2(x*5.3 + s,seconds*.09)).g*.4;
      float foot = .10 + .07*lean + .06*sin(x*2.3 + seconds*.8 + s*9.), up = y - foot;
      float hang = smoothstep(-.02,.05,up)*exp(-max(0.,up)*1.05), hem = exp(-abs(up)*26.);
      vec3 c = mix(vec3(.10,1.,.52),vec3(.42,.22,.98),smoothstep(.18,.85,up + .22*(ray - .5)));
      c = mix(c,vec3(1.,.24,.62),hem*.75);
      return vec4(c*(hang*(.30 + 1.35*ray*ray)*(.62 + .38*lean) + hem*.9*(.4 + ray)),clamp(hang*1.3 + hem,0.,1.));
    }
    void main() {
      float x = (at.x - .5)*aspect, old = 1. - step(.5,u), side = sign(x);
      float open = u < .5 ? 1. - smoothstep(0.,.45,u) : smoothstep(.54,1.,u);
      open = open*open*(3. - 2.*open);
      // Each half gathers its folds towards its own side.
      float room = aspect*.5 + .25, hemline = open*room*(1. + .10*sin(at.y*5. + seconds*1.4)) - .10*(1. - open);
      float into = abs(x) - hemline, cover = smoothstep(-.02,.10,into);
      float cloth = side*(aspect*.5 - (aspect*.5 - abs(x))/max(.16,1. - open*.86));
      vec4 a = curtain(cloth,at.y,.13), b = curtain(cloth*.7 + 4.,at.y*.92 + .05,.61);
      vec3 night = mix(vec3(.012,.030,.075),vec3(.03,.08,.16),at.y);
      float star = step(.9965,hash(floor(vec2(cloth,at.y)*210.)))*(.5 + .5*sin(seconds*7. + cloth*90.));
      vec3 c = night + a.rgb*1.15 + b.rgb*.55 + star*.8*(1. - a.a);
      float glow = exp(-abs(into)*7.)*(.35 + .65*texture2D(noise,vec2(at.y*.4,seconds*.13)).g);
      c += glow*vec3(.30,1.,.62)*.8;
      // Before the edge its light already lies on the picture.
      float halo = exp(-max(0.,-into)*5.)*.55*(1. - open*.4)*(1. - cover);
      lay(mix(vec3(.16,.95,.52)*1.05,c,clamp(cover/(cover + halo + .001),0.,1.)),max(cover,halo*.6),old);
    }` },
}

const flat = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy,0.,1.); }'
const laid = { depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const
const shared = () => ({ still: { value: null as T.Texture | null }, live: { value: null as T.Texture | null }, noise: { value: noise() as T.Texture }, kept: { value: 0 }, u: { value: 0 }, seconds: { value: 0 },
  aspect: { value: 1.6 }, way: { value: 1 }, sun: { value: new T.Vector3() }, key: { value: new T.Color() }, dome: { value: new T.Color() } })
type Shared = ReturnType<typeof shared>
function feed(u: Shared, p: WipePose) {
  u.still.value = p.still ?? null
  u.live.value = p.live ?? null
  u.kept.value = p.still ? 1 : 0
  u.u.value = p.u
  u.seconds.value = p.seconds % 400
  u.aspect.value = p.aspect
  u.way.value = p.way
  u.sun.value.copy(p.light.sun)
  u.key.value.copy(p.light.key)
  u.dome.value.copy(p.light.dome)
}
function softWipe(kind: Wipe): WipeModel {
  const { covered, hold, refracts = false, body } = soft[kind]!, uniforms = shared()
  const under = new FullScreenQuad(new T.ShaderMaterial({ ...laid, name: 'Wipe: ' + kind, uniforms, vertexShader: flat, fragmentShader: head + tail + body }))
  return { kind, root: new T.Group(), covered, hold, solid: false, refracts, under, pose: p => feed(uniforms, p), dispose() { under.material.dispose(); under.dispose() } }
}

/** The old picture on one side of an upright seam and the new one on the other, with the shadow of what hides the seam. */
function seamPass(name: string) {
  const uniforms = { ...shared(), seam: { value: new T.Vector3() }, shade: { value: new T.Vector4() } }
  const quad = new FullScreenQuad(new T.ShaderMaterial({ ...laid, name, uniforms, vertexShader: flat, fragmentShader: head + /* glsl */`
    uniform vec3 seam;  // x of the seam in half heights from the middle, which side is old, how much of the old shows at all
    uniform vec4 shade; // middle, width and strength of the shadow
    void main() {
      float x = (at.x - .5)*aspect*2., y = at.y*2. - 1.;
      float old = kept*(seam.y > 0. ? step(seam.x,x) : step(x,seam.x))*seam.z;
      float dark = shade.w*exp(-pow(length((vec2(x,y) - shade.xy)*vec2(1.,.55))/shade.z,2.4));
      gl_FragColor = vec4(was(at)*old*(1. - dark),mix(old,1.,dark));
    }` }))
  return { uniforms, quad }
}

// ---------- the solid ones ----------
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.anisotropy = 8
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
const picture = (t: T.Texture) => { t.colorSpace = T.SRGBColorSpace; return t }
const straw = ['#6f4e1f', '#8a6529', '#a67c35', '#c09546', '#d8b160', '#ecd08a', '#f6e4ae']

function hayFace(g: CanvasRenderingContext2D, bump: boolean) {
  const n = g.canvas.width, m = n / 2, lot = lots(41), turns = 15
  g.fillStyle = bump ? '#777' : '#a2783a'
  g.fillRect(0, 0, n, n)
  g.lineCap = 'round'
  // Dark between the layers of the roll.
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath()
    for (let i = 0; i <= turns * 90; i++) {
      const a = i / 90 * 2 * Math.PI, r = (a / (2 * Math.PI * turns)) * m * .985
      g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r)
    }
    g.strokeStyle = bump ? (pass ? '#222' : '#4a4a4a') : pass ? '#4e3714' : '#7d5a27'
    g.lineWidth = m / turns * (pass ? .16 : .42)
    g.stroke()
  }
  for (let i = 0; i < 15000; i++) {
    const r = m * Math.sqrt(lot()) * .985, a = lot() * Math.PI * 2, long = (.02 + .09 * lot()) * m / Math.max(r, m * .12), slip = (lot() - .5) * .10
    const layer = (r / m * turns - a / (2 * Math.PI) + 99) % 1
    const deep = Math.min(layer, 1 - layer) * 2
    const k = clamp(.15 + .75 * deep + .35 * (lot() - .5))
    g.strokeStyle = bump ? `rgb(${70 + 170 * k},${70 + 170 * k},${70 + 170 * k})` : straw[Math.floor(k * 6.99)]
    g.globalAlpha = .75
    g.lineWidth = .8 + 2.4 * lot()
    g.beginPath()
    for (let s = 0; s <= 4; s++) g.lineTo(m + Math.cos(a + long * s / 4) * r * (1 + slip * s / 4), m + Math.sin(a + long * s / 4) * r * (1 + slip * s / 4))
    g.stroke()
  }
  g.globalAlpha = 1
}
function haySide(g: CanvasRenderingContext2D, bump: boolean) {
  const { width: w, height: h } = g.canvas, lot = lots(97)
  g.fillStyle = bump ? '#666' : '#9d7436'
  g.fillRect(0, 0, w, h)
  g.lineCap = 'round'
  for (let i = 0; i < 9000; i++) {
    const x = lot() * w, y = lot() * h, k = clamp(lot() * .7 + .3 * Math.sin(y / h * 40 + x * .01) + .1), long = 12 + 60 * lot(), tilt = (lot() - .5) * .3
    g.strokeStyle = bump ? `rgb(${50 + 190 * k},${50 + 190 * k},${50 + 190 * k})` : straw[Math.floor(k * 6.99)]
    g.globalAlpha = .8
    g.lineWidth = .8 + 2.2 * lot()
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + long, y + long * tilt)
    g.stroke()
  }
  // The net that holds it.
  g.globalAlpha = bump ? .5 : .55
  g.strokeStyle = bump ? '#111' : '#f4f1e4'
  g.lineWidth = 1.6
  for (let y = 6; y < h; y += 19) { g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + (x / 32 % 2 ? 4 : -4)); g.stroke() }
  g.globalAlpha = 1
}

const flying = 260
/** Straws thrown off, worked out from the clock on the graphics card. */
function straws(seed: number) {
  const blade = new T.PlaneGeometry(1, 1), geometry = new T.InstancedBufferGeometry(), lot = lots(seed), a = new Float32Array(flying * 4), b = new Float32Array(flying * 4)
  geometry.setIndex(blade.index)
  geometry.setAttribute('position', blade.getAttribute('position'))
  for (let i = 0; i < flying * 4; i++) { a[i] = lot(); b[i] = lot() }
  geometry.setAttribute('lotA', new T.InstancedBufferAttribute(a, 4))
  geometry.setAttribute('lotB', new T.InstancedBufferAttribute(b, 4))
  geometry.instanceCount = flying
  const uniforms = { gone: { value: 0 }, path: { value: new T.Vector4() }, key: { value: new T.Color() }, dome: { value: new T.Color() } }
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ name: 'Straws before the lens', side: T.DoubleSide, transparent: true, uniforms, vertexShader: /* glsl */`
    uniform float gone; uniform vec4 path; // from x, metres a second, height, seconds it takes
    uniform vec3 key, dome; attribute vec4 lotA, lotB; varying vec3 c;
    void main() {
      float born = lotA.x*path.w, t = gone - born;
      if (t < 0. || t > 1.1) { gl_Position = vec4(2.,2.,2.,1.); return; }
      vec3 from = vec3(path.x + path.y*born + (lotA.y - .5)*.6,(lotA.z - .5)*path.z*2.,-3.1 + 1.1*(lotB.x - .5));
      vec3 v = vec3(path.y*(.35 + .5*lotB.y),(lotB.z - .35)*2.4,(lotB.w - .3)*1.4);
      vec3 p = from + v*(1. - exp(-1.6*t))/1.6 + vec3(0.,-1.3*t*t,0.);
      float spin = t*(6. + 14.*lotA.w) + lotB.x*30., roll = t*9.*lotB.z + lotA.y*20.;
      vec3 along = normalize(vec3(cos(spin),sin(spin)*cos(roll),sin(roll)*.6)), across = normalize(cross(along,vec3(.2,.3,1.)));
      p += along*position.x*(.10 + .22*lotA.w) + across*position.y*.011;
      c = mix(vec3(.42,.28,.10),vec3(.94,.78,.44),lotB.y)*(.34*dome + .62*key*(.45 + .55*abs(across.y)));
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
    }`, fragmentShader: 'varying vec3 c; void main() { gl_FragColor = vec4(c,1.); }' }))
  mesh.frustumCulled = false
  return { mesh, uniforms }
}

function baleWipe(): WipeModel {
  const root = new T.Group(), roll = new T.Group(), seam = seamPass('Wipe: behind the bale'), radius = 1.95, wide = 1.5
  const face = picture(canvas(1024, 1024, g => hayFace(g, false))), faceBump = canvas(512, 512, g => hayFace(g, true))
  const side = picture(canvas(1024, 256, g => haySide(g, false))), sideBump = canvas(1024, 256, g => haySide(g, true))
  side.repeat.set(5, 1)
  sideBump.repeat.set(5, 1)
  const solid = (map: T.Texture, bumpMap: T.Texture) => new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 5, roughness: .92, envMapIntensity: .5, transparent: true })
  const cylinder = new T.CylinderGeometry(radius, radius, wide, 96, 1).rotateX(Math.PI / 2)
  const materials = [solid(side, sideBump), solid(face, faceBump), solid(face, faceBump)]
  roll.add(new T.Mesh(cylinder, materials))
  // Ends that stick out all round, so that its edge is hay and not a circle.
  const lot = lots(5), bits = new T.InstancedMesh(new T.PlaneGeometry(1, .012).translate(.42, 0, 0), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .9, transparent: true }), 1500), at = new T.Object3D(), tint = new T.Color()
  for (let i = 0; i < 1500; i++) {
    const a = lot() * Math.PI * 2, r = radius * (.985 + .012 * lot())
    at.position.set(Math.cos(a) * r, Math.sin(a) * r, (lot() - .5) * wide * 1.02)
    at.rotation.set((lot() - .5) * 1.2, (lot() - .5) * 1.3, a + 1.25 * (lot() > .5 ? 1 : -1) * (.5 + .5 * lot()))
    at.scale.setScalar(.10 + .22 * lot() ** 2)
    at.updateMatrix()
    bits.setMatrixAt(i, at.matrix)
    bits.setColorAt(i, tint.set(straw[2 + Math.floor(lot() * 5)]))
  }
  roll.add(bits)
  const loose = straws(13)
  root.add(roll, loose.mesh)
  return { kind: 'bale', root, covered: .82, hold: .02, solid: true, refracts: false, under: seam.quad,
    pose(p) {
      const z = 4.6, h = half(z), reach = h * p.aspect + radius * 1.25, u = p.u, e = u * (1.12 - .12 * u)
      const x = p.way * mix(-reach, reach, e), bounce = Math.abs(Math.sin(u * Math.PI * 3)) * .07 * (1 - u)
      roll.position.set(x, -.10 + bounce, -z - .15)
      roll.rotation.set(.05, p.way * -.20, 0)
      roll.children.forEach(o => { o.rotation.z = -x / radius * 1.15 })
      feed(seam.uniforms, p)
      // What it has not reached yet is old.
      seam.uniforms.seam.value.set(x / h, p.way, 1)
      seam.uniforms.shade.value.set(x / h + p.way * .10, -.35, radius / h * 1.32, .62)
      const speed = 2 * reach / wipeSeconds.bale
      loose.uniforms.gone.value = u * wipeSeconds.bale
      loose.uniforms.path.value.set(-p.way * reach, p.way * speed, h, wipeSeconds.bale)
      loose.uniforms.key.value.copy(p.light.key)
      loose.uniforms.dome.value.copy(p.light.dome)
    },
    dispose() { release(root); seam.quad.material.dispose(); seam.quad.dispose(); for (const t of [face, faceBump, side, sideBump]) t.dispose() } }
}

function planks(g: CanvasRenderingContext2D, bump: boolean) {
  const { width: w, height: h } = g.canvas, lot = lots(23), n = 5, wide = w / n
  for (let i = 0; i < n; i++) {
    const x = i * wide, tone = .82 + .3 * lot()
    g.fillStyle = bump ? '#a8a8a8' : `rgb(${148 * tone},${38 * tone},${28 * tone})`
    g.fillRect(x, 0, wide, h)
    for (let k = 0; k < 420; k++) {
      const gx = x + lot() * wide, y = lot() * h, long = 60 + 420 * lot(), l = lot()
      g.strokeStyle = bump ? `rgba(${l > .5 ? 235 : 60},${l > .5 ? 235 : 60},${l > .5 ? 235 : 60},.20)` : l > .55 ? `rgba(214,92,66,${.05 + .12 * lot()})` : `rgba(56,12,10,${.06 + .18 * lot()})`
      g.lineWidth = .8 + 2.6 * lot()
      g.beginPath()
      g.moveTo(gx, y)
      g.bezierCurveTo(gx + 5 * (lot() - .5), y + long * .3, gx + 9 * (lot() - .5), y + long * .6, gx + 6 * (lot() - .5), y + long)
      g.stroke()
    }
    // Where weather has taken the paint, and the knots.
    for (let k = 0; k < 90; k++) {
      const px = x + lot() * wide, py = h * (lot() ** .4), rx = .6 + 2.4 * lot() ** 2, ry = 5 + 46 * lot() ** 2
      g.fillStyle = bump ? 'rgba(70,70,70,.4)' : `rgba(${150 + 34 * lot()},${118 + 26 * lot()},92,${.12 + .38 * lot()})`
      g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, 7); g.fill()
    }
    for (let k = 0; k < 3; k++) {
      const px = x + wide * (.2 + .6 * lot()), py = lot() * h
      g.strokeStyle = bump ? '#333' : 'rgba(48,14,10,.75)'
      for (let r = 2; r < 15; r += 3) { g.lineWidth = 1.5; g.beginPath(); g.ellipse(px, py, r * .7, r, 0, 0, 7); g.stroke() }
    }
    g.fillStyle = bump ? '#000' : '#1a0706'
    g.fillRect(x - 3, 0, 6, h)
  }
}
function doorWipe(): WipeModel {
  const root = new T.Group(), dim = seamPass('Wipe: between the doors'), z = 3.4, h = half(z) * 1.16
  const map = picture(canvas(1024, 1024, g => planks(g, false))), bumpMap = canvas(1024, 1024, g => planks(g, true))
  const wood = new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 4, roughness: .78, envMapIntensity: .6, transparent: true })
  const beam = new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 4, color: 0xffeade, roughness: .74, envMapIntensity: .6, transparent: true })
  const iron = new T.MeshStandardMaterial({ color: 0x23262b, metalness: .85, roughness: .48, transparent: true })
  const box = new T.BoxGeometry(1, 1, 1), stud = new T.SphereGeometry(.028, 12, 8), ring = new T.TorusGeometry(.13, .022, 10, 28)
  const leaves = ([1, -1] as const).map(side => {
    const hinge = new T.Group(), leaf = new T.Group(), part = (m: T.Material, x: number, y: number, zed: number, sx: number, sy: number, sz: number, turn = 0) => {
      const b = new T.Mesh(box, m)
      b.position.set(x, y, zed)
      b.scale.set(sx, sy, sz)
      b.rotation.z = turn
      leaf.add(b)
    }
    // Built one metre wide and two high, hung on its outer edge, and stretched to the picture.
    part(wood, .5, 0, 0, 1, 2, .06)
    for (const y of [-.78, 0, .78]) part(beam, .5, y, .052, .985, .15, .045)
    const cross = Math.atan2(.63, .80)
    for (const y of [-.39, .39]) part(beam, .5, y, .046, 1.03, .12, .038, y > 0 ? cross : -cross)
    for (const y of [-.78, .78]) {
      part(iron, .34, y, .082, .68, .055, .016)
      for (const x of [.08, .26, .44, .62]) { const s = new T.Mesh(stud, iron); s.position.set(x, y, .092); leaf.add(s) }
    }
    const pull = new T.Mesh(ring, iron)
    pull.position.set(.88, -.10, .11)
    leaf.add(pull)
    leaf.scale.x = side
    hinge.add(leaf)
    root.add(hinge)
    return { side, hinge, leaf, pull }
  })
  for (const m of [wood, beam, iron]) m.side = T.DoubleSide
  const puffs = shared(), over = new FullScreenQuad(new T.ShaderMaterial({ ...laid, name: 'Wipe: dust of the doors', uniforms: puffs, vertexShader: flat, fragmentShader: head + /* glsl */`
    void main() {
      float x = (at.x - .5)*aspect, y = at.y - .5, t = (u - .37)*2.3;
      if (t < 0. || t > 1.1) discard;
      float n = texture2D(noise,vec2(abs(x)*.5 - t*.3 + .1*y,at.y*.5 + .2*x - t*.2),1.).r*.65 + texture2D(noise,vec2(abs(x)*1.4 - t*.6 + .3*y,at.y*1.4 + .6*x - t*.4),.6).g*.35;
      float wide = .05 + .95*(1. - exp(-3.2*t)), jet = exp(-pow(abs(x)/wide,2.)*2.4)*exp(-2.6*t)*smoothstep(0.,.03,t);
      float foot = exp(-(at.y)*3.2)*exp(-1.7*t)*smoothstep(0.,.05,t);
      float a = clamp((jet*1.25 + foot)*smoothstep(.22,.75,n + .35*jet),0.,.92);
      vec3 c = vec3(.80,.70,.56)*(.34*dome + .62*key*(.55 + .6*n));
      gl_FragColor = vec4(c*a,a);
    }` }))
  return { kind: 'door', root, covered: .38, hold: .47, solid: true, refracts: false, under: dim.quad, over,
    pose(p) {
      const w = h * p.aspect * 1.02, { u } = p
      // They fall shut with their own weight, knock, and are thrown open into the new place.
      const shut = u < .36 ? 1 - (u / .36) ** 2.3 : 0, knock = u >= .36 && u < .5 ? Math.exp(-(u - .36) * 46) * Math.abs(Math.sin((u - .36) * 62)) * .06 : 0
      const open = u > .5 ? ((u - .5) / .5) : 0, wideOpen = 1 - (1 - open) ** 2.4
      const slam = u >= .36 ? Math.exp(-(u - .36) * 26) : 0, shake = slam * .035
      root.position.set(Math.sin(p.seconds * 97) * shake, Math.cos(p.seconds * 83) * shake, -z + 1.9 * wideOpen ** 1.5)
      for (const { side, hinge, leaf, pull } of leaves) {
        hinge.position.set(-side * w, 0, 0)
        hinge.rotation.y = side * (-(shut * 1.72) - knock + wideOpen * 1.86)
        leaf.scale.set(side * w, h, 1)
        pull.scale.set(1 / w * 1.1, 1 / h * 1.1, 1.1)
        pull.rotation.x = -.25 * slam - .5 * open
      }
      feed(dim.uniforms, p)
      dim.uniforms.seam.value.set(-99, 1, u < .37 ? 1 : 0)
      // Between closing doors it gets dark; the new place is lit as they open.
      dim.uniforms.shade.value.set(0, 0, 9, u < .4 ? smooth(.10, .36, u) * .55 : (1 - smooth(.5, .78, u)) * .5)
      feed(puffs, p)
    },
    dispose() { release(root); map.dispose(); bumpMap.dispose(); for (const q of [dim.quad, over]) { q.material.dispose(); q.dispose() } } }
}

/** Paper with what a child drew on it. */
function sheetBack(g: CanvasRenderingContext2D) {
  const { width: w, height: h } = g.canvas, lot = lots(3)
  g.fillStyle = '#f6ecd2'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${120 + 60 * lot()},${96 + 40 * lot()},60,${.02 + .05 * lot()})`; g.fillRect(lot() * w, lot() * h, 2 + 14 * lot(), 1 + lot()) }
  const wobble = (colour: string, width: number, ...points: [number, number][]) => {
    g.strokeStyle = colour
    g.lineWidth = width
    g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    points.forEach(([x, y], i) => { const a = x * w + 5 * (lot() - .5), b = y * h + 5 * (lot() - .5); if (i) g.lineTo(a, b); else g.moveTo(a, b) })
    g.stroke()
  }
  const round = (colour: string, width: number, x: number, y: number, rx: number, ry: number) => wobble(colour, width, ...Array.from({ length: 24 }, (_, i): [number, number] => [x + Math.cos(i / 22 * 6.5) * rx, y + Math.sin(i / 22 * 6.5) * ry]))
  // A hill, a sun, a black ewe and a red car with two in it.
  wobble('#4c9a4a', 9, [.03, .80], [.16, .74], [.30, .78], [.46, .71], [.62, .77], [.80, .72], [.97, .78])
  round('#f0a81c', 9, .82, .22, .06, .10)
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; wobble('#f0a81c', 7, [.82 + Math.cos(a) * .08, .22 + Math.sin(a) * .13], [.82 + Math.cos(a) * .115, .22 + Math.sin(a) * .19]) }
  round('#272a35', 11, .26, .54, .085, .10)
  round('#272a35', 11, .365, .47, .03, .055)
  for (const x of [.21, .245, .285, .315]) wobble('#272a35', 9, [x, .64], [x, .73])
  wobble('#c3271f', 12, [.52, .66], [.52, .57], [.58, .55], [.625, .44], [.74, .44], [.78, .56], [.84, .58], [.84, .66], [.52, .66])
  round('#272a35', 11, .59, .68, .032, .052)
  round('#272a35', 11, .775, .68, .032, .052)
  round('#24508f', 7, .655, .50, .018, .032)
  round('#24508f', 7, .715, .50, .018, .032)
}
function pageWipe(): WipeModel {
  const root = new T.Group(), uniforms = { ...shared(), back: { value: null as T.Texture | null }, curl: { value: new T.Vector4() } }
  const back = picture(canvas(1024, 640, sheetBack))
  uniforms.back.value = back
  const grid = new T.PlaneGeometry(2, 2, 120, 40)
  // It curls round a leaning cylinder that runs from right to left; its front is the old picture itself.
  const sheet = new T.Mesh(grid, new T.ShaderMaterial({ name: 'Wipe: the page', side: T.DoubleSide, transparent: true, uniforms, vertexShader: /* glsl */`
    uniform vec4 curl; uniform float aspect; varying vec2 at; varying vec3 n; varying float up;
    void main() {
      at = uv;
      vec2 p = position.xy*vec2(aspect,1.), dir = normalize(vec2(1.,curl.z)), side = vec2(-dir.y,dir.x);
      float R = curl.y, s = dot(p,dir), t = dot(p,side), over = s - curl.x;
      float z = 0.; n = vec3(0.,0.,1.);
      if (over > 0.) {
        float a = over/R, stop = 3.05;
        if (a < stop) { s = curl.x + R*sin(a); z = R*(1. - cos(a)); n = vec3(-dir*sin(a),cos(a)); }
        else { float rest = over - stop*R; s = curl.x + R*sin(stop) + rest*cos(stop); z = R*(1. - cos(stop)) + rest*sin(stop); n = vec3(-dir*sin(stop),cos(stop)); }
      }
      up = z;
      p = dir*s + side*t;
      // Two units high at the distance where the picture is two units high.
      gl_Position = projectionMatrix*viewMatrix*vec4(p,z - 2.7474774,1.);
    }`, fragmentShader: /* glsl */`
    uniform sampler2D still, back; uniform float kept, u, aspect; uniform vec3 sun, key, dome; uniform vec4 curl;
    varying vec2 at; varying vec3 n; varying float up;
    vec3 toDisplay(vec3 c) { return mix(pow(max(c,0.),vec3(.41666))*1.055 - .055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308)))); }
    void main() {
      vec3 m = normalize(n), l = normalize(vec3(sun.x*.6 + .15,.55,.9));
      bool front = gl_FrontFacing;
      float lit = .50 + .55*clamp(dot(front ? m : -m,l),0.,1.);
      vec3 c;
      if (front) { c = texture2D(still,at).rgb*mix(1.,lit,clamp(up*6.,0.,1.)); }
      else {
        vec3 paper = toDisplay(texture2D(back,vec2(1. - at.x,at.y)).rgb);
        c = paper*lit*(.62 + .30*dome + .16*key);
        // The picture shines through a little.
        c = mix(c,texture2D(still,at).rgb,.10);
        float shine = pow(clamp(dot(reflect(-l,-m),vec3(0.,0.,1.)),0.,1.),18.);
        c += shine*.18*key;
      }
      gl_FragColor = vec4(c,1.);
    }` }))
  sheet.frustumCulled = false
  root.add(sheet)
  const shade = { ...shared(), curl: uniforms.curl }
  const under = new FullScreenQuad(new T.ShaderMaterial({ ...laid, name: 'Wipe: shadow of the page', uniforms: shade, vertexShader: flat, fragmentShader: head + /* glsl */`
    uniform vec4 curl;
    void main() {
      vec2 p = (at*2. - 1.)*vec2(aspect,1.), dir = normalize(vec2(1.,curl.z));
      float over = dot(p,dir) - curl.x, dark = .62*exp(-max(0.,over - curl.y*.8)*(1.7 + 1.4*u))*step(0.,over)*curl.w;
      gl_FragColor = vec4(0.,0.,0.,dark);
    }` }))
  return { kind: 'page', root, covered: .86, hold: .02, solid: true, refracts: false, under,
    pose(p) {
      feed(uniforms, p)
      feed(shade, p)
      const e = p.u < 1 ? p.u ** 1.35 * (1.7 - .7 * p.u) : 1, reach = p.aspect + .6
      uniforms.curl.value.set(mix(reach, -reach - 1.35, e), mix(.20, .52, smooth(0, .6, p.u)), mix(.42, .10, e), smooth(0, .12, p.u))
      sheet.visible = !!p.still
    },
    dispose() { release(root); back.dispose(); under.material.dispose(); under.dispose() } }
}

function release(root: T.Object3D) {
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    o.geometry.dispose()
    for (const m of [o.material].flat() as T.Material[]) m.dispose()
  })
}

// ---------- cloth and paint ----------
function flagWipe(): WipeModel {
  const root = new T.Group(), uniforms = shared()
  const under = new FullScreenQuad(new T.ShaderMaterial({ ...laid, name: 'Wipe: behind the flag', uniforms, vertexShader: flat, fragmentShader: head + /* glsl */`
    void main() { float old = kept*(1. - step(.5,u)); gl_FragColor = vec4(was(at)*old,old); }` }))
  const cloth = new T.Mesh(new T.PlaneGeometry(1, 1, 150, 70), new T.ShaderMaterial({ name: 'Wipe: the chequered flag', side: T.DoubleSide, transparent: true, uniforms, vertexShader: /* glsl */`
    uniform float u, seconds, aspect, way; varying vec2 at; varying vec3 n; varying float fold;
    float wave(vec2 q) { return .17*sin(q.x*3.3 - seconds*9. + q.y*1.2) + .09*sin(q.x*7.1 - seconds*14. - q.y*2.6) + .05*sin(q.y*6. + seconds*7. + q.x*2.); }
    void main() {
      at = uv;
      vec2 q = vec2(position.x*4.6,position.y*3.3);
      float e = .0125, w = wave(q);
      n = normalize(vec3(w - wave(q + vec2(e,0.)),w - wave(q + vec2(0.,e)),e));
      fold = w;
      vec3 p = vec3(q,w - 2.9);
      p.y += .22*sin(q.x*1.6 - seconds*6.);
      float across = mix(-1.,1.,u);
      p.x = p.x*way + way*across*(1.06*aspect + 2.5);
      p.x += p.y*.22*way;
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
    }`, fragmentShader: /* glsl */`
    uniform vec3 sun, key, dome; varying vec2 at; varying vec3 n; varying float fold;
    void main() {
      vec2 q = at*vec2(14.,10.), f = abs(fract(q) - .5);
      float check = mod(floor(q.x) + floor(q.y),2.), weave = .94 + .06*sin(at.x*2600.)*sin(at.y*1900.);
      vec3 m = normalize(n); if (!gl_FrontFacing) m = -m;
      vec3 l = normalize(vec3(sun.x*.8,.6,.75));
      float lit = clamp(dot(m,l),0.,1.), back = clamp(-dot(m,l),0.,1.);
      vec3 c = mix(vec3(.035,.04,.055),vec3(.93,.93,.90),check)*weave;
      c = c*(.30 + .30*dome + .62*key*lit + .18*key*back)*(.78 + .9*fold);
      c += pow(clamp(dot(reflect(-l,m),vec3(0.,0.,1.)),0.,1.),24.)*.14*key;
      gl_FragColor = vec4(c,1.);
    }` }))
  cloth.frustumCulled = false
  root.add(cloth)
  return { kind: 'flag', root, covered: .5, hold: .5, solid: true, refracts: false, under, pose: p => feed(uniforms, p),
    dispose() { release(root); under.material.dispose(); under.dispose() } }
}

// A roller paints the picture shut in three strokes; then the paint runs off it.
soft.paint = { covered: .47, hold: .5, body: /* glsl */`
  uniform vec3 paint;
  void main() {
    vec2 p = vec2((at.x - .5)*aspect,at.y);
    float old = 1. - step(.5,u), cover = 0., wet = 0., ridge = 0., tall = 1./3.;
    float nap = texture2D(noise,vec2(at.x*3.2,at.y*9.)).g, fine = texture2D(noise,vec2(at.x*9.,at.y*21.)).g;
    if (u < .5) {
      for (int k = 0; k < 3; k++) {
        float t = clamp((u - .02 - .145*float(k))/.16,0.,1.), dir = mod(float(k),2.) < .5 ? 1. : -1.;
        float mid = 1. - tall*(float(k) + .5), inside = tall*.56 - abs(at.y - mid) - .012*(nap - .5);
        float x = dir*p.x, head_ = mix(-aspect*.5 - .1,aspect*.5 + .25,t*t*(3. - 2.*t));
        float laid_ = smoothstep(0.,.012,inside)*smoothstep(0.,.02,head_ - x + .06*(nap - .5)*smoothstep(.9,1.,t + .6));
        // Dry at the end of a stroke: the nap skips.
        cover = max(cover,laid_);
        wet = max(wet,laid_*exp(-(head_ - x)*3.2)*step(t,.999));
        ridge = max(ridge,laid_*exp(-abs(inside)*60.));
      }
    } else {
      float run = texture2D(noise,vec2(p.x*1.6,.37)).g, thin = texture2D(noise,vec2(p.x*6.1,.81)).g, t = smoothstep(.52,1.,u);
      float edge = mix(1.35,-.75,t*t*(1.8 - .8*t)) + (run - .5)*1.25*t + (thin - .5)*.32*t;
      cover = smoothstep(0.,.008,edge - at.y);
      ridge = exp(-abs(edge - at.y)*42.)*cover;
      wet = .35 + ridge;
    }
    float e = .003, bump = (nap - texture2D(noise,vec2(at.x*3.2 + e*3.,at.y*9. + e*9.)).g)*.9 + (fine - .5)*.35;
    float lit = clamp(.86 + bump*.55 + ridge*.25,0.,1.4);
    vec3 c = paint*lit*(.42 + .28*dome + .42*key);
    c += (pow(clamp(.5 + bump + .5*ridge,0.,1.),7.)*.45 + wet*.10)*key;
    lay(c,cover,old);
  }` }
const barnRed = new T.Color(.62, .085, .06)

export function makeWipe(kind: Wipe): WipeModel {
  switch (kind) {
    case 'bale': return baleWipe()
    case 'door': return doorWipe()
    case 'page': return pageWipe()
    case 'flag': return flagWipe()
    default: {
      const model = softWipe(kind)
      if (kind === 'paint') (model.under!.material as T.ShaderMaterial).uniforms.paint = { value: barnRed }
      return model
    }
  }
}
