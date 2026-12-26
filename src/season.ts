import * as T from 'three'
import type { SkyLight } from './sky'
import { settingSun } from './sky-clouds'
import { activeGraphics } from './graphics'
import { blownLand, pressUniforms, stalks, trenchGLSL, trodden } from './snow-skin'
import { laidSnow } from './snow-edge'
import { lampsOver } from './vehicle-light'

// Use the same metre-space textures as the underlying valley. This keeps
// the snow in register across tiles without another sampler or draw pass.
const snowfield = /* glsl */`
    {
      // Snow settles in the gullies, leaving bands of bare basalt on the
      // scoured shelves and glimpses of dead grass on the valley floor.
      float hollow = .31 * (gully.r - .5) + .24 * veins - .13 * cliff + .05 * rim;
      float nearby = 1. - smoothstep(9.,41.,range);
      float flecks = nearby * (.39 * (turf.r - .5) + .16 * (grit.g - .43));
      float cover = n.y + hollow + .58 * (mottle.r - .5) + flecks;
      cover += .19 * smoothstep(54.,373.,altitude) + .12 * (broad.g - .43);
      // From afar snow is broad and quiet: small patches and ripples of light and dark made a sea of the fields, most of all under the moon.
      float away = smoothstep(14.,40.,range);
      cover += (.14 + .06 * away) * smoothstep(.93,.985,n.y);
      float blanket = smoothstep(.69,.917,cover);
      float wetEdge = min(smoothstep(.31,2.7,altitude + .73 * flecks),
                          smoothstep(.25,2.83,coverage.z + 1.61 * flecks));
      blanket *= wetEdge * (1. - sand * .87) * (1. - .42 * bank);
      blanket *= 1. - .87 * exposedLedge;
      // Runway, including the worn strip below the race ribbon.
      float cleared = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5);
      blanket *= .43 + .57 * smoothstep(-.62,.72,cleared + flecks);
      #ifdef DESCENT
        // A plough keeps the farm drives open: snow packed hard over their gravel, greyer where the wheels go, never bare earth.
        col = mix(col,dot(col,vec3(.2126,.7152,.0722)) * vec3(1.02,1.04,1.10),.7 * min(1.,1.6 * driveWear));
        blanket *= 1. - .72 * driveWear;
      #endif
      // Small wind ridges dissolve before their wavelength falls below
      // one pixel. Crests pick up light and hollows reflect the blue sky.
      // Half a metre apart, across the wind. The turf print bends them, and each has ends of its own, less than three metres apart.
      const vec2 wind = vec2(.921,.389);
      float bent = dot(base,wind) * 1.82 + 1.7 * (turf.r - .5) + 1. * (mottle.r - .5);
      float ends = fract(dot(base,vec2(-wind.y,wind.x)) * .37 + fract(sin(floor(bent + .5) * 12.9898) * 43758.5453));
      float stands = smoothstep(.0,.13,turf.g - .423 + .7 * (mottle.r - .5)) * smoothstep(0.,.3,ends) * (1. - smoothstep(.7,1.,ends))
        * nearby * (1. - smoothstep(.13,.42,length(vec2(dot(wind,dFdx(base)),dot(wind,dFdy(base)))) * 1.82));
      float wave = 6.28318 * bent + .5 * sin(6.28318 * bent), towards = clamp(1.6 * dot(wind,moon.xz),-1.,1.);
      #ifdef AURORA
        // The moon stands low: one side of a ridge is bright and the other lies in its shade.
        float relief = .30 * sin(wave) * stands * towards + .104 * gritLight + .10 * flecks + .096 * veins;
      #else
        float relief = -.20 * (.5 + .5 * cos(wave)) * stands * towards + .104 * gritLight + .10 * flecks + .096 * veins;
      #endif
      relief *= 1. - .85 * away;
      vec3 pack = mix(ice,vec3(.788,.858,.922),.79 - .4 * steep);
      pack *= (1. + relief) * light * shade * (1.04 - .185 * shadow) * contact;
      #ifdef PRESSED_SNOW
        Rut rut = rutAt(point.xz,dFdx(base),dFdy(base),(point - cameraPosition) / max(range,.01),moon,range);
        pack *= mix(vec3(1.),${trodden.near},rut.down) * mix(vec3(1.),${trodden.far},rut.far);
        // The sun is painted into this ground, so a wall is painted light or dark by the side it shows to it.
        float faced = clamp(1. - .5 * dot(rut.slope,moon.xz),.74,1.2) * mix(.80,1.,rut.lit);
        pack *= faced * mix(vec3(.80,1.,1.28),vec3(1.),min(1.,faced));
        n = normalize(n - vec3(rut.slope.x,0.,rut.slope.y) * blanket);
      #endif
      #ifdef AURORA
        // Snow under a moon is pale, whatever colour the night has.
        pack = dot(pack,vec3(.2126,.7152,.0722)) * vec3(1.08,1.25,1.47);
      #endif
      // Let a little of the cropland, wet gravel and land contours read
      // through the thinner snow, especially in the lee of the verges.
      float grassLight = dot(col,vec3(.29,.58,.13));
      col = mix(col, grassLight * vec3(1.12,.997,.823), .59 * pasture);
      col = mix(col, pack, blanket * (.955 - .068 * pasture));
    }
`

