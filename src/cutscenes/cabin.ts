import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { Parts } from '../story-machinery-parts'

// The front of a car from the inside: two seats, a dash, a wheel, the pillars
// and the glass. The road model's own windows are painted, so a scene that
// looks at faces swaps to this. +z is ahead, +x is the driver's side.
const trim=0x141a24, cloth=0x1d2735, seam=0x9c1f2c, pale=0x3a4658

export interface Cabin {
  root:T.Group
  /** Where each hero sits, with the height of the eyes above the road. */
  seats:{aron:T.Vector3,joi:T.Vector3}
  frame(t:number):void
}

export function makeCabin(colours:readonly number[]):Cabin {
  const root=new T.Group()
  root.name='Cutscene · cabin'
  const p=new Parts()
  // Dash: a long soft pad, a hood over the dials and a lit screen.
  p.box(trim,[1.5,.14,.5],[0,.9,.66],.05)
  p.box(0x0f141c,[1.5,.5,.4],[0,.62,.72],.04)
  p.box(0x10161f,[.44,.07,.24],[.37,.965,.56],.03)
  p.box(0x0b1017,[.28,.09,.03],[.0,.975,.5],.012,-.2)
  p.bar(0x9aa4ad,.006,[-.74,.965,.42],[.74,.965,.42],6)
  // Doors up to the belt line, each with its arm rest.
  for(const s of [-1,1]) {
    p.box(cloth,[.08,.62,2.1],[s*.78,.62,-.5],.03)
    p.box(trim,[.1,.05,2.1],[s*.765,.95,-.5],.02)
    // Windscreen pillar, B pillar and the rail above the doors.
    p.bar(trim,.034,[s*.75,.93,.9],[s*.585,1.47,.16],8,.03)
    p.bar(trim,.04,[s*.76,.93,-.36],[s*.6,1.47,-.36],8)
    p.bar(trim,.034,[s*.585,1.47,.16],[s*.57,1.45,-1.7],8)
    p.bar(trim,.04,[s*.74,.95,-1.75],[s*.57,1.45,-1.6],8)
  }
  p.box(trim,[1.2,.06,.14],[0,1.49,.13],.02)
  p.box(0x222a36,[1.18,.03,1.8],[0,1.515,-.75],.01)
  p.box(trim,[1.3,.1,.1],[0,.95,-1.75],.03)
  // Seats with red piping. Aron's has the winged booster.
  for(const [x,booster] of [[.37,false],[-.37,true]] as const) {
    p.box(cloth,[.48,.6,.14],[x,.83,-.27],.06,-.12)
    if(!booster)p.box(pale,[.26,.17,.1],[x,1.2,-.32],.045,-.1)
    for(const s of [-1,1])p.bar(seam,.008,[x+s*.215,.6,-.17],[x+s*.215,1.1,-.215],6)
    if(booster) {
      p.box(0x24344a,[.38,.5,.09],[x,.86,-.21],.04,-.1)
      for(const s of [-1,1])p.box(0x2c4363,[.055,.2,.14],[x+s*.185,1.06,-.17],.025)
    }
  }
  // The mirror, with a small knitted sheep hanging from it.
  p.box(trim,[.25,.07,.03],[0,1.385,.3],.015)
  p.bar(trim,.01,[0,1.42,.3],[0,1.5,.22],6)
  const body=new T.Group()
  root.add(body)
  const solid=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  p.finish(body,'Cabin · trim',solid)
  const charm=new Parts()
  charm.bar(0xd8d0bd,.0035,[0,0,0],[0,-.1,0],5)
  charm.oval(0xf5efe0,[.036,.028,.026],[0,-.125,0])
  charm.oval(0x2a2a30,[.015,.016,.014],[.034,-.117,0])
  for(const s of [-1,1])for(const u of [-1,1])charm.bar(0x2a2a30,.0045,[s*.018,-.14,u*.01],[s*.018,-.165,u*.01],5)
  const sheep=new T.Group()
  sheep.position.set(0,1.36,.315)
  charm.finish(sheep,'Cabin · sheep',solid)
  root.add(sheep)
  // Steering wheel.
  const wheel=new T.Group()
  wheel.position.set(.37,.915,.36)
  wheel.rotation.x=-.42
  const w=new Parts()
  w.add(trim,new T.TorusGeometry(.17,.015,7,28))
  w.box(trim,[.1,.07,.03],[0,0,0],.012)
  for(const a of [0,Math.PI,-Math.PI/2])w.bar(trim,.012,[.03*Math.cos(a),.03*Math.sin(a),0],[.17*Math.cos(a),.17*Math.sin(a),0],6)
  w.finish(wheel,'Cabin · wheel',solid)
  root.add(wheel)
  // Dials and the screen glow upwards onto the two of them.
  const dial=(hex:number,width:number,height:number,x:number,y:number,z:number)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({color:hex,toneMapped:false}))
    mesh.position.set(x,y,z)
    mesh.rotation.set(-.2,Math.PI,0)
    root.add(mesh)
  }
  dial(0xff9a4a,.1,.05,.43,.995,.405)
  dial(0xff5a3a,.07,.05,.31,.995,.405)
  dial(0x3fb6d8,.23,.06,0,.975,.478)

  // The glass: the festoon lamps outside slide across it as soft streaks.
  // Three uploads five vec3 values even for the shorter strings at the hall.
  const hues=Array.from({length:5},(_,i)=>new T.Color(colours.length?colours[i%colours.length]:0))
  const glass=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
    uniforms:{time:{value:0},hues:{value:hues},
      clearBand:{value:new T.Vector4(.08,.22,.61,.74)}},
    vertexShader:`
      varying vec2 at;
      varying vec3 toEye, pane;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        at=uv;
        toEye=-view.xyz;
        pane=normalMatrix*normal;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform float time;uniform vec3 hues[5];uniform vec4 clearBand;varying vec2 at;
      varying vec3 toEye, pane;
      void main(){
        vec3 sum=vec3(0.);
        for(int i=0;i<9;i++){
          float k=float(i);
          float x=fract(k*.137+.03*time*(1.+.2*k));
          float bend=x-.5;
          vec2 c=vec2(x,.83-.1*sin(k*2.1)-.28*bend*bend);
          vec2 d=(at-c)*vec2(1.6,1.);
          d=vec2(d.x*.96+d.y*.28,d.y*.96-d.x*.28);
          float lamp=exp(-dot(d*vec2(26.,38.),d*vec2(26.,38.)))+.3*exp(-dot(d*vec2(5.,46.),d*vec2(5.,46.)));
          sum+=hues[i-5*(i/5)]*lamp;
        }
        // Keep the diagonal sky streak against the pillar, above the dash.
        // Reflections regain strength at grazing angles and in the sun strip.
        // The additive pass blends display bytes, so fade alpha after lighting.
        float streak=(at.x-.035-.14*at.y)*13.;
        float sheen=.035*smoothstep(.2,1.,at.y)+.065*exp(-streak*streak);
        float clearView=smoothstep(clearBand.x,clearBand.y,at.y)*(1.-smoothstep(clearBand.z,clearBand.w,at.y));
        float facing=abs(dot(normalize(toEye),normalize(pane)));
        float alpha=mix(1.,.12,clearView*smoothstep(.08,.52,facing));
        gl_FragColor=vec4(sum*.5+vec3(.55,.75,1.)*sheen,alpha);
        #include <colorspace_fragment>
      }`,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  }))
  glass.geometry.setAttribute('position',new T.Float32BufferAttribute([-.75,.95,.9,.75,.95,.9,.585,1.46,.17,-.585,1.46,.17],3))
  glass.geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.9,1,.1,1],2))
  glass.geometry.setIndex([0,1,2,2,3,0])
  fastNormals(glass.geometry)
  glass.renderOrder=5
  glass.name='Cabin · glass'
  root.add(glass)
  const time=(glass.material as T.ShaderMaterial).uniforms.time
  return {root,seats:{aron:new T.Vector3(-.36,1.13,-.03),joi:new T.Vector3(.36,1.265,-.06)},frame(t) {
    time.value=t
    sheep.rotation.z=.07*Math.sin(t*2.6)
    wheel.rotation.z=.03*Math.sin(t*1.3)
  }}
}
