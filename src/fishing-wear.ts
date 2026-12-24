import * as T from 'three'
import type { Hero } from './story-acting-rig'

// What a heavy fish does to whoever holds it: the boots go apart and dig in,
// the jumper is drawn tight over his back, and the wind of the valley has his
// hair. All of it happens on the card, on this mission's own two figures.

export interface Wear {
  /** Boots apart, one before the other: 0 to 1. */
  readonly brace:{value:number}
  /** How hard the arms pull at the jumper: 0 to 1. */
  readonly taut:{value:number}
  readonly wind:{value:number}
  readonly time:{value:number}
}
// Everything in centimetres, in the frame of the piece: boots from the ground up, jumper from the hips up, head from the neck up.
const pieces={
  Boots:{
    vertex:`float dig=1.-smoothstep(5.,wearHip-6.,position.y), one=clamp(position.x*.5,-1.,1.);
      transformed.x+=one*wearBrace*wearHip*.15*dig; transformed.z+=one*wearBrace*wearHip*.17*dig;`,
    height:'0.',
  },
  Body:{
    vertex:`float up=position.y/wearHip, hem=1.-smoothstep(.02,.22,up);
      transformed.x*=1.+.05*wearTaut*smoothstep(.25,.5,up);
      transformed.z+=.022*wearHip*wearWind*hem*sin(wearTime*8.3+position.x*.42+position.z*.3);
      transformed.x+=.012*wearHip*wearWind*hem*sin(wearTime*6.7+position.z*.5);`,
    // Folds run from under the arms down to the small of his back, and come and go with the wind.
    height:`(sin((abs(vWear.x)*1.05-(vWear.y-.12*wearHip)*.72)*64./wearHip+1.3*sin(vWear.y*.31+vWear.z*.2))*(.30+.85*wearTaut)
      +.35*wearWind*sin(vWear.y*.55+vWear.x*.21-wearTime*7.1))*smoothstep(.02,.18,vWear.y/wearHip)*smoothstep(.66,.44,vWear.y/wearHip)*.0042`,
  },
  Head:{
    vertex:`if(abs(surf-2.)<.5) {
      float lift=smoothstep(.10,.44,position.y/wearHip), gust=wearWind*(.62+.38*sin(wearTime*1.9))*lift;
      float strand=sin(position.x*1.15+position.z*.55-wearTime*10.5)+.6*sin(position.x*2.3-position.z*.8-wearTime*15.7);
      transformed+=normal*(.55*strand+.35)*gust+vec3(.75+.25*strand,.15*strand,-.95)*gust; }`,
    height:'0.',
  },
} as const

export function wear(hero:Hero,hip:number):Wear {
  const wind={value:0}, taut={value:0}, brace={value:0}, time={value:0}, uniforms={wearBrace:brace,wearTaut:taut,wearWind:wind,wearTime:time,wearHip:{value:hip}}
  hero.rig.traverse(o=>{
    const part=/^(Boots|Body|Head) · surface$/.exec(o.name)?.[1] as keyof typeof pieces|undefined, mesh=o as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
    if(!part||!mesh.isMesh)return
    // The figure's own light, taken now: the valley adds its clouds to each material later, and to this one by itself.
    const old=mesh.material, light=old.onBeforeCompile, {vertex,height}=pieces[part], m=mesh.material=old.clone()
    m.name='Angler · '+part
    m.onBeforeCompile=function(shader,renderer) {
      light.call(this,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      const own='uniform float wearBrace, wearTaut, wearWind, wearTime, wearHip;\nvarying vec3 vWear;\n'
      shader.vertexShader=own+shader.vertexShader.replace('vSurf = surf;',()=>'vSurf = surf; vWear = position;\n'+vertex)
      shader.fragmentShader=own+shader.fragmentShader
      if(height!=='0.')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',()=>`#include <normal_fragment_maps>
        {
          float high=${height};
          vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px);
          float det=dot(px,r1);
          normal=normalize(abs(det)*normal-sign(det)*(dFdx(high)*r1+dFdy(high)*r2));
        }`)
    }
    m.customProgramCacheKey=()=>'angler '+part
  })
  return {brace,taut,wind,time}
}