// The road already carries tyre paths, a flared runway, gravel and wear
// coordinates. Build ruts in those paths before the grid paint and lamps.
const winterRoad = /* glsl */`
  {
    float crust = .44 * (chip.a - .5) + .41 * (grit.a - .5) + .36 * (tar.a - .5);
    float shoulder = smoothstep(-.95,.51,edge + 1.6 * crust);
    float distanceToRut = path + .32 * crust;
    float trackBed = 1. - smoothstep(.077 - px,.254 + px,distanceToRut);
    float ridge = 1. - smoothstep(.023,.159 + px,abs(distanceToRut - .31));
    float loosened = smoothstep(.28,.74,water.a + .18 * (grain - .5));
    #ifdef GRAVEL_RELIEF
    // Vary the snow left between passes using the road's broad moisture
    // print and its narrow, lengthwise channels. The windrow wanders over
    // the shoulder independently of the four wheel paths.
    // A grazing pixel can already span a whole clump along the road.
    // Use the larger of both half-pixel widths to retire the narrow
    // banks first, keeping the broad wheel channels and nearby gravel.
    float closeSnow = 1. - smoothstep(.024,.066,footprint);
    float windLoad = .52 * water.a + .48 * chip.a + .42 * (tar.a - .5) + .28 * (grit.a - .5);
    float deposit = smoothstep(.39,.75,windLoad);
    float lee = edge + 1.47 * (water.a - .5) + .72 * (chip.a - .5) + .34 * (grit.a - .5);
    float drift = smoothstep(-1.59,.41,lee);
    float collar = 1. - smoothstep(.09,.61,abs(lee + .72));
    float roll = 1. - smoothstep(.054,.43,abs(lee + .234));
    float windrow = roll * (.47 + .67 * chip.a) - .36 * collar;

    // The tyre piles up loose snow where there is enough to displace.
    // A heavy pocket lands wider and further from the wheel. Where the
    // path was swept clean leave an irregular gap in the bank.
    float looseSnow = .67 * grit.a + .33 * chip.a - .25 * (water.a - .5) - .24 * (tar.a - .5);
    float displaced = smoothstep(.31,.61,looseSnow);
    float reach = .228 + .135 * displaced + .112 * (chip.a - .5);
    float snowRim = 1. - smoothstep(.018,.118 + .142 * displaced,abs(distanceToRut - reach));
    float snowLip = snowRim * displaced * (.83 + .38 * deposit);
    #ifndef DESCENT
      // A pair throws most of the snow to the outside of the two tyres.
      snowLip *= mix(.46,1.,smoothstep(.65,.98,abs(lane - 2.7)));
    #endif
    float compacted = (1. - smoothstep(.014,.116,abs(distanceToRut - .194))) * displaced;
    ridge *= 1. - closeSnow;
    // The first layer freezes on top of the aggregate. A shallow crust
    // breaks where loose snow has drifted back across the tyre paths.
    float snowSheet = .59 * grit.a + .41 * chip.a - .33 * (tar.a - .5);
    float crustEdge = smoothstep(.412,.535,snowSheet);
    float trackIce = (.61 * wheelBed + .39 * trackBed) * (1. - .26 * crustEdge);
    float swept = .49 + .25 * smoothstep(.28,.74,water.a) + .31 * crust + .21 * ridge - .51 * trackIce;
    swept += .17 * (crustEdge - .35) + .21 * looseRidge;
    swept += closeSnow * (.19 * (deposit - .34) * (1. - trackIce) - .028 * trackIce
      + .255 * snowLip - .08 * compacted);
    snowCover = clamp(mix(swept,.99,drift),.02,.99);
    #ifndef RAIN
      // The crown stays white while coarse chips press up through the
      // wheel beds. Break the crust in patches instead of tinting it grey.
      float scour = smoothstep(.24,.72,.57 * chip.a + .43 * grit.a + .23 * (tar.a - .5));
      float gravelBed = (.11 + .62 * trackIce + .17 * bank) * (1. - .85 * drift);
      snowCover *= 1. - gravelBed * (.39 + .49 * scour);
    #endif
    #ifdef RAIN
      // Rain washes the crust from low spots. Slush survives on high
      // shoulders and on loose stone at the crown between puddles.
      snowCover *= .53 + .44 * max(drift,crustEdge);
      snowCover = min(.99,snowCover + .22 * looseRidge);
      closeSnow *= .54 + .42 * drift;
    #endif
    // Keep the shell on the ploughed lip matte and pale. Broken clods
    // throw a short shadow, which disappears before their shape aliases.
    float clumps = .34 * (chip.b - .5) + .091 * (shards.b - .477);
    float crustRim = 1. - smoothstep(.012,.071,abs(snowSheet - .43));
    vec3 powder = mix(vec3(.405,.485,.565),vec3(.756,.803,.851),snowCover);
    powder *= .88 + .13 * crust + .09 * ridge + drift * (.07 - .18 * collar)
      + closeSnow * (clumps - .14 * crustRim);
    powder += closeSnow * (vec3(.164,.156,.138) * (snowLip + 1.08 * windrow)
      + vec3(.073,.087,.096) * deposit - vec3(.086,.063,.042) * compacted);
    diffuseColor.rgb = mix(diffuseColor.rgb, powder, snowCover);
    shine *= 1. - .87 * snowCover;
    #ifndef RAIN
      // Compressed ice catches a broader glint than open water. Keep
      // the exposed gravel and deep drifts matte.
      shine += .24 * trackIce * smoothstep(.05,.27,snowCover) * (1. - snowCover);
    #endif

    // The bank and rim catch the actual sun and headlights. Project the
    // shallow height onto the road plane before fading the close detail.
    // Leave pixel widths out of the height so derivatives stay first order.
    float snowDepth = .024 * snowLip - .014 * compacted + .073 * windrow + .019 * deposit
      + .018 * crustEdge;
    vec2 dx = dFdx(ground), dy = dFdy(ground);
    float area = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = vec2(dy.y,-dy.x) * dFdx(snowDepth) + vec2(-dx.y,dx.x) * dFdy(snowDepth);
    slope *= sign(area) / max(.000001,abs(area));
    // Once a pixel spans several centimetres the normal varies faster
    // than the visible bank. Fade it first, keeping the broader colour.
    float resolved = 1. - smoothstep(.009,.054,footprint);
    #ifdef RAIN
      chipNormal *= 1. - .96 * snowCover;
    #else
      chipNormal *= 1. - .49 * snowCover;
    #endif
    chipNormal -= clamp(slope,vec2(-.31),vec2(.31)) * closeSnow * snowCover * resolved;
    #else
    float slush = .47 + .2 * loosened + .47 * crust - .415 * trackBed + .141 * ridge;
    float layer = clamp(mix(slush,.968,shoulder),.04,.98);
    vec3 powder = vec3(.616,.748,.891) * (.86 + .27 * crust + .31 * (grain - .5));
    diffuseColor.rgb = mix(diffuseColor.rgb, powder, layer);
    #ifdef MEDIUM_GRAVEL
      snowCover = layer;
    #endif
    shine *= 1. - .79 * layer;
    #endif
  }
`

