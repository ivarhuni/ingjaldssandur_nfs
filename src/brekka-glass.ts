import { RGBAFormat, type DataTexture } from 'three'
import { brekkaPaint } from './brekka-paint'
import { elevation } from './elevation'
import { farmGrain } from './farm-grain'
import type { FarmKit } from './farm-kit'
import { parcels } from './farm-parcels'
import { activeGraphics } from './graphics'

// Red holds the shared farm grain. Green encodes the elevation angle of
// the skyline as seen from Brekka. Blue and alpha store the visible slope
// and altitude behind each reflection ray. The extra channels add 48 KiB
// before mipmaps, with no second sampler, mirror camera or render target.
let texels: Uint8Array<ArrayBuffer> | undefined
const maps = new WeakMap<FarmKit,DataTexture>()

function houseMap(kit: FarmKit) {
  // The house and sheds share a single disposable texture per farm. Never
  // pass a previous course's GPU resources into a new Valley Tour stop.
  const existing = maps.get(kit)
  if (existing) return existing
  const map = farmGrain(173)
  if (!texels) {
    const [,lat,lon] = parcels.find(([kind]) => kind === 'brekka')!
    const sill = elevation(lat,lon) + 3.1
    const { width, height, data } = map.image
    texels = new Uint8Array(4 * width * height)
    for (let i = 0; i < width; ++i) {
      const bearing = (i + .5) * Math.PI * 2 / width
      const east = Math.cos(bearing) / 45400, south = Math.sin(bearing) / 111500
      let row = 0, horizon = 0
      // Scan front to back, recording only the newly exposed band of hill.
      // The atlas spans vertical direction cosines from -.25 to +.55.
      let prev = sill - 3.1, start = 0
      for (let d = 9; d < 4900; d *= 1.052) {
        const altitude = elevation(lat - d * south, lon + d * east)
        const slope = Math.min(1,Math.abs(altitude-prev)/(d-start))
        const ray = (altitude-sill) / Math.hypot(d,altitude-sill)
        horizon = Math.max(horizon,ray)
        while (row < height && (row+.5)/height < (ray+.25)/.8) {
          const k = i + row++ * width
          texels[k * 4 + 2] = Math.round(255 * slope)
          texels[k * 4 + 3] = Math.min(255,Math.round(255 * Math.max(0,altitude) / 750))
        }
        start = d
        prev = altitude
      }
      for (let y = 0; y < height; ++y) {
        const k = i + y * width
        texels[k * 4] = data[k]
        texels[k * 4 + 1] = Math.round(255 * horizon)
      }
    }
  }
  map.format = RGBAFormat
  map.image.data = texels
  maps.set(kit,map)
  return map
}

