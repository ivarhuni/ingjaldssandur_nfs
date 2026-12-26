import * as T from 'three'
import { dressMatter } from './earth-look'
import { shardRoom } from './rock-shape'

// Basalt. Outside it is grey with weather, with lichen in rings and moss where
// the rain runs; inside it is near black, with the ribs its joints have. The
// joints open where the hammer struck.

export const blowRoom = 6
export interface RockUniforms {
  [name: string]: T.IUniform
  /** Three rows a piece: how it stands in the valley. */
  pieces: { value: T.Vector4[] }
  /** Where it was struck, in the boulder's own space, and how far the cracks have run from there. */
  blows: { value: T.Vector4[] }
  axis: { value: T.Vector3 }
  /** Moss and lichen, 0 to 1. */
  old: { value: number }
  /** How red it is: lava that rusted while it was hot. */
  red: { value: number }
}
export const rockUniforms = (axis: T.Vector3): RockUniforms => ({
  pieces: { value: Array.from({ length: shardRoom * 3 }, (_, i) => new T.Vector4(+(i % 3 === 0), +(i % 3 === 1), +(i % 3 === 2), 0)) },
  blows: { value: Array.from({ length: blowRoom }, () => new T.Vector4(0, 0, 0, -9)) },
  axis: { value: axis.clone() }, old: { value: 1 }, red: { value: 0 },
})
const head = `attribute vec3 rock; varying vec3 vRock; uniform vec4 pieces[${shardRoom * 3}]; mat3 pieceTurn;\n`
const turn = `{ int k = int(rock.x + .5)*3; vec3 a = pieces[k].xyz, b = pieces[k + 1].xyz, c = pieces[k + 2].xyz;
  pieceTurn = mat3(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z); }`
const place = `{ int k = int(rock.x + .5)*3; vec4 p = vec4(position,1.); transformed = vec3(dot(pieces[k],p),dot(pieces[k + 1],p),dot(pieces[k + 2],p)); }\n`

