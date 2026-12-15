import * as T from 'three'
import { bridge, deckHalfLength, descentWidth, isDescent } from './descent'
import { runwayBlend } from './road-surface'
import type { terrainFor } from './terrain-height'

type Land=ReturnType<typeof terrainFor>

// A horizontal casting represents each existing deck for reflection and
// light occlusion. Use the same 4 m stations and span bounds as road.ts.
// Cars and small parapet fittings aren't part of the approximation.
function spans(land:Land) {
  const {track}=land
  function deck(at:number,halfLength:number,halfWidth:number) {
    const {position:p,right}=track.at(at)
    return {centre:new T.Vector4(p.x,p.y-.46,p.z,halfLength),
            across:new T.Vector3(right.x,right.z,halfWidth)}
  }
  if(isDescent(track)) return [deck(bridge,deckHalfLength,descentWidth(bridge)/2+.21)]
  const count=Math.ceil(track.length/4), pitch=track.length/count
  const water=Float32Array.from({length:count+1},(_,i)=>{
    if(runwayBlend(track,i*pitch)) return Infinity
    const p=track.at(i*pitch).position
    return land.nearbyRiver(p.x,p.z)
  })
  const list=[]
  for(let i=1;i<count;i++) {
    if(water[i]>2.4 || water[i]>water[i-1] || water[i]>=water[i+1]) continue
    let r=3
    while(r<6 && Math.min(water[i-r],water[i+r])<9) r++
    list.push(deck(i*pitch,r*pitch,track.width/2+1.73))
  }
  return list
}

const cache=new WeakMap<Land,ReturnType<typeof spans>>()
export function reflectDeck(material:T.ShaderMaterial,land:Land) {
  const list=cache.get(land)??spans(land)
  cache.set(land,list)
  const centre=new T.Vector4(), across=new T.Vector3(), eye=new T.Vector3()
  material.uniforms.deckCentre.value=centre
  material.uniforms.deckAcross.value=across
  material.onBeforeRender=(_renderer,_scene,camera)=>{
    // No per-fragment loop over bridges. Only the nearest span has a
    // discernible silhouette within the reflection's fade distance.
    const {x,z}=camera.parent?eye.setFromMatrixPosition(camera.matrixWorld):camera.position
    let best=145*145
    centre.w=0
    for(const s of list) {
      const d=(x-s.centre.x)**2+(z-s.centre.z)**2
      if(d<best) {best=d; centre.copy(s.centre); across.copy(s.across)}
    }
  }
}

export const deckGLSL=/* glsl */`
      uniform vec4 deckCentre;
      uniform vec3 deckAcross;
      float spanHit(vec3 ray,float blur) {
        float dy=deckCentre.y-point.y;
        if(deckCentre.w==0. || dy<=0. || ray.y<=.005) return 0.;
        vec2 p=point.xz-deckCentre.xz+ray.xz*(dy/ray.y);
        vec2 end=vec2(dot(deckAcross.xy,p),dot(deckAcross.yx*vec2(-1.,1.),p));
        vec2 edge=abs(end)-vec2(deckAcross.z,deckCentre.w);
        return 1.-smoothstep(-blur,blur,max(edge.x,edge.y));
      }
`
