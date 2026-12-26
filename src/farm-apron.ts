import * as T from 'three'
import { above } from './farm-footing'
import type { Frame } from './farm-kit'
import { corners, laySquare, sunOnSheet } from './ground-sheet'
import type { Turf } from './meadow-plan'
import { herbOut } from './meadow-size'
import { surfaceTexture } from './terrain-material'
import { hasYardGravel, yardGravelGLSL, yardGravelUniforms } from './yard-gravel'

type Site = 'astun' | 'hraun' | 'barn'

// In the local farmhouse frame, Ástún's drive bends north towards the
// existing spur by the shed. Hraun opens onto the yard inside the southern
// shelterbelt. The worn lines within each yard are artistic estimates.
const drives = {
  barn: [[-10.75,9.8],[-10.75,15.4],[-8.2,18.6],[.7,19.5],[10,19.1],[16.8,14.4],[17.55,6],[17.6,-6.1],[20.2,-10.7],[27.7,-11.3]],
  // It begins at the lowest step of the porch (art/blender/farms/houses.py).
  astun: [[-7.25,-.9],[-7.75,-3.6],[-7.3,-8.2],[-5.5,-12],[-1,-15.4],[5.6,-18.1],[13.7,-23.5]],
  hraun: [[-10.8,-6.3],[-11,-1.9],[-10.7,4.4],[-8,8.2],[-3.2,9.1],[1,8.58],[5.3,9.15],[13.7,9.4]],
}

// Bake a signed distance across the lane and its progress onto the ground.
// The shader can resolve the grass strip between the tyres at any angle.
function lane(site: Site) {
  const points = new T.CatmullRomCurve3(drives[site].map(([x,z]) => new T.Vector3(x,0,z))).getPoints(36)
  return (x: number, z: number) => {
    let closest = Infinity, side = 1, progress = 0
    for (let i = 1; i < points.length; ++i) {
      const a = points[i-1], b = points[i]
      const dx = b.x - a.x, dz = b.z - a.z, u = x - a.x, v = z - a.z
      const t = T.MathUtils.clamp((dx*u + dz*v) / (dx*dx + dz*dz),0,1)
      const distance = (u - t*dx)**2 + (v - t*dz)**2
      if (distance >= closest) continue
      closest = distance
      side = dx*v - dz*u < 0 ? -1 : 1
      progress = (i - 1 + t) / (points.length - 1)
    }
    return [side * Math.sqrt(closest), progress]
  }
}

/** No grass stands in the wheel tracks and before the doors. Between the tracks it stays, a little lower. */
const turf = ({ vertexShader, fragmentShader, uniforms, defines }: T.ShaderMaterial): Turf => () => {
  const end = fragmentShader.indexOf('float soil =')
  if (end < 0) throw Error('The shader of the farm drives has changed')
  return { cover: new T.ShaderMaterial({ name: 'Meadow · farm drive', uniforms, defines: { ...defines, RAIN: false }, vertexShader,
    fragmentShader: herbOut + fragmentShader.slice(0, end) + 'gl_FragColor = vec4(0.,0.,0.,smoothstep(.16,.62,wear)); herb = gl_FragColor; }',
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: T.CustomBlending,
    blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }) }
}

