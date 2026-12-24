import * as T from 'three'
import { waveSpectrum } from './coastal-waves'
import { coastRidge, coastRidgeGLSL } from './coast-ridge'
import { farReflection } from './far-coast'
import { activeGraphics } from './graphics'
import { seaFoamGLSL } from './sea-foam'
import { seaRipplesGLSL } from './sea-ripples'
import { seaWavesGLSL, shoreFrom, type SeaWaves } from './sea-waves'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'
import { volumeSky } from './volume-atlas'
import './aerial-fog'

// The skin of the sea. One fan of triangles hangs on the lens: close by its
// points stand a hand apart, at the horizon a hundred metres, so the waves near
// a boat are really there and nothing is spent behind the back. Every pixel
// then asks the waves themselves how steep the water is, and what is too fine
// for a pixel turns into roughness instead of glitter noise.
//
// The bottom of the bay is not painted: the sand, the kelp and whatever swims
// are drawn first, and the water lies over them. How the water in between
// colours them is seaVeil in aerial-fog.ts, for every material of the valley.

type Land = Pick<ReturnType<typeof terrainFor>, 'track' | 'shoreline' | 'height'>
type Rgb = readonly [number, number, number]

/** Light that comes back out of the water, linear: where it is deep, where it is shallow, through a thin crest and where it is full of air. */
export const seaColours: Readonly<Record<SkyLight, { deep: Rgb, shoal: Rgb, crest: Rgb, air: Rgb }>> = {
  day: { deep: [.0030, .034, .062], shoal: [.010, .128, .130], crest: [.020, .300, .225], air: [.11, .40, .39] },
  sunset: { deep: [.0085, .021, .044], shoal: [.022, .070, .080], crest: [.110, .210, .130], air: [.23, .28, .27] },
  aurora: { deep: [.0012, .0060, .0125], shoal: [.0024, .0150, .0190], crest: [.004, .040, .030], air: [.018, .050, .052] },
  rain: { deep: [.0040, .017, .024], shoal: [.0090, .046, .048], crest: [.022, .100, .082], air: [.065, .145, .145] },
}

const fan = 208, rings = 236, first = .35, last = 6200
const growth = Math.pow(last / first, 1 / (rings - 1))

function seaFan() {
  const position = new Float32Array((fan + 1) * rings * 3), index = new Uint32Array(fan * (rings - 1) * 6)
  let v = 0, i = 0
  for (let r = 0; r < rings; r++) for (let a = 0; a <= fan; a++) { position[v++] = a / fan * 2 - 1; position[v++] = 0; position[v++] = r }
  for (let r = 0; r < rings - 1; r++) for (let a = 0; a < fan; a++) {
    const p = r * (fan + 1) + a, q = p + fan + 1
    index[i++] = p; index[i++] = p + 1; index[i++] = q; index[i++] = q; index[i++] = p + 1; index[i++] = q + 1
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(position, 3))
  geometry.setIndex(new T.BufferAttribute(index, 1))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1e6)
  return geometry
}

/** How deep the bed really lies: columns of easting, rows of distance off the tide line. */
export const bedFrom = -2400, bedWide = 4800, bedNear = -40, bedFar = 216
const bedCols = 1024, bedRows = 96
function bedMap(land: Land) {
  const data = new Float32Array(bedCols * bedRows)
  for (let i = 0; i < bedCols; i++) {
    const x = bedFrom + (i + .5) / bedCols * bedWide, shore = land.shoreline(x)
    for (let j = 0; j < bedRows; j++) data[j * bedCols + i] = -land.height(x, shore - (bedNear + (j + .5) / bedRows * (bedFar - bedNear)))
  }
  const map = new T.DataTexture(data, bedCols, bedRows, T.RedFormat, T.FloatType, undefined, T.ClampToEdgeWrapping, T.ClampToEdgeWrapping, T.LinearFilter, T.LinearFilter)
  map.name = 'Sea | how deep the bay is'
  map.needsUpdate = true
  return map
}

