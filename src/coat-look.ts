import * as T from 'three'
import { coatTile } from './coat-tile'

// How a coat looks on whatever wears it. The finish below keeps its own shader, a wall, a
// lacquered door or a fleece alike: just before it is lit, what lies on it takes over its
// colour, roughness and slope. So dirt has thickness, wet walls shine and foam stands out.

export interface Dirt {
  /** Its two colours: in the hollows and on the heaps. */
  a: number, b: number
  /** How much of the surface below it hides where it lies thick. */
  cover: number
  rough: number
  /** Metres it stands out. */
  relief: number
  /** Tiles to the metre. */
  scale: number
  /** How soft its torn edge is. */
  soft: number
  /** What tears it: clouds, cushions, drawn by rain, grain (coat-tile.ts). They add up to 1. */
  torn: readonly [number, number, number, number]
}
/** What lies on things in the valley. Take one and change what you need: {...dirts.mud, a: 0x...}. */
export const dirts = {
  /** A winter of salt, soot and road dust on a wall, drawn down by rain. */
  storm: { a: 0x67645a, b: 0x989386, cover: .93, rough: .95, relief: .0012, scale: .42, soft: .32, torn: [.47, .06, .42, .05] },
  algae: { a: 0x3f5428, b: 0x6f7f3a, cover: .92, rough: .9, relief: .002, scale: .5, soft: .22, torn: [.45, .15, .35, .05] },
  moss: { a: 0x3a4c18, b: 0x8aa23c, cover: 1, rough: 1, relief: .020, scale: .8, soft: .12, torn: [.44, .46, 0, .10] },
  mud: { a: 0x2f2318, b: 0x6a5540, cover: 1, rough: .93, relief: .014, scale: .9, soft: .09, torn: [.42, .46, .02, .10] },
  dung: { a: 0x2b2a14, b: 0x5d5a2c, cover: 1, rough: .75, relief: .012, scale: 1.1, soft: .08, torn: [.40, .50, 0, .10] },
  dust: { a: 0x8d8069, b: 0xb3a68c, cover: .82, rough: 1, relief: 0, scale: .7, soft: .45, torn: [.5, 0, .3, .2] },
  droppings: { a: 0xdedbcb, b: 0xf6f4ea, cover: 1, rough: .8, relief: .004, scale: .9, soft: .06, torn: [.45, .20, .30, .05] },
  soot: { a: 0x0d0c0b, b: 0x2a2724, cover: .95, rough: 1, relief: 0, scale: .6, soft: .4, torn: [.6, 0, .3, .1] },
  rust: { a: 0x5b2410, b: 0xa85a26, cover: .96, rough: .95, relief: .002, scale: 1.2, soft: .16, torn: [.45, .20, .10, .25] },
  flaking: { a: 0xb9b2a0, b: 0xe2dccb, cover: 1, rough: .7, relief: .003, scale: .9, soft: .03, torn: [.30, .60, 0, .10] },
  snow: { a: 0xdfe8f2, b: 0xffffff, cover: 1, rough: .85, relief: .05, scale: .35, soft: .12, torn: [.75, .10, 0, .15] },
} as const satisfies Record<string, Dirt>
export const noDirt: Dirt = { a: 0, b: 0, cover: 0, rough: 1, relief: 0, scale: 1, soft: .2, torn: [1, 0, 0, 0] }

/** The numbers one coat shares with everything that wears it. */
export function coatUniforms(dirt: readonly Dirt[], metres: number, silt: number) {
  const row = (k: number) => dirt[k] ?? noDirt, c = new T.Color()
  const four = (of: (d: Dirt) => T.Vector4) => ({ value: [0, 1, 2, 3].map(k => of(row(k))) })
  return {
    coatMap: { value: null as T.Texture | null }, coatPaint: { value: null as T.Texture | null }, coatFilm: { value: null as T.Texture | null }, coatPlace: { value: null as T.Texture | null },
    coatTile: { value: coatTile.map },
    coatA: four(d => { c.setHex(d.a); return new T.Vector4(c.r, c.g, c.b, d.cover) }),
    coatB: four(d => { c.setHex(d.b); return new T.Vector4(c.r, c.g, c.b, d.rough) }),
    coatC: four(d => new T.Vector4(d.relief, d.scale, d.soft, 0)),
    coatW: four(d => new T.Vector4(...d.torn)),
    coatWide: { value: metres },
    coatNow: { value: 0 },
    coatSilt: { value: new T.Color(silt) },
    /** A ring of light that runs over a part when it is done: its middle at rest and how far it has come. */
    coatRing: { value: new T.Vector4(0, 0, 0, -1) },
    /** Which part shines, how strongly it glitters, which part is asked for, how strongly what is left there glows. */
    coatLit: { value: new T.Vector4(-1, 0, -1, 0) },
    /** The lines of the paint and where a wet brush has been: rough, relief. */
    coatPaintHow: { value: new T.Vector2(.38, .0015) },
  }
}
export type CoatUniforms = ReturnType<typeof coatUniforms>

