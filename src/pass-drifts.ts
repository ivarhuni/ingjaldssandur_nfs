import { openScenery } from './open-scenery'
import { fastNormals } from './fast-normals'
import * as T from 'three'
import { isDescent } from './descent'
import { ranged } from './descent-scenery'
import { activeGraphics } from './graphics'
import type { terrainFor } from './terrain-height'

// Creative interpretation of snow banked beside the lane. The dark toe,
// rolled crown and longer windward slope are embedded in the existing DEM.
// Never raise the road, the surveyed ridge or the physical surface.
// Across-slope fraction, rise, colour, and wind relief at the hard lip.
export const profile = [
  [0,-.12,0x72798d],[.115,.085,0x9ba9c0],[.20,.34,0x8596b7],[.25,.81,0xcad7ed,.18],
  [.375,1,0xe9edff,-.081],[.53,.86,0xd8e1f3],[.75,.37,0xb1c4df],[1,-.14,0x98a4b5],
]

// Same eight rows as the rounded drifts. The snowplough cuts the packed
// face almost upright. A lip of fresher powder folds over the dirty base.
const ploughed = [
  [0,-.12,0x525260],[.048,.09,0x696b7b],[.089,.26,0x7c8daa],[.122,.72,0x8fa8c9,.12],
  [.166,1,0xf8f7ff,-.056],[.34,.89,0xe1edff],[.69,.43,0xb8c5df],[1,-.14,0x98a4b5],
]

