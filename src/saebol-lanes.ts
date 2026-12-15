import * as T from 'three'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { terrainFor } from './terrain-height'
import { surfaceTexture } from './terrain-material'
import { surveyRoads } from './tracks'

// East and south in metres from the Sæból course origin. The same two-channel
// print serves all five approaches. Only the draped triangles vary by course.
const lat = 66.0572, lon = -23.7049
const left = -196, north = -44, width = 320, depth = 208
const cols = width * 2, rows = depth * 2
let print: Uint8Array<ArrayBuffer> | undefined

function wearMap() {
  const data = new Uint8Array(cols * rows * 2)
  const smooth = T.MathUtils.smoothstep
  // R is compacted ground and G is the paired wheel wear. Combine paths
  // before filtering so crossings and turning areas darken only once.
  function lane(points: number[][], radius: number, hard: number, wheels: number) {
    for (let i = 1; i < points.length; ++i) {
      const [a,b] = points[i-1], [c,d] = points[i]
      const dx = c-a, dz = d-b, length2 = dx*dx + dz*dz
      const x0 = Math.floor(2*(Math.min(a,c)-radius-left)), x1 = 2*(Math.max(a,c)+radius-left)
      const z0 = Math.floor(2*(Math.min(b,d)-radius-north)), z1 = 2*(Math.max(b,d)+radius-north)
      for (let v = z0; v < z1; ++v) {
        for (let u = x0; u < x1; ++u) {
          const x = left+u*.5+.25-a, z = north+v*.5+.25-b
          const t = (dx*x+dz*z)/length2
          const along = T.MathUtils.clamp(t,0,1)
          const r = Math.sqrt((x-along*dx)**2 + (z-along*dz)**2)
          if (r >= radius) continue
          const j = 2*(v*cols+u)
          data[j] = Math.max(data[j],255*hard*(1-smooth(r,.46*radius,radius)))
          if (wheels && t >= -.02 && t <= 1.02)
            data[j+1] = Math.max(data[j+1],255*wheels*(1-smooth(Math.abs(r-.8),.12,.52)))
        }
      }
    }
  }
  // IS 50V samgongur_linur 81743 / 93055. Follow the very same eastern
  // centreline as airfield-fields until its pigment runs out at the bend.
  const east = surveyRoads[0].slice(-7,-3).map(([x,y])=>[(x-lon)*45400,(lat-y)*111500])
  lane([[117,100.35],...east,[-29,78.8],[-36,78],[-40,75],[-42,70],[-43,62],
    [-41,40],[-40,17],[-39,7],[-37,1],[-33,-4],[-28,-6]],2.62,.96,.51)
  // F1 spur 89682. Keep grass between the tyres. The final approach and
  // the south farm's private yard are estimates from the overhead image.
  lane([[-37,78],[-58,76],[-96,70],[-132,64],[-151,59],[-167,54],
    [-177,49],[-184,44],[-188,38]],1.98,.27,.93)
  lane([[-185,43],[-188,36]],4.2,.59,0)
  // Follow the toe of the sloping bank east of the barn, keeping the
  // broad working apron on the flatter ground by its south-facing bays.
  lane([[17,85],[9,85],[3,86],[-7,93],[-14,97],[-16,100],[-16,106],
    [-11,119],[-8,130],[-8,136],[-12,141],[-20,143],[-31,143],[-41,146]],2.79,.85,.67)
  lane([[-8,134],[-9,143],[-8,150]],2.16,.43,.83)
  lane([[-7,148],[-5,151]],3.14,.57,0)
  lane([[-13,78.5],[-7,79],[-3,81],[-2,85],[-4,91]],2.69,.81,.47)
  lane([[-3,81],[3,82],[7,85]],4.37,.81,0)
  lane([[-23,100],[-16,101]],3.14,.44,0)
  lane([[-26,139],[-42,145],[-52,135]],6.67,.73,0)
  lane([[-50,139],[-53,130]],7.9,.69,0)
  lane([[-27,135],[-26,140],[-30,144],[-46,143],[-51,136]],2.18,.5,.54)
  lane([[-36,138],[-33,145]],2.14,.52,.51)
  // The main yard is mostly grass even where tractors turn. Light scuffs
  // follow the equipment to the north of the porch (WA1I7DGZRIk, 0:52).
  lane([[-35,-2],[-29,-6]],5.6,.81,0)
  lane([[-29,-6],[-18,-5],[-12,-3],[-8,-1]],1.64,.52,0)
  lane([[-31,-5],[-24,-11],[-19,-17],[-16,-23]],2.24,.29,.67)
  lane([[-23,-11],[-16,-21]],6.25,.24,0)
  lane([[-18,-19],[-10,-21],[1,-22],[13,-22]],1.85,.14,.48)
  // The near-white circle in the northeast corner of the garden is
  // visible from above and in the flight. Mark its colour only.
  lane([[11.8,-12.4],[11.9,-12.4]],3.45,.96,0)
  return data
}

// Only Sæból 1 puts its roadside planting belt across these lanes.
export function saebolVergeMask(track: Track) {
  if (track.id !== 'saebol-1') return
  const pixels = print ??= wearMap()
  const x0 = (lon-track.lon)*45400 + left, z0 = (track.lat-lat)*111500 + north
  return (x: number,z: number) => {
    const u = Math.floor((x-x0)*2), v = Math.floor((z-z0)*2)
    return u >= 0 && u < cols && v >= 0 && v < rows && pixels[2*(v*cols+u)] > 8
  }
}