export function rockMaterial(uniforms: RockUniforms) {
  return dressMatter(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), 'basalt', {
    head, uniforms, place, rest: 'position', turn: 'pieceTurn',
    vertex: 'vRock = rock;\n' + turn + '\nobjectNormal = pieceTurn * objectNormal;',
    pars: /* glsl */`
      varying vec3 vRock; uniform vec4 blows[${blowRoom}]; uniform float old, red; uniform vec3 axis;
      float rockNoise(vec3 p) { return earthNoise(p.xz*1. + p.y*vec2(.71,.37)) * .5 + earthNoise(p.zy*1. + p.x*vec2(.43,.83)) * .5; }
      // Rings of lichen: x how much of one is here, y how near its rim, z which it is.
      vec3 lichen(vec2 p, float share) {
        vec2 i = floor(p), f = p - i; vec3 best = vec3(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 c = vec2(float(x),float(y)); vec4 h = vec4(groundHash(i + c),groundHash(i + c + 37.));
          if (h.w > share) continue;
          float r = .07 + .46*h.z*h.z, d = length(c + .15 + .7*h.xy - f)*(1. + .5*(earthNoise(p*5.3 + h.xy*9.) - .5)), a = smoothstep(r,r - .07,d);
          if (a > best.x) best = vec3(a,smoothstep(r - .22,r - .03,d),h.x);
        }
        return best;
      }`,
    code: /* glsl */`
      float fresh = step(.5,vRock.y), seam = vRock.z, near = 9.;
      vec3 tilt, n0 = up;
      for (int i = 0; i < ${blowRoom}; i++) near = min(near,length(at - blows[i].xyz) - blows[i].w);
      float jag = rockNoise(at*9.) - .5, fine = rockNoise(at*41.), broad = rockNoise(at*1.7 + 3.), mid = rockNoise(at*6.1);
      near += jag*.34;
      g = earthRead(GROUND_ASPHALT,1.35,at,up,dx,dy,tilt);
      // Broken, long ago or just now: flat places the size of a hand that each look their own way.
      {
        vec2 q = (abs(up.y) > .6 ? at.xz : abs(up.x) > abs(up.z) ? at.zy : at.xy)*mix(3.1,4.9,fresh) + (mid - .5)*.9, i = floor(q), f = q - i; float a = 9., b = 9.; vec2 who = vec2(0.);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x),float(y)), h = groundHash(i + c + 71.); float d = length(c + h - f); if (d < a) { b = a; a = d; who = groundHash(i + c + 113.); } else b = min(b,d); }
        vec3 lean = vec3(who.x - .5,who.y - .5,fract(who.x*7.13) - .5);
        tilt += lean*mix(.62,.70,fresh)*smoothstep(.0,.10,b - a);
        g.open *= .72 + .28*smoothstep(.0,.07,b - a);
      }
      float grain = clamp(earthGrey(g.colour)/.09,.4,1.8);
      // Fresh: dark grey, every grain a small mirror, and pale where the edge was crushed. Weathered: washed paler on top.
      vec3 dark = vec3(.106,.093,.078)*(.55 + .60*grain)*(.75 + .5*mid);
      dark = mix(dark,vec3(.25,.232,.205)*(.6 + .6*fine),(1. - smoothstep(.006,.040 + .03*mid,seam + jag*.03))*.75);
      vec3 grey = mix(vec3(.082,.073,.063),vec3(.205,.190,.168),clamp(broad*.75 + .35*up.y + .2*(mid - .5),0.,1.))*(.68 + .34*grain);
      // Rust runs along the joints.
      grey = mix(grey,vec3(.15,.092,.052),.5*smoothstep(.62,.80,rockNoise(at*2.7 + 11.))*old);
      if (red > .01) { grey = mix(grey,earthGrey(grey)*mix(vec3(1.36,.92,.74),vec3(1.26,1.0,.86),broad),red); dark = mix(dark,earthGrey(dark)*vec3(1.30,.97,.84),red); }
      g.colour = mix(grey,dark,fresh);
      g.rough = mix(.93,.50 + .28*fine,fresh);
      tilt *= mix(.9,.55,fresh);
      // The ribs every joint has across it, a hand apart.
      vec3 along = axis - up*dot(axis,up); float s = dot(axis,at)*52. + (mid - .5)*5. + (broad - .5)*9.;
      tilt += fresh*along*cos(s)*.16*smoothstep(.3,.7,broad + .1) + (vec3(fine) - .5)*fresh*.10;
      // Cavities: gas was in it.
      float hole = smoothstep(.71,.80,rockNoise(at*23.))*(1. - .5*fresh);
      g.colour *= 1. - .55*hole; g.open *= 1. - .5*hole;
      if (fresh < .5) {
        float up1 = smoothstep(-.35,.6,up.y);
        vec2 p = abs(up.y) > .6 ? at.xz : abs(up.x) > abs(up.z) ? at.zy : at.xy;
        vec3 a = lichen(p*3.7,.62*old*up1*smoothstep(.40,.66,rockNoise(at*1.3 + 21.))), b = lichen(p*7.9 + 17.,.42*old*up1*smoothstep(.46,.70,rockNoise(at*1.6 + 55.)));
        vec3 pale = mix(vec3(.36,.38,.33),vec3(.24,.28,.20),a.z)*(.8 + .4*fine);
        g.colour = mix(g.colour,pale,a.x*(.45 + .55*a.y)*.62); g.rough = mix(g.rough,1.,a.x);
        g.colour = mix(g.colour,mix(vec3(.50,.23,.025),vec3(.40,.34,.05),b.z)*(.7 + .5*fine),b.x*(.35 + .65*b.y)*step(b.z,.75)*.9);
        // Moss lies on top and creeps along the joints.
        float moss = smoothstep(.50,.66,up.y*.52 + (broad - .5)*.75 + (mid - .5)*.4 + .22*exp(-seam*14.))*old;
        if (moss > .01) {
          vec3 t; Ground m = earthRead(GROUND_MOSS,2.2,at,n0,dx,dy,t);
          m.height /= 2.2; m.height += .012;
          g = groundMix(g,m,moss,.010); tilt = mix(tilt,t,moss);
        }
        // The joints: dark lines with a breath of dirt, open once the crack has come by.
        float w = seam + jag*.030, joint = (1. - smoothstep(.0,.010 + .012*mid,w))*smoothstep(.36,.62,rockNoise(at*2.3 + 5.));
        g.colour *= 1. - .55*joint; g.open *= 1. - .5*joint;
        float open = (1. - smoothstep(-.10,.0,near));
        float line = (1. - smoothstep(.004,.020,w))*open;
        // Small cracks that only go a little way in.
        float web = abs(rockNoise(at*4.3 + 40.) - .5), hair = (1. - smoothstep(.003,.014,web))*(1. - smoothstep(-.62,-.30,near))*.8;
        line = max(line,hair);
        g.colour *= 1. - .93*line; g.open *= 1. - .85*line; g.rough = mix(g.rough,1.,line);
        // White where the chisel bruised it.
        float bruise = 0.;
        for (int i = 0; i < ${blowRoom}; i++) bruise = max(bruise,(1. - smoothstep(.02,.17,length(at - blows[i].xyz) + jag*.12))*step(0.,blows[i].w));
        g.colour = mix(g.colour,vec3(.42,.41,.39)*(.6 + .7*fine),bruise*.85);
      }
      g = groundWet(g,.0,0.);
      up = normalize(up - (tilt - up*dot(up,tilt)));
      g.slope = vec2(0.);`,
  })
}
/** The same way of standing, for the shadow. */
export function rockDepth(uniforms: RockUniforms) {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { pieces: uniforms.pieces })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rock; uniform vec4 pieces[' + shardRoom * 3 + '];').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + place)
  }
  m.customProgramCacheKey = () => 'basalt depth'
  return m
}
