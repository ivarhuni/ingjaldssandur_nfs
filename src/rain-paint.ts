import * as T from 'three'
import { rainFlow, rainHeader, rainRun, rainShine, rainSoak, rainUniforms } from './car-rain'
import { activeGraphics } from './graphics'
import { rearSweep } from './rear-wiper'
import { reflective } from './valley-reflections'

// The channels hold the rim shadow, glint, trail and refracted light.
// Baking coverage lets the mip chain resolve fine drops into a continuous film.
let shared: T.DataTexture | undefined
function beads() {
  if (shared) return shared
  const n = 512
  const pixels = new Uint8Array(n*n*4)
  let seed = 6217
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
  for (let i=0;i<2350;i++) {
    const x = random()*n, y = random()*n
    const r = .76 + 5.18*random()**4
    const trail = r > 3.5 && random() < .38 ? 14 + 90*random() : 0
    const lean = random()-.5, aspect = 1 + (trail ? .54 : .12)*random()
    const light = .23+.77*random()
    for (let j=Math.floor(y-r*aspect);j<=y+r*aspect+trail;j++) {
      const h = (j-y)/(r*aspect)
      const cx = x+lean*Math.max(0,h)*.26
      for (let k=Math.floor(cx-r);k<=cx+r;k++) {
        const u=(k-cx)/r, d=u*u+h*h
        const ix=4*((j & (n-1))*n+(k & (n-1)))
        if (d < 1) {
          const rim = Math.min(1,(1-d)*r)
          const glint = Math.max(0,1-6*((u+.28)**2+(h-.44)**2))
          pixels[ix]=Math.round(255*rim*(.27 + .72*d))
          pixels[ix+1]=Math.round(255*rim*glint*light)
          pixels[ix+3]=Math.round(255*rim*Math.max(0,-h)*light)
        } else if (trail && h>0 && Math.abs(u)<.37) {
          pixels[ix+2]=Math.round(255*(1-Math.abs(u)/.37)*(1-(j-y)/(r*aspect+trail)))
        }
      }
    }
  }
  const tile=new T.DataTexture(pixels,n,n)
  tile.name='Rain beads'
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.generateMipmaps=true
  tile.minFilter=T.LinearMipmapLinearFilter
  tile.magFilter=T.LinearFilter
  tile.needsUpdate=true
  tile.addEventListener('dispose',()=>{ if(shared===tile) shared=undefined })
  return shared=tile
}

// For Low and Medium: beads from the sheet that stay where they are.
const film = (clearing: string) => /* glsl */`
  vec3 axis = abs(rainNormal);
  // Object-space projection keeps beads attached to the moving panels.
  vec2 panel = axis.y > max(axis.x,axis.z) ? vec2(rainPosition.x,-rainPosition.z) :
               axis.x > axis.z ? vec2(rainPosition.z-.28*rainPosition.y,rainPosition.y) : rainPosition.xy;
  panel.y += .077*panel.x;
  vec4 water = texture2D(beadMap,panel*1.69,.35);
  float wet = .49 + .51*axis.y;
  ${clearing}
  outgoingLight *= 1. - wet * (.56*water.r + .15*water.b);
  outgoingLight += wet * (rainTint * (.73*water.g + .044*water.b) + vec3(.092,.145,.186)*water.a);
`

const lacquer = /* glsl */`
  vec3 rainTint = vec3(.48,.64,.78) + cloud * .57;
  float line = 1. - smoothstep(.012,.125,abs(valleyRay.y-ridge));
  float road = 1. - smoothstep(.02,.115,abs(valleyRay.y+.225));
  // Keep the broad wet reflections pigmented. Only the thin grazing
  // highlights and the reflection in the glass approach the sky colour.
  vec3 tint = mix(.46 + .54*diffuseColor.rgb,vec3(1.),max(edge,coatGlass));
  outgoingLight *= .97 + .03*opening + .10*diffuseColor.rgb;
  outgoingLight += tint * (sceneTint * (.082 + .29*grazing + .028*coatGlass)
      + cloud * line * (.12+.27*edge) + vec3(.025,.061,.086)*(grazing+.25*road));
`

// Lacquer mirrors its real surroundings already (lacquer.ts). Water only
// makes it deeper and leaves its beads.
const wetLacquer = /* glsl */`
  vec3 rainTint = vec3(.30,.40,.50) + cloud * .57;
  outgoingLight *= .98;
`

// Installed after the valley probe, on the original opaque passes only.
export function applyRainFinish(root:T.Group) {
  const detailed = activeGraphics().shader === 'high', run = rainRun(root)
  root.traverse(node=>{
    if(!(node instanceof T.Mesh)) return
    const mat=node.material
    if(!(mat instanceof T.MeshStandardMaterial) || !(reflective.has(mat.name) || detailed && mat.name==='Lower trim') || 'rainDrops' in mat) return
    const drops=detailed ? undefined : beads()
    // Stage gathers direct texture fields into its disposal set across the pack.
    Object.assign(mat,{rainDrops:drops})
    const mirrors=mat.userData.lacquer===true
    if(!mirrors) mat.roughness*=.71
    if(mat instanceof T.MeshPhysicalMaterial && !mirrors) {
      mat.clearcoat=1
      mat.clearcoatRoughness=.103
    }
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey()
    const sweep=rearSweep(mat)
    mat.customProgramCacheKey=()=>key+(detailed?'-rain-run':'-rain-1')+(sweep?'-rear':'')+(mirrors?'-deep':'')
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer)
      if(detailed) Object.assign(shader.uniforms,rainUniforms(run))
      else shader.uniforms.beadMap={value:drops}
      const vars='varying vec3 rainPosition, rainNormal;\n'
      shader.vertexShader=vars+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        rainPosition=position;
        rainNormal=normal;
      `)
      const sheen=shader.uniforms.paintedSky ? mirrors ? wetLacquer : lacquer : 'vec3 rainTint = vec3(.59,.79,1.);\n'
      const clearing=sweep?.(shader) ?? ''
      // The rain layer consumes the valley reflection above it. Keep its
      // local highlights and drop coordinates out of the shared main scope.
      shader.fragmentShader=vars+(detailed ? shader.fragmentShader
        .replace('#include <common>','#include <common>\n'+(shader.fragmentShader.includes('varying float openSky;') ? '#define RAIN_SEAMS\n' : '')+rainHeader)
        .replace('#include <clearcoat_normal_fragment_maps>',rainFlow(clearing)).replace('#include <emissivemap_fragment>',rainSoak) : 'uniform sampler2D beadMap;\n'+shader.fragmentShader)
        .replace('#include <opaque_fragment>',`{
          ${sheen}
          ${detailed ? rainShine : film(clearing)}
        }
        #include <opaque_fragment>`)
    }
    mat.needsUpdate=true
  })
}
