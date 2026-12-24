import { coastline, rivers } from './terrain-hydrography'
import { courseOutline } from './course-map'
import { elevation } from './elevation'
import { drawnMachine, machineShots } from './machine-shots'
import { localGridSize, type Race } from './race'
import { markOf } from './race-cast'
import { longLayout, minimapGlyphs } from './set-piece-director'
import type { SkyLight } from './sky'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// The round map: the valley's own relief under glass, the road as a bright
// ribbon and the very machines of this grid driving along it. Only the
// machines move, each on a layer of its own, so nothing is painted again.

const degree=[45400,111500] as const
export type MapLight={light:SkyLight,winter:boolean}
type Tone=readonly [number,number,number]
const tones:Record<SkyLight|'winter',{low:Tone,high:Tone,sea:Tone,river:string}>={
  day:{low:[45,88,68],high:[104,124,110],sea:[16,56,84],river:'#4fa9cf'},
  sunset:{low:[66,68,62],high:[146,104,84],sea:[38,46,78],river:'#e59a6b'},
  rain:{low:[40,68,66],high:[82,98,104],sea:[22,46,62],river:'#5f97ac'},
  aurora:{low:[14,46,52],high:[34,72,84],sea:[7,22,44],river:'#2f8f9c'},
  winter:{low:[92,122,146],high:[156,180,198],sea:[18,48,74],river:'#3f7fa4'},
}

/** The smallest circle round the drawing, near enough: it steps towards the furthest point. */
export function circleRound(points:readonly (readonly [number,number])[]) {
  let [x,y]=points[0], r=0
  for(let i=0,step=.5;i<220;i++,step*=.965) {
    let far=points[0], most=-1
    for(const p of points) {
      const d=(p[0]-x)**2+(p[1]-y)**2
      if(d>most) {most=d;far=p}
    }
    r=Math.sqrt(most)
    x+=(far[0]-x)*step
    y+=(far[1]-y)*step
  }
  r=Math.max(...points.map(p=>Math.hypot(p[0]-x,p[1]-y)))
  return {x,y,r}
}

function relief(canvas:HTMLCanvasElement, track:Track, ground:(u:number,v:number)=>[number,number], view:{x:number,y:number,r:number}, {light,winter}:MapLight) {
  const c=canvas.getContext?.('2d')
  if(!c)return
  const n=120, tone=tones[winter && light!=='aurora' ? 'winter' : light], side=n+4
  const height=new Float32Array(side*side)
  const cell=2*view.r/n, metres=Math.abs(ground(cell,0)[0]-ground(0,0)[0])
  for(let j=0;j<side;j++)for(let i=0;i<side;i++) {
    const [x,z]=ground(view.x-view.r+(i-1.5)*cell,view.y-view.r+(j-1.5)*cell)
    height[j*side+i]=elevation(track.lat-z/degree[1],track.lon+x/degree[0])
  }
  let top=20
  for(const h of height)top=Math.max(top,h)
  const small=document.createElement('canvas')
  small.width=small.height=n
  const s=small.getContext('2d')!, image=s.createImageData(n,n)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
    const k=(j+2)*side+i+2, h=height[k], o=(j*n+i)*4
    const east=(height[k+2]-height[k-2])/(4*metres), south=(height[k+2*side]-height[k-2*side])/(4*metres)
    // The sun stands to the north-west, as on every printed map.
    const slope=(east+south)*1.5/Math.hypot(1,east*1.8,south*1.8)
    const wet=h<.4 ? 1 : 0, rise=Math.sqrt(Math.max(0,h)/top)
    for(let q=0;q<3;q++) {
      const land=tone.low[q]+(tone.high[q]-tone.low[q])*rise
      image.data[o+q]=wet ? tone.sea[q] : land*(1+Math.max(-.62,Math.min(.75,slope)))
    }
    image.data[o+3]=255
  }
  s.putImageData(image,0,0)
  const size=canvas.width, unit=size/(2*view.r)
  c.imageSmoothingQuality='high'
  c.drawImage(small,0,0,size,size)
  // Water in lines: ground() is linear, so two points give its inverse.
  const [ax,az]=ground(0,0), [bx,bz]=ground(1,1)
  const draw=(line:readonly (readonly [number,number])[], width:number, colour:string)=>{
    c.beginPath()
    for(const [lon,lat] of line) {
      const u=((lon-track.lon)*degree[0]-ax)/(bx-ax), v=((track.lat-lat)*degree[1]-az)/(bz-az)
      c.lineTo((u-view.x+view.r)*unit,(v-view.y+view.r)*unit)
    }
    c.lineWidth=width*size/320
    c.strokeStyle=colour
    c.stroke()
  }
  c.lineJoin=c.lineCap='round'
  draw(coastline,3,tone.river)
  for(const river of rivers)draw(river,2.6,tone.river)
}