// Foam is a net of thin walls between bubbles of all sizes. r says how thick
// the foam has to lie before it closes here, g how high it stands.
const laceSize = 512
let laceBytes: Uint8Array<ArrayBuffer> | undefined
function lace() {
  if (!laceBytes) {
    const n = laceSize, field = new Float32Array(n * n)
    let seed = 9173
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (const [cells, weight] of [[9, .46], [21, .34], [47, .24]] as const) {
      const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells)
      for (let i = 0; i < px.length; i++) { px[i] = random(); py[i] = random() }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        // Threads that wander: bend the plane a little first.
        const u = x / n * cells + .42 * Math.sin((y / n * 3 + .1) * Math.PI * 2) + .20 * Math.sin((y / n * 7 + x / n * 2) * Math.PI * 2)
        const v = y / n * cells + .42 * Math.sin((x / n * 2 + .4) * Math.PI * 2) + .20 * Math.sin((x / n * 8 - y / n * 3) * Math.PI * 2)
        const i = Math.floor(u), j = Math.floor(v)
        let a = 9, b = 9
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
          const k = ((j + q) % cells + cells) % cells * cells + ((i + p) % cells + cells) % cells, dx = i + p + px[k] - u, dy = j + q + py[k] - v, d = dx * dx + dy * dy
          if (d < a) { b = a; a = d } else if (d < b) b = d
        }
        field[y * n + x] += weight * Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) * 2.1)
      }
    }
    const sorted = field.slice().sort()
    laceBytes = new Uint8Array(n * n * 2)
    for (let i = 0; i < field.length; i++) {
      // Even shares: half the foam covers half the water.
      let lo = 0, hi = sorted.length
      while (lo < hi) { const m = lo + hi >> 1; if (sorted[m] < field[i]) lo = m + 1; else hi = m }
      laceBytes[2 * i] = Math.round(255 * lo / sorted.length)
      laceBytes[2 * i + 1] = Math.min(255, Math.round(255 * field[i] * 1.05))
    }
  }
  const map = new T.DataTexture(laceBytes, laceSize, laceSize, T.RGFormat, T.UnsignedByteType, undefined, T.RepeatWrapping, T.RepeatWrapping, T.LinearFilter, T.LinearMipmapLinearFilter, 8)
  map.name = 'Sea | the net of the foam'
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const vec = (c: readonly number[]) => 'vec3(' + c.map(v => v.toFixed(5)).join(',') + ')'

const vertexShader = /* glsl */`
  uniform vec4 seaFan;  // where the lens looks, over the water, and half the angle it needs
  uniform float seaLevel;
  varying vec2 vRest;
  varying vec3 vWorld;
  varying vec4 vSurf;
  #include <fog_pars_vertex>
  ${seaWavesGLSL}
  ${seaRipplesGLSL}
  void main() {
    float r = ${first.toFixed(3)}*pow(${growth.toFixed(8)},position.z), a = position.x*seaFan.w, step_ = r*max(${(growth - 1).toFixed(6)},seaFan.w/${(fan / 2).toFixed(1)});
    vec2 way = vec2(seaFan.x*cos(a) - seaFan.y*sin(a),seaFan.x*sin(a) + seaFan.y*cos(a));
    vRest = cameraPosition.xz + way*r;
    float off = seaLine(vRest.x).x - vRest.y;
    if (off < -70.) { gl_Position = vec4(2.,2.,2.,1.); vWorld = vec3(0.); vSurf = vec4(0.); 
      #ifdef USE_FOG
        vFogDepth = 0.; vAerialRay = vec3(0.);
      #endif
      return; }
    vec3 to = seaStir(vRest,step_,vSurf);
    float calm = 1. - smoothstep(700.,2600.,r);
    vec3 transformed = vec3(vRest.x,seaLevel,vRest.y) + to*vec3(calm,mix(.35,1.,calm),calm);
    transformed.y += seaRing(vRest);
    // The horizon is a line.
    transformed.y *= 1. - smoothstep(2600.,5200.,r);
    vWorld = transformed;
    vec4 mvPosition = viewMatrix*vec4(transformed,1.);
    gl_Position = projectionMatrix*mvPosition;
    #include <fog_vertex>
  }
`

