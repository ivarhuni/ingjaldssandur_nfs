import * as T from 'three'

// The light pools are baked into each elevation's local metres. A dozen
// shades and every bulb on the strings share the same two real car lights.
export function barnSurface(grain:T.Texture) {
  return new T.ShaderMaterial({
    name:'sawn timber and cast concrete',
    uniforms:{ grain:{value:grain} },
    vertexColors:true,
    vertexShader:/* glsl */`
      varying vec3 at, tint, n;
      varying vec2 surface;
      varying float timber;
      attribute float wood;
      void main(){
        timber=wood;
        at=position;
        tint=color;
        n=normal;
        surface=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec3 at, tint, n;
      varying vec2 surface;
      varying float timber;
      uniform sampler2D grain;
      void main(){
        vec2 p=at.xy+.32*at.z;
        vec4 patina=texture2D(grain,p*.29);
        vec4 pits=texture2D(grain,p*1.78);
        float age=.5*patina.r+.32*patina.g+.18*pits.b;
        vec3 base=tint;
        if(timber>.5) {
          vec2 saw=surface+vec2(.021*patina.r,.025*pits.r);
          vec4 bark=texture2D(grain,saw);
          float split=smoothstep(.63,.85,bark.a);
          float fibre=clamp(.4+.95*bark.r+.62*bark.g-.49*split,.38,1.53);
          base*=fibre*fibre*(.41+1.16*age);
        } else {
          float streak=texture2D(grain,p*vec2(1.23,.094)).g;
          float damp=1.-smoothstep(-.22,.78,at.y-.13*streak-.26*patina.r);
          float line=abs(fract(at.y/.303+.013*pits.r)-.5);
          float joint=1.-smoothstep(.003,.024,line);
          base*=max(.24,.93+1.62*(age-.48)+.46*(streak-.5)-.19*joint-.57*damp);
          base*=1.-.26*smoothstep(.66,.92,pits.a);
        }
        float pool=abs(mod(at.x+1.8,3.6)-1.8);
        float fall=clamp(3.06-at.y,0.,3.);
        float spot=exp(-pow(pool/(.23+.53*fall),2.)-abs(at.y-2.74)*1.34);
        float top=smoothstep(2.1,3.74,at.y);
        float shade=.44+.56*smoothstep(.0,.98,at.y);
        float facing=.64+.29*n.z+.09*n.y-.12*n.x;
        vec3 light=vec3(.083,.122,.191)+vec3(.153,.073,.015)*top;
        light+=vec3(1.025,.477,.123)*spot;
        light*=1.-.45*smoothstep(3.4,4.9,at.y);
        vec3 rgb=base*light*shade*facing;
        gl_FragColor=vec4(rgb+vec3(.003,.005,.01),1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Face every halo toward the camera while keeping its world-space stem.
// All glows in a run share a draw and depth test against the fittings.
export function bulbHalos() {
  return new T.ShaderMaterial({
    name:'filament spill',transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:/* glsl */`
      varying vec2 radial;
      varying float billboard;
      varying vec3 tint;
      attribute float filament;
      void main() {
        billboard=filament;
        vec4 view=modelViewMatrix*vec4(position,1.);
        radial=2.*uv-1.;
        view.xy+=radial*.46*filament;
        view.z+=.047*filament;
        tint=color;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying vec2 radial;
      varying float billboard;
      varying vec3 tint;
      void main() {
        float r=length(radial);
        float strength=1.06*exp(-9.*r)+.17*exp(-3.*r);
        float halo=strength*(1.-smoothstep(.67,1.,r));
        float spread=length(vec2(radial.x*radial.x*radial.x,radial.y));
        float spill=.34*pow(max(0.,1.-spread),3.);
        gl_FragColor=vec4(tint,mix(spill,halo,billboard));
        #include <colorspace_fragment>
      }`,
  })
}
