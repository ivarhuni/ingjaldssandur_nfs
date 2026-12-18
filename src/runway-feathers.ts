import * as T from 'three'
import { featureAnchor } from './course-cards'
import { roadStations } from './road-surface'
import { wingLine, type RunwayFormation } from './runway-formation'
import type { SkyLight } from './sky'
import type { Track } from './types'

const start = featureAnchor('airport.formation','formation.feathers'), end = featureAnchor('airport.formation','formation.end'), count = 20
const credit = featureAnchor('airport.formation','formation.start')
// A GLSL float literal for any station, whole or not.
const glsl = (n:number) => Number.isInteger(n) ? n + '.' : String(n)

// One pair of narrow paint stencils. Sample the same rows as the bitumen
// rather than spanning changes in grade with a long, flat decal.
export function runwayFeathers(track:Track, light:SkyLight) {
  const positions:number[] = [], marks:number[] = [], index:number[] = []
  const pitch = track.length/roadStations(track).segments
  for (const side of [-1,1]) {
    const first = Math.floor(start/pitch), last = Math.ceil(end/pitch)
    for (let i=first; i<=last; i++) {
      const d = T.MathUtils.clamp(i*pitch,start,end)
      const {position,right} = track.at(d)
      const n = positions.length/3
      for (const x of [-1.24,1.24]) {
        const lateral = side*wingLine(d)+x
        positions.push(position.x+right.x*lateral,position.y+.009,position.z+right.z*lateral)
        marks.push(side*x,d,side)
      }
      if (i!==first) index.push(n-2,n-1,n, n,n-1,n+1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('feather',new T.Float32BufferAttribute(marks,3))
  geometry.setIndex(index)

  const progress = new T.Vector4()
  const paint = new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    polygonOffset:true, polygonOffsetFactor:-.3, polygonOffsetUnits:-1,
    uniforms:{
      progress:{value:progress},
      daylight:{value:{day:1,sunset:.8,rain:.85,aurora:.57}[light]},
    },
    vertexShader:/* glsl */`
      attribute vec3 feather;
      varying vec3 mark;
      void main() {
        mark=feather;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      uniform vec4 progress;
      uniform float daylight;
      varying vec3 mark;
      void main() {
        // Sweep each quill gently outwards. Different widths and staggered
        // cuts on the two vanes keep the silhouette distinct from a pad.
        float d=mark.y;
        float t=(fract((d-${glsl(start)})/${glsl((end-start)/count)})-.06)/.78;
        float shaft=mark.x+.29-t*(.16+.55*t);
        float x=abs(shaft);
        float f=clamp((t-.14)/.86,0.,1.);
        float wing=sqrt(4.*f*(1.-f))*(1.07-.55*f);
        float vane=x-wing*(shaft<0.?.82:1.);
        float barb=t-.145*x+(shaft<0.?.11:0.);
        float gap=min(abs(barb-.34),abs(barb-.59));
        vane=max(vane,4.*(.084*(x-.23)-gap));
        vane=max(vane,5.*max(.14-t,t-1.));
        float quill=max(x-.066+.043*f,5.*max(-t,t-.95));
        float shape=min(vane,quill);
        float aa=clamp(.53*fwidth(shape),.008,.21);
        float rim=1.-smoothstep(.06-aa,.06+aa,shape);
        float face=1.-smoothstep(-aa,aa,shape);
        float ink=1.-smoothstep(-aa,aa,quill);
        float fade=1.-smoothstep(1.8,6.4,fwidth(d));

        // Reflect a little colour just ahead of the bonnet, beyond the
        // car's silhouette. The last few feathers catch the wing salute.
        float earned=mark.z<0.?progress.y:progress.z;
        float ahead=d-progress.x;
        float shine=smoothstep(-4.,6.,ahead)*(1.-smoothstep(22.,43.,ahead));
        float held=max(0.,mark.z*progress.w)*smoothstep(${glsl(end-39)},${glsl(end-7)},d);
        float gleam=max(shine*sqrt(earned),held);
        vec3 cream=mix(vec3(.76,.62,.41),vec3(1.,.93,.72),smoothstep(-.1,.1,shaft));
        vec3 tip=vec3(.93,.145,.073);
        vec3 vanePaint=mix(cream,tip,smoothstep(.72,.79,barb));
        vec3 colour=mix(vanePaint,vec3(.027,.37,.42),ink);
        colour=mix(colour*daylight,vec3(1.,.96,.74),gleam*.64);
        colour=mix(vec3(.018,.041,.058),colour,face);
        gl_FragColor=vec4(colour,rim*fade*(.75+.24*gleam));
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry,paint)
  mesh.name = 'Runway · formation feathers'
  mesh.renderOrder = -2

  // Current pose only. Pausing freezes the gleam and a retry, stale lap
  // or replay with no formation cannot leave the old pass illuminated.
  function update(distance:number, formation?:RunwayFormation) {
    if (!Number.isFinite(distance)) {
      progress.set(0,0,0,0)
      return
    }
    const lap = Math.floor(distance/track.length)
    const d = distance-lap*track.length
    if (!formation || lap<0 || lap!==formation.lap || d<credit) {
      progress.set(d,0,0,0)
      return
    }
    const hold = d>=end ? 1-T.MathUtils.smoothstep(d,end+3,end+24) : 0
    progress.set(d,formation.left/88,formation.right/88,formation.salute*hold)
  }
  return {mesh,update}
}
