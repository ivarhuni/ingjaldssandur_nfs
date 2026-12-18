import * as T from 'three'
import type { Kit } from './index'

// The centre stays almost clear. Two broken latitude lines, glints and
// the silhouette all live on one transparent shell, without a texture.
export const glass = new T.ShaderMaterial({
  name:'Guard bubble', transparent:true, depthWrite:false, toneMapped:false,
  vertexShader:`
    varying vec3 p,n,eye;
    varying float shimmer;
    void main() {
      p=position;
      shimmer=0.;
      #ifdef USE_INSTANCING_COLOR
        shimmer=instanceColor.r;
      #endif
      vec4 v=vec4(p,1.);
      vec3 dir=normal;
      #ifdef USE_INSTANCING
        mat3 m=mat3(instanceMatrix);
        dir=m*(dir/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
        v=instanceMatrix*v;
      #endif
      n=normalMatrix*dir;
      vec4 view=modelViewMatrix*v;
      eye=-view.xyz;
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:`
    varying vec3 p,n,eye;
    varying float shimmer;
    void main() {
      vec3 N=normalize(n);
      float edge=1.-clamp(dot(N,normalize(eye)),0.,1.);
      float latitude=abs(abs(p.y+.025)-.047);
      float equator=(1.-smoothstep(.004,.016,latitude))*smoothstep(.12,.32,cos(atan(p.z,p.x)*12.+shimmer));
      float shine=smoothstep(.979,.989,dot(N,normalize(vec3(-.59,.67,.42))));
      float rim=smoothstep(.42,.85,edge);
      vec3 c=mix(vec3(.015,.38,1.),vec3(.13,1.,1.),rim+equator*.38);
      c=mix(c,vec3(1.),max(shine,smoothstep(.8,.98,edge))+.12*rim*(.5+.5*sin(shimmer)));
      float clearView=1.-smoothstep(.12,.45,p.y)*(.96-.49*abs(p.x));
      gl_FragColor=vec4(c,(.045+.68*rim+.42*equator+.36*shine)*clearView*smoothstep(.35,1.4,eye.z));
      #include <colorspace_fragment>
    }`
})

export function shield(k:Kit) {
  const { ink, trim, cyan, blue, white } = k
  const left=k.unit('left')
  k.part('Crest plinth',left,()=>{
    k.box(ink,[0,.046,0],[.49,.092,.34])
    k.turn([0,0,0],'y',12,[
      [.061,0],[.061,.272,ink],[.093,.308,blue],[.121,.308,cyan],[.15,.273,ink],[.15,0,blue],
    ])
  },0,0,0)
  const crest=k.part('Guard crest',left,()=>{
    // Fold two planes of enamel into a heraldic point with a deep rim.
    const outline = [[0,.43],[-.418,.317],[-.385,-.052],[-.273,-.249],
      [0,-.448],[.273,-.249],[.385,-.052],[.418,.317]]
    const edge = (i:number,s:number,z:number):[number,number,number] => {
      const [x,y]=outline[i%outline.length]
      return [x*s,y*s,z]
    }
    for (let i=0;i<outline.length;i++) {
      const j=i+1
      k.face(ink,edge(i,1,-.086),edge(j,1,-.086),edge(j,1,.086),edge(i,1,.086))
      for (const s of [-1,1]) {
        const a=s>0?i:j,b=s>0?j:i
        k.face(trim,edge(a,1,s*.086),edge(b,1,s*.086),edge(b,.835,s*.127),edge(a,.835,s*.127))
        k.face(ink,edge(a,.835,s*.127),edge(b,.835,s*.127),edge(b,.748,s*.141),edge(a,.748,s*.141))
        k.face(a<4?cyan:blue,edge(a,.748,s*.141),edge(b,.748,s*.141),[0,.045,s*.221])
      }
    }
    for (const s of [-1,1]) k.box(white,[s*.098,-.007,0],[.077,.325,.456],s*-.65)
  },0,.435,0)
  crest.scale.set(.715,.84,.715)
  const bubble=k.anchors.bubble=k.add('Bubble',k.root,()=>new T.SphereGeometry(1,16,10),glass)
  bubble.visible=false
  bubble.userData.shimmer=0
  k.animate=(seconds,fire=0)=>{
    crest.rotation.y=Math.sin(1.4*seconds)*25*Math.PI/180
    bubble.visible=fire>0
    bubble.userData.shimmer=seconds*4.8
  }
}
