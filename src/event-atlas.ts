import { airstripFrame } from './airstrip'
import { arenaDuration, arenaRadius, ArenaRound, type ArenaLayout } from './arena-sim'
import { arenaLayoutName } from './arena-guidance'
import { townPlan } from './arena-town-plan'
import { atlasStyle, bindAtlas, cartouche, label, lettering, stroke, type Point, type Rect, type View } from './atlas'
import { cars, makeTune } from './cars'
import { driftLine } from './drift-line'
import { DriftRun, driftVenues } from './drift-run'
import { tr } from './i18n'
import { arenaName } from './arena-name'
import { road624 } from './road-624'
import { roamStart } from './roam-drive'
import { tracks } from './tracks'

type Pin = { x: number, z: number }
type Context = CanvasRenderingContext2D
type Activity = 'roam' | 'drift' | 'arena'
type Site = { name: string, at: Pin, active: boolean, badge?: string }
type Marker = Site & { anchor: Point, box: Rect, index: number }
const { ink, orange, ivory, turquoise, body, condensed } = atlasStyle
const gold = '#ffcc62'
const focus = '#ce3515'
const tau = Math.PI * 2
const pad = (n: number) => String(n).padStart(2, '0')

// All event overlays share the Free Roam origin at Brekka, in metres east and south.
function project(v: View, p: Pin): Point {
  const [x,y] = v.xy(road624.lon, road624.lat)
  return [x + p.x*v.scale, y + p.z*v.scale]
}

// The gate offsets come from the simulation. Retain only their ground coordinates,
// never a terrain grid or a live DriftRun. The inset expands the lateral axis so
// the two lines of flags are legible even on a short screen.
function gateMap(index: number) {
  const venue = driftVenues[index]
  const run = new DriftRun(venue, cars[0], makeTune(cars[0]))
  const line = driftLine(venue)
  const path = [{at:0,side:0}, ...run.gates, {at:venue.length,side:0}].map(({at,side}) => {
    const {x,z} = line.at(at,side)
    return { at, side, x:x+(venue.track.lon-road624.lon)*45400, z:z+(road624.lat-venue.track.lat)*111500 }
  })
  return { venue, path }
}
const layouts: ReturnType<typeof gateMap>[] = []

// Keep the places at their mapped positions in the same metre frame as 624.
// The beach pin sits on the pale sand just beyond Sæból.
const beach = {x:-914,z:-2713}
const valley: Site[] = ['brekka','hraun','vonarland','astun','airport','saebol'].map(id => {
  const {name,lon,lat} = tracks.find(t=>t.id===id)!
  const active = id==='brekka'
  const at = active ? roamStart : {x:(lon-road624.lon)*45400, z:(road624.lat-lat)*111500}
  return {name,at,active}
})
valley.push({name:'Sæbólsvík',at:beach,active:false})

export function eventMap(mode: Activity, index: number, layout: ArenaLayout = 'ring') {
  if (mode === 'drift') {
    const selected = layouts[index] ??= gateMap(index)
    const {venue, path} = selected
    const gates = (path.length-2) + tr(' gates',' hlið')
    const target = tr('Target','Markmið') + ' · ' + venue.target
    // The unselected pin is at the corresponding beach or runway. Do not
    // construct another venue's terrain just to display a second button.
    const sites: Site[] = driftVenues.map((v,i) => ({
      name:v.name, at:v.track.id==='airport' ? airstripFrame(road624).at(337) : beach,
      badge:pad(i+1), active:i===index,
    }))
    return { mode, sites, path, gates, target, venue,
      description:`Drift · ${venue.name} · ${venue.length} m · ${gates} · ${target}` }
  }
  if (mode === 'arena') {
    // Same station along the airstrip as the temporary deck in arena-floor.ts.
    const center = airstripFrame(road624).at(274)
    const sites: Site[] = [{ name:'Flugvöllur', at:center, active:true, badge:'◎' }]
    // The crate town's size is across its tyre-wall flats.
    const size = layout==='town' ? 2*townPlan.apothem + ' m' : 'Ø ' + 2*arenaRadius + ' m'
    const time = arenaDuration + ' s'
    const drivers = new ArenaRound([cars[0].id],layout).field
    return { mode, sites, center, drivers, size, time, layout,
      description:[arenaName(),'Flugvöllur',arenaLayoutName(layout),size,time].join(' · ') }
  }
  const start = tr('Start','Byrjun') + ' · Brekka'
  const landmarks = valley.slice(1).map(site=>site.name).join(', ')
  return { mode, sites:valley, start,
    description:[tr('Free Roam','Frjáls akstur'),start,landmarks].join(' · ') }
}
type EventMap = ReturnType<typeof eventMap>

