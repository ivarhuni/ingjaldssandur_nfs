import * as T from 'three'
import type { PanelGrid } from './body-mesh'
import { shutterSpeed } from './road-rims'
import { roadWheelMotion } from './wheel'

// Subsample each patch in parameter space. Keeping both endpoints matters
// on a 4 mm wing, a window seal or opposite faces of the same bumper.
export function samplePanels(grids:readonly PanelGrid[], material:string, first:number,
                             indices:number[], add:(i:number)=>void) {
  // Keep the flared wheel arches and graphic sweeps aligned with the
  // adjacent pressings on either side of an opening.
  const stride=material.endsWith('glass') || material==='Polished alloy' ? 2
    : material==='Bodywork' || material==='Motorsport wrap' ? 3 : 4
  const steps=(n:number)=>{
    if(material==='Lettering' || material==='Projectors' || n<=3) return n
    if(n<=8) return Math.max(3,Math.ceil(n/2))
    return Math.max(4,Math.ceil(n/stride))
  }
  for(const {start,cols,rows} of grids) {
    // Small rolled edges (lamp bezels and exhaust rings) have very few
    // rows. Coarsening their circumference separates the nested surfaces.
    const w=rows<=2 && cols<=20 ? cols : steps(cols), h=steps(rows)
    for(let y=0;y<=h;y++) {
      const line=start+Math.round(y*rows/h)*(cols+1)
      for(let x=0;x<=w;x++) {
        add(line+Math.round(x*cols/w))
        if(x===w || y===h) continue
        const a=first+y*(w+1)+x, b=a+w+1
        indices.push(a,a+1,b,b,a+1,b+1)
      }
    }
    first+=(w+1)*(h+1)
  }
}

// Tyres and hubs are built in unit wheel space. Merge along the axle,
// radius and angle so a thin spoke cannot collapse into the adjacent tyre.
export function rimCell(p:T.BufferAttribute|T.InterleavedBufferAttribute,i:number,moving=false) {
  const y=p.getY(i), z=p.getZ(i)
  // A welded lip and spoke would drag a wedge of the barrel along with it.
  // Preserve the small bevels and the face colour on rotating spokes.
  // Their thin strips already disappear together at road speed.
  if(moving) return (1<<23)+i
  return Math.round(p.getX(i)*3) + 64*Math.round(Math.hypot(y,z)*12)
    + 65536*Math.round(Math.atan2(y,z)*(18/Math.PI))
}

// The full wheel projects its caliper in the shader. At race distance
// one small gold patch behind the spokes is enough to preserve the cue.
export function caliper(matrix:T.Matrix4,first:number,indices:number[],
                        add:(p:T.Vector3,n:T.Vector3)=>void) {
  const axle=matrix.elements[14]<0 ? 1 : -1
  const p=new T.Vector3(), n=new T.Vector3(1,0,0).transformDirection(matrix)
  for(const y of [-.225,0,.225]) {
    for(const edge of [-.078,.078]) add(p.set(.55,y,axle*(.518-.72*y*y+edge)).applyMatrix4(matrix),n)
  }
  // Both halves face outwards on either side of the car.
  const flip=matrix.determinant()*axle<0
  for(let i=first;i<first+4;i+=2) {
    if(flip) indices.push(i,i+1,i+2,i+1,i+3,i+2)
    else indices.push(i,i+2,i+1,i+1,i+2,i+3)
  }
}

// One set of uniforms per driver. The geometry remains shareable between
// two grid seats in the same model, including on a paused photo redraw.
export function rivalWheelUniforms(root:T.Group) {
  const wheel=root.getObjectByName('Wheel and hub')?.parent
  if(!(wheel instanceof T.Group) || !wheel.parent) return
  const motion=roadWheelMotion(wheel)
  if(!motion) return
  const {spin,phase,frame,rim}=motion
  const face=Math.abs(wheel.parent.position.x)+Math.abs(wheel.scale.x)*rim.plane
  return {
    rivalRoll:frame, rivalSpin:spin, rivalPhase:phase,
    rivalMetal:{value:rim.metal},
    rivalHub:{value:new T.Vector4(wheel.scale.y,face,rim.seat,rim.profile.z)}
  }
}

// The material selectors 4 and 5 are the stationary barrel and moving
// casting. Reuse the alloy's untextured UVs for unit radius coordinates.
const rimHeader=/* glsl */`
  uniform vec4 rivalHub;
  uniform vec4 rivalMetal;
  #ifndef USE_MAP
    varying vec2 vMapUv;
  #endif
`

export function rollingRivals(shader:Parameters<T.Material['onBeforeCompile']>[0],
                              wheels:NonNullable<ReturnType<typeof rivalWheelUniforms>>) {
  Object.assign(shader.uniforms,wheels)
  shader.vertexShader=rimHeader+`
    uniform float rivalSpin;
    uniform vec4 rivalRoll;
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    mat2 roll=mat2(rivalRoll.x,rivalRoll.y,-rivalRoll.y,rivalRoll.x);
    float sweep=smoothstep(2.,${shutterSpeed}./rivalMetal.w,rivalSpin);
    if(lamp.w>4.5) {
      // Calm the moving facet normals before the casting is fully swept.
      objectNormal.yz=roll*objectNormal.yz*(1.-sweep);
      objectNormal.x+=mix(-sweep,sweep,step(0.,objectNormal.x));
    }
  `).replace('#include <project_vertex>',`
    if(lamp.w>3.5) {
      vec2 point=uv;
      if(lamp.w>4.5) {
        point=roll*uv;
        transformed.yz+=(point-uv)*rivalHub.x;
        // The rolling image now covers the full rotor. Retire each
        // independent spoke or fastener triangle, as on the near rig.
        if(rivalSpin*rivalMetal.w>=${shutterSpeed}.) transformed=vec3(0.);
      }
      // The alloy has no lamp. A negative value carries the exposure in
      // its existing interpolator without changing any of the light IDs.
      signalKind=-sweep;
      // The hub is in a rigid vehicle frame. Project the recessed iron
      // to the spoke plane so the sweep stays circular on a passing car.
      vec3 eye=-modelViewMatrix[3].xyz*mat3(modelViewMatrix)-transformed;
      float facing=max(.01,eye.x*sign(position.x));
      vMapUv=point+eye.yz*((rivalHub.y-abs(position.x))/(rivalHub.x*facing));
    }
    #include <project_vertex>
  `)
  shader.fragmentShader=rimHeader+`
    uniform float rivalPhase;
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if(surfaceFinish.z>3.5 && signalKind<0.) {
      float r=length(vMapUv);
      float blur=-signalKind*smoothstep(.09,.19,r)*(1.-smoothstep(rivalHub.z-.03,rivalHub.z+.02,r));
      if(blur>0.) {
        // The phase comes from the near rig's four-hertz exposure. Let
        // unresolved spokes merge into a ring on the smallest wheels.
        float pitch=rivalMetal.w;
        float resolved=1.-smoothstep(102.,364.,length(vViewPosition)*pitch);
        float wave=cos(pitch*atan(vMapUv.y,vMapUv.x)+rivalPhase);
        float rotor=smoothstep(.33,.39,r)*(1.-smoothstep(.58,.63,r));
        vec3 iron=vec3(.024,.033,.048)+vec3(.12,.13,.14)*rotor;
        vec3 face=iron+rivalMetal.rgb*rivalHub.w*(.59+.29*wave*resolved);
        diffuseColor.rgb=mix(diffuseColor.rgb,face,blur);
      }
    }
  `)
}
