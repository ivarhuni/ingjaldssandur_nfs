import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { coatTile } from '../../coat-tile'

// The one paint of the muck: chocolate mousse with hay in it (direction.md, part M).
//
// It draws on any mesh. What a mesh does not say has a sensible answer:
//   grain  vec3  where a corner belongs in the matter, in metres, so that straws stay on it when it bends. Without it: position.
//   muck   vec4  x how deep in a fold (0 open), y how far down a cut face (0 the soft skin, 1 what lay on the boards), z 1 for a stalk, w how fresh (1 wet and glossy)
// The tile it reads is coatTile: whoever builds the mission bakes it once (coatTile.bake(renderer)).

export const brown = { body: '#5e3d1f', fold: '#3a2616', lit: '#8a5e2c', shine: '#d9a15a', straw: '#d9b45a' } as const

const linear = (hex: string) => { const c = new T.Color(hex); return 'vec3(' + [c.r, c.g, c.b].map(v => v.toFixed(5)).join() + ')' }

const vertexHead = /* glsl */`
  attribute vec4 muck;
  attribute vec3 grain;
  varying vec3 vRest;
  varying vec4 vMuck;
  varying float vLot;
`
const vertexBody = /* glsl */`
  vRest = dot(grain,grain) == 0. ? position : grain;
  #ifdef USE_INSTANCING
    vRest += vec3(.37,.11,.53)*float(gl_InstanceID);
  #endif
  vMuck = muck;
  vLot = -1.;
  #ifdef USE_INSTANCING
    // Many small ones: no two of one brown, and dull, or they are pralines. w 2 keeps its gloss.
    vLot = fract(float(gl_InstanceID)*.618);
    vMuck.w = muck.w > 1.5 ? 1. : muck.w*.42;
  #endif
`
const fragmentHead = (layers: number) => /* glsl */`
  uniform sampler2D mousseTile;
  varying vec3 vRest;
  varying vec4 vMuck;
  varying float vLot;
  vec3 mousseRaised(vec3 p, vec3 n, float h) { vec3 x = dFdx(p), y = dFdy(p), a = cross(y,n), b = cross(n,x); float det = dot(x,a); return normalize(abs(det)*n - sign(det)*(dFdx(h)*a + dFdy(h)*b)); }
  vec4 mousseLot(vec2 c, float s) { vec4 q = fract(vec4(c.xyxy + s*7.31)*vec4(.1031,.1030,.0973,.1099)); q += dot(q,q.wzxy + 33.33); return fract((q.xxyz + q.yzzw)*q.zywx); }
  // Hay that lies in the skin: each piece keeps to its own square, so none is ever cut in two. x how much, y how round.
  vec2 mousseHay(vec2 q) {
    vec2 sum = vec2(0.), wide = fwidth(q);
    float px = max(wide.x,wide.y);
    for (int i = 0; i < ${layers}; i++) {
      float turn = float(i)*1.17 + .4, c = cos(turn), s = sin(turn), size = .19 + .05*float(i);
      vec2 r = mat2(c,-s,s,c)*q/size + float(i)*3.7, cell = floor(r);
      vec4 lot = mousseLot(cell,float(i) + 1.);
      if (lot.w > .62) continue;
      vec2 f = r - cell - .5 - (lot.xy - .5)*.22;
      float a = lot.z*6.2832, len = .14 + .22*lot.x;
      vec2 way = vec2(cos(a),sin(a));
      float along = dot(f,way), off = dot(f,vec2(-way.y,way.x)) + .10*(lot.y - .5)*(along*along*9.);
      float d = length(vec2(max(0.,abs(along) - len),off))*size, half_ = .0026 + .0018*lot.y;
      float cover = smoothstep(half_ + px,half_ - px*.4,d)*min(1.,half_/(px*.55));
      sum = max(sum,vec2(cover,cover*(1. - smoothstep(0.,half_,d))));
    }
    return sum;
  }
`
const colour = /* glsl */`
  float mFold = vMuck.x, mDown = vMuck.y, mStalk = vMuck.z, mFresh = vMuck.w, mHigh = 0., mDull;
  {
    vec3 face = normalize(cross(dFdx(vRest),dFdy(vRest)) + 1e-9), w = abs(face);
    vec2 q = w.y > w.x && w.y > w.z ? vRest.xz : w.x > w.z ? vRest.zy : vRest.xy;
    vec4 broad = texture2D(mousseTile,(vRest.xz + vRest.y*vec2(.7,-.6))*.55), fine = texture2D(mousseTile,q*2.3 + .31);
    // The skin: warm where it bulges, dark in its folds.
    vec3 up = inverseTransformDirection(normalize(vNormal),viewMatrix);
    float bulge = clamp(.10 + .42*up.y + .45*(broad.r - .5) - mFold*.8,0.,1.);
    vec3 skin = mix(${linear(brown.body)},${linear(brown.lit)},bulge*.46);
    skin = mix(skin,${linear(brown.fold)},smoothstep(.25,1.,mFold)*.85);
    // A cut face, like a cake: soft brown, a mat of straw, the dark base.
    float ripple = mDown + .10*(broad.g - .5) + .05*(fine.r - .5) + (mDown > 0. ? .07*sin(vRest.x*2.3 + 1.)*sin(vRest.z*1.7 + 2.) : 0.), streak = texture2D(mousseTile,vec2(vRest.y*3.1,(w.x > w.z ? vRest.z : vRest.x)*.9 + .2)).b;
    float cut = smoothstep(.10,.22,ripple), mat_ = smoothstep(.40,.46,ripple)*(1. - smoothstep(.60,.66,ripple)), base = smoothstep(.62,.68,ripple);
    vec3 inside = mix(${linear('#6d4522')},${linear('#7c5229')},fine.g);
    inside = mix(inside,mix(${linear('#6b4a20')},${linear('#8c6a35')},smoothstep(.34,.66,streak)),mat_*(.30 + .70*smoothstep(.36,.60,broad.r)));
    inside = mix(inside,${linear('#402917')}*(.85 + .4*fine.g),base);
    if (vLot >= 0.) skin *= mix(vec3(.66,.74,.86),vec3(.96,1.06,1.20),vLot);
    vec3 c = mix(skin,inside,cut);
    vec2 hay = mStalk > .5 ? vec2(0.) : mousseHay(q)*smoothstep(.24,.44,broad.g + .25)*(1. - .7*smoothstep(.4,1.,mFold))*(1. - base*.6);
    c = mix(c,mix(${linear('#a9823e')},${linear('#e3c06a')},hay.y),hay.x*.92);
    float stalk = step(.5,mStalk);
    c = mix(c,mix(${linear('#b98f42')},${linear('#ecc977')},fine.b)*(1. - .55*mFold),stalk);
    diffuseColor.rgb = c;
    // Rough crumbs and chopped hay in patches; between them it stays smooth.
    vec3 r = vRest*23.; r += 1.3*sin(r.zxy*.61 + 2.1); r += .6*sin(r.yzx*1.7 + .4);
    float crumbs = sin(r.x)*sin(r.y + 1.1)*sin(r.z + .3), rough = smoothstep(.34,.62,broad.b*.6 + broad.r*.4)*(1. - stalk);
    diffuseColor.rgb *= 1. + (.20*crumbs - .06)*rough*(1. - hay.x);
    mDull = mix(mix(.80,.52,mFresh) + .12*(broad.g - .5) + .15*mFold + .12*rough,.80,cut);
    mDull = mix(mDull,.66,max(stalk,hay.x));
    // Its long soft unevenness is worked out, not looked up: a tile of 256 steps would show as grit in the gloss.
    vec3 s = vRest*7.; s += .9*sin(s.yzx*1.3 + 1.7);
    mHigh = (1. - stalk)*(.0075*(1. - cut)*sin(s.x)*sin(s.y + .6)*sin(s.z + 1.9) + (1. - cut)*rough*(1. - .85*mFresh)*.0042*crumbs + .0024*hay.y + cut*(.005*fine.g + .004*mat_*streak));
  }
`
export interface MousseLook { /** Hay drawn into the skin; by default as the settings have it. */ readonly hay?: boolean }
/** One paint for all of it: how fresh a place is stands in its own `muck` attribute. */
export function mousse(look: MousseLook = {}): T.MeshStandardMaterial {
  const tier = activeGraphics().shader, layers = look.hay === false ? 0 : tier === 'high' ? 3 : tier === 'medium' ? 2 : 1
  const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .45, metalness: 0, name: 'Moka · muck' })
  m.onBeforeCompile = shader => {
    shader.uniforms.mousseTile = { value: coatTile.map }
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertexBody)
    shader.fragmentShader = fragmentHead(layers) + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mDull;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (tier === 'low' ? '' : 'normal = mousseRaised(-vViewPosition,normal,mHigh);'))
      // Its gloss is warm, like glaze on a cake.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(vec3(.034),' + linear('#e6c08c') + '*.085,1. - smoothstep(.45,.7,mDull));\nmaterial.specularF90 = .45;')
      // In the folds it is dark for every light.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float shade = 1. - .72*mFold; float rim = 1. - max(0.,dot(normal,normalize(vViewPosition))); reflectedLight.indirectDiffuse *= vec3(1.34,1.22,1.08)*shade*(1. + .7*rim*rim); reflectedLight.indirectSpecular *= shade*shade; reflectedLight.directSpecular *= shade; ' + (tier === 'high' ? '' : 'reflectedLight.directDiffuse *= vec3(.52,.62,.80); reflectedLight.indirectDiffuse *= vec3(.62,.73,.94); reflectedLight.directSpecular *= .4; reflectedLight.indirectSpecular *= .5;') + ' }')
      // Brown in every shade: with little light it keeps its own hue and never goes black, and its tops have a warm edge against the sky.
      .replace('#include <opaque_fragment>', `{
        vec3 eye = vec3(.3,.6,.1); float has = dot(outgoingLight,eye)/max(dot(diffuseColor.rgb,eye),.004), edge = 1. - max(0.,dot(normal,normalize(vViewPosition))), top = max(0.,dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));
        outgoingLight = mix(outgoingLight,diffuseColor.rgb*has,.8*(1. - smoothstep(.25,1.1,has)));
        outgoingLight += diffuseColor.rgb*.5*exp(-has*2.4)*(1. - .45*mFold);
        outgoingLight += ${linear('#ffcf8a')}*edge*edge*edge*top*.10*min(1.,.35 + has)*(1. - mStalk);
      }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'moka-mousse-' + tier + layers
  return m
}
