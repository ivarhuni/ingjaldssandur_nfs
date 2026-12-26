import * as T from 'three'
import { groundMeans } from './ground/means'
import { groundGLSL, groundUniforms, hasMaterial } from './material-library'

// How dug earth looks, for the ground itself, for what lies in a bucket and for
// every clod in the air: the same four matters with the same light on them.
// Gravel is the road's own. Andosol is brown and crumbles into clods, blue clay
// is dense and smears, broken rock is dark with pale edges.

/** Paste after groundGLSL. kinds are the shares of gravel, soil, clay and stone and add up to 1. */
export const earthGLSL = groundMeans + /* glsl */`
  float earthToss(vec2 p) { return groundHash(p).x; }
  float earthNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f);
    return mix(mix(earthToss(i),earthToss(i + vec2(1.,0.)),f.x),mix(earthToss(i + vec2(0.,1.)),earthToss(i + 1.),f.x),f.y);
  }
  // A surface of the library, shown smaller by k, on whichever side this face shows.
  Ground earthRead(int id, float k, vec3 at, vec3 n, vec3 dx, vec3 dy, out vec3 tilt) {
    if (n.y > .70) {
      Ground g = ground(id,at.xz*k,dx.xz*k,dy.xz*k);
      tilt = vec3(g.slope.x,0.,g.slope.y);
      return g;
    }
    vec3 bent;
    Ground g = groundFace(id,at*k,n,dx*k,dy*k,bent);
    // Back from a normal to what it was tilted by.
    tilt = n - bent/max(dot(n,bent),.2);
    g.slope = vec2(0.);
    return g;
  }
  // Crumbs of two to three centimetres, for whoever stands near: which way each leans, how high it is, and its lot.
  vec4 earthCrumbs(vec2 p, float many) {
    vec2 base = floor(p - .5); vec4 best = vec4(0.);
    for (int k = 0; k < 4; k++) {
      vec2 c = base + vec2(float(k%2),float(k/2));
      float a = earthToss(c), b = earthToss(c + 57.3), lot = fract(a*13.7 + b*5.1);
      if (lot > many) continue;
      vec2 d = (p - c - vec2(.25 + .5*a,.25 + .5*b))/(.26 + .30*fract(a*3.1 + b*9.7));
      float q = dot(d,d);
      if (q < 1. && 1. - q > best.z) best = vec4(d,1. - q,fract(lot*31.));
    }
    return best;
  }
  float earthGrey(vec3 c) { return dot(c,vec3(.3,.59,.11)); }
  // firm 1 is a face the bucket has just cut, 0 is a loose heap. hard 1 has been rolled.
  Ground earthSurface(vec4 kinds, float firm, float hard, float damp, vec3 at, vec3 n, vec3 dx, vec3 dy, out vec3 bent) {
    float sum = 0.;
    Ground g = Ground(vec3(.1),0.,vec2(0.),1.,1.);
    vec3 tilt = vec3(0.), t;
    float cloud = earthNoise(at.xz*.9 + at.y*.7)*.6 + earthNoise(at.xz*3.7 - at.y*2.1)*.4;
    if (kinds.y > .01) {
      g = earthRead(GROUND_SCREE,6.5,at,n,dx,dy,tilt);
      float v = clamp(earthGrey(g.colour)/.12,.35,1.9);
      vec3 soil = mix(vec3(.088,.060,.040),vec3(.146,.104,.070),cloud);
      float crumb = earthNoise(vec2(at.x + at.z,at.y*1.6)*7.)*.55 + earthNoise(vec2(at.x - at.z,at.y*1.3)*19.)*.45;
      g.colour = soil*mix(.72 + .34*v,(.80 + .18*v)*(.74 + .5*crumb),firm);
      tilt *= mix(.85,.52,firm)*(1. - .72*hard);
      g.height /= 6.5; g.rough = mix(1.,.90,firm*.6 + .4*hard); g.open = mix(g.open,1.,.35 + .5*firm);
      sum = kinds.y;
    }
    if (kinds.z > .01) {
      Ground c = earthRead(GROUND_SAND,2.6,at,n,dx,dy,t);
      vec3 clay = mix(vec3(.078,.090,.094),vec3(.122,.133,.132),cloud);
      c.colour = clay*(.9 + .2*clamp(earthGrey(c.colour)/.4,.4,1.6));
      c.rough = mix(.80,.58,max(firm,damp)); c.height = .010; c.open = mix(c.open,1.,.6);
      t *= .55*(1. - .6*hard);
      float share = kinds.z/(sum + kinds.z);
      share = smoothstep(.5 - .42*(1. - abs(share*2. - 1.)) - .02,.5 + .42*(1. - abs(share*2. - 1.)) + .02,share + .35*(cloud - .5)*(1. - abs(share*2. - 1.)));
      if (sum > 0.) g = groundMix(g,c,share,.012); else g = c;
      tilt = mix(tilt,t,share); sum += kinds.z;
    }
    if (kinds.x > .01) {
      Ground c = earthRead(GROUND_GRAVEL_LOOSE,1.,at,n,dx,dy,t);
      if (hard > .02 && n.y > .7) {
        vec3 u;
        Ground h = earthRead(GROUND_GRAVEL_HARD,1.,at,n,dx,dy,u);
        c = groundMix(c,h,hard,.006); t = mix(t,u,hard);
        // Rolled and wet it is dark, and nothing stands out of it any more.
        vec3 rolled = vec3(.135,.121,.102)*mix(vec3(1.),h.colour/groundMean[GROUND_GRAVEL_HARD],.55)*(.92 + .16*cloud);
        c.colour = mix(c.colour,rolled,hard);
        t *= 1. - .45*hard; c.open = mix(c.open,1.,.7*hard);
      }
      float share = kinds.x/(sum + kinds.x);
      if (sum > 0.) { c.height += .012; g = groundMix(g,c,share,.008); } else g = c;
      tilt = mix(tilt,t,share); sum += kinds.x;
    }
    if (kinds.w > .01) {
      Ground c = earthRead(GROUND_SCREE,2.3,at,n,dx,dy,t);
      // Fresh basalt has no moss on it yet.
      c.colour = mix(vec3(earthGrey(c.colour)),c.colour,.35)*vec3(1.12,1.,.83);
      c.height /= 2.3;
      float share = kinds.w/(sum + kinds.w);
      // Single stones in the soil are as dark as it is.
      c.colour *= mix(.42,1.,smoothstep(.25,.75,share));
      if (sum > 0.) g = groundMix(g,c,share,.016); else g = c;
      tilt = mix(tilt,t,share);
    }
    // Near by, soil is crumbs and clay is a few of them pressed into a smooth face.
    float px = max(length(dx),length(dy)), near = (1. - smoothstep(.004,.011,px))*(1. - hard), fine = near*(kinds.y + kinds.z);
    if (fine > .02) {
      bool top = n.y > .70; bool east = abs(n.x) > abs(n.z);
      vec4 c = earthCrumbs((top ? at.xz : east ? at.zy : at.xy)*34.,mix(.85,.42,firm)*kinds.y + .20*kinds.z);
      float on = smoothstep(0.,.35,c.z);
      vec3 lean = top ? vec3(c.x,0.,c.y) : east ? vec3(0.,c.y,c.x) : vec3(c.x,c.y,0.);
      tilt = mix(tilt,-.75*lean,.7*fine*on);
      g.colour *= mix(1.,mix(.80,1.04 + .34*(c.w - .5),on),fine);
      g.open *= mix(1.,mix(.72,1.,on),fine);
      g.height += .012*c.z*fine;
    }
    g = groundWet(g,damp,0.);
    bent = normalize(n - (tilt - n*dot(n,tilt)));
    g.slope = vec2(0.);
    return g;
  }
  // What the firm ground is made of, so many metres below the old surface. layers: where soil, clay and rock begin.
  vec4 earthStrata(float depth, float road, vec2 p, vec3 layers) {
    float wave = (earthNoise(p*.8) - .5)*.22 + (earthNoise(p*4.3) - .5)*.07, d = depth + wave*smoothstep(0.,.5,depth);
    float a = smoothstep(layers.x - .025,layers.x + .025,d + .4*wave), b = smoothstep(layers.y - .03,layers.y + .03,d), c = smoothstep(layers.z - .05,layers.z + .05,d);
    vec4 k = mix(vec4(road,1. - road,0.,0.),vec4(0.,1.,0.,0.),a);
    // A bed of old river gravel runs through the brown earth.
    float bed = smoothstep(.70,.77,d + .5*wave)*(1. - smoothstep(.93,1.02,d - .4*wave));
    k = mix(k,vec4(.50,.18,0.,.32),bed*.9);
    k = mix(k,vec4(0.,0.,1.,0.),b);
    return mix(k,vec4(0.,0.,.3,.7),c);
  }
  // What a clean cut shows of the years: the mat of roots on top, and two falls of ash, a black one and a pale one.
  // It is read from the side, by how deep it lies; steep 1 is a wall.
  void earthYears(inout Ground g, float depth, float road, float firm, float steep, vec3 at) {
    float side = at.x + at.z, wave = (earthNoise(at.xz*.7 + 3.) - .5)*.20 + (earthNoise(at.xz*2.9) - .5)*.045, d = depth + wave*smoothstep(.05,.4,depth);
    float grit = earthNoise(vec2(side*33.,at.y*39.)), show = firm*mix(.30,1.,steep);
    float roots = (1. - road)*firm*(1. - smoothstep(.11,.19,d + .07*(earthNoise(vec2(side*15.,2.)) - .5)));
    vec3 felt = mix(vec3(.034,.026,.015),vec3(.082,.062,.034),smoothstep(.45,.85,.6*earthNoise(vec2(side*88.,at.y*11.)) + .4*earthNoise(vec2(side*31. + at.y*9.,at.y*23.))));
    felt = mix(felt,vec3(.060,.085,.022),1. - smoothstep(.0,.045,d));
    g.colour = mix(g.colour,felt*(.65 + .7*grit),roots*.88); g.rough = mix(g.rough,1.,roots);
    float torn = smoothstep(.22,.42,earthNoise(at.xz*1.1 + 9.)), black = abs(d - .44 + .012*(grit - .5)), pale = abs(d - .60 + .010*(grit - .5));
    g.colour = mix(g.colour,vec3(.016,.016,.018)*(.7 + .6*grit),(1. - smoothstep(.018,.034,black))*torn*show*.92);
    g.colour = mix(g.colour,vec3(.42,.36,.25)*(.75 + .5*grit),(1. - smoothstep(.008,.019,pale))*show*.80*smoothstep(.30,.5,earthNoise(at.xz*1.4 + 31.)));
  }
`