function outline(points: Point[]) {
  const p = new Path2D()
  for (const xy of points) p.lineTo(...xy)
  return p
}
function dot(c: Context, at: Point, radius: number, color: string, border = ink, width = 1.6) {
  c.beginPath()
  c.arc(...at,radius,0,tau)
  c.fillStyle = color
  c.fill()
  c.lineWidth = width
  c.strokeStyle = border
  c.stroke()
}
function route(c: Context, v: View, path: Pin[], color: string, width: number) {
  const p = outline(path.map(pt => project(v,pt)))
  stroke(c,p,ink,(width+3)*v.unit)
  stroke(c,p,color,width*v.unit)
}
function goal(c: Context, at: Point, u: number) {
  dot(c,at,7*u,ink,gold,2*u)
  dot(c,at,3*u,gold,ink,0.6*u)
}
function arrow(c: Context, at: Point, angle: number, u: number, color: string) {
  c.save()
  c.translate(...at)
  c.rotate(angle)
  c.scale(u,u)
  const p = new Path2D('M0,-8 L6,6 L0,3 L-6,6 Z')
  stroke(c,p,ink,3)
  c.fillStyle = color
  c.fill(p)
  c.restore()
}

function markers(c: Context, v: View, map: EventMap): Marker[] {
  const u = v.unit
  c.font = `700 ${Math.max(14,17*u)}px ${condensed}`
  const pins = map.sites.map((site,index) => {
    const anchor = project(v,site.at)
    const w = Math.min(v.w*.55,c.measureText(site.name.toUpperCase()).width+(site.badge?49:20)*u)
    const h = (map.mode==='drift' ? 36 : 27)*u
    const lead = Math.min(v.w*.105,68*u)
    const x = Math.min(v.w-w-8*u,anchor[0]+lead)
    return { ...site, anchor, index, box:{x,y:anchor[1]-h/2,w,h} }
  })
  // Separate Sæból and the beach, even in the compact landscape window.
  const sorted = [...pins].sort((a,b) => a.box.y-b.box.y)
  let next = 39*u
  for (const {box} of sorted) {
    box.y = Math.max(next,box.y)
    next = box.y+box.h+5*u
  }
  return pins
}

function tag(c: Context, v: View, pin: Marker, hover: boolean) {
  const {anchor,box:{x,y,w,h},active,badge} = pin
  const u=v.unit, middle=y+h/2
  const color = active ? orange : hover ? turquoise : ivory
  const line = outline([anchor,[anchor[0]+14*u,middle],[x+5*u,middle]])
  stroke(c,line,ink,4*u)
  stroke(c,line,color,(active ? 2 : 1)*u)
  dot(c,anchor,(active?5:3.8)*u,color)
  c.save()
  c.translate(x,middle)
  c.transform(1,0,-.14,1,0,0)
  c.fillStyle = active ? focus : hover ? turquoise : '#041227ec'
  c.fillRect(0,-h/2,w,h)
  if (badge) {
    c.fillStyle = active || hover ? ink : color
    c.fillRect(3*u,-h/2+3*u,29*u,h-6*u)
  }
  c.restore()
  c.font = `700 ${Math.max(12,14*u)}px ${condensed}`
  if (badge) label(c,badge,x+17.5*u,middle,active || hover ? ivory : ink)
  c.font = `700 ${Math.max(14,17*u)}px ${condensed}`
  c.fillStyle = hover && !active ? ink : ivory
  c.fillText(pin.name.toUpperCase(),x+(w+(badge?26:0)*u)/2,middle,w-(badge?43:12)*u)
}

function legend(c: Context, v: View, map: EventMap) {
  const u=v.unit
  c.save()
  c.font = `700 ${Math.max(12,14*u)}px ${body}`
  c.textAlign = 'left'
  const x = 24*u
  const y = 21*u
  const lines = map.mode==='roam' ? [map.start]
    : map.mode==='drift' ? [tr('Gate line','Hliðabraut'),map.target]
    : [tr('Your car','Þinn bíll'),tr('Opponents','Mótherjar')+' · '+(map.drivers.length-1)]
  lines.forEach((text,i) => {
    const at:Point = [x,y+i*22*u]
    if (map.mode==='arena') arrow(c,at,0,u,i ? ivory : orange)
    else if (i) goal(c,at,u*.88)
    else if (map.mode==='drift') {
      stroke(c,outline([[x-9*u,y],[x+9*u,y]]),orange,3*u)
      dot(c,at,3.8*u,ivory)
    } else {
      dot(c,at,5*u,orange)
    }
    label(c,text,42*u,at[1],ivory,3*u)
  })
  c.restore()
}