const fragmentShader = (light: SkyLight, coast: boolean) => /* glsl */`
  #define ${light.toUpperCase()}
  #define SEA_SKIN
  varying vec2 vRest;
  varying vec3 vWorld;
  varying vec4 vSurf;
  uniform sampler2D seaTile, seaLace;
  uniform highp sampler2D seaBed;
  uniform vec3 volumeSun, volumeKey, volumeDome;
  uniform float seaLevel, seaUnder;
  ${coast ? 'uniform samplerCube seaSky; uniform sampler2D farProfile; uniform vec2 farOffset;\n' + coastRidgeGLSL : ''}
  #include <fog_pars_fragment>
  ${seaWavesGLSL}
  ${seaRipplesGLSL}
  ${seaFoamGLSL}
  const vec3 DEEP = ${vec(seaColours[light].deep)}, SHOAL = ${vec(seaColours[light].shoal)}, CREST = ${vec(seaColours[light].crest)}, AIR = ${vec(seaColours[light].air)};
  vec3 skyIn(vec3 ray, float blur) {
    #if ${coast ? 1 : 0}
      return textureLod(seaSky,ray,blur).rgb;
    #else
      return volumeDome*mix(1.25,.8,clamp(ray.y*2.,0.,1.));
    #endif
  }
  void main() {
    vec3 to = vWorld - cameraPosition;
    float away = length(to);
    vec3 eye = to/away;
    float wide = max(length(dFdx(vRest)),length(dFdy(vRest)));
    vec2 line = seaLine(vRest.x);
    float off = line.x - vWorld.z;
    float bed = texture2D(seaBed,vec2((vWorld.x - (${bedFrom.toFixed(1)}))/${bedWide.toFixed(1)},(off - (${bedNear.toFixed(1)}))/${(bedFar - bedNear).toFixed(1)})).r;
    if (off > ${bedFar.toFixed(1)}) bed = 8. + (off - ${bedFar.toFixed(1)})*.05;
    float depth = vWorld.y - seaLevel + bed;
    if (off < -36. || depth < -.02) discard;

    float lost, pinch, height;
    vec2 g = seaSlope(vRest,wide,lost,pinch,height);
    g += seaRingSlope(vRest);
    float t = seaNow.z, shoal = smoothstep(1.,26.,off);
    // Cat's paws: the wind does not lie evenly on the bay.
    vec4 paw = texture2D(seaTile,vRest/vec2(410.,530.) + vec2(.0016,.0031)*t);
    float wind = seaNow.w*(.55 + 1.5*smoothstep(.40,.62,paw.b))*mix(.45,1.,shoal);
    vec4 a = texture2D(seaTile,mat2(.94,.34,-.34,.94)*vRest/13.7 + vec2(-.021,-.083)*t) - .5;
    vec4 b = texture2D(seaTile,mat2(.77,-.64,.64,.77)*vRest/4.3 + vec2(.052,-.118)*t + a.rg*.10) - .5;
    vec4 c = texture2D(seaTile,mat2(.31,.95,-.95,.31)*vRest/1.31 + vec2(-.13,.17)*t + b.rg*.16) - .5;
    vec2 fine = a.rg*vec2(.42,.50) + b.rg*vec2(.34,.40)*(1. - .5*smoothstep(30.,160.,away)) + c.rg*vec2(.20,.24)*(1. - smoothstep(8.,40.,away));
    g += fine*(.10 + wind*.62);
    float blur = lost + .0011 + .0045*wind + .020*wind*smoothstep(20.,500.,away);
    vec3 n = normalize(vec3(-g.x,1.,-g.y));
    vec2 foam = seaFoamOn(vRest);

    // What the sheet of foam does not reach: the surf along the rest of the bay and white tops far out.
    {
      vec2 o = abs(vRest - seaFoamAt.xy)*seaFoamAt.z;
      float beyond = smoothstep(.40,.48,max(o.x,o.y));
      if (beyond > 0. && off < 900.) {
        float d = line.y - vRest.y, bar = seaBar(vRest.x,d);
        vec2 phase, k;
        seaPhases(vRest.x,d,phase,k);
        // Behind a crest the foam it has left thins out.
        float lag = fract((phase.x + .5)/6.2831853), white = seaRow(bar,1).y*smoothstep(.55,.85,seaGroup(vRest.x,d))*(1. - .75*lag) + .75*smoothstep(24.,4.,d)*(1. - .6*lag);
        white += smoothstep(.22,.36,pinch*(.85 + .4*paw.r))*.75*seaNow.w*smoothstep(40.,90.,d);
        foam = mix(foam,vec2(white,white*.8),beyond);
      }
    }
    // The lip of a breaker is white as it falls, its back is glass.
    float face = smoothstep(-.1,.7,vSurf.y);
    foam.r += vSurf.x*vSurf.x*.85*(.4 + .6*face);

    // Where a breaker leans over, its hollow is still seen from the air.
    if (gl_FrontFacing || seaUnder < .5) {
      float nv = dot(n,-eye);
      // A wave that leans away shows its rim, never its back.
      if (nv < .03) { n = normalize(n - eye*(.03 - nv)); nv = max(.02,dot(n,-eye)); }
      float rough = sqrt(blur), fresnel = .02 + .98*pow(1. - nv,5.*exp(-2.2*rough))/(1. + 13.*pow(rough,1.5));
      vec3 ray = reflect(eye,n);
      ray.y = abs(ray.y) + rough*.12;
      ray = normalize(ray);
      vec3 mirror = skyIn(ray,.6 + 7.*rough);
      ${coast ? `{
        // The mountains stand in it too, drawn out by the waves.
        vec2 ridge = seaRidge(vWorld.x,max(0.,off),ray.xz);
        float soft = .02 + rough*.40, there = smoothstep(.004,.03,ridge.x)*(1. - smoothstep(ridge.x - soft,ridge.x + soft,ray.y));
        float mist = smoothstep(500.,5200.,ridge.y);
        vec2 base = vWorld.xz + farOffset, hit = base + ray.xz*max(1300.,6150. - dot(base,ray.xz));
        float bearing = atan(hit.x,-hit.y)*.63661977, tall = textureLod(farProfile,vec2((180.*bearing + .5)/181.,.5),0.).r*.125;
        float over = smoothstep(.004,.033,tall)*(1. - smoothstep(tall - soft,tall + soft,ray.y))*(1. - smoothstep(.91,1.,bearing));
        vec3 rock = volumeDome*vec3(.17,.21,.19) + volumeKey*vec3(.075,.082,.055);
        mirror = mix(mirror,mix(rock,mirror,.36 + .5*mist),there*.85);
        mirror = mix(mirror,mix(rock,mirror,.55),over*.8);
      }` : ''}
      // The sun on ten thousand little faces.
      vec3 half_ = normalize(volumeSun - eye);
      float nh = max(0.,dot(n,half_)), al = max(.0016,blur*1.3), q = nh*nh*(al - 1.) + 1.;
      float shine = al/(3.14159265*q*q)*.25/max(.08,mix(nv,1.,.25));
      float up = .02 + .98*pow(1. - max(0.,dot(half_,-eye)),5.);
      vec3 sun = volumeKey*3.14159265*min(shine*up*smoothstep(-.05,.12,volumeSun.y),26.);

      // Light from inside: green where a thin crest stands against the sun, milky where the water is full of air.
      float open_ = smoothstep(5.,46.,depth), against = pow(max(0.,dot(normalize(vec3(eye.x,0.,eye.z)),normalize(vec3(volumeSun.x,0.,volumeSun.z)))),2.5);
      float tall = height + seaRing(vRest), lift = clamp(.5 + tall*.55,0.,1.6), tilt = clamp(length(g)*1.6,0.,1.);
      vec3 body = mix(SHOAL,DEEP,open_)*(.72 + .55*lift);
      body += CREST*(lift*lift*tilt*(.10 + .75*against) + vSurf.x*(.35 + .5*against))*(.55 + .45*max(0.,1. + eye.y*1.6));
      float air = clamp(foam.g*.9,0.,1.);
      body = mix(body,AIR,air*.62);
      // Deep in the troughs the sky is half hidden.
      mirror *= mix(1.,clamp(.72 + .34*lift,0.,1.),.7);

      // Foam closes where it lies thick and opens into a net where it is old.
      vec2 net = vRest + fine*.6;
      vec4 l1 = texture2D(seaLace,net/7.3 + vec2(0.,.0)), l2 = texture2D(seaLace,net.yx/2.35 + .37);
      vec4 l3 = texture2D(seaLace,net.yx/19.7 + .13);
      float web = mix(mix(l1.r,l2.r,.36 - .30*smoothstep(8.,70.,away)),l3.r,.30), thick = clamp(foam.r,0.,1.35);
      // Old foam tears into rafts with clear water between them. Only a breaker's own lip is closed.
      float raft = .42*l3.r + .58*texture2D(seaLace,net*vec2(.40,1.)/47. + .71).r;
      thick *= mix(mix(.40,1.04,smoothstep(.24,.70,raft)),1.,smoothstep(.95,1.25,thick));
      float cover = smoothstep(1.02 - thick,1.02 - thick + mix(.16,.45,clamp(thick - .5,0.,1.)),web)*smoothstep(.02,.16,thick);
      cover = max(cover,smoothstep(1.05,1.35,thick)*.62);
      // The last thin edge on the sand.
      float seam = smoothstep(.20,.05,depth)*smoothstep(.004,.03,depth)*step(off,20.);
      cover = max(cover,seam*smoothstep(.25,.7,l2.r)*.85);
      float height_ = mix(mix(l1.g,l2.g,.45),l3.g,.35);
      // Heaped up as it is, foam has a sunny side and a shady one.
      vec2 dent = vec2(0.);
      if (cover > .01) {
        const float e_ = .10;
        dent = vec2(texture2D(seaLace,(net + vec2(e_,0.))/7.3).g + .5*texture2D(seaLace,(net + vec2(e_,0.)).yx/2.35 + .37).g,texture2D(seaLace,(net + vec2(0.,e_))/7.3).g + .5*texture2D(seaLace,(net + vec2(0.,e_)).yx/2.35 + .37).g) - (l1.g + .5*l2.g);
        dent *= (1. - smoothstep(60.,220.,away));
      }
      vec3 fn = normalize(n + vec3(b.r,0.,b.g)*.25 - vec3(dent.x,0.,dent.y)*2.6);
      float lit = max(0.,dot(fn,volumeSun))*.75 + .25*max(0.,volumeSun.y);
      vec3 white = vec3(.92,.95,.96)*(volumeKey*lit*1.10 + volumeDome*(.46 + .40*fn.y))*(.20 + .86*height_)*mix(.84,1.,smoothstep(.1,.9,thick));

      vec3 water = mix(body,mirror,fresnel) + sun*(1. - cover);
      // In shallow water the bed shows, already coloured by the water over it.
      float solid = smoothstep(3.6,7.4,bed);
      solid = max(solid,max(air*.55,vSurf.x*.6));
      solid = max(solid,smoothstep(.15,1.2,lift*tilt*smoothstep(.5,2.5,depth))*.35);
      float cover_ = fresnel + (1. - fresnel)*solid, glint = clamp(dot(sun,vec3(.33)),0.,1.);
      cover_ = max(cover_,glint);
      vec3 lay = (mirror*fresnel + body*(1. - fresnel)*solid)/max(.02,fresnel + (1. - fresnel)*solid) + sun/max(.35,cover_);
      vec3 col = mix(lay,white,cover);
      float alpha = max(cover_,cover)*smoothstep(-.005,.07,depth);
      gl_FragColor = vec4(col,1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb*alpha,alpha);
    } else {
      // From below: a round window full of sky, and beyond its rim the deep looks back.
      vec3 out_ = refract(eye,-n,1.333);
      float in_ = dot(out_,out_) > .1 ? 1. : 0., rim = 0.;
      if (in_ > .5) { float c_ = dot(eye,n); rim = .02 + .98*pow(clamp(1. - c_*1.0,0.,1.),4.); rim = max(rim,smoothstep(.80,.66,c_)); }
      vec3 sky_ = in_ > .5 ? skyIn(normalize(vec3(out_.x,abs(out_.y),out_.z)),1.2) : vec3(0.);
      if (in_ > .5) sky_ += volumeKey*3.*pow(max(0.,dot(normalize(out_),volumeSun)),260.)*8.;
      vec3 deep = mix(SHOAL,DEEP,.35)*(1.2 + .6*n.x*.5 + 1.6*fine.x);
      vec3 col = mix(deep,sky_*vec3(.72,.95,.98),in_*(1. - rim));
      vec4 l1 = texture2D(seaLace,vRest/7.3);
      float cover = smoothstep(1.02 - foam.r,1.2 - foam.r,l1.r)*smoothstep(.02,.16,foam.r);
      col = mix(col,(volumeKey*.42 + volumeDome*.6)*vec3(.55,.9,.92),cover*.8);
      gl_FragColor = vec4(col,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb = seaVeil(gl_FragColor.rgb,vAerialRay,0.);
      #include <fog_fragment>
    }
  }
`

