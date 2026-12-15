import * as T from 'three'
import type { Lane } from './story-clippings'
import type { StorySite } from './story-world'

type MeadowMesh=T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>

// Only move fallen straw. Store its exact correction for the local slope
// alongside the sideways offset, for both instanced fans and bed vertices.
function straw(mesh:MeadowMesh,lanes:Lane[],ground:StorySite['ground']) {
  const {geometry,material}=mesh
  const fans=mesh instanceof T.InstancedMesh
  const data=geometry.getAttribute(fans?'row':'bed')
  const feet=fans?mesh.instanceMatrix.array:geometry.getAttribute('position').array
  const Drift=fans?T.InstancedBufferAttribute:T.BufferAttribute
  const drift=new Drift(new Float32Array(data.count*2),2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('drift',drift)
  const build=material.onBeforeCompile
  material.customProgramCacheKey=()=>fans?'heim-cut-fans':'heim-cut-bed'
  material.onBeforeCompile=(shader,renderer)=>{
    build.call(material,shader,renderer)
    shader.vertexShader='attribute vec2 drift;\n'+shader.vertexShader.replace('#include <project_vertex>',
      'transformed.yz+=drift*mown;\n#include <project_vertex>')
  }
  // Index each metre once. The padded ends beyond both markers stay straight.
  const bins=lanes.map(lane=>Array.from({length:lane.length},()=>[] as number[]))
  for(let j=0;j<data.count;j++)bins[data.getX(j)][Math.floor(data.getY(j))]?.push(j)
  return (lane:number,k:number,a:number,b:number)=>{
    if(!a&&!b)return
    for(const j of bins[lane][k]) {
      const start=fans?16*j+12:3*j
      const x=feet[start],z=feet[start+2],shift=a+(b-a)*(data.getY(j)-k)
      drift.setXY(j,ground(x,z+shift)-ground(x,z),shift)
    }
    drift.needsUpdate=true
  }
}

export function mowPath(lanes:Lane[],ground:StorySite['ground'],grass:MeadowMesh,bed:MeadowMesh) {
  const fans=straw(grass,lanes,ground),base=straw(bed,lanes,ground)
  const last=lanes.map(()=>0)
  return (i:number,before:number,after:number,offset:number)=>{
    // Lock the next metre just before the bed starts to change colour.
    // A turn, checkpoint jump or reset tapers back to the straight strip.
    const end=lanes[i].length
    for(let k=Math.max(0,Math.floor(before+.6)+1);k<end && k<=after+.6;k++) {
      // After turning at a headland the deck can swing three metres
      // off line. Ease in after the second waypoint, then taper at the end.
      const width=Math.min(1.2,(end-1-k)*.5)
      const wanted=T.MathUtils.clamp(offset,-width,width)*(i===0?1:T.MathUtils.smoothstep(k,11,17))
      const a=last[i],b=a+T.MathUtils.clamp(wanted-a,-.5,.5)
      fans(i,k,a,b)
      base(i,k,a,b)
      last[i]=b
    }
  }
}