const head = /* glsl */`
  varying vec3 coatV;
  uniform sampler2D coatMap, coatPaint, coatFilm, coatPlace, coatTile;
  uniform vec4 coatA[4], coatB[4], coatC[4], coatW[4], coatRing, coatLit;
  uniform float coatWide, coatNow;
  uniform vec3 coatSilt;
  uniform vec2 coatPaintHow;
  // How thick each kind lies at a place of the square, and how high all of it stands.
  float coatHeap(vec2 at, vec2 dx, vec2 dy, out vec4 cover, out vec4 grade, out vec4 film, out float foam) {
    vec4 m = textureGrad(coatMap,at,dx,dy);
    vec2 q = at*coatWide, qx = dx*coatWide, qy = dy*coatWide;
    float high = 0.;
    cover = grade = vec4(0.);
    for (int k = 0; k < 4; k++) if (m[k] > .004 && coatA[k].a > 0.) {
      vec4 c = coatC[k];
      float n = dot(textureGrad(coatTile,q*c.y + float(k)*.37,qx*c.y,qy*c.y),coatW[k]);
      cover[k] = smoothstep(n - c.z,n + c.z,m[k]*(1. + 2.*c.z) - c.z);
      grade[k] = n;
      high += cover[k]*c.x*(.45 + .75*n)*min(1.,m[k]*2.);
    }
    film = textureLod(coatFilm,at,0.);
    foam = 0.;
    if (film.g > .01) {
      // A blanket of soap: broad soft swells, and fine froth on them.
      float n = textureGrad(coatTile,q*.55,qx*.55,qy*.55).r*.55 + textureGrad(coatTile,q*1.3,qx*1.3,qy*1.3).r*.37 + textureGrad(coatTile,q*3.1,qx*3.1,qy*3.1).g*.08;
      foam = smoothstep(n*.40,n*.40 + .34,film.g);
      high += foam*(.010 + .030*n*min(film.g*1.3,1.));
    }
    // Water runs in threads.
    if (film.r > .01) high += min(film.r,1.)*.0032*textureGrad(coatTile,vec2(q.x*1.9,q.y*.42 + coatNow*.55),qx*1.9,qy*.42).b;
    return high;
  }
`
const body = /* glsl */`
  if (coatV.z < 8.5) {
    vec2 at = coatV.xy, dx = dFdx(at), dy = dFdy(at), foamy = vec2(0.);
    vec4 cover, grade, film, c1, g1, f1;
    float foam, foam1, e = max(.004,.75*length(vec2(length(dx),length(dy)))*coatWide), high = coatHeap(at,dx,dy,cover,grade,film,foam);
    vec2 step_ = vec2(e/coatWide,0.);
    vec2 slope = vec2(coatHeap(at + step_,dx,dy,c1,g1,f1,foam1),coatHeap(at + step_.yx,dx,dy,c1,g1,f1,foam1)) - high;
    vec3 col = diffuseColor.rgb;
    float hides = 0., rough = .8, soaked = clamp(film.a,0.,1.), running = smoothstep(.02,.25,film.r);
    #ifdef STANDARD
      rough = roughnessFactor;
    #endif
    #ifdef COAT_PAINT
      vec4 paint = textureGrad(coatPaint,at,dx,dy);
      float grainy = textureGrad(coatTile,at*coatWide*1.4,dx*coatWide*1.4,dy*coatWide*1.4).a, laid = smoothstep(.12 + .3*grainy,.42 + .3*grainy,paint.a);
      col = mix(col,paint.rgb/max(paint.a,.02),laid);
      rough = mix(rough,coatPaintHow.x,laid);
      hides = laid;
    #endif
    // Bare walls drink and darken, dirt even more.
    col *= 1. - .22*soaked;
    rough = mix(rough,rough*.55,soaked);
    for (int k = 0; k < 4; k++) if (cover[k] > 0.) {
      float o = cover[k]*coatA[k].a;
      vec3 c = mix(coatA[k].rgb,coatB[k].rgb,smoothstep(.15,.85,grade[k]));
      // Darker where it ends: it is thick there and the light comes from the side.
      c *= .72 + .28*smoothstep(.0,.55,cover[k]);
      c *= 1. - .42*soaked;
      col = mix(col,c,o);
      rough = mix(rough,mix(coatB[k].a,coatB[k].a*.35,soaked),o);
      hides = max(hides,o);
    }
    float silted = clamp(film.b*(.55 + .9*textureLod(coatTile,vec2(at.x*coatWide*2.3,at.y*coatWide*.6 + coatNow*.3),0.).b),0.,1.);
    col = mix(col,coatSilt,silted*.75);
    rough = mix(rough,.06,running);
    if (foam > 0.) {
      float n = textureGrad(coatTile,at*coatWide*5.3,dx*coatWide*5.3,dy*coatWide*5.3).g;
      col = mix(col,vec3(.93,.955,.975)*(.90 + .10*n),foam*foam*(3. - 2.*foam));
      rough = mix(rough,.55,foam);
      totalEmissiveRadiance += vec3(.030,.036,.045)*foam; // light goes a little way in
      hides = max(hides,foam);
    }
    diffuseColor.rgb = col;
    diffuseColor.a = max(diffuseColor.a,max(hides,.5*running)); // a pane is clear only where it is clean
    totalEmissiveRadiance *= 1. - hides*.96;
    #ifdef STANDARD
      roughnessFactor = clamp(rough,.045,1.);
      metalnessFactor *= 1. - hides;
    #endif
    {
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
      vec2 s0 = dx*coatWide, s1 = dy*coatWide;
      vec3 q1p = cross(q1,normal), q0p = cross(normal,q0), along = q1p*s0.x + q0p*s1.x, rise = q1p*s0.y + q0p*s1.y;
      float size = max(dot(along,along),dot(rise,rise));
      if (size > 0.) normal = normalize(normal - (along*slope.x + rise*slope.y)/e*inversesqrt(size)*min(1.,.02/e*3.));
    }
    if (coatRing.w > 0. || coatLit.y > 0. || coatLit.w > 0.) {
      vec4 place = texelFetch(coatPlace,ivec2(at*vec2(textureSize(coatPlace,0))),0);
      if (abs(place.w - 1. - coatLit.x) < .25) {
        float far = distance(place.xyz,coatRing.xyz) - coatRing.w, band = exp(-far*far*9.);
        totalEmissiveRadiance += vec3(.50,.60,.66)*band*step(0.,coatRing.w);
      }
      if (abs(place.w - 1. - coatLit.z) < .25) {
        float left = max(max(cover.x*coatA[0].a,cover.y*coatA[1].a),max(cover.z*coatA[2].a,cover.w*coatA[3].a))*(1. - foam);
        // A soft light runs up over what is still dirty.
        float run = fract(place.y*.16 - coatNow*.42), sweep = smoothstep(0.,.16,run)*smoothstep(.42,.16,run);
        totalEmissiveRadiance += vec3(.62,.50,.26)*left*coatLit.w*(.05 + .75*sweep);
      }
    }
  }
`
const doors = ['physical', 'lambert', 'phong', 'toon'].map(kind => '#include <lights_' + kind + '_fragment>')

/** Puts the coat on a finish. The finish must belong to this thing alone, and its meshes need coatAt (coat-chart.ts). */
export function dress(material: T.Material, uniforms: CoatUniforms, painted: boolean) {
  const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey'), was = material.customProgramCacheKey, key = own ? () => was.call(material) : () => before.toString()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec3 coatAt;\nvarying vec3 coatV;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n coatV = coatAt;')
    const door = doors.find(d => shader.fragmentShader.includes(d))
    if (!door) throw Error('A coat needs a finish that is lit')
    shader.fragmentShader = (painted ? '#define COAT_PAINT\n' : '') + head + shader.fragmentShader.replace(door, () => body + door)
  }
  material.customProgramCacheKey = () => key() + (painted ? '+coat+paint' : '+coat')
  material.needsUpdate = true
  return material
}
