import * as T from 'three'
import { plainWheel } from './forged-wheel'
import { tractorRoll } from './wheel'

// The two sides share a rolling radius but the front and rear axles do
// not. Use each spindle's existing motion, even with a shared rival mesh.
export function tractorMotion(root:T.Group) {
  const front=root.getObjectByName('Steering knuckle')?.children[0]
  const rear=root.getObjectByName('Rear spindle')?.children[0]
  if(!(front instanceof T.Group) || !(rear instanceof T.Group)) return
  const tractorFront=tractorRoll(front), tractorRear=tractorRoll(rear)
  if(!tractorFront || !tractorRear) return
  const hubs=new T.Vector4(front.scale.y,front.parent!.position.z,rear.scale.y,rear.parent!.position.z)
  const tyre=(plainWheel(rear) ?? rear).getObjectByName('Tire')
  const sidewall={value:tyre instanceof T.Mesh ? tyre.material.map : null}
  const tractorSteering={value:front.parent!.matrix}
  return {sidewall,tractorFront,tractorRear,tractorSteering,tractorHubs:{value:hubs},tractorSplit:{value:front.name==='Split five-spoke wheel'?1:0}}
}

export function rollingTractors(shader:Parameters<T.Material['onBeforeCompile']>[0],
                                state:NonNullable<ReturnType<typeof tractorMotion>>) {
  Object.assign(shader.uniforms,state)
  const header=`
    uniform vec3 tractorFront, tractorRear;
    uniform float tractorSplit;
  `
  shader.vertexShader=header+`
    uniform vec4 tractorHubs;
    uniform mat4 tractorSteering;
  `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    vec2 wheelOffset=vec2(0.);
    if(lamp < -1.5) {
      vec3 axle=lamp < -2.5 ? tractorRear : tractorFront;
      vec2 centre=lamp < -2.5 ? tractorHubs.zw : tractorHubs.xy;
      vec2 point=position.yz-centre;
      // A concentric band looks identical at every angle. Keep its finite
      // polygon outline still to avoid a flickering rim at racing speed.
      bool stamped=uv.x < -3.4;
      // The painted ring has the same glow as the near rim. Keep its
      // finish coordinates distinct from the rolling tread.
      bool accent=uv.x>-.8;
      float lug=stamped || accent ? 0. : uv.x+2.;
      bool rotate=uv.y>0.;
      mat2 roll=rotate ? mat2(axle.x,axle.y,-axle.y,axle.x) : mat2(1.);
      objectNormal.yz=roll*objectNormal.yz;
      // Expose the leading and trailing edges across the gap between lugs.
      float travel=smoothstep(4.,37.,axle.z);
      float sweep=lug*mix(.119*travel,.128,smoothstep(.35,.85,travel));
      vec2 radial=roll*point;
      wheelOffset=radial*(1.-.5*sweep*sweep)+vec2(-radial.y,radial.x)*sweep-point;
      bool chevron=lamp < -2.5 || tractorSplit<.5;
      if(chevron && (abs(lug)>.1 || abs(uv.y)>.84)) {
        objectNormal=mix(objectNormal,vec3(0.,radial/centre.x),.91*travel);
        vColor=mix(vColor,vec3(.021,.025,.031),.87*travel);
      }
      #ifdef USE_MAP
        // Keep the two wheel coordinates to the left of all decal UVs.
        if(accent) vMapUv=vec2(uv.x,.32);
        else if(stamped) {
          float turns=atan(axle.y,axle.x)*.15915494;
          vMapUv=vec2(uv.x+.25*sign(position.x)*turns,(-uv.y-.532)/.215);
        } else vMapUv=vec2(-2.,0.)+point/centre.x;
      #endif
      if(!accent && uv.y>.11 && uv.y<.39) {
        float blur=smoothstep(4.,26.,axle.z);
        objectNormal=mix(objectNormal,vec3(sign(position.x),radial*.42),blur);
      }
      if(lamp > -2.5) objectNormal=mat3(tractorSteering)*objectNormal;
    }
  `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    if(lamp < -1.5) {
      transformed.yz+=wheelOffset;
      // One knuckle supplies the common steering angle and suspension
      // twist. Mirror only its centre, so both front wheels turn together.
      vec3 pivot=tractorSteering[3].xyz;
      float twist=sign(pivot.x*pivot.z)*(pivot.y-tractorHubs.x);
      transformed.y+=sign(position.x*position.z)*twist;
      if(lamp > -2.5) {
        vec2 hub=vec2(sign(position.x)*abs(pivot.x),pivot.z);
        transformed.xz=hub+mat2(tractorSteering[0].xz,tractorSteering[2].xz)*(transformed.xz-hub);
      }
    }
  `)
  shader.fragmentShader=header+'uniform sampler2D sidewall;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
    #include <color_fragment>
    #ifdef USE_MAP
    if(signalKind < -1.5 && vMapUv.x<-.8) {
      bool split=signalKind > -2.5 && tractorSplit>.5;
      float speed=signalKind < -2.5 ? tractorRear.z : tractorFront.z;
      if(vMapUv.x < -3.4) {
        vec2 mark=vec2(4.*(vMapUv.x+4.),vMapUv.y);
        vec2 stamp=texture2D(sidewall,mark).rg;
        float ink=mix(stamp.r,.32*stamp.g,smoothstep(1.3,14.,speed));
        diffuseColor.rgb+=vec3(.27,.25,.216)*ink;
      } else if(speed>4.) {
        float r=length(vMapUv+vec2(2.,0.));
        float blur=smoothstep(4.,split?75.:26.,speed);
        if(split) {
          float disc=smoothstep(.34,.38,r)*(1.-smoothstep(.59,.63,r));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.042,.054,.074)*(1.+1.38*disc),
            blur*smoothstep(.08,.13,r)*(1.-smoothstep(.69,.72,r)));
        } else {
          float vent=1.-smoothstep(.012,.062,abs(r-.312));
          float stud=1.-smoothstep(.01,.044,abs(r-.184));
          vec3 steel=mix(vec3(.031,.04,.052),vec3(.14,.163,.18),smoothstep(.214,.235,r));
          steel=steel*(1.-.7*vent)+vec3(.09*stud+.2*(1.-smoothstep(.003,.014,abs(r-.228))));
          diffuseColor.rgb=mix(diffuseColor.rgb,steel,
            blur*smoothstep(.11,.15,r)*(1.-smoothstep(.36,.385,r)));
        }
      }
    }
    #endif`)
}
