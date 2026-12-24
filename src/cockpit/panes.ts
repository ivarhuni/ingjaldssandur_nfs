import * as T from 'three'
import type { Pane } from './trim'

// Light inside a car comes through its windows. A map of the whole valley is
// far too coarse for that, so the shader looks along the ray of the sun, or of
// a reflection, and asks which pane it leaves through.

export const maxPanes=6

/** Each pane becomes its plane, normal outwards, and four edges, normals inwards. */
export function paneTable(panes:readonly Pane[], inside:T.Vector3) {
  const value=Array.from({length:maxPanes*5},()=>new T.Vector4())
  panes.slice(0,maxPanes).forEach((pane,i)=>{
    const p=pane.map(q=>new T.Vector3(...q)), centre=p.reduce((s,q)=>s.add(q),new T.Vector3()).divideScalar(p.length)
    const n=new T.Vector3().subVectors(p[2],p[0]).cross(new T.Vector3().subVectors(p[3],p[1])).normalize()
    if (n.dot(new T.Vector3().subVectors(centre,inside))<0) n.negate()
    value[i*5].set(n.x,n.y,n.z,n.dot(centre))
    for (let k=0;k<4;k++) {
      const a=p[k], b=p[(k+1)%4], e=new T.Vector3().subVectors(b,a).cross(n).normalize()
      if (e.dot(new T.Vector3().subVectors(centre,a))<0) e.negate()
      value[i*5+1+k].set(e.x,e.y,e.z,e.dot(a))
    }
  })
  return value
}

const walk=(found:string)=>/* glsl */`
    for (int i = 0; i < ${maxPanes}; i++) {
      vec4 pane = cabinPanes[i*5];
      float slope = dot(pane.xyz,along);
      if (slope < .015) continue;
      float reach = max(0.,(pane.w-dot(pane.xyz,from))/slope);
      vec3 hit = from + along*reach;
      float edge = 10.;
      for (int k = 1; k < 5; k++) edge = min(edge,dot(cabinPanes[i*5+k].xyz,hit)-cabinPanes[i*5+k].w);
      float soft = .003 + blur*reach, seen = smoothstep(-soft,soft,edge);
      ${found}
    }`
/** 1 where a ray from inside leaves through a window, 0 where it meets the body. */
export const throughGlass=/* glsl */`
  uniform vec4 cabinPanes[${maxPanes*5}];
  float throughGlass(vec3 from, vec3 along, float blur) {
    float open = 0.;
    ${walk('open = max(open,seen);')}
    return open;
  }
`
/** The same, and on which side that window is. */
export const seesThrough=/* glsl */`
  uniform vec4 cabinPanes[${maxPanes*5}];
  uniform float cabinFacing[${maxPanes}];
  float throughPane(vec3 from, vec3 along, float blur, out float side) {
    float open = 0.; side = 0.;
    ${walk('if (seen > open) { open = seen; side = cabinFacing[i]; }')}
    return open;
  }
`