// Sky probes are captured once, while wave facets and the setting disk
// move. Draw a narrow, broken column of reflected sunlight on those facets.
const sunTrack = /* glsl */`
          float facet = smoothstep(-.056,.078,surface+.15*wrinkle.y);
          colour += vec3(.58,.224,.041) * path*path*path * (.31+.74*facet) * shelter;
`

const vegetation = new Set([
  'Wild verge · leaves and flowers', 'Wild verge · roots',
  'Fescue on cut banks', 'Brekka | short pasture',
  'Flugvöllur | edge grasses and loose stone', 'Áin | sedge', 'Álfadalur | bent grass',
  'Farms · Hraun shelterbelt', 'Sæból | garden hedge', 'Pasture · field banks',
])

function treatment(name: string, winter: boolean, light: SkyLight): string | undefined {
  if (name === 'Áin, tributaries and Önundarfjörður') {
    if (light === 'sunset') return 'sun'
    // The tributaries need the same low cloud as the land behind them.
    if (winter && light === 'day') return 'streams'
  }
  if (!winter) return
  switch (name) {
    case 'ÍslandsDEM | valley floor and basalt plateaus': return 'valley'
    case 'Sauðanes | Önundarfjörður': return 'far'
    case 'Rain-polished bitumen': case 'Compacted gravel': return 'road'
    case 'Loose stones round the lens': return 'bed'
    case 'Roadside | seed heads and gravel': return 'shoulder'
    case 'Sedge and meadow grasses': return 'sedge'
    case 'Flugvöllur | tumbled gravel shoulder': return 'runway'
    case 'Shingle and talus': return 'stone'
    case 'Brekka · white cladding, green hip and glazing':
    case 'Brekka · fjárhús':
    case 'Brekka | yard gravel and footings': return 'brekka'
    case 'Sæból | farm lanes': return 'saebol'
    case 'Ástún | farm drive': case 'Hraun | farm drive': case 'Hraun | barn track': return 'drive'
  }
  if (vegetation.has(name) || name.startsWith('Garden grass · ')) return 'grass'
}

