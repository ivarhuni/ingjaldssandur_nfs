import * as T from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import { fastNormals } from '../../fast-normals'
import { soak } from '../../sub-light'
import { seaTile } from '../../sub-sea'
import { mix, smooth } from '../../sub-make'

// The mountains round the fjord on Christmas night: flat on top, dark steps of
// rock under the edge with gullies between them, and long slopes of snow down
// to the ice. A pass between two of them shows the sky.

const around=600, circle=Math.PI*2
/** Where the passes are, how wide and how deep: angles from +x, the way over the ice goes at a quarter turn. */
const passes=[[.02,.24,.62],[.62,.10,.45],[1.36,.085,.66],[2.12,.10,.55],[3.10,.26,.66],[3.86,.11,.5],[4.58,.09,.62],[5.42,.12,.5]] as const
/** Bowls that the ice of old has eaten into them: where, how wide, how deep in metres. */
const bowls=[[.34,.09,70],[1.03,.10,95],[1.72,.12,110],[2.52,.12,80],[3.52,.10,85],[4.22,.12,100],[5.00,.14,90],[5.86,.12,70]] as const
const from=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
const waves=(a:number,...w:readonly (readonly [times:number,phase:number,much:number])[])=>w.reduce((s,[k,p,b])=>s+Math.sin(a*k+p)*b,0)

/** One mountain side from its foot to the top: how far out and how high, u from 0 to 1, and how deep in a gully. */
function side(a:number,u:number):readonly [out:number,y:number,cut:number] {
  let high=172*(1+waves(a,[3,.6,.09],[7,2.1,.05])), foot=752+waves(a,[5,1,26],[9,3,16]), bowl=0
  for(const [at,wide,deep] of passes) {const k=1-smooth(from(a,at),wide*.25,wide*1.25);high*=1-deep*k;foot+=70*k}
  for(const [at,wide,deep] of bowls)bowl+=deep*(1-smooth(from(a,at),wide*.2,wide))
  // A gully every fifty metres or so, no two alike: 1 in the middle of it.
  const g=Math.abs(Math.sin(a*53+1.7*Math.sin(a*11)+.9*Math.sin(a*29+1))), gully=(1-g)**1.3*(.64+.36*Math.sin(a*19+2))
  const low=Math.min(1,u/.56), rock=Math.max(0,Math.min(1,(u-.56)/.34)), edge=Math.max(0,(u-.90)/.10)
  const y=high*(.50*low**1.75+.46*rock**.92+.04*Math.sin(edge*Math.PI/2))
  let out=foot+high*1.12*low+high*.27*rock+high*.30*edge
  out+=bowl*smooth(u,.30,.66)
  // Gullies cut into the rock, and what fell out of them lies in fans below.
  out+=high*(.17*gully*smooth(u,.46,.72)*(1-.55*edge)-.07*gully*smooth(u,.10,.34)*(1-smooth(u,.40,.60)))
  return [out,y-2,gully]
}

/** Snow, and rock where it is too steep for snow. */
function skin() {
  const material=soak(new T.MeshStandardMaterial({name:'Mountains of the fjord',roughness:.95})), before=material.onBeforeCompile, key=material.customProgramCacheKey.bind(material)
  material.onBeforeCompile=function(shader:WebGLProgramParametersWithUniforms,renderer) {
    before.call(material,shader,renderer)
    shader.uniforms.rockTile={value:seaTile()}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',()=>'#include <common>\nattribute float cut; varying float vCut;').replace('#include <begin_vertex>',()=>'#include <begin_vertex>\n vCut = cut;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',()=>'#include <common>\nuniform sampler2D rockTile; varying float vCut;').replace('#include <color_fragment>',()=>/* glsl */`#include <color_fragment>
      { vec3 p = (vec4(-vViewPosition,0.)*viewMatrix).xyz + cameraPosition - subHome, n = normalize((vec4(vNormal,0.)*viewMatrix).xyz);
        float side = smoothstep(.3,.7,abs(n.x)/(abs(n.x) + abs(n.z) + 1e-4));
        vec4 wide = mix(texture2D(rockTile,p.xy*vec2(.0041,.0067)),texture2D(rockTile,p.zy*vec2(.0041,.0067)),side), fine = mix(texture2D(rockTile,p.xy*vec2(.021,.034)),texture2D(rockTile,p.zy*vec2(.021,.034)),side);
        float fall = mix(texture2D(rockTile,p.xy*vec2(.0170,.0021)).r,texture2D(rockTile,p.zy*vec2(.0170,.0021)).r,side);
        // Bands of rock, no two alike, with snow on the shelf over each; snow in every gully, and streaks of it down the wall.
        float layer = (p.y + (wide.r - .5)*34.)/17., f = fract(layer), kind = fract(sin(floor(layer)*12.99)*43.76), w = mix(.12,.42,kind), shelf = smoothstep(.88 - w,1. - w,f)*(1. - smoothstep(.93,1.,f)), filled = smoothstep(.34,.66,vCut + (fine.g - .5)*.6);
        float bare = 1. - smoothstep(.56,.72,n.y + (wide.g - .5)*.30 + (fine.r - .5)*.36 + (fall - .5)*.46 + shelf*.17 + filled*.34);
        vec3 rock = mix(vec3(.040,.050,.068),vec3(.105,.112,.130),fine.g*.6 + kind*.4), snow = vec3(.80,.87,.95)*(.90 + .14*wide.b);
        diffuseColor.rgb = mix(snow,rock,bare); }`)
  }
  material.customProgramCacheKey=()=>key()+'|mountains-2'
  return material
}

/** All of them, round a middle on the ice. */
export function mountains(middle:number) {
  // Close rows where the rock is, few on the long slope.
  const rows=[0,.09,.18,.27,.35,.42,.48,.53,.57,.61,.65,.69,.73,.77,.81,.85,.88,.91,.94,.97,1,1.3], n=rows.length, at:number[]=[], cut:number[]=[], index:number[]=[]
  for(let i=0;i<around;i++) {
    const a=i/around*circle
    for(const u of rows) {
      const [out,y,deep]=side(a,Math.min(1,u)), r=out+(u>1?190:0)
      cut.push(deep)
      at.push(Math.cos(a)*r,mix(y,y-4,u>1?1:0),middle+Math.sin(a)*r)
    }
    const next=(i+1)%around
    for(let j=1;j<n;j++) {const p=i*n+j, q=next*n+j;index.push(p-1,q-1,p,p,q-1,q)}
  }
  const mesh=new T.Mesh(fastNormals(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('cut',new T.Float32BufferAttribute(cut,1)).setIndex(index)),skin())
  mesh.name='Mountains of the fjord';mesh.frustumCulled=false
  return mesh
}