function frame(v: View, mode: Activity): Rect {
  const u=v.unit
  const w = Math.min((mode==='drift'?322:244)*u,v.w*(mode==='drift'?.55:.42))
  const h = Math.min((mode==='drift'?160:202)*u,v.h*.36,v.h*.43-46*u)
  return { x:16*u, y:v.h-46*u-h, w, h }
}

function inset(c: Context, v: View, map: Exclude<EventMap,{mode:'roam'}>, rect: Rect) {
  const { w,h } = rect
  if (h < 88*v.unit || w < 115*v.unit) return
  const u=v.unit
  const header=27*u
  const title = map.mode==='drift' ? map.gates : arenaName()
  const stat = map.mode==='drift' ? map.venue.length+' m' : map.size+' · '+map.time
  c.save()
  c.translate(rect.x,rect.y)
  c.fillStyle='#041222f5'
  c.fillRect(0,0,w,h)
  c.fillStyle=orange
  c.fillRect(0,0,4*u,header)
  c.font = `700 ${Math.max(12,14*u)}px ${body}`
  c.textAlign='right'
  label(c,stat,w-8*u,header/2,turquoise)
  const right = c.measureText(stat).width
  c.textAlign='left'
  c.font = `700 ${Math.max(13,16*u)}px ${condensed}`
  c.fillStyle=ivory
  c.fillText(title.toUpperCase(),10*u,header/2,w-25*u-right)
  c.textAlign='center'
  c.translate(0,header)
  const height=h-header
  if (map.mode==='drift') {
    const axis=height/2
    const pts:Point[]=map.path.map(p => [10*u+(w-20*u)*p.at/map.venue.length,axis+p.side*height*.043])
    stroke(c,outline([[6*u,axis],[w-6*u,axis]]),'#8de0eb75',1,[3,4])
    stroke(c,outline(pts),turquoise,2.4*u)
    c.font=`700 ${Math.max(12,14*u)}px ${condensed}`
    for (const [i,pt] of pts.entries()) {
      if (i===0) arrow(c,pt,Math.PI/2,.8*u,ivory)
      else if (i===pts.length-1) goal(c,pt,.74*u)
      else {
        dot(c,pt,4*u,orange,ivory,1.5*u)
        label(c,String(i),pt[0],pt[1]+Math.sign(pt[1]-axis)*14*u,ivory)
      }
    }
  } else {
    const pos: Point=[w/2,height/2]
    const radius=Math.min(w,height)/2-7*u
    const town=map.layout==='town'
    const corner=townPlan.apothem/Math.cos(Math.PI/8)
    const scale=radius/(town?corner:arenaRadius)
    if (town) {
      const wall=outline(Array.from({length:9},(_,i):Point=>{
        const a=(i+.5)*Math.PI/4
        return [pos[0]+Math.cos(a)*radius,pos[1]+Math.sin(a)*radius]
      }))
      c.fillStyle='#142c42'
      c.fill(wall)
      stroke(c,wall,orange,2*u)
      dot(c,pos,10*scale,'#ffc61a55',gold,u)
    } else {
      dot(c,pos,radius,'#142c42',ivory,2*u)
      dot(c,pos,radius*.88,'#213e55',orange,1.5*u)
      dot(c,pos,radius*.29,ink,turquoise,u)
    }
    for (const driver of map.drivers) {
      arrow(c,[pos[0]+driver.x*scale,pos[1]+driver.z*scale],driver.yaw,Math.min(u,radius/51),driver.slot?ivory:orange)
    }
  }
  c.strokeStyle='#bddcea70'
  c.lineWidth=1
  c.strokeRect(0,-header,w,h)
  c.restore()
}

export function drawEventAtlas(canvas: HTMLCanvasElement, mode: Activity, index: number, pick: (i: number) => void,
  layout: ArenaLayout = 'ring') {
  const map=eventMap(mode,index,layout)
  canvas.setAttribute('aria-label',map.description)
  return bindAtlas<Marker>(canvas, mode==='roam'?5100:4200, (c,v)=>markers(c,v,map), (c,v,pins,hover) => {
    const box=frame(v,mode)
    lettering(c,v,mode==='roam'?pins:[...pins,{box}],true)
    if (map.mode==='drift') {
      route(c,v,map.path,orange,4)
      for (const gate of map.path.slice(1,-1)) dot(c,project(v,gate),2.3*v.unit,ivory,ink,1)
    } else if (map.mode==='arena') {
      dot(c,project(v,map.center),Math.max(arenaRadius*v.scale,10*v.unit),focus,ivory,2*v.unit)
    }
    for (const pin of pins) tag(c,v,pin,pin===hover)
    cartouche(c,v,false)
    legend(c,v,map)
    if (map.mode!=='roam') inset(c,v,map,box)
  }, mode==='drift'?pin=>pick(pin.index):undefined)
}
