import * as T from 'three'
import type { FarmKit, Frame } from './farm-kit'
import type { StoryPlay } from './story-play'
import type { StoryScene, StorySite } from './story-world'

export type SnowPanel = {frame:Frame, side:number, color:number}

// Wind bends the free edge. A wave rotates the folded cloth and its
// lighting normal together, so the folds still read from either side.
function fabric(state:T.Vector4,answer:T.Vector3) {
  const cloth=new T.MeshLambertMaterial({side:T.DoubleSide})
  cloth.customProgramCacheKey=()=>'snow-gate-cloth'
  cloth.onBeforeCompile=shader=>{
    shader.uniforms.snowGates={value:state}
    shader.uniforms.snowAnswer={value:answer}
    // Match Gauja's hand-held starting flag in story-cinema-props.
    shader.uniforms.snowInk={value:new T.Color(0x0e223c)}
    shader.uniforms.snowCream={value:new T.Color(0xfff8dd)}
    shader.vertexShader=/* glsl */`
      attribute vec2 panel;
      uniform vec4 snowGates;
      uniform vec3 snowAnswer;
      varying vec4 flag;
      varying float atHome;
    `+shader.vertexShader
      .replace('#include <beginnormal_vertex>',/* glsl */`
        #include <beginnormal_vertex>
        float done=1.-step(snowGates.x,panel.x);
        float nextGate=1.-step(.5,abs(snowGates.y-panel.x));
        atHome=1.-step(0.,panel.x);
        flag=vec4(uv,done,nextGate);
        // Transfer the gust without jumping to a different wave phase.
        float recent=1.-step(.5,abs(panel.x+1.-snowGates.x));
        float gust=nextGate*(1.-snowGates.w)+.62*done+.38*recent*snowGates.w;
        float a=6.8*uv.x+1.27*uv.y+panel.y*.86+panel.x*2.3-snowGates.z*4.7;
        float lift=.124*gust;
        float wave=lift*(sin(a)+.16*sin(2.*a));
        float slope=uv.x*lift*(cos(a)+.32*cos(2.*a));
        objectNormal=normalize(vec3(-(wave+6.8*slope)/.9,-1.27*slope/1.89,1.));
        // The tapped pair finishes its turn even as the gust moves on.
        float waving=1.-step(.5,abs(snowAnswer.z-panel.x));
        vec2 turn=mix(vec2(1.,0.),snowAnswer.xy,waving);
        mat2 salute=mat2(turn,vec2(-turn.y,turn.x));
        objectNormal.xy=salute*objectNormal.xy;
      `)
      .replace('#include <begin_vertex>',/* glsl */`
        #include <begin_vertex>
        transformed.z+=uv.x*wave;
        transformed.x-=uv.x*lift*.33*(1.+sin(a));
        transformed.y+=uv.x*(.36*lift*cos(a*.5)-.047*uv.x);
        // The top knot stays on the pole, even at full lift.
        vec2 knot=vec2(0.,.945);
        transformed.xy=knot+salute*(transformed.xy-knot);
      `)
    shader.fragmentShader=/* glsl */`
      varying vec4 flag;
      varying float atHome;
      uniform vec3 snowInk,snowCream;
    `+shader.fragmentShader.replace('#include <color_fragment>',/* glsl */`
      #include <color_fragment>
      // Inward chevrons on coloured cloth. The current pair gets a
      // brighter hem, including when reduced motion freezes the folds.
      vec2 p=vec2(.9*flag.x-.16,1.89*abs(flag.y-.5));
      vec2 arm=vec2(.57,.42);
      float dist=length(p-arm*clamp(dot(p,arm)/dot(arm,arm),0.,1.));
      float aa=clamp(.51*fwidth(dist),.003,.13);
      float arrow=1.-smoothstep(.113-aa,.113+aa,dist);
      vec3 dye=mix(diffuseColor.rgb*(.82+.22*flag.w),snowCream,arrow);
      // The small home flag has six by four checks. Use larger squares
      // on the tall gate panels so they read across the snowfield.
      vec2 cells=flag.xy*mix(vec2(3.,6.),vec2(6.,4.),atHome);
      vec2 filterSize=clamp(.27*fwidth(cells),.003,.49);
      vec2 band=smoothstep(.25-filterSize,.25+filterSize,abs(fract(cells*.5+.25)-.5));
      float check=mix(band.x,1.-band.x,band.y);
      vec3 print=mix(dye,mix(snowInk,snowCream,check),flag.z);
      vec2 edge=min(flag.xy,1.-flag.xy)*vec2(.9,1.89);
      float hem=1.-smoothstep(.029-aa,.029+aa,min(edge.x,edge.y));
      diffuseColor.rgb=mix(print,mix(snowInk,snowCream,flag.w),hem*.85);
    `)
  }
  return cloth
}