export function snowBanks(land: ReturnType<typeof terrainFor>, grain:T.Texture, winter:boolean) {
  const {track}=land
  const pass=isDescent(track)
  if (activeGraphics().model!=='high' || (!pass && !winter) || track.id==='airport') return []
  const field=openScenery(track)
  const winterDetail=winter && activeGraphics().shader==='high'
  const cover=new T.MeshLambertMaterial({vertexColors:true,toneMapped:winterDetail})
  const blade=pass && winterDetail
  // The brightest blue in the vertex tint can reach 1.07. Pack the
  // full range into three normalized shorts, leaving room for the new
  // four-byte snow coordinates inside the old twelve-byte colour budget.
  const tintScale=blade ? 65535/1.07 : 1
  if (blade) {
    cover.color.multiplyScalar(1.07)
    cover.customProgramCacheKey=()=>'624-plough'
  }
  cover.alphaToCoverage=activeGraphics().msaa>0
  cover.onBeforeCompile=shader=>{
    if (blade) shader.defines={...shader.defines,PLOUGH:1}
    shader.uniforms.iceGrain={value:grain}
    shader.uniforms.thaw={value:winter ? 0 : 1}
    shader.vertexShader=/* glsl */`
      varying vec4 icePoint;
      attribute float groundHeight;
      #ifdef PLOUGH
        varying vec2 driftUV;
      #endif
    `+shader.vertexShader
      .replace('#include <begin_vertex>',/* glsl */`
        vec3 transformed = position;
        icePoint = vec4(position,position.y-groundHeight);
        #ifdef PLOUGH
          driftUV = uv * vec2(.00125,.00025);
        #endif
      `)
    shader.fragmentShader=/* glsl */`
      varying vec4 icePoint;
      uniform sampler2D iceGrain;
      uniform float thaw;
      #ifdef PLOUGH
        varying vec2 driftUV;
      #endif
    `+shader.fragmentShader
      .replace('#include <color_fragment>',/* glsl */`
        #include <color_fragment>
        // Use the same crosswind as the valley's snowfield. Blunt wind
        // lips run along the slope. Fine grains break up the shaded cut.
        vec2 wind = mat2(.905,-.425,.425,.905) * icePoint.xz;
        vec4 ribs = texture2D(iceGrain,wind/vec2(2.26,9.41)+icePoint.w*vec2(.26,-.21),.47);
        #ifdef PLOUGH
          vec2 grainUV = driftUV;
        #else
          vec2 grainUV = icePoint.xz*.83 + icePoint.y*vec2(.38,-.75);
        #endif
        vec4 grains = texture2D(iceGrain,grainUV,.31);
        float pack = ribs.r-.49 + .32*(ribs.g-.43) + .17*(grains.r-.5);
        float cut = smoothstep(-.135,-.049,pack) * (1. - smoothstep(-.041,.016,pack));
        float lip = smoothstep(-.042,.019,pack) * (1. - smoothstep(.047,.14,pack));
        float grainsLight = .46*(grains.g-.43) + .31*(grains.r-.5) + .14*(ribs.a-.5);
        // Resolve the height gradient before the coverage test below.
        // Fade the fine ridges out when a pixel spans the rolled edge.
        vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
        float depth = .009 * lip - .005 * cut + .0029 * grainsLight;
        vec2 gradient = vec2(dFdx(depth),dFdy(depth));
        float span = max(length(dpdx),length(dpdy));
        float detail = 1. - smoothstep(.015,.092,span);
        float relief = .21*lip - .32*cut + grainsLight;
        diffuseColor.rgb *= 1. + .27*pack + detail*relief*vec3(1.04,1.,.88);
        // Old sand and chips collect at the toe. The crest keeps the sky tint.
        float grime = 1.-smoothstep(.01,.21+.19*thaw,icePoint.w+.18*(ribs.g-.43)+.08*(grains.g-.43));
        diffuseColor.rgb *= mix(vec3(1.),vec3(.83,.84,.89) - thaw*vec3(.07,.13,.22),grime);
        diffuseColor.rgb *= 1. - grime*.42*smoothstep(.61,.74,grains.r);
        #ifdef PLOUGH
          // Layers exposed by the blade rise and fall with the ground.
          // Gravel collects in the lower groove, loose ice on the top.
          float plane = icePoint.w + .18*(ribs.r-.5) + .09*(grains.g-.43);
          float seam = 1. - smoothstep(.014,.091,abs(plane-.26));
          float shelf = 1. - smoothstep(.027,.108,abs(plane-.37));
          float silt = 1. - smoothstep(.17,.39,plane);
          float chips = smoothstep(.43,.63,grains.r+.28*(ribs.g-.43));
          // Gravel thrown up by the blade gathers below the bright
          // fractured cap. Its height changes with the load of the bank.
          float dirt = 1. - smoothstep(.04,.44,plane + .49*(ribs.g-.43));
          float groove = .255*shelf - .23*seam - .21*silt*chips;
          float facet = .17*(grains.a-.5) + .146*(grains.b-.5);
          diffuseColor.rgb *= 1. + detail * (groove + facet) * vec3(1.,.92,.79);
          // Retain a little diffuse skylight under the blade after
          // the neutral film curve takes out the deepest shadow.
          diffuseColor.rgb += vec3(.051,.057,.066) * dirt;
          diffuseColor.rgb *= 1. - dirt * vec3(.093,.145,.179) * (.39 + chips);
        #endif
        // Wind-packed snow partly dissolves into the snowfield at its foot.
        // The pattern is anchored to the ground for an even moving outline.
        float blending = smoothstep(.001,.13,icePoint.w+.14*(ribs.a-.5)+.04*(grains.b-.5));
        // Preserve the silhouette and the shadow caster as the driver
        // approaches. Fade coverage only, before the 248 m culling limit.
        blending *= 1. - smoothstep(132.,230.,length(vViewPosition));
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a *= blending;
        #else
          if (blending < .22 + .45 * ribs.g) discard;
        #endif
      `).replace('#include <normal_fragment_maps>',/* glsl */`
        #include <normal_fragment_maps>
        // Project the millimetre-scale crust into the light calculation.
        // Bound the slope even when the camera is level with the crest.
        vec3 across = cross(dpdy,normal), along = cross(normal,dpdx);
        float area = dot(dpdx,across);
        vec3 slope = (across * gradient.x + along * gradient.y) * sign(area) / max(abs(area),1.e-8);
        normal = normalize(normal - detail * clamp(slope,vec3(-.27),vec3(.27)));
      `).replace('#include <lights_fragment_end>',/* glsl */`
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // The warm key from sky.ts already carries the sunset colour.
          // Let the rolled crown scatter that direct light while the
          // shaded face and ploughed grit stay in cool skylight.
          vec3 key = directionalLights[0].color;
          float warm = smoothstep(.94,2.54,key.r-key.b);
          float crown = smoothstep(.37,.81,diffuseColor.r) * smoothstep(.08,.31,icePoint.w);
          reflectedLight.directDiffuse *= 1. + warm*crown*vec3(.58,.33,.13);
          #ifdef PLOUGH
            float flint = smoothstep(.821,.99,grains.b + .14*grains.a)
                        * (1. - smoothstep(.012,.043,span));
            reflectedLight.directDiffuse *= 1. + .68*flint*smoothstep(.23,.68,icePoint.w);
          #endif
        #endif
      `)
  }
  const extent=pass ? (winter ? 4260 : 920) : track.length
  const pieces:T.LOD[]=[]
  const tint=new T.Color()
  let state=0x6d414e
  const random=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296
  for(let part=0;part<extent;part+=290) {
    const pos:number[]=[],colors:number[]=[],indices:number[]=[],heights:number[]=[]
    // A grain follows the face of the bank. A ground-plane
    // projection collapses one of the two opposing vertical cuts into
    // stripes. Store road station per row until the tips are tapered.
    const stations:number[]=[]
    // Shape even the ends interrupted by a watercourse or drive. The
    // footprint gathers around the crown as the tip sinks under the DEM.
    function roundTips(first:number,last:number,spacing:number) {
      const stride=profile.length
      for(let row=first;row<=last;row+=stride) {
        const tip=Math.min(row-first,last-row)*spacing/stride
        const taper=T.MathUtils.smoothstep(tip,0,5.48)
        if (taper>=1) continue
        const centre=3*(row+4)
        const width=.11+.89*Math.sqrt(taper)
        for(let j=row;j<row+stride;j++) {
          const i=3*j
          const x=pos[i]=pos[centre]+(pos[i]-pos[centre])*width
          const z=pos[i+2]=pos[centre+2]+(pos[i+2]-pos[centre+2])*width
          const crest=pos[i+1]-heights[j]
          const y=heights[j]=land.height(x,z)
          pos[i+1]=y+crest*taper-.085*(1-taper)
        }
      }
    }
    // Both sides use independent runs. Long slumped backs alternate with
    // shorter, steeper lips. Leave the opening around Guðnabúð clear.
    const limit = Math.min(part+290,extent)
    for (const side of [-1,1]) {
      let previous = part
      for (let start=part+4*random();start<limit;) {
        const deep=pass && start<980
        const length=9+random()*(deep?30:21)
        // Clip both ends of a run. A group may only own its own 290 m,
        // or two adjacent LODs can draw overlapping snow on the same bank.
        const begin = Math.max(previous,start)
        const end = Math.min(start+length,limit)
        if (end<=begin) break
        previous=end
        const outer=deep && random()<.34
        const inset=track.width*.5+(outer?4.3+random()*5:2.55+random()*.71)
        const width=outer?6+random()*4:2.6+random()*2.1
        const height=outer ? .68+random()*.81 : deep ? .31+random()*.67 : .21+random()*.57
        const count=Math.ceil(length/1.25)
        const phase=random()*20
        const cut=blade && deep
        const section=cut ? ploughed : profile
        let last=-1, firstValid=0
        for(let i=0;i<=count;i++) {
          const t=i/count,d=begin+(end-begin)*t
          if(pass && d<62) continue
          const {position:p,right:r}=track.at(d)
          // The melt works in from each sunny crest. Compact remnants
          // survive above the snowline and leave the low ground bare.
          const thaw = .53 + .12*Math.sin(phase+d*.37) + .07*Math.cos(d*.79+phase)
          const sheltered = outer ? .36 * T.MathUtils.smoothstep(height,.85,1.31) : 0
          const snow=winter?1:Math.min(1,thaw+sheltered)*T.MathUtils.smoothstep(p.y,431,466)
          const wave=Math.sin(phase+d*.51)
          const near=inset+.32*wave+.14*Math.sin(phase+d*1.27)+.3*Math.cos(d*.32)*Math.sin(phase+d*.49)
          const span=width*(1+.28*Math.sin(d*.69+phase))
          // Above the first descent the plough throws an uneven bank.
          // Leave the toe and watercourse and farm exclusions intact.
          const slump=cut ? T.MathUtils.smoothstep(Math.sin(phase+d*.39)+.47*Math.sin(d*1.37),.13,1.1) : 0
          const crown=cut ? T.MathUtils.smoothstep(Math.sin(phase*2+d*.87)-.22*wave,-.59,.67) : 0
          const load=cut ? (.74+.26*Math.sin(Math.PI*t))*(1-.33*slump) : Math.sin(Math.PI*t)**.7
          const lift=cut ? .63+.73*height : height
          const rise=lift*snow*(.81+.22*wave+.083*Math.sin(d*1.45))*load
          const first=pos.length/3
          if(blade) stations.push(d-part)
          let valid=snow>.1 && (winter || sheltered>.07 || thaw>.59)
          for(const [u,h,color,roll=0] of section) {
            const striation=Math.sin(d*1.83+u*2.5+phase)
            const face = cut ? track.width*.5+2.26+.13*wave : near
            const ripple = .21*striation+.25*Math.cos(u*2.2+d*.89)
            const offset=side*(face+u*span+(cut ? .24 : 1)*ripple)
            const x=p.x+r.x*offset,z=p.z+r.z*offset,y=land.height(x,z)
            if(field?.occupied(x,z,2) || land.roadEdge(x,z)<1.91 || land.inYard(x,z) || land.wet(x,z,y) || land.stripOffset(x,z)<12) valid=false
            const lip = roll && roll * Math.sin(phase+d*1.62) * Math.cos(d*.38+u*2.7)
            // On one run the blade shaves the crest back. On the
            // next it leaves an angular slab standing above the shelf.
            const shear=cut ? (u<.15 ? -.20*slump*h : u<.2 ? .084*crown-.16*slump : .061*slump-.11*crown) : 0
            const crest=h<0 ? h : (h+lip+shear)*rise*(1+.115*Math.sin(u*11+phase+d*1.47)+.075*Math.sin(d*1.92+u*3.))-.035+.045*striation
            pos.push(x,y+crest,z)
            heights.push(y)
            tint.setHex(color).multiplyScalar((.94+.13*random())*tintScale)
            colors.push(tint.r,tint.g,tint.b)
          }
          if(valid && last>=0) for(let j=0;j<profile.length-1;j++) {
            const a=last+j,b=first+j
            if(side>0) indices.push(a,a+1,b+1,a,b+1,b)
            else indices.push(a,b+1,a+1,a,b,b+1)
          }
          if (!valid && last>=0) roundTips(firstValid,last,(end-begin)/count)
          if (valid && last<0) firstValid=first
          last=valid ? first : -1
        }
        if (last>=0) roundTips(firstValid,last,(end-begin)/count)
        start+=length+random()*(deep?11:25)-4
      }
    }
    if(!indices.length) continue
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setAttribute('groundHeight',new T.Float32BufferAttribute(heights,1))
    geometry.setAttribute('color',blade ? new T.Uint16BufferAttribute(colors,3,true) : new T.Float32BufferAttribute(colors,3))
    if(blade) {
      // One unit per five millimetres along a 290 m batch and one
      // per millimetre across. The arc follows the finished cross-section.
      const uv=new Uint16Array(heights.length*2)
      for(let row=0;row<stations.length;row++) {
        let arc=0
        for(let j=0;j<profile.length;j++) {
          const i=row*profile.length+j, k=3*i
          if(j) arc+=Math.hypot(pos[k]-pos[k-3],pos[k+1]-pos[k-2],pos[k+2]-pos[k-1])
          uv[2*i]=Math.round(stations[row]*200)
          uv[2*i+1]=Math.round(arc*1000)
        }
      }
      geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    }
    geometry.setIndex(indices)
    fastNormals(geometry)
    const mesh=new T.Mesh(geometry,cover)
    mesh.name='Snow · roadside drifts'
    pieces.push(ranged(mesh,248))
  }
  return pieces
}
