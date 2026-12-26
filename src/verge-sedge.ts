import * as THREE from 'three'
import { activeGraphics } from './graphics'
import { stands } from './snow-skin'
import { drain, type Steps } from './steps'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'

const width = 256, height = 128
let atlas: Uint8Array<ArrayBuffer> | undefined
let fineAtlas: Uint8Array<ArrayBuffer> | undefined

// Two silhouettes with irregular crowns. Red stores light on the leaf,
// green the ripe straw and blue the silver awns. Weight each by coverage
// before mip filtering so thin stems retain their colour against the sky.
function* paintSedge(fine = false): Steps<Uint8Array<ArrayBuffer>> {
  let seed = 475
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
  const pixels = new Uint8Array(2 * width * height * 4)
  for (let tile = 0; tile < 2; tile++) {
    function stroke(x: number, y: number, radius: number, leaf: number, gold: number, silver: number) {
      for (let u = Math.ceil(x-radius-.5); u < x+radius+.5; u++) {
        if (u < 3 || u >= width-3) continue
        const k = (y * width * 2 + tile * width + u) * 4
        const a = Math.min(1, radius + .5 - Math.abs(u-x))
        const rest = 1 - a
        pixels[k] = leaf * a * 255 + rest * pixels[k]
        pixels[k+1] = gold * a * 255 + rest * pixels[k+1]
        pixels[k+2] = silver * a * 255 + rest * pixels[k+2]
        pixels[k+3] = a * 255 + rest * pixels[k+3]
      }
    }

    // Fan out from clusters of narrow roots. The longer, more upright
    // flowering stems emerge from between the leaves in each cluster.
    const crowns = tile ? [.23,.41,.59,.7,.81] : [.2,.31,.47,.54,.73]
    const heights = tile ? [.76,.95,1,.82,.91] : [.91,.77,1,.92,.81]
    // A stride coprime with the crown count spreads the seed heads around.
    const stemSpacing = fine ? (tile ? 7 : 9) : (tile ? 11 : 16)
    const silverChance = fine ? (tile ? .08 : .32) : (tile ? .21 : .65)
    for (let i = 0; i < (fine ? 286 : 215); i++) {
      if (i % 36 === 0) yield
      const centre = crowns[i % crowns.length]
      const root = centre + .11 * (random() - .5)
      const stem = i % stemSpacing === 0
      const spread = (random() - .5) * (stem ? .23 : fine ? .53 : .42)
      // Give each crown its own height. The broken upper line lets light
      // show between flowering stems even when several fans overlap.
      const rise = fine ? heights[i % heights.length] : 1 - .95 * Math.abs(centre - .5)
      const length = height * rise * (stem ? .78 + .22*random() : fine ? .37+.56*random() : .29 + .52*random())
      const lean = .04 + (root-centre) * .74 + .29*spread
      const curl = stem ? .018 : spread * .87
      const thickness = stem ? .81 : 1.05 + .94*random()
      const pale = random() < silverChance
      const warmth = random() < .18 ? .32 : .03
      const gloss = .56 + .42*random()
      for (let y = 0; y < length; y++) {
        const t = y / length
        const x = (root + t * (lean + curl*t)) * width
        const light = (fine ? .105 + .66*t + .235*t*t : .095 + .91 * t*t) * gloss
        if (stem && t > .81) {
          // Alternating spikelets taper back to a single fine awn.
          const s = (t-.81)/.19
          const plume = 4*s*(1-s)
          const tooth = Math.sin(2.1*y + (fine ? 8*spread : 0))
          const shade = ((fine ? .8 : .62) + .18*tooth) * gloss
          stroke(x + tooth*plume*.72,y,.54 + plume*(fine ? 1.47 : 1.73),.06,pale ? .18 : shade,pale ? shade : .06)
        } else {
          const r = stem ? thickness : thickness * (1-t) + .19
          const gold = fine ? warmth*.64 + .12*t*t*t : warmth
          stroke(x,y,r,light*(1-gold),light*gold,0)
        }
      }
    }
  }
  return pixels
}