/** The mean colours of the four, for dust, for far clods and where the pictures are missing. */
export const earthTones = [0x9b8f7e, 0x5d4632, 0x7a8285, 0x55555a] as const
const tones = earthTones.map(c => new T.Color(c))
export function earthColour(mix: ArrayLike<number>, wet = 0, into = new T.Color()) {
  into.setRGB(0, 0, 0)
  for (let i = 0; i < 4; i++) { into.r += tones[i].r * mix[i]; into.g += tones[i].g * mix[i]; into.b += tones[i].b * mix[i] }
  return into.multiplyScalar(1 - .5 * wet)
}

/**
 * Matter on something that moves: its pattern stays with it instead of the valley. The geometry's own place is what
 * the pattern is read from; `code` fills "Ground g" and writes the bent normal to `up`, both in the thing's own space,
 * from `at`, `dx`, `dy` and `up`. rest and turn are GLSL for the vertex shader where a thing has a way of its own to stand; `place` moves "transformed" there.
 */
export function dressMatter<M extends T.MeshStandardMaterial>(material: M, key: string, { head = '', vertex = '', place = '', rest = 'transformed', turn = 'mat3(1.)', code, pars = '', glow = '', uniforms = {} }:
  { head?: string, vertex?: string, place?: string, rest?: string, turn?: string, code: string, pars?: string, glow?: string, uniforms?: Record<string, T.IUniform> }): M {
  const real = hasMaterial('scree')
  if (real) void groundUniforms.groundColour
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, groundUniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', () => '#include <common>\nvarying vec3 restAt; varying vec3 restUp; flat varying mat3 restTurn;\n' + head)
      .replace('#include <beginnormal_vertex>', () => '#include <beginnormal_vertex>\nrestUp = objectNormal; restAt = vec3(position);\n' + vertex)
      .replace('#include <begin_vertex>', () => '#include <begin_vertex>\n' + place)
      .replace('#include <project_vertex>', () => `#include <project_vertex>
      {
        mat3 way = mat3(viewMatrix * modelMatrix);
        #ifdef USE_INSTANCING
          way = way * mat3(instanceMatrix);
        #endif
        way = way * ${turn};
        restTurn = mat3(normalize(way[0]),normalize(way[1]),normalize(way[2]));
        ${rest === 'transformed' ? '' : 'restAt = ' + rest + ';'}
      }`)
    if (!real) return
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', () => '#include <common>\nvarying vec3 restAt; varying vec3 restUp; flat varying mat3 restTurn;\n' + groundGLSL + earthGLSL + pars)
      .replace('#include <map_fragment>', () => `#include <map_fragment>
      vec3 at = restAt, dx = dFdx(at), dy = dFdy(at), up = normalize(restUp), matterGlow = vec3(0.);
      vec3 restUp_ = up;
      Ground g;
      {${code}}
      diffuseColor.rgb *= g.colour;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * g.rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(restTurn * up);')
      .replace('#include <lights_fragment_begin>', () => T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
        s => s + ' directLight.color *= groundShade(g, dot(normalize(restTurn * restUp_), directLight.direction));'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= g.open; reflectedLight.indirectSpecular *= g.open;')
      .replace('#include <emissivemap_fragment>', () => '#include <emissivemap_fragment>\ntotalEmissiveRadiance += matterGlow;' + glow)
  }
  material.customProgramCacheKey = () => 'earth matter ' + key + (real ? '' : ' plain')
  return material
}