// Look through the actual opening into a shaded volume. The room is an
// approximation of depth and bounced light, with no furnishings or floor plan.
const glazing = (high: boolean) => /* glsl */ `
  vec3 up = viewMatrix[1].xyz;
  vec2 slope = -vec2(dot(eye,cross(up,normal)), dot(eye,up)) / max(.11,dot(normal,eye));
  float seed = fract(vFinish.z * 23.7);
  bool door = vFinish.w > .5;
  vec2 pane = st - .5;
  vec2 inner = pane + .104 * slope;
  vec2 sides = .5 - abs(inner);
  float reveal = smoothstep(-.013,.019,min(sides.x,sides.y));
  vec2 extent = vec2(1.08 + .39*seed, 1.04);
  vec2 limit = (extent - pane * sign(slope)) / max(abs(slope),vec2(.001));
  float back = 1.47 + .32 * seed;
  float hit = min(back,min(limit.x,limit.y));
  vec2 projection = pane + slope * hit;
  vec2 corner = extent - abs(projection);
  float facing = smoothstep(back-.32,back+.04,hit);
  float lining = smoothstep(-.26,.31,limit.y-limit.x);
  // Once the ray reaches the back wall, the closer of the two side
  // planes is irrelevant. Otherwise a hard diagonal cuts the lamplight.
  ${high ? 'lining = mix(lining,.5,facing);' : ''}
  float ceiling = smoothstep(.9,1.04,projection.y);
  float bottom = 1. - smoothstep(-1.04,-.94,projection.y);
  float bounce = (.49 + .17*lining + .29*facing + .22*ceiling - .27*bottom);
  bounce *= .61 + .39*smoothstep(.0,.39,max(corner.x,corner.y));
  bounce *= .67 + .33*smoothstep(.0,.46,min(corner.x,corner.y)+.43*(1.-facing));
  vec2 falloff = projection - vec2(.62*(seed-.5),.77);
  float warm = .31 + 1.08 / (1. + dot(falloff,falloff)*1.65);
  float lit = vFinish.y * room;
  vec3 ambient = vec3(.009,.019,.026) + vec3(.01,.019,.026) * max(0.,projection.y);
  vec3 roomLight = diffuseColor.rgb * warm * (.89 + .35*seed);
  vec3 inside = mix(ambient,roomLight,lit) * bounce;
  vec2 inset = .5-abs(pane);
  float rim = min(inset.x,inset.y);
  float jamb = .38 + .62*reveal;
  float shade = .62 + .38 * smoothstep(.0,.084,rim);
  ${high ? `
  bool shed = vFinish.w > 2.5;
  // A few partly drawn curtains, as on the flag side. Place these behind
  // the rebate so an oblique view reveals the wall, not a painted decal.
  vec2 cloth = pane + slope*.165;
  float draw = fract(vFinish.z*13.3);
  float pull = .055+.13*draw + .53*smoothstep(.82,.94,draw);
  float gather = .09*cloth.y*cloth.y;
  float hem = min(cloth.x+.5-pull, .5-cloth.x-.17*seed)-gather;
  float edge = .003+fwidth(hem);
  float curtain = 1.-smoothstep(-edge,edge,hem);
  float fold = 94.*cloth.x+.56*cloth.y+7.*seed;
  float pleat = .83 + (.18*sin(fold)+.066*sin(2.*fold+.3))*(1.-smoothstep(.86,3.,fwidth(fold)));
  vec3 linen = mix(vec3(.247,.229,.192)*(1.-.89*room),roomLight*1.03,lit);
  float lightThrough = .64+.36*smoothstep(-.5,.18,cloth.y);
  if (!door) inside = mix(inside,linen*pleat*lightThrough,curtain*.88);
  if (shed) inside *= vec3(.57,.66,.61);
  ` : ''}
  inside *= jamb * shade;
  // The dark bearing-dependent return below the skyline stays visible in
  // daylight. A low sun picks up in the glass west of the house.
  float azimuth = .5 + atan(-reflected.z,-reflected.x) * .15915494;
  vec3 hills = texture2D(map,vec2(azimuth,clamp((reflected.y+.25)/.8,.02,.98))).gba;
  float crest = hills.x;
  vec2 cloudUV = reflected.xy * vec2(.091,.255) + reflected.zz * vec2(-.13,.057);
  float cloud = texture2D(map,cloudUV).r;
  float wave = .008 * (cloud-.5) + wet*.011*streak;
  float altitude = reflected.y + wave;
  float aa = .004 + .93*fwidth(altitude);
  float sky = smoothstep(crest-aa,crest+aa,altitude);
  float pasture = 1.-smoothstep(.0,.126,hills.z);
  float ridge = smoothstep(.13,.51,hills.z);
  float night = smoothstep(.82,1.,room) * (1.-wet);
  float sunset = 4.8 * room * (1.-room);
  float sun = pow(max(0.,dot(reflected,vec3(-.61,.162,-.776))),33.);
  vec3 valley = mix(vec3(.132,.191,.257),vec3(.107,.155,.119),pasture);
  valley *= ${high ? '.98 + .18*cloud + .076*fine' : '.88 + .36*cloud + .32*fine'} - .67*hills.y;
  valley += skyTint * (.149*ridge + .07*smoothstep(-.126,.067,altitude));
  #ifdef WINTER
    float snowy = (1.-smoothstep(.25,.69,hills.y)) * (1.-sky);
    valley = mix(valley,skyTint*(.52+.13*fine),.75*snowy);
  #endif
  valley *= (1. - .65*night);
  vec3 dome = skyTint * (.58 + .46*cloud + .095*wash);
  dome += vec3(1.,.42,.17) * sunset * sun;
  float sheen = ${high ? '(shed ? .42 : .31)' : '.21'} + .40*pow(glancing,3.) + .04*wet;
  // Subtle grazing reflections on the sealed edges of the inner pane.
  vec2 reflectedEdge = min(st-.046*slope,1.-st+.046*slope);
  float secondary = min(reflectedEdge.x,reflectedEdge.y);
  float seal = 1.-smoothstep(.0,.022+fwidth(secondary),abs(secondary-.014));
  vec3 image = mix(valley,dome,sky) * (door?.74:1.) * (.9+.17*seed);
  outgoingLight = mix(inside,image,sheen) * (.68+.32*smoothstep(.0,.024,rim));
  outgoingLight += skyTint * .032 * seal;
  ${high ? `
  if (shed) {
    // Two steel mullions split each low, unlit light into thirds.
    float mullion = abs(abs(pane.x)-.179);
    float edgeShade = smoothstep(.0,.061,mullion);
    outgoingLight *= (.68+.32*edgeShade) * (.84+.16*smoothstep(.0,.155,rim));
  }
  ` : ''}
  // Only nearby, rain-exposed panes resolve a meniscus. Fade the pattern
  // well before individual beads can alias at race speeds.
  vec2 cell = st * vec2(24.,33.);
  float px = max(fwidth(cell.x),fwidth(cell.y));
  if (wet > .5 && px < .34) {
    vec2 site = floor(cell);
    float size = texture2D(map,(site+.5)/128.,-5.).r;
    float shift = texture2D(map,(site.yx+23.5)/128.,-5.).r;
    vec2 pos = fract(cell) - .5 + vec2(shift-.5,fract(size*7.)-.5)*.69;
    pos.y *= .69;
    float radius = .026+.083*size*size;
    float d = length(pos);
    float drop = 1.-smoothstep(radius-.02,radius+.31*px,d);
    float bead = smoothstep(-.055,.068,-pos.y-.5*pos.x);
    float clear = 1.-smoothstep(.10,.34,px);
    outgoingLight = mix(outgoingLight,outgoingLight*.61 + skyTint*bead*.45,drop*clear);
    outgoingLight += skyTint * .026 * clear * streak;
  }
  outgoingLight += skyTint*(.016+.022*wet)*smoothstep(.0,.022,rim)
    *(1.-smoothstep(.022,.038,rim));
`

