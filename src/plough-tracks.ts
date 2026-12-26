import * as T from 'three'

// Smooth noise from 0 to 1, and its middle where the stones are smaller than a dot of the picture.
const pebbles=`
  float pebble(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  float pebbles(vec2 p){
    vec2 cell=floor(p),f=p-cell,e=f*f*(3.-2.*f);
    float n=mix(mix(pebble(cell),pebble(cell+vec2(1.,0.)),e.x),mix(pebble(cell+vec2(0.,1.)),pebble(cell+1.),e.x),e.y);
    vec2 w=fwidth(p);
    return mix(n,.5,smoothstep(.4,1.1,max(w.x,w.y)));
  }
`
// Two rows of chevrons pressed into the cleared strip. Store the lateral
// offset at each metre as the rear axle passes it, not the current steering
// angle on the whole road. Reversing cannot slide a print along the lane.
export function ploughTracks(g:T.BufferGeometry,material:T.MeshLambertMaterial|T.MeshStandardMaterial,across:readonly number[]) {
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
    shader.fragmentShader='varying float vGlow;varying vec2 wheelTrack;uniform float lastTread;\n'+pebbles+shader.fragmentShader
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
      // Stones of the road where the snow is off it, and what the blade left between them.
      float bare=1.-smoothstep(.10,.30,diffuseColor.b);
      float stone=pebbles(wheelTrack*13.)*.6+pebbles(wheelTrack*29.+7.)*.4;
      diffuseColor.rgb*=1.+bare*(stone-.5)*1.1;
      float left=smoothstep(.60,.74,pebbles(wheelTrack*vec2(2.3,1.1)+3.)*.7+stone*.3);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.48,.58),bare*left*.55);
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