export function* sedgeSteps(): Steps<void> {
  if (activeGraphics().shader === 'high') fineAtlas ??= yield* paintSedge(true)
  else atlas ??= yield* paintSedge()
}
export function sedgeTexture() {
  // Keep only the immutable pixel buffer across restarts. Stage owns and
  // disposes the GPU texture and its source with the rest of each world.
  const data = activeGraphics().shader === 'high' ? (fineAtlas ??= drain(paintSedge(true))) : (atlas ??= drain(paintSedge()))
  const map = new THREE.DataTexture(data, width*2, height)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Dead grass in the snow: a few thin stalks from one foot, no two of a length, and
// all of them lie over with the wind. Smooth snow covers them.
export const deadGrass = {
  stands,
  /** Where a corner of the fan stands, from its foot: side -1 to 1 at the top, 0 at the foot. */
  vertex: /* glsl */`
    vec3 deadStalk(float side, float up, float tall, float turn) {
      vec2 lee = vec2(-.92,-.39), across = mat2(cos(turn),sin(turn),-sin(turn),cos(turn)) * vec2(-lee.y,lee.x);
      vec2 top = lee * (.62 + .22*(1.-side*side)) + across * side * .46;
      return vec3(top.x,1.,top.y) * tall * up;
    }
  `,
  // The number of a tuft stands before the point in its across coordinate: 2 n + 0 to 1.
  // Each pixel meets one stalk, and a stalk is never thinner than a pixel, only fainter.
  fragment: (thick: number, faint: boolean) => /* glsl */`
    float tuftNo = floor(vMapUv.x*.5), fan = vMapUv.x - 2.*tuftNo - .5, up = vMapUv.y;
    // The whole tuft hangs a little to one side.
    float hang = .22*fract(tuftNo*.381) - .11, side = fan - hang*up*up;
    float stalkNo = floor(clamp(1.25*side/max(up,.001) + .5,0.,.999)*7.);
    vec3 lot = fract(sin(vec3(stalkNo,stalkNo+7.3,stalkNo+17.9)*12.99 + tuftNo*78.23)*vec3(437.5,281.3,353.7));
    float aim = .8*((stalkNo + .5 + .5*(lot.x-.5))/7. - .5) + .05*(lot.y-.5)*up, runs = aim + 2.*hang*up;
    float tallest = .42 + .58*lot.z, along = up/tallest;
    float ear = step(.45,lot.y) * smoothstep(.72,.80,along) * (1.-smoothstep(.92,1.,along));
    float thick = ${thick.toFixed(4)} * (1. - .7*along + 1.1*ear);
    float pixel = max(1e-5,length(vec2(uvX.x - runs*uvX.y,uvY.x - runs*uvY.y)));
    float stalk = clamp((max(thick,.5*pixel) - abs(side - aim*up))/pixel + .5,0.,1.) * step(along,1.)${faint ? ' * min(1.,2.*thick/pixel)' : ''};
  `,
}

const fanUV = /* glsl */`
          // Pin every stalk to the common root, including the outer ones.
          float centre = .25 + .5 * step(.5,coords.x);
          coords.x = centre + (coords.x-centre)/max(.01,coords.y);
`

// Shared by the outer verge and the radial tufts on the shoulder. A negative
// U selects the solid geometry drawn in the same batch as the latter.
export function shadeSedge(shader: THREE.WebGLProgramParametersWithUniforms, track: Track, light: SkyLight, fine: boolean) {
  const sky = light === 'day' ? new THREE.Color(1,.98,.92) :
    light === 'sunset' ? new THREE.Color(.88,.51,.29) :
    light === 'rain' ? new THREE.Color(.28,.33,.38) : new THREE.Color(.13,.18,.26)
  shader.uniforms.sun = {value:skyDirection(track,light)}
  shader.uniforms.skyTint = {value:sky}
  // Straw in the snow, as bright as the snow that it stands in lets it be.
  shader.uniforms.strawLight = {value: light === 'day' ? (fine ? new THREE.Color(.66,.52,.36) : new THREE.Color(1,.93,.82)) :
    light === 'sunset' ? new THREE.Color(1,.60,.34) : light === 'rain' ? new THREE.Color(.5,.50,.48) :
    fine ? new THREE.Color(3.2,2,.8) : new THREE.Color(1.8,1.65,1.4)}
  if (fine) {
    shader.defines = {...shader.defines, SUNLIT_SEDGE:1}
    shader.uniforms.directSun = {value:light === 'day' || light === 'sunset' ? 1 : 0}
  }
  shader.vertexShader = /* glsl */`
    uniform vec3 sun, skyTint;
    varying vec3 vStraw;
    #ifdef WINTER
      uniform vec3 strawLight;
    #endif
    #ifdef SUNLIT_SEDGE
      uniform float directSun;
      // Backlighting is strongest in the upper, thin part of each blade.
      // Compute it per vertex so the atlas still needs one filtered sample.
      vec3 sunlitBlade(vec3 tint, vec3 view, float height) {
        float range = max(.01, length(view));
        float through = max(0., dot(sun, -view) / range);
        float transmission = through * through * directSun * (1.-smoothstep(22.,78.,range));
        vec3 leaf = tint * mix(vec3(.48,.83,.64), vec3(.91,1.38,.83), height);
        return leaf + skyTint * vec3(.29,.32,.08) * height * transmission;
      }
    #endif
    vec3 straw(vec3 view, float height) {
      float range = length(view);
      float back = max(0., dot(sun, -view) / max(range,.01));
      float glow = back * back * (1. - smoothstep(12., 48., range));
      float highlight = .31 * glow + .26 * (1. - smoothstep(6., 32., range));
      #ifdef SUNLIT_SEDGE
        highlight += directSun * height * (.18 + .69 * glow);
      #endif
      return skyTint * (.29 + .17*height + highlight);
    }
  ` + shader.vertexShader
  shader.fragmentShader = 'varying vec3 vStraw;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', /* glsl */`
      #ifdef WINTER
      vec2 uvX = dFdx(vMapUv), uvY = dFdy(vMapUv);
      if (vMapUv.x > 1.6) {
        ${deadGrass.fragment(.014,fine)}
        #ifdef ALPHA_TO_COVERAGE
          if (stalk < .05) discard;
          diffuseColor.a = stalk;
        #else
          if (stalk < .35) discard;
        #endif
        vec3 dry = mix(vec3(.48,.35,.17),vec3(.70,.56,.29),lot.y) * (.5 + .5*min(1.,1.6*along)) + ear*vec3(.10,.08,.04);
        diffuseColor.rgb = dry * vColor.rgb;
      } else if (vMapUv.x >= 0.) {
        // The snow has sunk round the foot and lies in its own blue shade there.
        #ifndef ALPHA_TO_COVERAGE
          discard;
        #endif
        float deep = .5*(1. - smoothstep(.25,1.,2.*length(vMapUv - vec2(1.,.5))));
        if (deep < .05) discard;
        diffuseColor.a = deep;
        diffuseColor.rgb = vec3(.20,.29,.46) * vColor.rgb;
      } else {
        diffuseColor.rgb *= vColor.rgb;
      }
      #else
      if (vMapUv.x >= 0.) {
        vec2 coords = vMapUv;
        #ifdef SEDGE_FAN
          ${fanUV}
        #endif
        vec4 reed = texture2D(map, coords);
        #ifdef ALPHA_TO_COVERAGE
          // Use the filtered coverage itself. A binary cutoff makes fine
          // stems switch on and off as the shoulder sweeps past the car.
          if (reed.a < .065) discard;
          diffuseColor.a = smoothstep(.06,.88,reed.a);
        #else
          if (reed.a < alphaTest) discard;
        #endif
        vec3 heads = vStraw * (reed.g * vec3(.86,.62,.25) + reed.b * vec3(.82,.87,.88));
        #ifdef SUNLIT_SEDGE
          // The oldest spikelets keep a green calyx. Avoid a solid pale
          // band where several sprays overlap in a distant mip level.
          heads = heads*.42 + vColor.rgb * (.39*reed.g+.29*reed.b);
        #endif
        diffuseColor.rgb = (reed.r * vColor.rgb + heads) / reed.a;
      } else {
        diffuseColor.rgb *= vColor.rgb;
      }
      #endif
    `)
    .replace('#include <color_fragment>', '')
    .replace('#include <alphatest_fragment>', '')
}