function seasonalFragment(source: string, kind: string, pressed: boolean) {
  const before = (anchor: string, fragment: string) => source.replace(anchor,fragment + '\n' + anchor)
  switch (kind) {
    case 'sun':
      return before('uniform samplerCube coastSky;', settingSun)
        .replace('dot(bounce,moon)', 'dot(bounce,settingSun(moon,time))')
        .replace('return colour;', sunTrack + 'return colour;')
    case 'valley':
      if (source.includes('float snowBasin')) return blownLand(source,pressed)
      return before('float mist = exp(-abs(p.y',snowfield).replace('void main() {',() => (pressed ? trenchGLSL : '') + 'void main() {')
    case 'road':
      return before('float paint = 0.0;',winterRoad)
        .replace('#ifndef UNSEALED\n    float border',() => laidSnow + '  #ifndef UNSEALED\n    float border')
        .replace('rim * .83);','rim * .14);')
    case 'far':
      return before('float lit = max(.0,dot(face,sun));',/* glsl */`
        snow = max(snow, smoothstep(8.,134.,p.y + 181.*cut.g + 146.*crevice
                    + 137.*chips.r - 139.*wall + 32.*ledge) * (1. - .77*wall));
      `)
    case 'grass':
      return before('#include <opaque_fragment>',/* glsl */`
        float straw = dot(outgoingLight, vec3(.28,.61,.11));
        outgoingLight = mix(outgoingLight, vec3(1.48,1.247,.926)*straw,.86);
        outgoingLight += vec3(.32,.47,.64) * min(.65,straw);
      `)
    case 'stone':
      return before('#include <opaque_fragment>',/* glsl */`
        outgoingLight += vec3(1.81,2.24,2.41) * smoothstep(.36,.69,relief) * outgoingLight;
      `)
    case 'runway':
      return before('#include <opaque_fragment>',/* glsl */`
        outgoingLight *= vec3(1.81,2.24,2.74);
      `)
    case 'brekka':
      return before('float alpha=.87*worn;', /* glsl */`
        #ifdef YARD_DETAIL
          col *= vec3(1.18,1.39,1.59) * (1.21 - .29*worn);
        #else
          // Below High the yard is painted alone, without its tracks: snow trodden hard, a tone under the field, and gravel only where it is worn the most.
          col = mix(stone * vec3(1.26,1.49,1.86) * (.97 + .10*(stonework.g-.44) + .12*(grass.g-.43)) * (1. - .17*glow),
            col * vec3(1.18,1.39,1.59) * (1.21 - .29*worn),.38 * smoothstep(.78,1.,worn + .5*rough));
        #endif`)
    case 'saebol':
      return before('float pool = wet*', 'gravel *= mix(vec3(1.51,1.74,1.98),vec3(1.06),rut);')
    case 'drive':
      // White lies over the gravel. The wheels have packed it down to the ground, and beside them the tops of the stones come through.
      return before('float shadow = .51 *', /* glsl */`
        vec3 white = stone * vec3(1.63,1.77,2.14) * soil * (.95 + .35*(chips - .95) + .10*(grass.g - .43)) * shade;
        colour = mix(white,1.06*colour,clamp(tread + .4*wear*smoothstep(1.12,1.6,pebbles.g),0.,1.));
      `)
    default: return source
  }
}

