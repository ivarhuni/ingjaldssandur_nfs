import { Group } from 'three'
import { activeGraphics } from './graphics'
import { openScenery } from './open-scenery'
import { pastureEdgeSteps } from './pasture-edge'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import { terrainFor } from './terrain-height'
import { bridge, isDescent } from './descent'
import { farmSector, openMeadow } from './descent-scenery'
import { sandsheidiShelter, shelterSite } from './sandsheidi'
import { airstrip } from './airstrip'
import { onAirfieldRoad } from './airfield-fields'
import { windsock } from './farm-airfield'
import { FarmKit, type Frame } from './farm-kit'
import { parcels } from './farm-parcels'
import { gardenGrass } from './garden-grass'
import { churchyard, gardenFence } from './saebol-yard'
import { saebolWestBarn } from './saebol-west-barn'
import { saebolBarn } from './saebol-barn'
import { saebolChurch } from './saebol-church'
import { brekkaBarn, finishBrekkaBarn } from './brekka-barn'
import { brekkaGarden, mast as brekkaMast } from './brekka-garden'
import { dwelling, shed } from './farm-buildings'
import { farmApron } from './farm-apron'
import { gardenHedge, shelter } from './farm-canopy'
import { saebolLanes } from './saebol-lanes'
import { parkedTractor } from './saebol-tractor'
import { barn } from './farm-barn'
import { fence } from './farm-fence'
import { cellar } from './farm-cellar'
import { bale, flagpole, powerPole, remains, sheep, spruce, yardLamp } from './farm-props'
import { farmWires } from './farm-wires'
import { NeonSigns } from './neon-signs'

export function makeScenery(track: Track, light: SkyLight = 'aurora'): Group {
  return drain(scenerySteps(track,light))
}