export function snowFlags(site:StorySite,story:StoryPlay,kit:FarmKit,panels:SnowPanel[]):StoryScene {
  const gates=story.route[0],last=gates.at(-1)!,home=story.route[1][0]
  // Set the mast beyond the home circle, to one side of the guide.
  const course=Math.atan2(home.x-last.x,home.z-last.z)
  const mast=kit.world.ground(home.x,home.z,course).ground(-7.6,home.radius+.8,Math.PI)
  mast.box(0x305067,0,1.56,0,.092,3.36,.092)
  mast.box(0xffb52a,0,3.27,0,.17,.18,.17)

  const state=new T.Vector4(),answer=new T.Vector3(1,0,-2)
  const grid=new T.PlaneGeometry(.9,1.89,14,8).translate(.45,0,0)
  const panel=new T.InstancedBufferAttribute(new Float32Array((panels.length+1)*2),2)
  grid.setAttribute('panel',panel)
  const flags=new T.InstancedMesh(grid,fabric(state,answer),panels.length+1)
  flags.name='Heim · snow gate flags'
  const pose=new T.Matrix4(), tint=new T.Color()
  panels.forEach(({frame,side,color},i)=>{
    pose.makeRotationY(frame.yaw+(side<0?Math.PI:0)).setPosition(frame.point(side*.067,2.46,0))
    flags.setMatrixAt(i,pose)
    flags.setColorAt(i,tint.setHex(color))
    panel.setXY(i,Math.floor(i/2),side)
  })
  pose.makeRotationY(mast.yaw).scale(new T.Vector3(1.8,1.08/1.89,1)).setPosition(mast.point(.035,2.62,0))
  flags.setMatrixAt(panels.length,pose)
  flags.setColorAt(panels.length,tint.setHex(0xfff8dd))
  panel.setXY(panels.length,-1,1)
  flags.computeBoundingSphere()
  // The free corner swings up to 1.77 m, plus the ordinary gust.
  flags.boundingSphere!.radius+=2.1
  kit.add(flags)

  function show(time:number) {
    const passed=Math.min(gates.length,story.streak)
    const next=story.phase==='drive' && passed<gates.length ? passed : -2
    // Use the first quarter of the 1.2 s crossing spark so the
    // cloth shares its pause and retry behaviour, including saved gates.
    const handover=site.motion===false ? 0 : T.MathUtils.smoothstep(story.spark,.75,1)
    const gate=story.waveGate
    if(site.motion!==false && story.phase==='drive' && story.wave>0 && gate>=0 && gate<gates.length && gate<=passed) {
      const t=Math.PI*(1-story.wave)
      const angle=(.75+.12*Math.sin(4*t))*Math.sin(t)
      answer.set(Math.cos(angle),Math.sin(angle),gate)
    } else answer.set(1,0,-2)
    state.set(passed,next,site.motion===false?0:time,handover)
    // The parked film presents the real hand-held flag. With motion off
    // that film is absent, so keep the reward visible by the home ring.
    const reveal=passed===gates.length && (story.phase==='drive' || site.motion===false)
    flags.count=panels.length+Number(reveal)
  }
  show(0)
  return (_,__,time)=>show(time)
}
