import { fastNormals } from './fast-normals'
import * as T from 'three'
import { farmGrain } from './farm-grain'
import { ranged } from './descent-scenery'
import type { Frame } from './farm-kit'

interface FarmSurface {
  key: string
  map: T.DataTexture
  cladding: string
  glazing: string
  roof: string
  paint?: { walls: string, boards: string }
}

// One layer over the existing low-detail house. The surface types share
// a filtered grain tile and a single draw. The ordinary shell stays visible in
// the far farm silhouettes on the pass.
function coating(p: Frame, surface?: FarmSurface) {
  const light = p.kit.light, groundFloor = p.origin.y
  const map = surface?.map ?? farmGrain(173)
  const material = new T.MeshLambertMaterial({ map, vertexColors: true })
  // The cut-out skins sit over solid walls, window backs and real roofs.
  // Keep their shadows on the shells and avoid casting twice.
  if (surface?.paint) material.userData.castShadow = false
  material.customProgramCacheKey = () => surface?.key ?? 'farm-finishes'
  material.onBeforeCompile = shader => {
    shader.uniforms.wet = { value: light === 'rain' ? 1 : 0 }
    shader.uniforms.room = { value: light === 'day' ? 0 : light === 'sunset' ? .76 : 1 }
    shader.uniforms.skyTint = { value: new T.Color(light === 'day' ? 0xc1e7fd : light === 'sunset' ? 0xffb4a1
      : light === 'rain' ? 0x9bbacf : 0x739cc4) }
    shader.vertexShader = 'attribute vec4 finish; varying vec4 vFinish;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish = finish;')
    if (surface?.paint) {
      // Grain runs continuously across the wall, including the cuts for
      // differently spaced windows. UVs still measure from each opening.
      shader.uniforms.groundFloor = { value: groundFloor }
      shader.vertexShader = 'uniform float groundFloor; varying vec2 vWall;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vWall = vec2(dot(position.xz,vec2(normal.z,-normal.x)),position.y-groundFloor);`)
      shader.fragmentShader = 'varying vec2 vWall;\n' + shader.fragmentShader
    }
    shader.fragmentShader = /* glsl */ `
      varying vec4 vFinish;
      uniform float wet;
      uniform float room;
      uniform vec3 skyTint;

      // A dark reveal with a narrow highlight on the folded edge. Fade
      // gracefully as the sheet spacing drops below a pixel on the approach.
      float joint(float position, float pitch, float depth, float width) {
        float p = (fract(position / pitch + .5) - .5) * pitch;
        float aa = max(.004, fwidth(position));
        float line = 1. - smoothstep(.0, width + aa, abs(p));
        float lip = 1. - smoothstep(.0, .7 * width + aa, abs(p + 1.2 * width));
        return 1. + (.72 * lip - line) * depth * min(1., 1.4 * width / aa)
          * (1. - smoothstep(.25 * pitch, .7 * pitch, aa));
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <opaque_fragment>', finishes(surface) + '\n#include <opaque_fragment>')
  }
  return material
}

const finishes = (surface?: FarmSurface) => /* glsl */ `
  vec2 st = vMapUv;
  ${surface?.paint ? 'float plankPixel = fwidth(st.x);' : ''}
  vec3 eye = normalize(vViewPosition);
  vec3 reflected = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
  float glancing = 1. - abs(dot(normal, eye));
  vec2 grainUV = ${surface?.paint ? 'vFinish.x > 3.5 ? vWall : st' : 'st'};
  float fine = texture2D(map, grainUV * .46).r - .5;
  float streak = texture2D(map, grainUV * vec2(.105,.009)).r - .5;
  float wash = texture2D(map, grainUV * vec2(.014,.008)).r - .5;
  if (vFinish.x < .5) {
    // Cladding in metres. The rain collects at the sill ends and spatters
    // the foot of the wall. Leave the exposed parts of the boards white.
    float y = st.y;
    float x = abs(mod(st.x, vFinish.y) - .5 * vFinish.y);
    float sill = y < 2.99 ? 1.63 : 4.54;
    ${surface?.cladding ?? ''}
    float below = sill - .5 * vFinish.w - .11 - y;
    float fromEdge = x - .5 * vFinish.z - .1;
    float frame = length(max(vec2(fromEdge, abs(sill-y)-.5*vFinish.w-.09), 0.));
    float runoff = max(.0, 1. - abs(fromEdge + .02 + .04 * wash) / .105)
      * smoothstep(0., .12, below) * (1. - smoothstep(.14,1.14,below));
    float soil = 1. - smoothstep(.29, .93 + .32 * wash + .18 * streak, y);
    float sheltered = smoothstep(5.06,5.68,y);
    float shade = .23 * (1. - smoothstep(.0,.16,frame)) + .32 * sheltered + .21 * soil;
    shade += .17 * (1. - smoothstep(.0, .36, below)) * step(.0, below)
      * (1. - smoothstep(-.05, .17, fromEdge));
    shade += runoff * (.08 + .13 * wet) * (.85 + streak);
    outgoingLight *= joint(y - .44, .218, .26, .016) * (1. - shade)
      * (1. + .068 * fine + .088 * wash + (.058 + .047 * wet) * streak);
    outgoingLight += skyTint * (.019 + .085 * wet) * glancing * glancing;
  } else if (vFinish.x < 1.5) {
    // Green, folded sheet metal. Follow the slope and clip the standing
    // seams at the two hip edges instead of extending them through space.
    float panel = texture2D(map, vec2((floor(st.x / vFinish.y) + .5) / 128., .4)).r;
    float glaze = glancing * glancing * (.12 + .27 * wet) * (.65 + .44 * panel + .24 * streak);
    // Brekka's painted sheets have their own filtered corrugation glint.
    // Limit the broad dry reflection so the low green hip keeps its hue.
    ${surface?.paint ? 'glaze *= .52+.48*wet;' : ''}
    outgoingLight = (outgoingLight * (.88 + .24 * panel + .12 * streak + .12 * wash + .07 * fine)
      + skyTint * glaze) * joint(st.x, vFinish.y, .57, .039);
    ${surface?.roof ?? ''}
  } else if (vFinish.x < 2.5) {
    ${surface?.glazing ?? `
    // The reflected sky moves across the panes with the camera. The
    // internal light falls off towards the jambs and behind the crossbars.
    vec2 skyPlane = reflected.xy * vec2(.12,.24) + .2 * reflected.zz;
    float haze = texture2D(map, skyPlane).r;
    float horizon = smoothstep(-.03, .29, reflected.y + .085 * haze);
    vec3 sky = skyTint * (.032 + .38 * horizon + .3 * glancing * glancing)
      * (.58 + .68 * haze + .075 * fine + wet * .24 * streak);
    vec2 edge = min(st, 1.-st);
    float reveal = smoothstep(.0,.13,min(edge.x,edge.y));
    float trim = vFinish.w > .5 ? 1. : smoothstep(.0,.075,min(abs(st.x-.55),abs(st.y-.68)));
    // Soft interior light sits behind the glass. Parallax reveals more of
    // the unlit window return when the player is alongside the house.
    vec3 up = viewMatrix[1].xyz;
    vec2 ray = vec2(dot(eye, cross(up,normal)), dot(eye,up));
    vec2 inside = st - .105 * ray / max(.31,dot(normal,eye));
    float folds = texture2D(map, vec2(inside.x * .093 + vFinish.z, .44)).r;
    float glow = smoothstep(.01, .27, min(inside.x, 1.-inside.x) + .11 * folds);
    float lamp = (.39 + .47 * glow + .32 * folds) * (.52 + .85 * inside.y);
    lamp *= .75 + .36 * fract(vFinish.z * 23.7);
    vec3 windowLight = diffuseColor.rgb * lamp * vec3(1.,.93,.99);
    float activeLight = vFinish.y * room;
    outgoingLight = mix(vec3(.008,.023,.036), windowLight, activeLight) + sky * (1. - .54 * activeLight);
    if (vFinish.w > 1.5) {
      // Sheer curtains sit just inside the glass. Looking past the jambs
      // reveals a deeper room and a band of shade under the blind.
      float width = .09 + .14 * fract(13.3 * vFinish.z);
      float linen = 1. - smoothstep(width-.018, width+.024, min(inside.x,1.-inside.x) + .025*inside.y);
      float pleat = .5 + .5 * sin(inside.x * 83. + vFinish.z + .6*inside.y);
      vec3 drape = mix(vec3(.23,.24,.22), windowLight*1.24, activeLight) * (.66 + .34*pleat);
      float blind = smoothstep(.81,.85,inside.y + .13*fract(vFinish.z*7.9));
      float jamb = smoothstep(-.01,.055,min(inside.x,1.-inside.x));
      // A broken skyline reflected in the glass keeps the unlit rooms
      // legible, even when the camera is above the ridge.
      float ridge = .10 + .13*sin(reflected.x*5.3+reflected.z*3.9) + haze*.07;
      float glint = smoothstep(ridge-.045,ridge+.06,reflected.y);
      outgoingLight *= vec3(.95,.87,.77);
      outgoingLight += skyTint * (.05 + .15*glint) * (.5+.6*haze) * (1.-.8*activeLight);
      outgoingLight = mix(outgoingLight, drape + sky*.43, linen*.92);
      outgoingLight *= (.55 + .45*jamb) * (1. - blind*.34);
    }
    outgoingLight *= (.54 + .46 * reveal) * (.77 + .23 * trim);
    `}
  } else if (vFinish.x < 3.5) {
    // Splashback on the plinth and damp grit along the concrete treads.
    float tread = vFinish.y;
    float exposed = smoothstep(.0, .34, st.y + wash * .09);
    outgoingLight *= (.68 + .32 * exposed + .18 * fine + .16 * wash + .13 * streak);
    outgoingLight += skyTint * wet * .11 * tread * (.72 + .32 * wash);
  } else if (vFinish.x > 5.5) {
    ${surface?.paint?.boards ?? `
    // The low Sæból house has pale vertical cladding and a weathered
    // red roof. Filter the fine ribs before they alias on the approach.
    bool roof = vFinish.x > 6.5;
    float pitch = roof ? vFinish.y : .146;
    float rib = joint(st.x,pitch,roof?.32:.25,.013);
    float weather = .12*fine + .19*wash + (.14+.065*wet)*streak;
    float edge = 1.-smoothstep(.18,.68,st.y);
    float overhang = roof ? 0. : smoothstep(vFinish.y-.36,vFinish.y,st.y);
    outgoingLight *= rib * (1. + weather - .26*edge - .39*overhang);
    if (roof) {
      float bloom = smoothstep(.12,.42,wash+.38*streak);
      outgoingLight = mix(outgoingLight, skyTint*.51, .22*bloom);
    }
    outgoingLight += skyTint * (.028 + .14*wet) * glancing * glancing;
    `}
  } else {
    ${surface?.paint?.walls ?? `
    // Rendered walls. Local coordinates are metres from the window axis
    // and eave. Tracks below the sill wash out on the exposed plaster.
    vec2 delta = vec2(abs(st.x),abs(st.y-vFinish.y)) - vFinish.zw;
    float under = vFinish.y - vFinish.w - st.y;
    float damp = smoothstep(.01,.15,under) * (1.-smoothstep(.22,1.2,under))
      * (1. - smoothstep(.01,.13,abs(delta.x + .025 + .055*wash)));
    float recess = 1. - smoothstep(.0,.22,length(max(delta,0.)));
    float eave = vFinish.x > 4.5 ? 0. : smoothstep(-.61,-.045,st.y);
    float sillShadow = smoothstep(.0,.06,under)*(1.-smoothstep(.06,.46,under))*(1.-smoothstep(-.1,.22,delta.x));
    float grain = .115*fine + .155*wash + (.078+.055*wet)*streak;
    outgoingLight *= (1. + grain) * (1. - .37*eave - .21*recess - .18*sillShadow - (.13+.17*wet)*damp);
    outgoingLight += skyTint * (.012 + wet*.067) * glancing*glancing;
    `}
  }
`

type Point = [x: number, y: number, z: number, u: number, v: number]
type Finish = [cladding: 0, bay: number, width: number, height: number]
  | [roof: 1, pitch: number, unused: 0, extra: 0]
  | [glass: 2, lit: number, variation: number, style: number]
  | [concrete: 3, tread: number, unused: 0, extra: 0]
  | [siding: 6 | 7, eaveOrPitch: number, halfWidth: number, style: number]
  | [gable: 8, halfWidth: number, rise: number, vent: number]
  | [door: 9, halfWidth: number, halfHeight: number, lightCentre: number]
  | [render: 4 | 5, centre: number, halfWidth: number, halfHeight: number]

export function farmFinish(p: Frame, surface?: FarmSurface) {
  const positions: number[] = [], uv: number[] = [], surfaces: number[] = [], colors: number[] = [], indices: number[] = []
  const color = new T.Color()
  function quad(f: Frame, tint: number, finish: Finish, a: Point, b: Point, c: Point, d: Point) {
    const i = positions.length / 3
    color.setHex(tint)
    for (const [x,y,z,u,v] of [a,b,c,d]) {
      const q = f.point(x,y,z)
      positions.push(q.x,q.y,q.z)
      colors.push(color.r,color.g,color.b)
      uv.push(u,v)
      surfaces.push(...finish)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }

  let pane = 0
  function glass(f: Frame, w: number, h: number, tint: number, style: boolean | 'curtains' | 'shed' = false) {
    const x = w / 2, y = h / 2
    const kind = style === 'shed' && surface?.paint ? 3 : style === 'curtains' ? 2 : style ? 1 : 0
    quad(f, tint || 0x182d3e, [2, tint ? 1 : 0, ++pane * .137, kind],
      [-x,-y,0,0,0], [x,-y,0,1,0], [x,y,0,1,1], [-x,y,0,0,1])
  }

  function step(f: Frame, height: number, center: number, w: number, d: number) {
    const x = w / 2, y = height + .004, front = center + d/2, back = center - d/2
    quad(f, 0xb6bdba, [3, 1, 0, 0],
      [-x,y,front,-x,d], [x,y,front,x,d], [x,y,back,x,0], [-x,y,back,-x,0])
  }

  function finish(name: string) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('finish', new T.Float32BufferAttribute(surfaces, 4))
    geometry.setIndex(indices)
    fastNormals(geometry)
    const mesh = new T.Mesh(geometry, coating(p, surface))
    mesh.name = name
    p.kit.add(ranged(mesh, 140))
  }
  return { quad, glass, step, finish }
}