export function saebolLanes(track: Track, light: SkyLight): T.Object3D | undefined {
  if (!['saebol','saebol-1','saebol-3','airport','road-624'].includes(track.id)) return
  const land = terrainFor(track)
  const pixels = print ??= wearMap()
  const dx = (lon-track.lon)*45400, dz = (track.lat-lat)*111500
  const x0 = Math.floor((dx+left)/2)*2, z0 = Math.floor((dz+north)/2)*2
  const positions: number[] = [], coords: number[] = [], indices: number[] = []
  const stride = width/2+1
  const grid = new Uint16Array(stride*(depth/2+1))
  const shoulder = track.width/2 + 2
  function vertex(x: number,z: number) {
    const key = ((z-z0)*stride + x-x0)/2
    if (grid[key]) return grid[key]-1
    const u = x-dx, v = z-dz
    const fade = land.inYard(x,z) ? 0 : T.MathUtils.smoothstep(land.nearbyRoad(x,z)-shoulder,3,10)
    positions.push(x,land.height(x,z),z)
    coords.push(u,v,fade*(1-T.MathUtils.smoothstep(u,0,115)))
    grid[key] = positions.length/3
    return grid[key]-1
  }
  // Subdivide on the terrain's two-metre lattice and diagonal. Only keep
  // cells intersecting the paint, with a narrow border for mip filtering.
  for (let z = z0; z < z0+depth; z += 2) {
    for (let x = x0; x < x0+width; x += 2) {
      const j = 2*(Math.floor((z+1-dz-north)*2)*cols+Math.floor((x+1-dx-left)*2))
      if (!pixels[j] && !pixels[j-8] && !pixels[j+8] && !pixels[j-8*cols] && !pixels[j+8*cols]) continue
      if (land.nearbyRoad(x+1,z+1)<shoulder+3 || land.nearbyRiver(x+1,z+1)<15) continue
      const a = vertex(x,z), b = vertex(x,z+2), c = vertex(x+2,z), d = vertex(x+2,z+2)
      indices.push(a,b,c,b,d,c)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('yard',new T.Float32BufferAttribute(coords,3))
  geometry.setIndex(indices)
  const map = new T.DataTexture(pixels,cols,rows,T.RGFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 2
  map.generateMipmaps = map.needsUpdate = true
  const stone = light === 'day' ? [.596,.549,.475] : light === 'sunset' ? [.51,.405,.344]
    : light === 'rain' ? [.318,.34,.355] : [.287,.308,.322]
  const patch = new T.Mesh(geometry,new T.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    polygonOffsetUnits:-1, fog:true, toneMapped:false,
    uniforms:{
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      grain:{value:surfaceTexture()}, wear:{value:map},
      stone:{value:new T.Vector3(...stone)}, wet:{value:light==='rain'?1:0},
    },
    vertexShader: /* glsl */`
      attribute vec3 yard;
      varying vec3 ground;
      #include <fog_pars_vertex>
      void main(){
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        ground = vec3(yard.xy,yard.z*(1.-smoothstep(320.,540.,length(mvPosition.xyz))));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 ground;
      uniform sampler2D grain, wear;
      uniform vec3 stone;
      uniform float wet;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = ground.xy;
        vec4 clods = texture2D(grain,p/17.);
        vec4 sand = texture2D(grain,p/4.8);
        vec4 chips = texture2D(grain,p/1.9);
        vec2 uv = (p - vec2(${left}.,${north}.))/vec2(${width}.,${depth}.);
        vec2 warp = ((clods.rg - vec2(.5,.43))*.63 + (sand.gr - vec2(.43,.5))*.27);
        vec2 marks = textureGrad(wear,uv+warp/vec2(${width}.,${depth}.),dFdx(uv),dFdy(uv)).rg;
        float noise = (clods.g-.43)*.68 + (sand.a-.5)*.48 + (chips.r-.5)*.47;
        float bed = marks.r;
        float rut = marks.g;
        float wearLevel = max(bed,rut*.89);
        float edge = smoothstep(.02,.42,wearLevel);
        float fleck = .98 + .31*(sand.r-.5) + .41*(chips.g-.43) + .37*(clods.b-.5) + .25*(chips.b-.5);
        vec3 gravel = stone * fleck * (.71+.26*bed-.19*rut+.16*noise+.18*(clods.r-.5));
        float pool = wet*smoothstep(.52,.76,clods.r+.22*rut+.18*noise);
        gravel = mix(gravel,vec3(.45,.51,.56),pool*.55);
        float opacity = clamp(wearLevel+.58*noise*edge,0.,1.);
        float spot = length(p+warp*.42-vec2(11.85,-12.4));
        float chalk = 1.-smoothstep(2.38,2.84,spot);
        gravel = mix(gravel,stone*vec3(1.42,1.54,1.74)*(.97+.16*noise),chalk);
        opacity = max(opacity,chalk);
        gl_FragColor = sRGBTransferEOTF(vec4(gravel,opacity*ground.z));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  }))
  patch.name = 'Sæból | farm lanes'
  patch.renderOrder = -2
  geometry.computeBoundingSphere()
  const bounds = geometry.boundingSphere!
  const lod = new T.LOD()
  lod.position.copy(bounds.center)
  patch.position.copy(bounds.center).negate()
  lod.addLevel(patch,0)
  lod.addLevel(new T.Object3D(),541+bounds.radius)
  return lod
}
