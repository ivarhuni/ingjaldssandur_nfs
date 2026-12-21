import { DataTexture, LinearFilter } from 'three'
import { elevation } from './elevation'
import { drain, type Steps } from './steps'

// Aligned to the Brekka farm pin and the local metre projection used by
// terrain-height. The source is ÍslandsDEM v1.0 (docs/elevation.md).
// Brekkufjall and the opposite slopes fill this crop. Fade inland before
// its border so every course sees the same ground at a shared location.
const width = 512, height = 384, step = 10
const west = -2560, north = -2140
const lat = 66.0346, lon = -23.6845
const clamp = (x:number) => Math.min(1,Math.max(0,x))

function* slopes(): Steps<Uint8Array<ArrayBuffer>> {
  const terrain = new Float32Array(width*height)
  for (let j=0; j<height; j++) {
    if (j%32===0) yield
    const latitude = lat - (north+j*step)/111500
    for (let i=0; i<width; i++) {
      terrain[j*width+i] = elevation(latitude,lon + (west+i*step)/45400)
    }
  }
  const data = new Uint8Array(width*height*4)
  const stride = 5*width
  // Measure the grade over 20 m and compare it with the wider slope.
  // A positive difference gives a steep lip in the middle of a gentler
  // slope. Across that slope, lower ground than the flanks marks a cut.
  for (let j=5; j<height-5; j++) {
    if (j%32===0) yield
    for (let k=j*width+5; k<(j+1)*width-5; k++) {
      if (terrain[k]<42) continue
      const dx = terrain[k+1] - terrain[k-1], dz = terrain[k+width] - terrain[k-width]
      const fx = terrain[k+5] - terrain[k-5], fz = terrain[k+stride] - terrain[k-stride]
      const grade = Math.sqrt(dx*dx + dz*dz)/(2*step)
      const flank = Math.sqrt(fx*fx + fz*fz)/(10*step)
      const cross = fx*fx / (fx*fx + fz*fz + 1)
      const cutX = .5*(terrain[k+5] + terrain[k-5]) - terrain[k]
      const cutZ = .5*(terrain[k+stride] + terrain[k-stride]) - terrain[k]
      const cut = cutX + (cutZ-cutX)*cross
      data[k*4] = Math.round(255*clamp(grade/1.5))
      data[k*4+1] = Math.round(255*clamp(.5 + (grade-flank)*1.8))
      data[k*4+2] = Math.round(255*clamp(.5 + cut/22))
    }
  }
  // Estimate where loose material spreads out below a chute. Sweep in
  // from each side of the valley, mixing adjacent cells as the fan widens.
  // The apron is an artistic estimate, never part of the collision mesh.
  for (const side of [1,-1]) {
    const first = side===1 ? 6 : width-7
    for (let i=first; i!==width/2; i+=side) {
      if (i%32===0) yield
      for (let k=6*width+i; k<(height-6)*width; k+=width) {
        const u = k-side
        if (terrain[k]<48 || terrain[u]<=terrain[k]) continue
        const fan = .54*data[u*4+3] + .23*(data[(u-width)*4+3]+data[(u+width)*4+3])
        const source = clamp((data[u*4]-99)/75) * clamp((data[u*4+2]-118)/78)
        data[k*4+3] = Math.round(Math.max(255*source,fan*.941))
      }
    }
  }
  return data
}