export function brekkaSurface(kit: FarmKit) {
  const high = activeGraphics().shader === 'high'
  return {
    key: high ? 'brekka-painted-farm' : 'brekka-recessed-glazing',
    map: houseMap(kit),
    paint: high ? brekkaPaint : undefined,
    // The rendered wall is cut around each individual opening in brekkaDetail.
    cladding: '',
    roof: /* glsl */ `
      float seam = joint(st.x,.094,.185,.011);
      float drip = 1. - smoothstep(.03,.34,st.y + .087*streak);
      float fold = .093*(panel-.5) + .038*wash;
      outgoingLight *= seam * (1. + fold - drip*(.14+.08*wet));
      outgoingLight += skyTint * (.027+.059*wet) * (.63 + .68*panel) * (1.-drip);
      ${high ? `
      // A soft band of sky across the rounded paint. Fade each corrugation
      // before its two faces can alternate from pixel to pixel.
      float response = 1.-smoothstep(.017,.048,fwidth(st.x));
      float flute = sin(st.x*66.8424) * response;
      float shine = smoothstep(.0,.55,reflected.y+.15*flute);
      outgoingLight *= 1.+.146*flute + .112*(panel-.5);
      outgoingLight += skyTint * (.019+.091*wet)*shine*(1.-.6*drip);
      ` : ''}
      #ifdef WINTER
        // Snow catches against the gutters, rising into shallow drifts on
        // the sheets. Keep the exposed green hip legible from the valley.
        ${high ? `
        float drift = texture2D(map,st*vec2(.0037,.006)+.33).r-.5;
        float blanket = st.y+1.96*drift+.53*streak+.82*wash+.108*fine+.083*flute;
        float settled = 1.-smoothstep(.15,1.27,blanket);
        vec3 snow = skyTint*(.78+.11*wash+.095*fine-.074*flute);
        outgoingLight = mix(outgoingLight,snow,settled*.92);
        ` : `
        float settled = 1.-smoothstep(.04,.47,st.y+.27*streak+.49*wash+.093*fine);
        outgoingLight = mix(outgoingLight,skyTint*(.74+.21*fine),settled*.74);
        `}
      #endif
    `,
    glazing: glazing(high)
  }
}
