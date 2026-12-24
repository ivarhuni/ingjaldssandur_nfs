import * as T from 'three'
import type { SkyLight } from './sky'
import { settingSun } from './sky-clouds'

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
      float blanket = smoothstep(.69,.917,cover);
      float wetEdge = min(smoothstep(.31,2.7,altitude + .73 * flecks),
                          smoothstep(.25,2.83,coverage.z + 1.61 * flecks));
      blanket *= wetEdge * (1. - sand * .87) * (1. - .42 * bank);
      blanket *= 1. - .87 * exposedLedge;
      // Runway, including the worn strip below the race ribbon.
      float cleared = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5);
      blanket *= .43 + .57 * smoothstep(-.62,.72,cleared + flecks);
      #ifdef DESCENT
        // The unploughed farm drives keep a snowy crown between the ruts.
        blanket *= 1. - driveWear;
      #endif
      // Small wind ridges dissolve before their wavelength falls below
      // one pixel. Crests pick up light and hollows reflect the blue sky.
      float sheet = dot(base,vec2(4.2,-1.78)) + 6.7 * turf.r + 8.5 * mottle.g + 12.2 * rubble.g;
      float crest = sin(sheet) * nearby * (1. - smoothstep(.34,2.3, fwidth(sheet)));
      float relief = .034 * crest + .104 * gritLight + .24 * flecks + .096 * veins;
      vec3 pack = mix(ice,vec3(.788,.858,.922),.79 - .4 * steep);
      pack *= (1. + relief) * light * shade * (1.04 - .185 * shadow) * contact;
      #ifdef AURORA
        // Under the northern lights the field is as white as the road through it.
        pack *= vec3(.95,1.17,1.48);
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
  'Sedge and meadow grasses', 'Fescue on cut banks', 'Brekka | short pasture',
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

function seasonalFragment(source: string, kind: string) {
  const before = (anchor: string, fragment: string) => source.replace(anchor,fragment + '\n' + anchor)
  switch (kind) {
    case 'sun':
      return before('uniform samplerCube coastSky;', settingSun)
        .replace('dot(bounce,moon)', 'dot(bounce,settingSun(moon,time))')
        .replace('return colour;', sunTrack + 'return colour;')
    case 'valley':
      if (source.includes('float snowBasin')) return source
      return before('float mist = exp(-abs(p.y',snowfield)
    case 'road':
      return before('float paint = 0.0;',winterRoad)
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
      return before('float alpha=.87*worn;', 'col *= vec3(1.18,1.39,1.59) * (1.21 - .29*worn);')
    case 'saebol':
      return before('float pool = wet*', 'gravel *= mix(vec3(1.51,1.74,1.98),vec3(1.06),rut);')
    case 'drive':
      return before('float shadow = .51 *', 'colour *= mix(vec3(1.51,1.74,1.98),vec3(1.06),tread);')
    default: return source
  }
}

const installed = new WeakSet<T.Material>()
function applyToMaterial(material: T.Material, kind: string) {
  if (installed.has(material)) return
  installed.add(material)
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  material.customProgramCacheKey = function () {
    // Three's default key is the source of onBeforeCompile. Retain the
    // original identity even when a later hook wraps this one.
    const base = key === T.Material.prototype.customProgramCacheKey ? compile.toString() : key.call(this)
    return base + '-season-' + kind
  }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    if (kind==='road' || kind==='bed' || kind==='grass' || kind==='brekka' || kind==='shoulder' || kind==='valley' || kind==='streams')
      shader.defines = {...shader.defines, WINTER:1}
    shader.fragmentShader = seasonalFragment(shader.fragmentShader,kind)
  }
  material.needsUpdate = true
}

function landscapeMaterials(root:T.Object3D, light:SkyLight, winter:boolean, visit:(material:T.Material, kind:string)=>void) {
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const kind = treatment(node.name,winter,light)
    if (!kind) return
    if (node.name==='Sedge and meadow grasses' && node.customDepthMaterial)
      visit(node.customDepthMaterial,kind)
    if (Array.isArray(node.material)) {
      for (const material of node.material) visit(material,kind)
    } else visit(node.material,kind)
  })
}

// Called as each stage is assembled, before prewarming its programs. The
// stage is rebuilt on season changes. Only named landscape surfaces opt in.
export function applySeason(root: T.Object3D, light: SkyLight, winter: boolean) {
  if (winter || light === 'sunset') landscapeMaterials(root,light,winter,applyToMaterial)
}

/** A winter flashback on a spring stage. Preserve the terrain, vegetation
 * uniforms, depth passes and existing material hooks. Only the two cuts
 * change programs. Calling the returned function with false releases it. */
export function winterFlashback(root:T.Object3D, light:SkyLight) {
  const changes=new Map<T.Material,string>()
  landscapeMaterials(root,light,true,(material,kind)=>{
    if(!installed.has(material))changes.set(material,kind)
  })
  const restore:(()=>void)[]=[]
  return (winter:boolean)=>{
    if(!winter) {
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