let survey: Uint8Array<ArrayBuffer> | undefined
export function* brekkaSteps(): Steps<void> { survey ??= yield* slopes() }
export function brekkaRelief() {
  // The game disposes a stage's GPU maps on departure. Share only CPU bytes.
  const texture = new DataTexture(survey ??= drain(slopes()),width,height)
  texture.name = 'Brekka · ÍslandsDEM slope breaks'
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

const east = ((lon+23.69)*45400).toFixed(2)
const south = ((66.04-lat)*111500).toFixed(2)

// The view across Áin shows a long broken ledge near the foot of the
// hillside, dark eroded faces and grey fans between ochre strips of turf.
// See docs/brekka-reference.md. Use changes in the measured slope to
// choose exposed beds. Smaller fractures are procedural, below DEM scale.
export const brekkaHills = (detailed: boolean) => /* glsl */`
    vec2 farm = base - vec2(${east},${south});
    vec2 hillUV = (farm + vec2(${.5*step-west},${.5*step-north})) / vec2(${width*step}.,${height*step}.);
    vec2 edgeDistance = abs(hillUV - .5);
    float hills = 1. - smoothstep(.31,.48,max(edgeDistance.x,edgeDistance.y));
    hills *= smoothstep(48.,87.,altitude) * smoothstep(1.2,6.1,coverage.y);
    float exposedLedge = 0.;${detailed ? '\n    vec2 rockCover = vec2(rock,cliff);' : ''}
    // Along the wall, use small, vertical fractures for the steep faces
    // and finer rubble for the grey aprons between them. Filter the chips
    // to the screen footprint before entering the local branch.
    // Turn the joint projection round both sides of the valley, so
    // looking obliquely up a chute does not stretch a crack across it.
    float acrossWall = 1040. * farm.y * inversesqrt(dot(farm,farm) + 101000.) + .128 * farm.y;
    vec2 chipsUV = vec2(acrossWall,altitude) / vec2(66.,118.);
    vec2 dxChips = dFdx(chipsUV), dyChips = dFdy(chipsUV);
    vec2 flowUV = vec2(acrossWall+.052*farm.x,altitude+.046*base.y) / vec2(53.,72.);
    vec2 flowDX = dFdx(flowUV), flowDY = dFdy(flowUV);
    if (hills > 0.) {
      vec4 relief = textureLod(brekkaRelief,hillUV,0.);
      vec4 block = textureGrad(outcrop,chipsUV + rubble.gr*.023,dxChips,dyChips);
      vec4 talusGrain = textureGrad(noiseMap,flowUV + broad.gr*.52 + gully.gr*.054,flowDX,flowDY);
      float fines = talusGrain.r - .5 + .5*(talusGrain.b - .5) + .39*(talusGrain.a - .5);
      float grade = 1.5 * relief.r;
      float breakAt = relief.g - .5;
      float ravine = relief.b - .5;
      float grain = .57 * (block.a - .5) + .38 * (block.b - .5) * sideLight;
      float split = .4 * (joint.r - .5) + .35 * (gully.g - .43) + .43 * veins;
      float scratch = .5 * (block.g - .43) + .28 * (scarp.r - .5) + .34 * (rubble.r - .5);
      // The low rim rises gently to the south in the cross sections.
      // Use its apparent dip to break up the weaker beds. Their strength
      // still comes from the measured short- versus long-range gradient.
      float bedHeight = altitude - .021 * farm.y + 3.2 * split + .77 * (mottle.r - .5);
      float seam = sin(.38*bedHeight + 3.8*broad.g + .88*secondary);
      float profile = seam * .34 + .41 * ledge - .24 * (gully.g - .43);
      float high = smoothstep(155.,323.,altitude + 111. * (mottle.r - .5) + 89. * split);
      float notch = breakAt + .19 * (grade - .62) + .38 * split + .56 * scratch;
      notch += profile * (.056 + .079 * high) + .047 * high;
      float bed = smoothstep(.013,.203,notch) * smoothstep(.334,.607,grade);
      float bluff = smoothstep(.665,.943,grade + .31 * split - .07 * ravine);
      float wall = max(bed,bluff);
      exposedLedge = hills * wall;

      float trough = smoothstep(.033,.38,ravine + .47 * split);
      float fan = smoothstep(.043,.51,relief.a + .49 * ravine + .69 * split + .43 * scratch);
      float gravel = max(fan * smoothstep(.13,.47,grade), high * .99);
      gravel = max(gravel, smoothstep(.42,.737,grade + .27 * split) * (.69 + .31 * high));

      // Warm, dry turf changes to cooler stone higher up. Leave the
      // narrow shaded undercuts and a brighter upper rim legible at speed.
      float moss = smoothstep(.04,.83,grass + .43 * split - .26 * trough);
      vec3 tussock = mix(vec3(.349,.341,.239),vec3(.529,.457,.267),moss);
      tussock *= .99 + .42 * veins + .6 * scratch + .25 * (mottle.r - .5) + .21 * grain;
      vec3 scree = mix(vec3(.296,.293,.312),vec3(.367,.344,.314),iron);
      scree *= .97 + .77 * scratch + .76 * grain + .42 * facets + .094 * profile;
      vec3 shelfRock = vec3(.181,.178,.189) * max(.36, .99 + 1.13 * grain + .92 * stoneLight
                      + .76 * scratch + .47 * split - .35 * cracks);
      vec3 hillside = mix(tussock,scree,gravel);
      hillside = mix(hillside,shelfRock,wall);
      hillside *= 1. - .25 * trough + .12 * (relief.g - .5);
      hillside += vec3(.059,.056,.047) * wall * smoothstep(.071,.29,grain);
      float seamShadow = smoothstep(.57,.84,profile + .68 * scratch + .63 * split);
      hillside *= 1. + .54 * fines + .31 * (talusGrain.g - .43) - .24 * wall * seamShadow;
      float fracture = sin(.83*bedHeight + 4.7*gully.g + 3.61*split + .59*seam);
      float cutLine = smoothstep(.68,1.02,fracture + scratch) * smoothstep(-.08,.46,profile);
      hillside *= 1. - .21 * cutLine * max(wall,.67*high);
      float rust = smoothstep(.04,.44,iron * split + .33 * scratch) * high;
      hillside *= vec3(1.) + vec3(.47,.052,-.136) * rust;
      float thin = smoothstep(.15,.71,grade) * (.35 + .65 * high);
      hillside *= 1. + thin * (.14 * shelf - .19 * cracks + .41 * (joint.r - .5));
      #ifdef AURORA
        hillside *= vec3(.472,.559,.694);
      #elif defined(RAIN)
        hillside *= vec3(.63,.706,.761);
      #endif
      col = mix(col,hillside,hills);${detailed ? /* glsl */`
      // Follow the same rock and scree coverage as the local hillside.
      rockCover = mix(rockCover,vec2(mix(gravel,1.,wall),wall),hills);` : ''}
    }
    // The reference shows the stepped rim and individual shaded seams.
    // Let the last summer snow collect in the sheltered upper cuts.
    float summer = 1. - smoothstep(1530.,3540.,length(farm * vec2(.95,.82)));
    float frosted = smoothstep(.55,.785,coverage.w + .13 * (gully.g - .43));
    snow *= 1. - summer * (1. - .46 * frosted * smoothstep(447.,602.,altitude) * (1. - exposedLedge));
`

// An abrupt grass bank is visible in the photograph across Áin. Carry
// the home field almost down to the wet shingle here, retaining the dark
// waterline and the surveyed channel. Leave the road shoulders alone.
export const brekkaBank = /* glsl */`
    float home = (1. - smoothstep(210.,435.,length(farm))) * smoothstep(2.,6.,coverage.y);
    home *= smoothstep(10.,38.,range) * (1. - smoothstep(346.,620.,range));
    vec2 bankUV = vec2(dot(base,vec2(.74,.67)),dot(base,vec2(-.67,.74)) + altitude*.82);
    bankUV = bankUV / vec2(9.8,8.6) + .49 * mottle.rg + .19 * rubble.gr;
    vec2 bankDX = dFdx(bankUV), bankDY = dFdy(bankUV);
    if (home > 0.) {
      vec2 blades = textureGrad(stems,bankUV,bankDX,bankDY).rg;
      float gap = .87 * veins + .71 * (blades.r - .39) + .34 * (rubble.a - .5);
      float brink = smoothstep(.61,2.28,coverage.z + 2.31 * gap + 1.26 * (mottle.r - .5));
      float border = smoothstep(.18,.66,coverage.z);
      vec3 ground = meadow * light * mix(vec3(.79,.71,.57),vec3(1.12,1.,.94),brink);
      col = mix(col,ground, home * bank * border * (.46 + .46 * brink));
      float straw = blades.g - .068;
      vec3 rough = vec3(.96,.908,.852) + .34 * gap + vec3(.5,.31,.063) * straw;
      col *= mix(vec3(1.),rough,home * border);
    }
`
