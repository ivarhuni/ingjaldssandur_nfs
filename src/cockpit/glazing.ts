import * as T from 'three'
import { surround, surroundImage } from '../surroundings'
import { foremost, type CabinLight } from './material'
import { throughGlass } from './panes'
import { skinStack } from './skins'
import type { SunMap } from './sunlight'

// The glass over the instruments: it mirrors the windows behind the driver,
// flashes when the sun finds it, and shows where a sleeve has wiped it.

export function gaugeGlass(light:CabinLight, sun:SunMap) {
  const m=new T.ShaderMaterial({
    name:'Cockpit gauge glass', transparent:true, premultipliedAlpha:true, depthWrite:false, lights:true,
    uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,{}]),
    vertexShader:`
      varying vec3 cabinPoint, cabinFace, seen; varying vec2 onGlass;
      uniform mat4 cabinFrame;
      void main() {
        onGlass = uv;
        mat4 into = cabinFrame*modelMatrix;
        cabinPoint = (into*vec4(position,1.)).xyz; cabinFace = mat3(into)*normal;
        vec4 at = modelViewMatrix*vec4(position,1.); seen = at.xyz;
        gl_Position = projectionMatrix*at; ${foremost}
      }`,
    fragmentShader:/* glsl */`
      #include <common>
      #include <lights_pars_begin>
      varying vec3 cabinPoint, cabinFace, seen; varying vec2 onGlass;
      uniform mat4 cabinFrame, cabinSunMap; uniform vec3 cabinSun;
      uniform highp sampler2DArray cabinSkins; uniform highp sampler2DShadow cabinShade;
      ${throughGlass}
      ${surroundImage}
      void main() {
        vec3 n = normalize(cabinFace), view = normalize(mat3(cabinFrame)*(seen*mat3(viewMatrix))), way = reflect(view,n);
        float face = max(0.,-dot(view,n)), bright = .045+.955*pow(1.-face,5.);
        vec4 hand = texture(cabinSkins,vec3(onGlass*vec2(1.15,.5),0.));
        float smear = smoothstep(.28,.75,hand.a);
        vec3 add = vec3(0.);
        float open = throughGlass(cabinPoint,way,.03);
        if (surroundOn > .5 && open > 0.) {
          vec3 out_ = way*mat3(cabinFrame);
          add += open*bright*surroundLight(cameraPosition-seen*0.,out_,1.6);
        }
        #if NUM_HEMI_LIGHTS > 0
          // The pale lining over the driver's head lies in it, softly.
          float roof = smoothstep(-.1,.75,way.y);
          add += (hemisphereLights[0].skyColor*.10+hemisphereLights[0].groundColor*.05)*roof*(bright*.55+smear*.010);
        #endif
        #if NUM_DIR_LIGHTS > 0
          float hit = max(0.,dot(way,cabinSun)), lit = throughGlass(cabinPoint,cabinSun,.006)*step(0.,dot(n,cabinSun));
          if (lit > 0.) {
            vec3 at = (cabinSunMap*vec4(cabinPoint+n*.004,1.)).xyz; at.z -= .0012;
            lit *= texture(cabinShade,at);
          }
          add += directionalLights[0].color*lit*(pow(hit,1400.)*3.+pow(hit,60.)*.05*(.4+smear)+.0032*(.3+smear)*max(0.,dot(n,cabinSun)));
        #endif
        gl_FragColor = vec4(add*toneMappingExposure,min(.5,bright*.6));
      }`,
  })
  Object.assign(m.uniforms,surround,{ cabinFrame:light.frame, cabinPanes:light.panes, cabinSun:light.sun, cabinSunMap:sun.frame, cabinShade:sun.map, cabinSkins:{value:skinStack()} })
  return m
}