export function* scenerySteps(track: Track, light: SkyLight): Steps<Group> {
  const terrain = terrainFor(track)
  const kit = new FarmKit(terrain.height, light, terrain.time)
  const descent = isDescent(track)
  const sectors = new Map<number,FarmKit>()
  const signs = new NeonSigns(light, terrain.time)
  function worldAt(x: number, z: number) {
    const cell = Math.round(z / 740) * 64 + Math.round(x / 740)
    // Keep the starting farm in one kit. Distant legs share the pass's
    // silhouette LOD so we don't draw every fence post across the valley.
    if (!descent && !cell) return kit.world
    let sector = sectors.get(cell)
    if (!sector) sectors.set(cell, sector = new FarmKit(terrain.height, light, terrain.time))
    return sector.world
  }
  function* finish(root: Group) {
    for (const sector of sectors.values()) {
      const full = yield* sector.finishSteps()
      if (full.children.length) root.add(farmSector(full))
    }
    if (activeGraphics().model === 'high') {
      const edges = yield* pastureEdgeSteps(terrain, kit.world, clear)
      if (edges) root.add(edges)
    }
    const neon = signs.finish()
    if (neon) root.add(neon)
    return root
  }
  const field = openScenery(track)
  const verge = track.width / 2 + 2.2
  const occupied: { x: number, z: number, radius: number }[] = []
  function foundation(p: Frame, radius: number) {
    const { x, y, z } = p.origin
    // All prop clearances fit inside the 40 m minimum road search radius.
    return y > .3 && !terrain.wet(x, z) && terrain.nearbyRoad(x, z) > verge + radius
  }
  // Preserve the fixed farms. The profile already excludes their yards.
  // Portable props, wildlife, fencing and service runs leave extra room
  // beyond the full width a car can reach, including across other bends.
  function dry(p: Frame,radius:number) {
    return foundation(p,radius) && !field?.occupied(p.origin.x,p.origin.z,radius+5)
  }
  // Several loops pass the airfield. Keep generated clutter clear of both
  // thresholds and the full strip even when the racing line is elsewhere.
  function atAirfield(x: number, z: number) {
    const {along, lateral} = terrain.runway.project(x, z)
    return along > -60 && along < airstrip.length + 60 && Math.abs(lateral) < airstrip.width / 2 + 26
  }
  function free(p: Frame, r: number) {
    const {x,z}=p.origin
    return !occupied.some(b => (b.x - x) ** 2 + (b.z - z) ** 2 < (b.radius + r) ** 2)
  }
  function clear(p: Frame, r: number) {
    const {x, z} = p.origin
    return !atAirfield(x, z) && !onAirfieldRoad(terrain.runway,x,z) && dry(p, r)
      && free(p,r)
  }
  function add(p: Frame, radius: number) {
    const {x, z} = p.origin
    occupied.push({x, z, radius})
  }

  // Short runs at the edges of working farms. These offsets in the house's
  // local frame are art placements, so the same field is used on every route.
  const services: [Frame,number,number][] = []
  for (const [type, lat, lon, bearing, w, d, h = 0, dx = 0, dz = 0] of parcels) {
    const x = (lon - track.lon) * 45400, z = (track.lat - lat) * 111500
    if ((descent && Math.abs(z) > 3400) || terrain.distance(x, z) > 990) continue
    const p = worldAt(x,z).at(x, 0, z, (180 - bearing) * Math.PI / 180).ground(dx, dz)
    // Check the whole envelope, including projecting eaves and porches at bends.
    const nx = Math.ceil(w / 3), nz = Math.ceil(d / 3)
    let high = p.origin.y, low = high, valid = true
    for (let i = 0; i <= nx; ++i) for (let j = 0; j <= nz; ++j) {
      const q = p.ground(w * (i / nx - .5), d * (j / nz - .5))
      if (!foundation(q, 1.9)) valid = false
      high = Math.max(high, q.origin.y)
      low = Math.min(low, q.origin.y)
    }
    if (!valid || high - low > 6) continue
    yield
    p.origin.y = Math.max(p.origin.y, high - .39)
    add(p, type === 'church' ? 13 : Math.hypot(w, d) / 2 + 1)
    if (type === 'brekka') services.push([p,77,-3]) // Beyond the east ends of the fjárhús.
    if (type === 'hraun') services.push([p,-66,110])
    if (type === 'astun') services.push([p,-45,1])
    if (type === 'saebol') services.push([p,-21,-66])
    switch (type) {
      case 'church': saebolChurch(p); churchyard(p); break
      case 'garage':
      case 'sheepFront':
      case 'sheepBack': brekkaBarn(p, type, w, d); break
      case 'astunBarn': barn(p,w,d,h,'astun'); break
      case 'hraunBarn':
        barn(p,w,d,h,'hraun')
        if (track.id === 'hraun' && w > 10) {
          const plot = p.at(-dx,0,-dz,-Math.PI/2)
          farmApron(plot,'barn',w,d)
        }
        break
      case 'westBarn': saebolWestBarn(p,w,d); break
      case 'zinc': saebolBarn(p,w,d,h); break
      case 'slate':
      case 'oxide': shed(p, w, d, h, type); break
      case 'cellar': cellar(p, terrain); break
      case 'walls':
      case 'footing': remains(p, w, d, type === 'walls' ? 1.42 : .66); break
      default: dwelling(p, type, w, d)
    }
    signs.building(type, p, w, d, h)
    if ((type === 'astun' || type === 'hraun') && track.id === type) farmApron(p,type,w,d)
    if (type==='church' || type==='saebol' || type==='west' || type==='south' || type==='brekka') gardenGrass(p,type)
    if (type === 'saebol') {
      // The 2022 flight shows red machinery in the working yard north
      // of the glazed porch. The particular tractor and pose are ours.
      const tractor = p.kit.world.ground(x-17,z-22,2.29)
      if (dry(tractor,2.6)) { parkedTractor(tractor); add(tractor,2.6) }
      gardenHedge(p)
      gardenFence(p)
    }
    if (type === 'brekka') {
      const lamp = p.ground(13, 3.9, -.8)
      brekkaGarden(p)
      const pole = p.ground(...brekkaMast)
      // Brekka's detailed yard follows the graded ground under the lamp.
      if (clear(lamp, 2)) { yardLamp(lamp, track.id !== 'brekka' && !descent); add(lamp, 1.4) }
      if (clear(pole, .5)) { flagpole(pole); add(pole, .4) }
    }
  }

  finishBrekkaBarn(kit)
  for (const sector of sectors.values()) finishBrekkaBarn(sector)

  // Small shelterbelts at the farmyards. Leave the open hillside and beach bare.
  for (const [lat, lon, count, height, heading, tree] of [
    [66.02814, -23.683963, 11, 4.7, 0, shelter], [66.02817, -23.68394, 7, 4.1, Math.PI / 2, shelter],
    [66.04609, -23.69945, 4, 2.75, .1, spruce],
  ] as const) {
    const x = (lon - track.lon) * 45400, z = (track.lat - lat) * 111500
    if (terrain.distance(x, z) > 630) continue
    for (let i = 0; i < count; ++i) {
      const p = worldAt(x,z).at(x, 0, z, heading).ground(i * 1.51, Math.sin(i * 1.46) * 1.69, i)
      if (clear(p, .72)) tree(p, height * (.75 + Math.sin(i * 2) * .26))
    }
  }

  let seed = track.seed
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function roadside(distance: number, offset: number) {
    const { position, right } = track.at(distance)
    position.addScaledVector(right, offset)
    return worldAt(position.x,position.z).ground(position.x, position.z, Math.atan2(-right.z, right.x))
  }

  // Keep the Brekkufjall photo stop's little flock in its meadow even
  // when the racing line and its procedurally scattered flocks move.
  if (track.id === 'brekka') {
    for (const [x,z,yaw] of [[-176.25,-.38,-.08],[-172.23,-2.86,-.88],[-172.96,-8.13,-2.83]]) {
      const q = worldAt(x,z).ground(x,z,yaw)
      if (clear(q,1.3)) { sheep(q,false); add(q,1.3) }
    }
  }

  // Fence runs track the meadow edge, leaving gaps at steep cuts and waterways.
  const fields = Math.max(4, Math.round(track.length / 230))
  for (let i = 0; i < fields; ++i) {
    yield
    const distance = i * track.length / fields
    if (descent && distance < 5080) continue
    const side = i % 2 ? -1 : 1
    let prev: Frame | null = null
    const posts = 23 + Math.floor(random() * 12)
    for (let j = 0; j < posts; j++) {
      const d = distance - 37 + j * 4.12
      if (descent && !openMeadow(d)) { prev = null; continue }
      const q = roadside(d, side * (verge + 3.15))
      if (!clear(q, .6)) { prev = null; continue }
      if (prev && Math.abs(q.origin.y - prev.origin.y) > 1.55) prev = null
      fence(q, prev, j === 12)
      prev = q
    }
    if (track.id === 'hals' || track.id === 'villingadalur') continue
    for (let j = 0; j < 7; ++j) {
      const d = distance + 4 + random() * 69
      if (descent && (d < 5400 || !openMeadow(d))) continue
      const q = roadside(d, side * (verge + 6 + random() * 16))
      if (!clear(q, 1.39)) continue
      const { x, y, z } = q.origin
      if (Math.abs(terrain.height(x + 1, z) - y) > .18 || Math.abs(terrain.height(x, z + 1) - y) > .18) continue
      const prop = q.at(0, 0, 0, random() * 6.28)
      if (i % 3 === 1) sheep(prop, j === 0)
      else {
        // Check the whole roll and its apron. A level centre can still
        // overhang a steep cut or disappear into the long bank grass.
        if (!descent && Math.max(
          Math.abs(terrain.height(x-2,z)-y), Math.abs(terrain.height(x+2,z)-y),
          Math.abs(terrain.height(x,z-2)-y), Math.abs(terrain.height(x,z+2)-y),
        ) > .36) continue
        bale(prop)
      }
      add(q, 1.3)
    }
  }

  // Keep a whole run in its farm's culling sector. Skip both spans if the
  // course cuts the field, so there are no isolated posts or loose ends.
  for (const [farm,x,z] of services) {
    // Visiting other farms on a long lap should not multiply the wires.
    if (!descent && farm.kit !== kit) continue
    const run = [0,38,76].map(d => farm.ground(x,z-d))
    if (run.every(p => terrain.distance(p.origin.x,p.origin.z) > 200)) continue
    if (run.some(p => !clear(p,2.2))) continue
    if ([0,19,38,57,76].some(d => {
      const p = farm.ground(x,z-d)
      return !dry(p,12) || atAirfield(p.origin.x,p.origin.z)
    })) continue
    const [first,middle,last] = run
    for (const p of run) { powerPole(p); add(p,.6) }
    farm.kit.add(farmWires([[first,middle],[middle,last]]))
  }
  const lanes=saebolLanes(track,light)
  if (lanes) {
    if (!descent) kit.add(lanes)
    // The flight shows scattered wrapped bales in the fields between
    // the two houses. Reuse the existing rolls and check each approach.
    const east=(-23.7049-track.lon)*45400, south=(track.lat-66.0572)*111500
    for (const [u,v] of [[-79,-9],[-103,-6],[-105,15],[-61,30],[60,32],[47,55],[64,52],[-116,10],[31,-23]]) {
      const x=east+u, z=south+v
      const q=worldAt(x,z).ground(x,z,u*.26)
      if (clear(q,1.4)) { bale(q); add(q,1.4) }
    }
  }
  // The signs of Neonnóttin that stand by themselves take only free ground,
  // so no prop, fence or racing line moves for them.
  const neonAt = (x: number, z: number, yaw: number) => worldAt(x,z).ground(x,z,yaw)
  const inView = (p: Frame) => terrain.distance(p.origin.x, p.origin.z) < 990
  signs.bales(track, neonAt, p => inView(p) && clear(p,1.1))
  signs.strip(terrain, neonAt, p => inView(p) && dry(p,1.1) && free(p,1.1)
    && !onAirfieldRoad(terrain.runway,p.origin.x,p.origin.z))
  if (descent) {
    const hut = shelterSite(track), deck = track.at(bridge).position
    signs.beacon(neonAt(hut.x,hut.z,hut.yaw))
    signs.rails(terrain, worldAt(deck.x,deck.z))
  }
  yield
  if (track.id !== 'airport' && !descent) return yield* finish(yield* kit.finishSteps())

  // Short wire runs along selected hayfield margins. Keep the strip itself
  // open. These are art placements, not surveyed parcel boundaries.
  const margins = [
    [52,-36, 350,-40], [350,-40, 357,-112],
    [154,23, 150,112], [357,31, 350,130],
    [678,-38, 684,-131], [696,29, 693,83],
  ]
  for (const [a,b,c,d] of margins) {
    let previous: Frame | null = null
    const n = Math.ceil(Math.hypot(c-a,d-b) / 4.25)
    for (let i = 0; i <= n; i++) {
      const site = terrain.runway.at(a + (c-a) * i/n, b + (d-b) * i/n)
      const q = worldAt(site.x,site.z).ground(site.x,site.z)
      if (!dry(q,1) || terrain.inYard(site.x,site.z) || onAirfieldRoad(terrain.runway,site.x,site.z)) {
        previous = null
        continue
      }
      fence(q,previous,i === 5)
      previous = q
    }
  }
  for (const [s,x] of [[89,-49],[91,-49],[95,-50],[175,39],[173,42],[492,-54],[497,-51],[516,59]]) {
    const p = terrain.runway.at(s,x)
    const q = worldAt(p.x,p.z).ground(p.x,p.z,s*.57)
    if (clear(q,1.4)) bale(q)
  }

  // A pale wrapped bale beside the flared southern apron, followed by the
  // temporary windsock on the east shoulder. Wind blows down the valley.
  const apron = terrain.runway.at(14, 25)
  const hay = worldAt(apron.x,apron.z).ground(apron.x, apron.z, .62)
  if (dry(hay, 1.4) && free(hay,1.4)) bale(hay)
  if (descent) {
    const root = new Group()
    root.name = 'Ingjaldssandur · farmsteads'
    root.add(sandsheidiShelter(terrain,light))
    if (lanes) root.add(lanes)
    return yield* finish(root)
  }
  const site = terrain.runway.at(airstrip.start + 63, 22)
  const mast = kit.world.ground(site.x, site.z, Math.atan2(.39, -.92))
  const cloth = windsock(mast, terrain.time)
  return yield* finish((yield* kit.finishSteps()).add(cloth))
}
