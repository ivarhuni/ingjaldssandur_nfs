import * as T from 'three'
import type { Kit, Part } from './index'
import { arc, Forge, type Cut } from './forge'
import { band, cradle, gauge, handle, needle, reading, shoe } from './fittings'
import { stock as s } from './paints'
import { openness } from './stagecraft'

// A soap bubble blown round a car: nearly nothing in the middle, a thin skin
// of colours at its edge, and two small windows of sky in it.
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
      float shine=smoothstep(.985,.993,dot(N,normalize(vec3(-.59,.67,.42))))+.45*smoothstep(.992,.997,dot(N,normalize(vec3(.52,.30,.72))));
      float rim=smoothstep(.50,.97,edge);
      // The skin is thinner at the top and it drains and swirls.
      float skin=edge*2.6+p.y*.8+.22*sin(p.x*5.+shimmer*.7)+.18*sin(p.z*6.3-shimmer*.5+p.y*4.);
      vec3 film=.5+.5*cos(6.2832*(skin+vec3(.02,.36,.68)));
      vec3 c=mix(vec3(.05,.62,.80),vec3(.26,.95,1.),rim);
      c=mix(c,c*(.55+.9*film),.55);
      c=mix(c,vec3(1.),max(min(shine,1.),smoothstep(.90,1.,edge)*.7));
      float clearView=1.-smoothstep(.12,.45,p.y)*(.96-.49*abs(p.x));
      gl_FragColor=vec4(c,(.022+.07*edge+.52*rim*rim+.5*min(shine,1.))*clearView*smoothstep(.35,1.4,eye.z));
      #include <colorspace_fragment>
    }`
})

const plates=8
export function shield(k:Kit) {
  const left=k.unit('left'), right=k.unit('right')
  // A shield of eight plates round a brass boss. It lies flat until it is
  // needed; then it opens like a flower and the boss lights up.
  k.make('Guard shoe',left,f=>{
    shoe(f,.30,.42)
    f.at([0,.024,0],()=>f.turn([[0,.100],[.012,.100,s.ink],[.020,.080,s.ink],[.036,.070,s.steel],[.036,0,s.steel]]),[-Math.PI/2,0,0])
    if(f.near)f.at([.096,.0265,.165],()=>f.serial(.060,.034,s.brass,s.ink,s.steel),[-Math.PI/2,0,0])
  })
  const head=new T.Group()
  left.add(head)
  k.make('Guard boss',head,f=>f.at([0,0,0],()=>{
    f.turn([[-.022,0],[-.022,.060,s.steel],[.010,.066,s.steel],[.010,.074,s.brass],[.026,.074,s.brass],[.034,.066,s.brass],[.034,.054,s.brass],[.022,.050,s.dark]])
    f.at([0,0,.020],()=>f.turn([[0,.052],...arc(-.028,0,.060,1.05,0,f.near ? 6 : 2,s.glass)],{wear:0}))
    if(f.near)f.around(8,()=>f.facing([.070,0,.026],[0,0,1],()=>f.rivet(.0050,s.steel)))
  },[-Math.PI/2,0,0]))
  const lamp=k.anchors.lamp=k.make('Guard lamp',head,f=>f.at([0,0,0],()=>f.turn([[0,.050],...arc(-.024,0,.058,1.05,0,f.near ? 6 : 2,s.ice)],{wear:0}),[-Math.PI/2,0,0]),[0,.024,0],true)
  const leaves:Part[]=[]
  for(let i=0;i<plates;i++){
    const ray=new T.Group()
    ray.rotation.y=i*2*Math.PI/plates
    head.add(ray)
    leaves.push(k.make('Guard plate',ray,f=>{
      // A curved leaf of enamelled steel with a bright rolled rim, overlapping the next.
      const w=Math.PI/plates*1.10, n=f.near ? 5 : 2, rows=f.near ? 6 : 2, at=(t:number,u:number):readonly [readonly [number,number,number],readonly [number,number,number]]=>{
        const r=.066+.142*t, a=(u-.5)*2*w*(1-.35*t*t*Math.abs(2*u-1)), h=.022*Math.sin(t*1.9)+.010*(u-.5)
        const slope=.022*1.9*Math.cos(t*1.9)/.142, l=Math.hypot(1,slope)
        return [[r*Math.cos(a)-.062,h,r*Math.sin(a)],[-slope/l*Math.cos(a),1/l,-slope/l*Math.sin(a)]]
      }
      f.sign([[0,0],[1,0],[1,1],[0,1]],(u,v)=>at(u,v),s.guard,rows,n)
      f.sign([[0,0],[1,0],[1,1],[0,1]],(u,v)=>{const [p,q]=at(u,v);return [[p[0],p[1]-.006,p[2]],[-q[0],-q[1],-q[2]]]},s.steel,rows,n)
      if(!f.near)return
      const rim=[...Array.from({length:7},(_,i)=>at(i/6,0)[0]),...Array.from({length:6},(_,i)=>at(1,(i+1)/6)[0]),...Array.from({length:6},(_,i)=>at(1-(i+1)/6,1)[0])]
      f.tube(rim.map(p=>[p[0],p[1]-.003,p[2]] as const),.0045,s.bright,{sides:6})
      f.sign([[.44,.30],[.80,.44],[.80,.56],[.44,.70]],(u,v)=>{const [p,q]=at(u,v);return [[p[0],p[1]+.0012,p[2]],q]},s.cream,3,2)
      for(const t of [.16,.30])f.facing([at(t,.5)[0][0],at(t,.5)[0][1],0],[0,1,0],()=>f.rivet(.0062,s.steel))
    },[.062,.004,0],true))
  }
  // The air for it comes out of a milk can.
  k.make('Air can',right,f=>{
    shoe(f,.235,.56)
    const y=.142
    cradle(f,-.120,y,.098,.066,s.ink,.018)
    cradle(f,.150,y,.098,.066,s.ink,.018)
    f.at([0,y,0],()=>{
      const n=f.near ? 5 : 2, neck:Cut[]=Array.from({length:n+1},(_,i)=>{const t=i/n;return [.225+.070*t,.098-.044*(t*t*(3-2*t)),s.dairy]})
      f.turn([[-.270,0],[-.270,.084,s.dairy],...arc(-.258,.086,.012,Math.PI,Math.PI/2,3,s.dairy),[-.180,.098,s.dairy],[-.176,.1005,s.guard],[-.060,.1005,s.guard],[-.056,.098,s.guard],[.040,.098,s.dairy],[.044,.1005,s.guard],[.080,.1005,s.guard],[.084,.098,s.guard],...neck,
        [.318,.054,s.dairy],[.318,.066,s.brass],[.340,.066,s.brass],[.348,.056,s.brass],[.348,0,s.brass]],{wear:.7})
      band(f,-.215,.098,.8)
      band(f,.185,.098,.8)
      if(f.near){
        f.stencil('4',.070,Forge.round(.1006,Math.PI/2,-.118),s.cream)
        f.at([0,.112,-.005],()=>handle(f,.010,.16,s.brass))
        for(const z of [-.075,.070])f.rod([0,.094,z],[0,.112,z],.0055,s.steel)
        f.facing([0,.030,.348],[0,0,1],()=>f.gland(.012,s.steel,s.brass))
      }
    })
    f.at([.052,y+.098,.262],()=>gauge(f,.032,s.guard),[-.35,0,0])
    f.rod([.038,y+.045,.262],[.050,y+.094,.256],.0070,s.brass)
  })
  const hand=k.make('Air needle',right,f=>needle(f,.032),[.052,.240,.262],true)
  k.links.push({from:[-.52,.050,.05],to:[.55,.060,.05],r:.0125,paint:s.braid})
  const bubble=k.anchors.bubble=k.add('Bubble',k.root,()=>new T.SphereGeometry(1,k.fine ? 40 : 22,k.fine ? 24 : 13),glass)
  bubble.visible=false
  bubble.userData.shimmer=0
  k.animate=(seconds,fire=0)=>{
    const open=openness(k.act,fire)
    head.position.y=.072+.105*open
    head.rotation.set(0,seconds*(.12+fire*1.1),0)
    for(let i=0;i<plates;i++)leaves[i].rotation.set(0,0,-.10+(.92+.03*Math.sin(seconds*5+i))*open)
    lamp.visible=open>.35
    lamp.scale.setScalar(1+.05*Math.sin(seconds*11))
    hand.rotation.set(-.35,0,0)
    hand.rotateZ(reading(.86-.55*open+.015*Math.sin(seconds*6)))
    bubble.visible=fire>0
    bubble.userData.shimmer=seconds*4.8
  }
  k.animate(0)
}