const ray = new T.Vector3()
/** Which way over the water a lens looks, and how wide a slice of the sea it can see. */
export function seaSlice(camera: T.Camera, out: T.Vector4) {
  const e = camera.matrixWorld.elements
  let fx = -e[8], fz = -e[10]
  const flat = Math.hypot(fx, fz)
  if (flat < .05) return out.set(0, -1, 0, Math.PI)
  fx /= flat; fz /= flat
  let most = 0
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    ray.set(x, y, .5).unproject(camera).sub(ray.clone().setFromMatrixPosition(camera.matrixWorld))
    const l = Math.hypot(ray.x, ray.z)
    // A corner that looks past the point below the lens sees all round it.
    if (l < .12 * ray.length() || ray.x * fx + ray.z * fz < 0) return out.set(fx, fz, 0, Math.PI)
    most = Math.max(most, Math.abs(Math.atan2(ray.x * fz - ray.z * fx, ray.x * fx + ray.z * fz)))
  }
  return out.set(fx, fz, 0, Math.min(Math.PI, most * 1.06 + .06))
}

export type SeaSurface = { root: T.Group, mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>, bed: T.DataTexture, level: { value: number }, /** 1 while the lens is under water. */ under: { value: number } }

/** The water of the bay. sky is the valley's own sky as the paint sees it. more: the uniforms of the waves, the rings and the foam. */
export function seaSurface(land: Land, light: SkyLight, waves: SeaWaves, more: Record<string, T.IUniform>, sky?: T.CubeTexture): SeaSurface {
  const tile = waveSpectrum(), bed = bedMap(land), level = { value: 0 }, under = { value: 0 }, slice = new T.Vector4(0, -1, 0, Math.PI)
  tile.anisotropy = 8
  const material = new T.ShaderMaterial({
    name: 'Sea', vertexShader, fragmentShader: fragmentShader(light, !!sky), fog: true, toneMapped: false, side: T.DoubleSide, transparent: true, depthWrite: true,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...waves.uniforms, ...more, ...volumeSky, seaFan: { value: slice }, seaLevel: level, seaUnder: under, seaTile: { value: tile }, seaLace: { value: lace() }, seaBed: { value: bed },
      ...(sky ? { seaSky: { value: sky }, ...coastRidge(land), ...farReflection(land.track) } : {}) },
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(seaFan(), material)
  mesh.name = 'Önundarfjörður | the sea'
  mesh.frustumCulled = false
  mesh.renderOrder = -5
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    seaSlice(camera, slice)
    material.uniformsNeedUpdate = true
  }
  // Over the deep nothing of the bottom or the sky behind it is worth a pixel:
  // a lid just over the bed keeps them out before they are drawn.
  const lid = new T.Mesh(lidShape(land), new T.MeshBasicMaterial({ name: 'Sea lid', color: 0x000000, fog: true, toneMapped: false }))
  lid.name = 'Önundarfjörður | the deep'
  lid.renderOrder = -20
  lid.frustumCulled = false
  lid.onBeforeRender = (_renderer, _scene, camera) => { (lid.material as T.Material).depthWrite = camera.matrixWorld.elements[13] > level.value + 2.2 }
  const root = new T.Group()
  root.name = 'Sea'
  root.add(mesh, lid)
  mesh.geometry.addEventListener('dispose', () => { tile.dispose(); bed.dispose() })
  return { root, mesh, bed, level, under }
}

function lidShape(land: Land) {
  const position: number[] = [], index: number[] = []
  let i = 0
  for (let x = shoreFrom; x <= -shoreFrom; x += 60) {
    // The flat bottom begins about 180 m off the sand; stay well outside every rock.
    const shore = Math.min(land.shoreline(x - 60), land.shoreline(x), land.shoreline(x + 60)) - 230
    position.push(x, -7.88, shore, x, -7.88, -9000)
    if (i) index.push(i - 2, i, i - 1, i - 1, i, i + 1)
    i += 2
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  return geometry
}
export const seaTier = () => activeGraphics().shader
