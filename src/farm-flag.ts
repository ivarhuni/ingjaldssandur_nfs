import * as T from 'three'
import type { Frame } from './farm-kit'

// Retain the hall's original 91 mm module. Act No 34/1944, article 1:
// https://www.stjornarradid.is/library/?itemid=8150c9bd-ce32-11e9-9449-005056bc530c#page=1
// Official RGB colours from https://www.althingi.is/lagasafn/pdf/157a/2016032.pdf#page=1
const unit = .091, width = 25 * unit, height = 18 * unit

function crossPattern() {
  // Four texels per unit keep both borders distinct when the flag fills the
  // frame. Mipmapping resolves the cross into one stable mark at race speed.
  const step = 4, w = 25 * step, h = 18 * step
  const pixels = new Uint8Array(w * h * 4)
  const red = [220,30,53,255], white = [255,255,255,255], blue = [2,82,156,255]
  for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
    const d = Math.min(Math.abs((x + .5)/step - 9), Math.abs((y + .5)/step - 9))
    pixels.set(d < 1 ? red : d < 2 ? white : blue, 4 * (x + w * y))
  }
  const map = new T.DataTexture(pixels, w, h)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// The hoist stays pinned along its full height. A travelling fold raises
// the fly, while shorter diagonal ripples twist its two corners independently.
const wind = /* glsl */ `
  uniform float airTime;
  uniform float wet;
  vec4 flagPosition(vec2 st) {
    float u = st.x, v = st.y - .5;
    float t = airTime;
    float gust = sin(dot(modelMatrix[3].xz,vec2(.52,.22)) + 3.45*t);
    float lift = .56*sin(1.23*t + .61) + .44*gust;
    float swell = 5.3*t - 7.6*u + .86*v + .38*lift;
    float ripple = 9.6*t - 14.8*u - 2.5*v;
    float billow = sin(swell) + .34*sin(ripple);
    float fold = .135*billow + .055*sin(swell*.63 + v*4.4);
    float side = u*(.18 + .115*lift + .043*v) + (1.47-.47*u)*u*fold;
    float drop = u*(.195 + .072*wet - .128*lift + .061*billow)
               + u*u*.061*sin(ripple + 3.1*v);
    float drawIn = u*(.073 + .041*lift + u*(.048 - .035*cos(swell*2.)));
    float curvature = (.65*billow + .34*sin(ripple)) * smoothstep(0.,.46,u);
    return vec4(${width}*u - drawIn, ${height}*(st.y - 1.) - drop, side, curvature);
  }
`

export function icelandicFlag(p: Frame): void {
  // Little stays secure the tape against the existing square gable pole.
  for (const y of [-.045, .045 - height]) {
    p.box(0xb79c68, 0, y, 0, .105, .047, .105)
    p.box(0xf1ede3, .064, y, 0, .066, .033, .036)
  }
  const geometry = new T.PlaneGeometry(width, height, 24, 10).translate(width/2, -height/2, 0)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(width/2, -height/2 - .18, 0), 1.86)
  const cloth = new T.MeshLambertMaterial({map:crossPattern(), side:T.DoubleSide})
  const clock = p.kit.time
  const damp = new T.Uniform(p.kit.light === 'rain' ? 1 : 0)
  cloth.onBeforeCompile = shader => {
    shader.uniforms.airTime = clock
    shader.uniforms.wet = damp
    shader.vertexShader = wind + 'varying float crease;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec4 samplePoint = flagPosition(uv);
        crease = samplePoint.w;
        vec3 du = flagPosition(uv + vec2(.002,0.)).xyz - samplePoint.xyz;
        vec3 dv = flagPosition(uv + vec2(0.,.002)).xyz - samplePoint.xyz;
        vec3 objectNormal = normalize(cross(du,dv));
      `).replace('#include <begin_vertex>', 'vec3 transformed = samplePoint.xyz;')
    shader.fragmentShader = 'varying float crease;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      float edge = min(min(vMapUv.y,1.-vMapUv.y)*.72,1.-vMapUv.x);
      float pixel = max(.0001, fwidth(edge));
      float hem = 1.-smoothstep(.011-pixel,.011+pixel,edge);
      diffuseColor.rgb *= 1. - .23*hem*(1.-smoothstep(.012,.056,pixel));
      // The hollow of a fold sees less sky. From behind, that same fold
      // catches more light through the thin cloth.
      float facing = gl_FrontFacing ? crease : -crease;
      diffuseColor.rgb *= 1. + .19*facing - .18*smoothstep(.04,.98,-facing);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.81,.79,.72),1.-smoothstep(.029,.036,vMapUv.x));
      totalEmissiveRadiance += diffuseColor.rgb*.19;
    `)
  }
  const shadow = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking, side:T.DoubleSide})
  shadow.onBeforeCompile = shader => {
    shader.uniforms.airTime = clock
    shader.uniforms.wet = damp
    shader.vertexShader = wind + shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed = flagPosition(uv).xyz;')
  }
  cloth.addEventListener('dispose', () => shadow.dispose())
  const flag = new T.Mesh(geometry, cloth)
  flag.name = 'Vorblóm · Icelandic flag'
  flag.position.copy(p.origin)
  flag.rotation.y = p.yaw
  flag.customDepthMaterial = shadow
  p.kit.add(flag)
}