// About the pixels a marker covers. A browser that shrinks a picture to a
// third skips two pixels in three, so the machine is brought down here.
function markerSize(share:number) {
  const {innerWidth:w=1280,innerHeight:h=720,devicePixelRatio:ratio=1}=globalThis
  return Math.max(24,Math.min(96,Math.round(share*Math.max(146,Math.min(.21*w,.31*h,430))*ratio)))
}

// A crisp rim round a machine, so that dark paint reads on dark ground.
function rimmed(source:HTMLCanvasElement, rim:string, width:number, share:number) {
  const canvas=document.createElement('canvas'), size=source.width
  canvas.width=canvas.height=size
  const c=canvas.getContext?.('2d')
  if(!c)return source
  const mask=document.createElement('canvas')
  mask.width=mask.height=size
  const m=mask.getContext('2d')!
  m.drawImage(source,0,0)
  m.globalCompositeOperation='source-in'
  m.fillStyle=rim
  m.fillRect(0,0,size,size)
  for(let i=0;i<16;i++)c.drawImage(mask,Math.cos(i*Math.PI/8)*width,Math.sin(i*Math.PI/8)*width)
  c.drawImage(source,0,0)
  const target=markerSize(share)
  let small=canvas
  while(small.width>target) {
    const next=document.createElement('canvas'), pen=next.getContext('2d')!
    next.width=next.height=Math.max(target,Math.ceil(small.width/2))
    pen.imageSmoothingQuality='high'
    pen.drawImage(small,0,0,next.width,next.height)
    small=next
  }
  return small
}

// Everybody has the second colour of his machine round him. One too dark for
// the glass of the map keeps the plain white rim.
function rimOf(car:Race['racers'][number]['car']) {
  const {second}=markOf(car), n=parseInt(second.slice(1),16)
  return .3*(n>>16)+.59*(n>>8&255)+.11*(n&255)<70 ? '#f4fbff' : second
}

interface Marker { node:HTMLElement, distance:number, lateral:number, yaw:number, transform:string }

export class RoundMap {
  readonly root=document.createElement('div')
  private readonly markers:Marker[]
  private readonly rims:readonly string[]
  private readonly at
  private readonly view:{x:number,y:number,r:number}
  private readonly trail:Element
  private readonly frame=makeTrackFrame()
  private rivalTime=-1
  private driven=-1
  private gone=false

