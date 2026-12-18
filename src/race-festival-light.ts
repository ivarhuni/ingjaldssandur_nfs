import * as T from 'three'
import { featureAnchor, featureReady } from './course-cards'
import { activeGraphics } from './graphics'
import { isRacingTrack } from './tracks'
import type { SkyLight } from './sky'
import type { Track } from './types'

// Shared with the hanging models. Offset from the racing line in metres.
export const garden = {
  station:featureAnchor('vonarland.lanterns','lanterns.garden'),
  lamps:[[-27,-8.72],[-17,-7.78],[-7.5,-6.62],[8,-5.31],[23,-7.15]],
}
export const mobile = {
  station:featureAnchor('alfadalur.mobile','stars.mobile'),
  stars:[
    [-29,7.3,2.82,4],[-17,3.72,6.83,8],[-4,5.6,3.43,5],
    [6.37,2.25,4.62,6],[17.5,6.8,3.37,4],[27.6,4.28,4.31,8],
  ],
}

// Average over the small swing of each pendant, roughly 18 m above the
// crown. A wider footprint than the swing keeps the stationary spill soft.
// Bake once on the actual road and meadow, sharing one byte per land vertex
// across all sectors. No extra light objects, draws or per-frame updates.
export function festivalLight(track:Track, sky:SkyLight, positions:T.BufferAttribute|T.InterleavedBufferAttribute,
                              material:T.Material) {
  if(sky!=='aurora'||activeGraphics().shader!=='high'||!isRacingTrack(track))return
  const row=track.id==='vonarland'&&featureReady('vonarland.lanterns')?garden
    :track.id==='alfadalur'&&featureReady('alfadalur.mobile')?mobile:undefined
  if(!row)return
  const {position:p,right}=track.at(row.station)
  // The hall throws less light through its small windows. The icy pendants
  // have a smaller warm core than the paper lanterns.
  const lamps='lamps' in row
    ? row.lamps.map(([x],i)=>({x,power:i===4?.46:.87}))
    : row.stars.map(([x,,,points])=>({x,power:points===4?.56:.39}))
  const spill=new Uint8Array(positions.count)
  for(let i=0;i<positions.count;i++){
    const dx=positions.getX(i)-p.x,dz=positions.getZ(i)-p.z
    if(dx*dx+dz*dz>60*60)continue
    const across=dx*right.x+dz*right.z, along=dx*right.z-dz*right.x
    const h=p.y+18-positions.getY(i)
    if(h<=0)continue
    let energy=0
    for(const lamp of lamps){
      const r2=(across-lamp.x)**2+along*along
      if(r2>=30*30)continue
      const taper=1-r2/(30*30)
      const incidence=h/Math.sqrt(h*h+r2)
      energy+=(1-energy)*lamp.power*taper*taper*incidence**3
    }
    spill[i]=Math.round(255*energy)
  }

  // The road blends its outer lip into the meadow immediately before
  // colour conversion. Both surfaces now carry the same linear response.
  // Cap the gain on snow and passing headlamps to preserve their highlights.
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-festival-light'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.vertexShader='attribute float festivalLight; varying float vFestivalLight;\n'+
      shader.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\n vFestivalLight=festivalLight;')
    shader.fragmentShader='varying float vFestivalLight;\n'+
      shader.fragmentShader.replace('#include <colorspace_fragment>',/* glsl */`
        gl_FragColor.rgb += vFestivalLight * vec3(2.31,.83,.12) * (.012 + min(gl_FragColor.rgb,vec3(.085)));
        #include <colorspace_fragment>
      `)
  }
  return new T.BufferAttribute(spill,1,true)
}