const fanProjection = /* glsl */`
      vec4 tuft = instanceMatrix * vec4(transformed, 1.);
      vec3 root = instanceMatrix[3].xyz;
      vec3 view = sedgeEye - root;
      float range = length(view);
      float nearField = 1. - smoothstep(28., 83., range);
      float phase = dot(root.xz,vec2(.52,.22)) + windTime * 3.45;
      float flutter = sin(dot(root.xz,vec2(1.77,.27)) + windTime * 5.07 + uv.x*1.8);
      float bend = (.15 + .13 * sin(phase) + .064 * flutter) * nearField;
      // The two faces meet along a slightly raised fold. A single
      // buried point keeps the foot compact on a sloping bank.
      float flare = .55 + .35 * fract(root.x*.37 + root.z*.51);
      vec2 spread = tuft.xz - root.xz;
      #ifdef SUNLIT_SEDGE
        flare += .20;
      #endif
      tuft.xz = root.xz + spread * flare
        + instanceMatrix[2].xz * (.18 * uv.y * (1.-abs(uv.x*2.-1.)));
      tuft.y -= .038 * (1. - uv.y);
      float h = max(0.,tuft.y - root.y);
      tuft.xz -= vec2(.92,.39) * h * bend;
      tuft.y -= h * bend * bend * .5;
      #ifdef WINTER
        float exposed = ${deadGrass.stands('root')}, own = fract(root.x*.37 + root.z*.51);
        float tall = exposed * clamp(.8*instanceMatrix[1].y + .13,.26,.66) * (1. + .22*bend);
        tuft.xyz = root + deadStalk(2.*uv.x-1.,uv.y,tall,2.2*fract(root.x*1.7 + root.z*2.3) - 1.1);
        tuft.xz -= vec2(.92,.39) * .5 * bend * tall * uv.y;
      #endif
      tuft.xyz = mix(tuft.xyz, root, smoothstep(54., 124., range));
      vec4 mvPosition = modelViewMatrix * tuft;
      gl_Position = projectionMatrix * mvPosition;

      float tile = step(.5, fract(root.x*.31 + root.z*.24));
      vMapUv.x = .5 * (tile + (instanceMatrix[0].x < 0. ? uv.x : 1.-uv.x));
      #ifdef WINTER
        vMapUv = vec2(uv.x + 2. + 2.*floor(own*61.),uv.y);
      #endif
`

