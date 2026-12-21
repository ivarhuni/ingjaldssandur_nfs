import { fastNormals } from './fast-normals'
import * as T from 'three'

// Cross-sections through the castings, from the outer band to the centre.
// The three silhouettes share a hub. Turning a toothed rim never turns the
// question mark, including when the driver approaches around a sharp bend.
const enum Coat { Ink, Gem, Bevel, Brass, Glass, Letter }
type Cut = [radius:number, depth:number, coat:Coat]
type Point = [x:number, y:number]
const polar = (turn:number,r=1):Point => [r*Math.cos(turn*2*Math.PI),r*Math.sin(turn*2*Math.PI)]

export function pickupCog() {
  const shield:Point[]=[[0,.93],[-.81,.704],[-.804,.136],[-.756,-.282],[-.64,-.535],
    [-.418,-.752],[0,-.971],[.418,-.752],[.64,-.535],[.756,-.282],[.804,.136],[.81,.704]]
  const teeth:Point[]=[]
  for(let i=0;i<10;i++) for(const [phase,r] of [[0,.736],[.14,.927],[.58,.927],[.72,.736]]) {
    teeth.push(polar((i+phase)/10,r))
  }
  const burst=Array.from({length:16},(_,i)=>polar(i/16,i%2?.672:1.025))
  const socket=Array.from({length:28},(_,i)=>polar(i/28))
  const position:number[]=[],rim:number[]=[],coat:number[]=[]
  const contour=(id:number,path:Point[],cuts:Cut[])=>{
    // Two closed lips, with a dark steel edge between them. Each facet
    // has its own normal, including the broad cut into the blue shield.
    for(let i=0;i<path.length;i++){
      const a=path[i], b=path[(i+1)%path.length]
      const point=([x,y]:Point,r:number,z:number,finish:Coat)=>{
        position.push(x*r,y*r,z)
        rim.push(id)
        coat.push(finish)
      }
      for(let k=1;k<cuts.length;k++){
        const [r,z]=cuts[k-1],[s,w,finish]=cuts[k]
        for(const face of [-1,1]){
          const p=face>0?a:b, q=face>0?b:a
          point(p,r,z*face,finish)
          point(q,r,z*face,finish)
          point(q,s,w*face,finish)
          if(!s)continue
          point(p,r,z*face,finish)
          point(q,s,w*face,finish)
          point(p,s,w*face,finish)
        }
      }
    }
  }
  const edge:Cut[]=[
    [1.047,0,Coat.Ink],[1.047,.107,Coat.Ink],[.978,.142,Coat.Ink],
    [.9,.207,Coat.Bevel],[.69,.158,Coat.Gem],[.48,.126,Coat.Gem]
  ]
  contour(1,shield,edge)
  contour(2,teeth,edge)
  contour(3,burst,edge)
  contour(0,socket,[
    [.61,.115,Coat.Ink],[.607,.208,Coat.Ink],[.571,.247,Coat.Brass],
    [.52,.25,Coat.Brass],[.495,.204,Coat.Ink],[.42,.235,Coat.Glass],[0,.252,Coat.Glass]
  ])

  const hook=new T.Shape()
  hook.moveTo(-.28,.15)
  hook.bezierCurveTo(-.274,.49,.263,.5,.28,.192)
  hook.bezierCurveTo(.293,-.032,.089,-.013,.089,-.126)
  hook.lineTo(-.094,-.126)
  hook.bezierCurveTo(-.11,.082,.09,.051,.09,.184)
  hook.bezierCurveTo(.09,.29,-.094,.295,-.096,.15)
  hook.closePath()
  const casting=new T.ExtrudeGeometry(hook,{depth:.066,bevelThickness:.013,bevelSize:.01,bevelSegments:1,curveSegments:6})
    .translate(0,0,.244)
  // A hex nut dots the question mark. Mirror the stamp on the far side
  // so it can also be read from a trackside photo.
  const dot=new T.CylinderGeometry(.11,.12,.074,6).rotateX(Math.PI/2).translate(0,-.297,.276).toNonIndexed()
  for(const part of [casting,dot]){
    const p=part.getAttribute('position')
    for(const sign of [-1,1])for(let i=0;i<p.count;i++){
      position.push(sign*p.getX(i),p.getY(i),sign*p.getZ(i))
      rim.push(0)
      coat.push(Coat.Letter)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('rim',new T.Float32BufferAttribute(rim,1))
  geometry.setAttribute('coat',new T.Float32BufferAttribute(coat,1))
  fastNormals(geometry)
  return geometry
}

// The surface colours are in linear light. Keep the core deep blue and the
// raised stamp luminous at night, independent of lamps and shadow quality.
export function cogFinish(polished=false) {
  return new T.ShaderMaterial({
    defines:polished?{POLISHED:1}:{},
    uniforms:{clock:{value:0}},toneMapped:false,
    vertexShader:/* glsl */`
      uniform float clock;
      attribute float rim,coat;
      attribute vec2 silhouette;
      varying vec3 p,n,tint;
      varying float finish,sweep;
      void main(){
        if(rim!=0. && rim!=silhouette.x){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec3 point=position,face=normal;
        if(rim>1.){
          float a=clock*(rim==2. ? -.87 : .42);
          mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
          point.xy=turn*point.xy;
          face.xy=turn*face.xy;
        }
        n=normalize(normalMatrix*mat3(instanceMatrix)*face);
        p=point;
        tint=instanceColor;
        finish=coat;
        sweep=1.28*sin(clock*1.65+silhouette.y);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(point,1.);
      }`,
    fragmentShader:/* glsl */`
      uniform float clock;
      #ifdef POLISHED
      uniform vec3 markerSun, markerKey;
      #endif
      varying vec3 p,n,tint;
      varying float finish,sweep;
      void main(){
        float top=.5+.5*p.y;
        float light=clamp(.5+.42*n.y-.38*n.x+.13*n.z,0.,1.);
        vec3 ink=vec3(.003,.009,.028);
        vec3 paint=pow(tint,vec3(1.36));
        vec3 c;
        #ifdef POLISHED
        // An enamelled face set into a cold steel casting. The reflection
        // breaks across each bevel, but never sweeps over the white stamp.
        float r=length(p.xy);
        float roll=p.x-.43*p.y+.26*n.x-sweep;
        float glint=1.-smoothstep(.023,.194,abs(roll));
        vec3 sun=mat3(viewMatrix)*markerSun;
        float key=clamp(.45+.35*n.y+.39*dot(n,sun)+.17*n.z,0.,1.);
        float reflection=clamp(.5+.45*p.y+.38*p.x*sun.x,0.,1.);
        vec3 shine=mix(vec3(.34,.58,.88),markerKey,reflection);
        // The reveal in the dark sidewall disappears at a distance,
        // leaving an unbroken navy outline.
        float z=abs(p.z);
        float width=clamp(.5*fwidth(z),.003,.05);
        if(finish<.5){
          c=ink+vec3(.026,.051,.104)*key*key;
          float stripe=1.-smoothstep(.008,.019+width,abs(z-.059));
          c+=shine*(.054+.35*key)*stripe*(1.-smoothstep(.012,.049,width));
        } else if(finish<2.5){
          float bevel=step(1.5,finish);
          float lip=smoothstep(.175,.207,z);
          float shade=smoothstep(.586,.718,r);
          c=paint*(.31+.74*top+.45*key)*(.36+.64*shade);
          c+=tint*lip*lip*.39+vec3(.016,.005,.064)*(1.-top);
          // Ice at the high edge, with a fine reflected line under the cut.
          float reflected=.09+.86*pow(key,5.);
          c=mix(c,shine,bevel*reflected);
          c+=shine*glint*(.29+.42*key);
          c+=.58*lip*lip*mix(tint,shine,.67);
        } else if(finish<3.5){
          // A turned brass bezel with a recessed groove and paired glints.
          float v=clamp(.5+.52*p.y+.45*p.x*sun.x+.32*n.y+.25*n.x*sun.x,0.,1.);
          float band=abs(v-.49);
          float edge=1.-smoothstep(.003,.014,abs(r-.554));
          c=mix(vec3(.36,.065,.006),vec3(1.,.62,.055),smoothstep(.016,.18,band));
          c=mix(c,vec3(.58,.47,.23)+.64*shine,max(smoothstep(.32,.49,band),glint));
          // Four punched brass stops survive longer than the fine groove.
          float aa=clamp(.5*fwidth(r),.002,.035);
          float pin=length(vec2(min(abs(p.x),abs(p.y))*.6,r-.554));
          c*=1.-.67*edge*(1.-smoothstep(.011,.026,aa));
          c=mix(c,ink,1.-smoothstep(.042-aa,.042+aa,pin));
          vec3 stud=mix(vec3(.41,.18,.034),vec3(1.,1.,.87),smoothstep(-.022,.016,r-.554));
          c=mix(c,stud,1.-smoothstep(.023-aa,.023+aa,pin));
        } else if(finish<4.5){
          float rim=smoothstep(.356,.501,r);
          // Curved glass. Let the reflected sky wrap around its edge
          // but leave the centre dark behind the raised letter.
          float sky=smoothstep(.17,.196,p.y+.66*p.x*p.x+.14*p.x*sun.x);
          float halo=1.-smoothstep(.006,.03,abs(r-.438));
          c=ink+paint*(.015+.16*rim*rim)+shine*(.023+.095*rim)*sky;
          c+=shine*(.09*glint*rim+.19*reflection*halo);
        } else {
          c=mix(vec3(.38,.094,.008),vec3(1.,.99,.88),key);
          c=mix(c,vec3(1.),smoothstep(.42,.69,n.z));
        }
        #else
        if(finish<.5) {
          c=ink+vec3(.014,.029,.081)*light*light;
        } else if(finish<2.5) {
          // Gem facets have a sharp lit bevel and a second, deeper
          // reflection below the hub. Keep coloured glass on every tooth.
          float bevel=step(1.5,finish);
          float facet=.46+.56*light+.63*top;
          c=paint*facet+vec3(.025,.006,.073)*(1.-top);
          c=mix(c,vec3(1.,1.,.94),bevel*(.047+.85*pow(light,4.)));
          float streak=p.x-.41*p.y-sweep;
          c+=vec3(.32,.46,.57)*(1.-smoothstep(.025,.16,abs(streak)));
        } else if(finish<3.5){
          float fire=.54+.37*sin(5.1*p.x+9.9*p.y+clock*1.7)+.25*light;
          c=mix(vec3(.83,.24,.011),vec3(1.,1.,.73),clamp(fire,0.,1.));
        } else if(finish<4.5){
          float edge=smoothstep(.26,.51,length(p.xy));
          float sky=smoothstep(.17,.19,p.y+.23*p.x*p.x);
          c=ink+paint*(.048+.26*edge*edge)+vec3(.035,.062,.14)*sky;
        } else {
          c=mix(vec3(.94,.52,.061),vec3(1.,1.,.954),smoothstep(.14,.59,n.z));
        }
        #endif
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}
