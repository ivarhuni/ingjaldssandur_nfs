import { aheadSteps } from './ahead'
import { openScenery } from './open-scenery'
import * as T from 'three'
import { onAirfieldRoad } from './airfield-fields'
import { onBrekkaLane } from './descent-drives'
import { parcels } from './farm-parcels'
import { activeGraphics } from './graphics'
import { isDescent } from './descent'
import { ranged } from './descent-scenery'
import { saebolVergeMask } from './saebol-lanes'
import { skyDirection, type SkyLight } from './sky'
import { drain, type Steps } from './steps'
import type { terrainFor } from './terrain-height'

function sequence(seed: number) {
  return () => {
    seed = Math.imul(seed,1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

// Clumps of fine fescue, joined at their dark roots. Keep enough mass
// in the lower leaves to read as turf even in the mip levels at speed.
function* leaves(): Steps<Uint8Array<ArrayBuffer>> {
  const w = 256, h = 64, random = sequence(665)
  const pixels = new Uint8Array(w*h*4)
  // Mid-tone padding prevents black edges in the filtered tips.
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i+1] = pixels[i+2] = 157
  for (let clump = 0; clump < 19; clump++) {
    if (clump % 5 === 0) yield
    const centre = .06 + clump*.049 + random()*.032
    const size = (.66 + random()*.34)*(1-3.28*(centre-.5)**2)
    const tilt = (random()-.44)*.054
    for (let j = 0; j < 24; j++) {
      const spread = random()-.5
      const length = size*h*(.3+.7*random())*(1-spread**2)
      const straw = random()<.045
      const value = .7 + .3*random()
      for (let y = 0; y < length; y++) {
        const t = y/length
        const x = w*(centre + tilt*t*t + spread*(.075+.085*t))
        const head = straw && t>.79
        const radius = head ? 1 : 1.29-t*.88
        const shade = head ? 255 : value*(58 + 182*Math.sqrt(t))
        for (let u = Math.ceil(x-radius); u < x+radius; u++) {
          if (u < 0 || u >= w) continue
          const k = (y*w + u)*4
          pixels[k] = shade
          pixels[k+1] = shade*(head ? .97 : 1)
          pixels[k+2] = shade*(head ? .71 : 1)
          pixels[k+3] = 255
        }
      }
    }
  }
  return pixels
}

// Four different stands of fescue. Each has its own gaps between crowns,
// arching basal leaves and taller stalks bearing a loose spray of seeds.
// Keep a clear margin at either end so adjacent stands never form a hedge.
function* floweringFescue(): Steps<Uint8Array<ArrayBuffer>> {
  const w = 256, h = 128, random = sequence(5678)
  const pixels = new Uint8Array(4*w*h*4)
  for (let i=0; i<pixels.length; i+=4) pixels[i]=pixels[i+1]=pixels[i+2]=161
  // Root, height and lean of each crown. The bare gaps, split heads and
  // windward shoulders stay distinct even in a low mip of a tilted clump.
  const forms = [
    [[.18,.27,-.02],[.39,.72,-.04],[.54,.96,.03],[.64,.62,.08],[.83,.35,.03]],
    [[.22,.58,-.06],[.32,.87,.04],[.48,.52,.08],[.74,.66,.05]],
    [[.16,.32,-.04],[.29,.43,.03],[.55,.8,-.07],[.71,.89,-.09],[.82,.49,.02]],
    [[.23,.49,-.06],[.36,.92,-.08],[.47,.65,.01],[.68,.37,.05],[.78,.23,.02]],
  ]
  for (let tile=0; tile<forms.length; tile++) {
    for (const [root,height,lean] of forms[tile]) {
      yield
      for (let j=0; j<44; j++) {
        const spike = random() < .078
        const spread = random()-.5
        const rise = h*height*(spike ? .85+.15*random() : (.27+.56*random())*(1-spread*spread))
        const base = root + spread*.099
        const light = .72+.28*random()
        const tilt = (lean + spread*.24)*(spike ? .4 : 1)
        const seeds = random()*6
        for (let y=0; y<rise; y++) {
          const t = y/rise, head = spike && t>.78
          const plume = head ? .5+.5*Math.sin(y*1.63+seeds) : 0
          const centre = w*(base + tilt*t*(.4+.6*t)) + plume*(y%2 ? 1 : -1)
          const radius = spike ? .64+1.35*plume : 1.76-1.44*t
          const shade = head ? 248 : light*(174 + 76*Math.sqrt(t))
          for (let x=Math.floor(centre-radius); x<=centre+radius+1; x++) {
            const alpha = Math.min(1,radius+.5-Math.abs(x-centre))
            if (alpha<=0 || x<6 || x>=w-6) continue
            const k = 4*((4*y+tile)*w+x)
            pixels[k] = shade
            pixels[k+1] = shade*(head ? .94 : 1)
            pixels[k+2] = shade*(head ? .68 : .94)
            pixels[k+3] = Math.max(pixels[k+3],(142+113*Math.min(1,t*3))*alpha)
          }
        }
      }
    }
  }
  return pixels
}

// Share the print, but let each scene dispose of its own GPU texture.
let print: Uint8Array<ArrayBuffer> | undefined
let flowering: Uint8Array<ArrayBuffer> | undefined
function* fescuePrint(): Steps<void> {
  if (activeGraphics().shader==='high') flowering ??= yield* floweringFescue()
  else print ??= yield* leaves()
}
function fescue(time: T.Uniform<number>, pockets: boolean, light: SkyLight) {
  const fine = activeGraphics().shader==='high'
  const wet = light==='rain', daylight = pockets && light==='day'
  const map = fine ? new T.DataTexture(flowering ??= drain(floweringFescue()),1024,128)
                   : new T.DataTexture(print ??= drain(leaves()),256,64)
  map.colorSpace = T.SRGBColorSpace
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  const coverage = fine && activeGraphics().msaa>0
  const material = new T.MeshBasicMaterial({
    map,alphaTest:coverage ? .13 : .43,alphaToCoverage:coverage,side:T.DoubleSide,toneMapped:false,
  })
  if (fine) material.customProgramCacheKey = ()=>(pockets ? 'fescue-heath' : 'fescue-high') + (wet ? '-wet' : daylight ? '-sun' : '')
  material.userData.castShadow = false
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = time
    if (fine) shader.defines = {...shader.defines,FINE_FESCUE:1,WET_FESCUE:wet,DAY_FESCUE:daylight}
    shader.vertexShader = 'uniform float windTime;\n'+shader.vertexShader.replace(
      '#include <project_vertex>', /* glsl */`
        vec3 root = instanceMatrix[3].xyz;
        float range = length(cameraPosition - root);
        float wave = sin(dot(root.xz,vec2(.52,.22)) + windTime * 3.45);
        float flutter = sin(dot(root.xz,vec2(1.77,.27)) + windTime * 5.07);
        float bend = (.14 + .12 * wave + .055 * flutter) * (1.-smoothstep(38.,81.,range));
        float lift = position.y * instanceMatrix[1].y * (1.-smoothstep(${pockets ? '144.,266.' : '47.,88.'},range));
        vec3 tuft = root + position.x * instanceMatrix[0].xyz;
        #ifdef FINE_FESCUE
          // The otherwise unused third basis carries the terrain centre
          // relative to the chord joining both ends of this stand.
          tuft.y += (1.-2.*abs(position.x))*instanceMatrix[2].y;
          float seed = fract(dot(root.xz,vec2(.537,.319)));
          float tip = sin(9.7*seed + position.x*4.);
          vMapUv.x = .25*(floor(seed*4.) + (fract(seed*17.) < .5 ? uv.x : 1.-uv.x));
          lift *= 1.+.22*tip;
          // Slightly out-of-phase tips break up the upper silhouette.
          bend *= (1.+.54*tip);
          #if defined(WET_FESCUE) && !defined(WINTER)
            // On wet banks the lower leaves sit in the shade of the stand.
            // Keep the light on the ears, where the sky is still visible.
            float exposed = smoothstep(.065,.149,vColor.g);
            vec3 foot = mix(vec3(1.17,1.14,1.02),vec3(.22,.32,.37),exposed);
            vColor.rgb *= mix(foot,vec3(1.22,1.18,1.03),position.y);
          #elif defined(DAY_FESCUE) && !defined(WINTER)
            // Shade the leaves at the soil line. The sun still reaches the seed heads.
            vColor.rgb *= mix(vec3(.59,.72,.74),vec3(1.58,1.46,1.18),position.y);
          #else
            vColor.rgb *= mix(vec3(1.24,1.21,1.06),vec3(1.37,1.29,1.08),position.y);
          #endif
          #ifdef WINTER
            lift *= .29+.22*sin(root.x*.74+root.z*.43);
            bend *= .34;
          #endif
        #endif
        tuft.xz -= vec2(.92,.39) * bend * lift;
        tuft.y += lift * (1.-.5*bend*bend);
        vec4 mvPosition = modelViewMatrix * vec4(tuft,1.);
        gl_Position = projectionMatrix * mvPosition;
      `)
  }

  return material
}

export function bankGrass(land: ReturnType<typeof terrainFor>, time: T.Uniform<number>, light: SkyLight) {
  return drain(bankGrassSteps(land,time,light))
}

export function* bankGrassSteps(land: ReturnType<typeof terrainFor>, time: T.Uniform<number>, light: SkyLight): Steps<T.LOD[]> {
  const { track, height } = land
  const field = openScenery(track)
  const random = sequence(track.seed + 619)
  const fine = activeGraphics().model==='high' && activeGraphics().shader==='high'
  const pocket = sequence(track.seed + 981)
  const lane = saebolVergeMask(track)
  const farmLane = isDescent(track)
  // Include ungraded ruins and clear the working ground around each wing.
  const yards = parcels.map(([,lat,lon,,w,d,,dx=0,dz=0]) => ({
    x: (lon-track.lon)*45400, z: (track.lat-lat)*111500,
    radius: Math.hypot(w,d)*.5 + Math.hypot(dx,dz) + 7,
  })).filter(plot => fine || land.nearbyRoad(plot.x,plot.z) < track.width/2 + 18 + plot.radius)
  const [green, straw] = {
    day: [0x93a959,0xc9b777], sunset: [0x967641,0xc98e52],
    rain: [0x496443,0x796d45], aurora: [0x394b43,0x505446],
  }[light].map(c => new T.Color(c))
  const heath = new T.Color({day:0x708a61, sunset:0x86683f, rain:0x3e5039, aurora:0x303b38}[light])
  const sun = skyDirection(track,light)
  // On High, use the existing four triangles to bend across the bank.
  const rows = !fine && activeGraphics().model==='high' ? 2 : 1
  const blade = new T.PlaneGeometry(1,1,fine ? 2 : 1,rows).translate(0,.5,0)
  yield* aheadSteps('prints', fescuePrint(), 'print of the fescue')
  const material = fescue(time,fine,light)
  const matrix = new T.Matrix4(), color = new T.Color(), frame = track.at(0)
  const patches: T.LOD[] = []
  const spacing = 1.06, samples = 11, stride = 84
  const outer = track.width/2 + 18
  // At most one clump per sample on each side. Keep the same typed
  // destinations as the verge and reuse the scratch space across patches.
  const fans = fine ? 6 : 0
  const capacity = stride * 2 * (samples+fans)
  const transforms = new Float32Array(capacity * 16)
  const colors = new Float32Array(capacity * 3)
  for (let start = 0; start < track.length; start += stride*spacing) {
    let count = 0
    for (let i = 0; i < stride; i++) {
      if (i % 12 === 0) yield
      const d = start + i*spacing
      if (d >= track.length) break
      const {position:p, forward:f, right:r} = track.at(d,frame)
      if (p.y < 4 || p.y > (fine ? 103 : 58)) continue
      for (const side of [-1,1]) {
        const u = r.x*side, v = r.z*side
        const cut = p.y <= 58 && height(p.x+u*outer,p.z+v*outer) >= p.y+.6
        // Beyond the steep cut, grow a broken stand along a contour.
        // Cluster the roots instead of sampling a grid on the slope.
        const centre = fine ? 17 + 134*pocket()**1.65 : 0
        const mature = fine ? pocket() : 0
        const reach = centre + track.width/2
        const rising = fine && height(p.x+u*reach,p.z+v*reach) > p.y+.6
        for (let j = cut ? 0 : samples; j < samples+(rising ? fans : 0); j++) {
          const hill = j >= samples
          const sample = hill ? pocket : random
          const along = (sample()-.5)*(hill ? 7.1 : 2.4)
          const across = track.width/2 + (hill ? centre + (sample()-.5)*3.7 : 8 + (j+sample())*10/samples)
          const x = p.x+u*across+f.x*along, z = p.z+v*across+f.z*along
          const y = height(x,z)
          if (hill && (y < 7 || y > 137 || y < p.y + 1.3)) continue
          // Only the rising cut. Leave the flat shoulder, exposed faces
          // and bale sites alone (scenery checks both metre steps at .18).
          const rise = height(x+u*2,z+v*2)-y
          if (rise < (hill ? .19 : .45) || y-height(x-u*2,z-v*2) < (hill ? .17 : .31) ||
              height(x+u,z+v)-y > .72) continue
          if (Math.max(Math.abs(height(x+1,z)-y), Math.abs(height(x,z+1)-y)) < (hill ? .12 : .22)) continue
          const vigour = Math.sin(x*.56 + z*.34) + Math.cos(x*.09 - z*.67)
          if (sample() > .81+.36*vigour || land.nearbyRoad(x,z) < track.width/2+7 ||
              land.nearbyRiver(x,z) < 16 || land.stripOffset(x,z) < 10 || land.inYard(x,z) ||
              onAirfieldRoad(land.runway,x,z) || lane?.(x,z) || farmLane && onBrekkaLane(x,z,.8)) continue
          if (yards.some(plot=>(plot.x-x)**2+(plot.z-z)**2 < plot.radius**2)) continue
          if (y < 6 || (!hill && y > 59) || z-land.shoreline(x)<36) continue
          const span = hill ? 1.27+1.35*sample() : 1.24+1.11*sample()
          const width = fine ? span*(.86 - .28*T.MathUtils.smoothstep(rise,.2,.8)) : span
          const yaw = (sample()-.57)*1.52
          const dx = width*(f.x*Math.cos(yaw)+u*Math.sin(yaw))
          const dz = width*(f.z*Math.cos(yaw)+v*Math.sin(yaw))
          // Set each end on the rendered terrain. High follows the central
          // height too. Check both half spans for gaps above a hollow.
          const a = height(x-dx*.5,z-dz*.5), b = height(x+dx*.5,z+dz*.5)
          const h = hill ? .32 + .28*mature + .19*sample() : (.37+.3*sample())*(1+.16*vigour)
          if (Math.abs(a+b-2*y) > .13) continue
          const mid = fine ? (a+b)*.5 : Math.min(y,(a+b)*.5)
          const quarter = fine ? (mid+y)*.5 : mid
          if (height(x+dx*.25,z+dz*.25) < quarter + (b-a)*.25-.032 ||
              height(x-dx*.25,z-dz*.25) < quarter - (b-a)*.25-.032) continue
          const stem = field?.occupied(x,z,.75) ? h*.21 : h
          matrix.set(dx,0,-dz,x, b-a,stem,fine ? y-mid : 0,mid-.06, dz,0,dx,z, 0,0,0,1)
          matrix.toArray(transforms, count * 16)
          const warmth = hill ? .12*mature + .035*sample() : sample()**2.5
          color.copy(hill ? heath : green).lerp(straw,warmth).multiplyScalar(.62+.58*sample())
          if (hill) color.multiplyScalar(.87 + .14*vigour)
          if (fine && (light==='day' || light==='sunset')) {
            // Mute the ears on the lee side of a bank. This grade uses the
            // rise of the ground under the actual clump, in the sun's frame.
            const direct = sun.y - .5*rise*(u*sun.x+v*sun.z)
            const fill = light==='sunset' ? .66 : .58
            color.multiplyScalar(fill + .56*T.MathUtils.smoothstep(direct,0,light==='sunset' ? .31 : .82))
          }
          color.toArray(colors, count * 3)
          count++
        }
      }
    }
    if (!count) continue
    const mesh = new T.InstancedMesh(blade,material,0)
    mesh.count = count
    mesh.instanceMatrix = new T.InstancedBufferAttribute(transforms.slice(0, count * 16),16)
    mesh.instanceColor = new T.InstancedBufferAttribute(colors.slice(0, count * 3),3)
    mesh.name = 'Fescue on cut banks'
    // Leave room for LOD hysteresis beyond the last visible tips.
    patches.push(ranged(mesh,fine ? 310 : 100))
  }
  return patches
}