export function farmApron(p: Frame, site: Site, w: number, d: number) {
  const astun = site === 'astun', barn = site === 'barn'
  const light = p.kit.light
  const sample = lane(site)
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const positions: number[] = [], coords: number[] = [], indices: number[] = []
  // On the terrain's own triangles (ground-sheet.ts). Stay inside the race
  // shoulder, which passes south of Ástún and east of Hraun.
  const x0 = Math.round(p.origin.x / 2)*2, z0 = Math.round(p.origin.z / 2)*2
  const left = x0 - (barn ? 22 : 18), right = x0 + (barn ? 34 : astun ? 20 : 14)
  const top = z0 - (barn ? 20 : astun ? 28 : 14), bottom = z0 + (barn ? 28 : astun ? 14 : 18)
  const corner = corners((x, z) => {
    const u = c * (x - p.origin.x) - s * (z - p.origin.z)
    const v = s * (x - p.origin.x) + c * (z - p.origin.z)
    positions.push(x,p.kit.height(x,z),z)
    coords.push(u,v,...sample(u,v))
  })
  for (let z = top; z < bottom; z += 2) for (let x = left; x < right; x += 2) laySquare(p.kit.height,x,z,corner,indices)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('yard',new T.Float32BufferAttribute(coords,4))
  geometry.setIndex(indices)
  const stone = light === 'day' ? [.62,.576,.492] : light === 'sunset' ? [.54,.427,.361]
    : light === 'rain' ? [.338,.364,.388] : [.316,.329,.351]
  const stones = hasYardGravel()
  const material = new T.ShaderMaterial({
    defines: { ASTUN: astun, BARN: barn, RAIN: light === 'rain' }, lights: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog), ...sunOnSheet.uniforms(),
      grain: { value: surfaceTexture() },
      stone: { value: new T.Vector3(...stone) },
      // 1 where the building brings its own shade, fitted to its walls (farm-footing.ts).
      fitted: p.kit.fitted(barn ? 'barn-hraun' : site),
      home: { value: new T.Vector4(w/2,d/2,astun ? 1.75 : 3.05,astun ? -1.9 : -3.27) },
      ...(stones && yardGravelUniforms(light)),
    },
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    polygonOffsetUnits:-1, fog:true, toneMapped:false,
    vertexShader: /* glsl */`
      attribute vec4 yard;
      varying vec4 local;
      varying float range;
      ${stones ? 'varying vec2 spot;' : ''}
      ${sunOnSheet.vertexHead}
      #include <fog_pars_vertex>
      void main(){
        ${sunOnSheet.vertex}
        ${stones ? 'spot = position.xz;' : ''}
        local = yard;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        range = length(mvPosition.xyz);
        ${above}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      varying vec4 local;
      varying float range;
      uniform sampler2D grain;
      uniform vec3 stone;
      uniform vec4 home;
      uniform float fitted;
      ${sunOnSheet.fragmentHead}
      ${stones ? yardGravelGLSL : ''}
      #include <fog_pars_fragment>
      float boxDistance(vec2 p, vec2 size) {
        return length(max(abs(p) - size, vec2(0.)));
      }
      void main(){
        vec2 h = local.xy;
        vec4 grass = texture2D(grain,h / 17.);
        vec4 sand = texture2D(grain,h / 4.8);
        vec4 grit = texture2D(grain,h / 1.9);
        float rough = 1.3*(grass.r-.5) + .87*(sand.g-.43) + .45*(grit.r-.5) + .2*(sand.a-.5);
        float margin = boxDistance(h+vec2(home.x+.5*home.z,-home.w),vec2(.5*home.z,.86));
        #ifdef BARN
          // From the two mapped offsets at the common parcel centre.
          // A worn fan at the high western bay joins the southern track.
          float base = min(boxDistance(h-vec2(4.45,1.75),home.yx),
            boxDistance(h+vec2(10.75,0.),vec2(4.225,12.15)));
          margin = boxDistance(h-vec2(-10.75,12.18),vec2(2.16,.17));
          float turn = length((h-vec2(-10.75,13.1))/vec2(3.34,6.1));
          float court = length((h-vec2(13.8,13.7))/vec2(3.7,4.3));
          float end = length((h-vec2(-4.9,14.2))/vec2(1.14,4.7));
        #elif defined(ASTUN)
          float base = boxDistance(h,home.xy);
          float turn = length((h-vec2(-7.8,-2.9))/vec2(2.35,3.8));
          float court = length((h-vec2(-1.5,-15.9))/vec2(7.6,5.8));
          float end = length((h-vec2(.7,6.6))/vec2(5.1,1.65));
        #else
          float base = min(boxDistance(h-vec2(1.25,0.),vec2(home.x-1.25,home.y)),
            boxDistance(h+vec2(4.6,4.52),vec2(1.25,home.y-4.52)));
          float turn = length((h-vec2(-10.1,-2.4))/vec2(2.5,3.2));
          float court = length((h-vec2(-5.4,9.2))/vec2(4.45,2.5));
          float end = length((h-vec2(-4.7,2.2))/vec2(1.4,4.1));
        #endif
        float rim = 1. - smoothstep(.16,1.27,base + .73*rough);
        float apron = 1. - smoothstep(.58,1.26,min(turn,court) + .48*rough);
        float foot = 1. - smoothstep(.14,1.55,margin + .65*rough);
        float trail = 1. - smoothstep(.36,1.36,end + .55*rough);
        float lane = smoothstep(.02,.22,local.w) * (1.-smoothstep(.82,.99,local.w));
        float offset = abs(local.z + .29*(grass.g-.43) + .11*(sand.r-.5));
        float tread = lane * (1.-smoothstep(.09,.47,abs(offset-.765) + .35*rough));
        float shoulder = lane * (1.-smoothstep(.7,1.85,offset + .5*rough));
        float traffic = max(max(.91*tread,.44*shoulder),max(.81*apron,.88*foot));
        float wear = max(traffic,max(.53*trail,.69*rim));
        #ifdef ASTUN
          // Feet have rubbed the ground bare and pale before the lowest step.
          float sill = 1. - smoothstep(.45,1.1,length((h+vec2(home.x+home.z+.38,-home.w))/vec2(.8,1.05)) + .35*rough);
          wear = max(wear,.96*sill);
        #endif
        float soil = .69 + .27*smoothstep(.08,.73,wear) + .06*tread;
        // Resolve flecks of pale aggregate and darker basalt at 6–8 cm.
        // Mip-filtering the grain also softens the flecks as the car recedes.
        float chips = .95 + .37*(sand.r-.5) + .47*(grit.g-.43) + .38*(sand.a-.5)
                    + .46*(grass.b-.5) + .29*(grit.b-.5);
        vec3 shade = underSun(), pebbles = vec3(1.);
        ${stones ? /* glsl */`
        float high;
        pebbles = yardGravel(tread,shade.r,high);
        chips = mix(chips,.95,.7);
        wear = yardEdge(wear,high,range);` : ''}
        vec3 colour = stone * soil * chips;
        #ifdef ASTUN
          colour = mix(colour,stone*(1.02+.16*(chips-.95)),.75*sill);
        #endif
        colour *= pebbles * shade;
        #ifdef RAIN
          float pools = smoothstep(.42,.68,grass.r + .11*tread + .11*(sand.g-.43));
          colour = mix(colour,vec3(.46,.516,.556)*(.91+.19*grit.r),pools*traffic*.61);
        #endif
        float shadow = .51 * (1. - fitted) * (1. - smoothstep(.0,.49,min(base,margin)));
        float opacity = wear + (1.-wear)*shadow;
        colour *= wear*(1.-shadow)/max(.001,opacity);
        gl_FragColor=sRGBTransferEOTF(vec4(colour,opacity*(1.-smoothstep(90.,200.,range))));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
  const patch = new T.Mesh(geometry,material)
  patch.name = barn ? 'Hraun | barn track' : astun ? 'Ástún | farm drive' : 'Hraun | farm drive'
  patch.renderOrder = -2
  patch.userData.turf = turf(material)
  // Cull the pass only once its furthest visible edge is fully faded.
  geometry.computeBoundingSphere()
  const bounds = geometry.boundingSphere!
  const lod = new T.LOD()
  lod.position.copy(bounds.center)
  patch.position.copy(lod.position).negate()
  lod.addLevel(patch,0)
  lod.addLevel(new T.Object3D(),201 + bounds.radius)
  p.kit.add(lod)
}