const installed = new WeakSet<T.Material>()
function applyToMaterial(material: T.Material, kind: string, tracks = false) {
  if (installed.has(material)) return
  installed.add(material)
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  // Low has the ridges of Medium, and no picture of tracks.
  const pressed = kind==='valley' && tracks && activeGraphics().shader!=='low'
  material.customProgramCacheKey = function () {
    // Three's default key is the source of onBeforeCompile. Retain the
    // original identity even when a later hook wraps this one.
    const base = key === T.Material.prototype.customProgramCacheKey ? compile.toString() : key.call(this)
    return base + '-season-' + kind + (pressed ? '-pressed' : '')
  }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (kind==='road' || kind==='bed' || kind==='grass' || kind==='sedge' || kind==='brekka' || kind==='shoulder' || kind==='valley' || kind==='streams')
      shader.defines = {...shader.defines, WINTER:1, ...(pressed && {PRESSED_SNOW:1})}
    if (pressed) Object.assign(shader.uniforms,pressUniforms)
    shader.fragmentShader = seasonalFragment(shader.fragmentShader,kind,pressed)
    if (kind==='grass') for (const [, from, to] of stalks) shader.vertexShader = shader.vertexShader.replace(from,to)
  }
  material.needsUpdate = true
}

function landscapeMaterials(root:T.Object3D, light:SkyLight, winter:boolean, visit:(material:T.Material, kind:string)=>void) {
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const kind = treatment(node.name,winter,light)
    if (!kind) return
    if (kind==='sedge') {
      if (node.customDepthMaterial) visit(node.customDepthMaterial,kind)
      // Straw on a white field: the moon leaves it as much as the stalks by the road, and it answers the lamps.
      node.userData.lamps ??= {gain:4.6}
    }
    if (Array.isArray(node.material)) {
      for (const material of node.material) visit(material,kind)
    } else visit(node.material,kind)
  })
}

// Called as each stage is assembled, before prewarming its programs. The
// stage is rebuilt on season changes. Only named landscape surfaces opt in.
/** pressed: this snow keeps the tracks of whatever drives over it (snow-press.ts). */
export function applySeason(root: T.Object3D, light: SkyLight, winter: boolean, pressed = false) {
  if (winter || light === 'sunset') landscapeMaterials(root,light,winter,(material,kind) => applyToMaterial(material,kind,pressed && winter))
}

/** A winter flashback on a spring stage. Preserve the terrain, vegetation
 * uniforms, depth passes and existing material hooks. Only the two cuts
 * change programs, and with them how bright the lamps are over that ground.
 * Calling the returned function with false releases it. */
export function winterFlashback(root:T.Object3D, light:SkyLight) {
  const changes=new Map<T.Material,string>()
  landscapeMaterials(root,light,true,(material,kind)=>{
    if(!installed.has(material))changes.set(material,kind)
  })
  const restore:(()=>void)[]=[]
  let lamps:(()=>void)|undefined
  return (winter:boolean)=>{
    if(winter)lamps??=lampsOver(true)
    if(!winter) {
      lamps?.()
      lamps=undefined
      for(const undo of restore)undo()
      restore.length=0
    } else if(!restore.length)for(const [material,kind] of changes) {
      if(installed.has(material))continue
      const {onBeforeCompile,customProgramCacheKey}=material
      applyToMaterial(material,kind)
      restore.push(()=>{
        material.onBeforeCompile=onBeforeCompile
        material.customProgramCacheKey=customProgramCacheKey
        installed.delete(material)
        material.needsUpdate=true
      })
    }
  }
}