// Match the folded silhouette, wind phase, texture choice and distance
// fade in the light pass. The shadow camera sits high above the valley,
// so take the actual viewing position from the render callback.
export function sedgeShadows(material: THREE.MeshBasicMaterial, time: THREE.Uniform<number>) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking:THREE.RGBADepthPacking })
  const eye = new THREE.Uniform(new THREE.Vector3())
  const fine = activeGraphics().shader === 'high'
  if (fine) depth.customProgramCacheKey = () => 'sunlit-meadow-depth'
  depth.onBeforeCompile = shader => {
    if (fine) shader.defines = {...shader.defines,SUNLIT_SEDGE:1}
    shader.uniforms.windTime = time
    shader.uniforms.sedgeEye = eye
    shader.vertexShader = 'uniform vec3 sedgeEye;\nuniform float windTime;\n' + deadGrass.vertex +
      shader.vertexShader.replace('#include <project_vertex>',fanProjection)
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #ifdef WINTER
        // Thicker than the stalks: their shadows run together at the foot.
        vec2 uvX = dFdx(vMapUv), uvY = dFdy(vMapUv);
        ${deadGrass.fragment(.026,false)}
        diffuseColor.a *= stalk;
      #else
        vec2 coords = vMapUv;
        ${fanUV}
        diffuseColor.a *= texture2D(map, coords).a;
      #endif
    `)
  }
  material.addEventListener('dispose',()=>depth.dispose())
  return (mesh:THREE.InstancedMesh) => {
    mesh.customDepthMaterial = depth
    mesh.onBeforeShadow = (_renderer,_scene,camera) => {
      eye.value.setFromMatrixPosition(camera.matrixWorld)
    }
  }
}

export function sedgeMaterial(track: Track, time: THREE.Uniform<number>, light: SkyLight, map: THREE.DataTexture) {
  const fine = activeGraphics().shader === 'high'
  const mat = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, map, alphaTest: .39, toneMapped: false,
    alphaToCoverage: fine && activeGraphics().msaa > 0,
  })
  if (fine) mat.customProgramCacheKey = () => 'sunlit-meadow'
  mat.onBeforeCompile = shader => {
    shader.defines = {...shader.defines, SEDGE_FAN:1}
    shader.uniforms.windTime = time
    shadeSedge(shader,track,light,fine)
    shader.vertexShader = 'uniform float windTime;\n' + deadGrass.vertex + shader.vertexShader.replace('#include <project_vertex>', /* glsl */`
      vec3 sedgeEye = cameraPosition;
      ${fanProjection}
      vStraw = straw(view, uv.y) * (.68 + vColor.g);
      vColor.rgb *= vec3(.97,1.06,.79) * (.87 + .54*uv.y);
      #ifdef SUNLIT_SEDGE
        vColor.rgb = sunlitBlade(vColor.rgb,view,uv.y);
      #endif
      #ifdef WINTER
        vColor.rgb = strawLight * (.82 + .36*fract(7.3*own));
      #endif
    `)
  }
  return mat
}
