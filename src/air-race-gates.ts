import { fastNormals } from './fast-normals'
import * as T from 'three'
import { fixtureOffset } from './open-scenery'
import { airstrip } from './airstrip'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

/** The mesh name the arena deck looks the pylons up by. */
export const airRaceGateName = 'Flugvöllur · inflatable air race gates'

// The four paired festival pylons are temporary inflatable race furniture,
// not permanent structures at the historic gravel strip. Keep
// the south apron, windsock, distance boards and both approaches clear.
export function airRaceGates(land: ReturnType<typeof terrainFor>, light: SkyLight) {
  const positions:number[] = [], colors:number[] = [], indices:number[] = []
  const sway:number[] = []
  const { runway } = land
  const dye = new T.Color()
  const coral=0xf94b1f, white=0xfff4dd, ink=0x172733, yellow=0xffc448, lake=0x008284
  const panels=16
  // High pressure fabric bells out at the skirt, tapering to a curved
  // crown. Leave a narrow piping seam between the wider coloured cells.
  const bands = [
    [-.24,1.33,ink],[.18,1.33,yellow],[.25,1.29,ink],[.39,1.26,lake],
    [.62,1.21,white],[.72,1.20,coral],[1.39,1.11,white],[1.60,1.09,ink],
    [1.72,1.08,-1],[2.38,1,-2],[3.01,.92,ink],[3.13,.91,white],
    [3.33,.88,coral],[4.78,.64,white],[5.34,.53,coral],
    [5.87,.39,yellow],[6.05,.33,white],[6.18,.15,white],[6.20,0,white],
  ]
  for(const station of [197,307,421,531]) for(const side of [-1,1] as const){
    const lateral=side*fixtureOffset(land.track,station-airstrip.start,side,airstrip.width*.5+3.7,4.55)
    const origin=runway.at(station,lateral)
    const base=land.height(origin.x,origin.z)
    function point(theta:number,h:number,r:number,tint:number,gain:number){
      const u=Math.max(0,h/6.2)
      sway.push(u*u,station*.127+side*.31)
      const {x,z}=runway.at(station+r*Math.cos(theta)+.36*u*u,lateral+r*Math.sin(theta)+side*.082*u)
      positions.push(x,base+h,z)
      dye.setHex(tint).multiplyScalar(gain)
      colors.push(dye.r,dye.g,dye.b)
    }
    for(let i=0;i<bands.length-1;i++){
      const [h0,r0,band]=bands[i], [h1,r1]=bands[i+1]
      for(let j=0;j<panels;j++){
        const a=j*2*Math.PI/panels,b=(j+1)*2*Math.PI/panels
        const color=band<0 ? ((Math.floor(j/2)+band)%2 ? white : ink) : band
        const start=positions.length/3, gain=1-.055*(j%2)
        point(a,h0,r0,color,gain*.94)
        point(b,h0,r0,color,gain*.94)
        point(b,h1,r1,color,gain)
        indices.push(start,start+2,start+1)
        if (r1>0) {
          point(a,h1,r1,color,gain)
          indices.push(start,start+3,start+2)
        }
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('airMotion',new T.Float32BufferAttribute(sway,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius += .32
  // The blower keeps each gate rigid at its foot. Let a gust travel
  // north in the same wind as the sock, using the race clock for both
  // colour and depth so that the long evening shadow follows the crown.
  const bend=(shader:T.WebGLProgramParametersWithUniforms)=>{
    shader.uniforms.gateTime=land.time
    shader.vertexShader='uniform float gateTime; attribute vec2 airMotion;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float gust=.11*sin(1.23*gateTime+.61)+.073*sin(3.45*gateTime-airMotion.y);
        transformed.xz+=airMotion.x*(vec2(.39,-.92)*gust
          +vec2(.92,.39)*.13*sin(1.64*gateTime-airMotion.y-1.31*airMotion.x));
      `)
  }
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.57})
  paint.onBeforeCompile=shader=>{
    bend(shader)
    shader.uniforms.fabricLight={value:light==='aurora' ? .39 : light==='rain' ? .22 : light==='sunset' ? .19 : .05}
    shader.fragmentShader='uniform float fabricLight;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * fabricLight;')
  }
  const gates=new T.Mesh(geometry,paint)
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.onBeforeCompile=bend
  gates.customDepthMaterial=depth
  paint.addEventListener('dispose',()=>depth.dispose())
  gates.name=airRaceGateName
  return gates
}
