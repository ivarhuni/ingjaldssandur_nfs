import * as T from 'three'

// Two rows of chevrons pressed into the cleared strip. Store the lateral
// offset at each metre as the rear axle passes it, not the current steering
// angle on the whole road. Reversing cannot slide a print along the lane.
export function ploughTracks(g:T.BufferGeometry,material:T.MeshLambertMaterial,across:readonly number[]) {
  const n=across.length,rows=g.getAttribute('position').count/n
  const uv=new T.BufferAttribute(new Float32Array(rows*n*2),2).setUsage(T.DynamicDrawUsage)
  for(let s=0;s<rows;s++)for(let j=0;j<n;j++)uv.setXY(s*n+j,across[j],s)
  g.setAttribute('uv',uv)
  // The travelling cut carries a varying amount of fresh snow. The
  // stationary strip is entirely packed, with no cold light of its own.
  g.setAttribute('glow',new T.BufferAttribute(new Uint8Array(rows*n),1,true))
  const edge=new T.Uniform(-1)
  material.customProgramCacheKey=()=>'ploughed-tyres'
  material.onBeforeCompile=shader=>{
    shader.uniforms.lastTread=edge
    shader.vertexShader='attribute float glow;varying float vGlow;varying vec2 wheelTrack;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wheelTrack=uv;
      vGlow=glow;
    `)
    shader.fragmentShader='varying float vGlow;varying vec2 wheelTrack;uniform float lastTread;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vGlow;')
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      float crossTrack=abs(wheelTrack.x)-.99;
      float stripe=abs(crossTrack);
      float footWidth=max(fwidth(crossTrack),.006);
      float weight=1.-smoothstep(lastTread-.15,lastTread+.05,wheelTrack.y);
      float groove=1.-smoothstep(.21-footWidth,.255+footWidth,stripe);
      float berm=1.-smoothstep(.015,.076+footWidth,abs(stripe-.276));
      float phase=(wheelTrack.y+stripe*.73+step(0.,crossTrack)*.055)*2.8;
      float relief=1.-smoothstep(.11,.245,abs(fract(phase)-.5));
      float detail=1.-smoothstep(.22,.62,fwidth(phase));
      diffuseColor.rgb*=1.+weight*(.49*berm-groove*(.19+.37*mix(.34,relief,detail)));
    `)
  }
  let previous=0
  return (distance:number,lateral:number)=>{
    if(distance<=edge.value)return
    const first=Math.max(0,Math.ceil(edge.value)), last=Math.min(rows-1,Math.ceil(distance))
    for(let s=first;s<=last;s++) {
      const t=T.MathUtils.clamp((s-edge.value)/(distance-edge.value),0,1)
      const centre=previous+(lateral-previous)*t
      for(let j=0;j<n;j++)uv.setXY(s*n+j,across[j]-centre,s)
    }
    if(last>=first) {
      uv.addUpdateRange(first*n*2,(last-first+1)*n*2)
      uv.needsUpdate=true
    }
    previous=lateral
    edge.value=distance
  }
}