  /** seats: the racers at the wheel here, drawn large in their own colour. */
  constructor(track:Track, racers:Race['racers'], light:MapLight, private readonly seats:1|2=1) {
    const course=courseOutline(track), {at,ground,path,start}=course
    this.at=at
    const {x,y,r}=circleRound(course.samples.filter((_,i)=>i%3===0).map(p=>at(p.position.x,p.position.z)))
    const view=this.view={x,y,r:r/.8}, box=[view.x-view.r,view.y-view.r,2*view.r,2*view.r].map(v=>v.toFixed(2)).join(' ')
    // Strokes keep their weight on the glass whatever the size of the course.
    const u=view.r/100
    this.root.className='hud-map-glass'
    this.root.innerHTML=`<div class="hud-map-land"><canvas width="320" height="320"></canvas>
      <svg viewBox="${box}" fill="none" stroke-linejoin="round" aria-hidden="true">
        <path d="${path}" stroke="#04101d" stroke-opacity=".62" stroke-width="${(13*u).toFixed(2)}"/>
        <path class="hud-map-road" d="${path}" stroke-width="${(6.4*u).toFixed(2)}"/>
        ${seats===1 ? `<path data-trail d="${path}" stroke-width="${(6.4*u).toFixed(2)}" pathLength="1" stroke-dasharray="0 1"/>` : ''}
        <g transform="translate(${start}) scale(${(1.25*u).toFixed(3)})">
          <path d="M0 2V-19" stroke="#04101d" stroke-width="5" stroke-linecap="round"/><path d="M0 2V-19" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M0 -20H17V-8H0Z" fill="#fff" stroke="#04101d" stroke-width="1.6"/>
          <path d="M0 -20h4.250v4H0ZM8.500 -20h4.250v4H8.500ZM4.250 -16h4.250v4H4.250ZM12.750 -16H17v4h-4.250ZM0 -12h4.250v4H0ZM8.500 -12h4.250v4H8.500Z" fill="#04101d"/>
        </g>
        ${longLayout(track) ? minimapGlyphs(track,course.map) : ''}
      </svg></div>`
    this.trail=this.root.querySelector('[data-trail]')!
    relief(this.root.querySelector('canvas')!,track,ground,view,light)
    this.rims=racers.map(({car})=>rimOf(car))
    this.markers=racers.map((racer,i)=>{
      const node=document.createElement('div')
      node.className=i<seats ? 'hud-map-seat' : 'hud-rival'
      if(i<seats) {
        node.dataset.seat=String(i+1)
        if(!i)node.dataset.player=''
        node.innerHTML='<i></i>'
      }
      node.append(this.picture(drawnMachine(racer.car),i))
      return {node,distance:NaN,lateral:NaN,yaw:NaN,transform:''}
    })
    // The driver's own machine is drawn over the pack.
    for(const {node} of this.markers.toReversed())this.root.append(node)
    void machineShots(racers.map(racer=>racer.car)).then(shots=>{
      if(shots && !this.gone)this.markers.forEach(({node},i)=>{
        node.querySelector('canvas')?.replaceWith(this.picture(shots.top[i],i))
      })
    })
  }

  private picture(machine:HTMLCanvasElement, i:number) {
    return i<this.seats ? rimmed(machine,'#fff',3.5,.195) : rimmed(machine,this.rims[i],3,.17)
  }

  update({racers,track,time,lap,player}:Race) {
    // Twenty times a second is less than a pixel between two places of a rival.
    const refresh=racers.length!==localGridSize || time<this.rivalTime || time-this.rivalTime>=.05
    if(refresh)this.rivalTime=time
    for(let i=0;i<(refresh ? racers.length : this.seats);i++) {
      const racer=racers[i], marker=this.markers[i]
      const parked=i>=this.seats && racer.finished!==null && time-racer.finished>3
      if(marker.node.hidden!==parked)marker.node.hidden=parked
      if(parked || marker.distance===racer.distance && marker.lateral===racer.lateral && marker.yaw===racer.yaw)continue
      marker.distance=racer.distance
      marker.lateral=racer.lateral
      marker.yaw=racer.yaw
      const {position,forward,right}=track.at(racer.distance,this.frame), {view}=this
      const [u,v]=this.at(position.x+right.x*racer.lateral,position.z+right.z*racer.lateral)
      const turn=(Math.atan2(forward.x,-forward.z)+racer.yaw)*180/Math.PI
      const transform='translate('+(50*(u-view.x)/view.r).toFixed(2)+'cqw,'+(50*(v-view.y)/view.r).toFixed(2)+'cqw) rotate('+turn.toFixed(1)+'deg)'
      if(transform!==marker.transform)marker.node.style.transform=marker.transform=transform
    }
    if(!this.trail)return
    // The machine itself covers a step of the driven part.
    const driven=Math.round(250*Math.max(0,Math.min(1,player.distance/track.length-(lap-1))))/250
    if(driven!==this.driven)this.trail.setAttribute('stroke-dasharray',(this.driven=driven)+' 1')
  }

  dispose() {this.gone=true}
}
