import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'

// Each object fits in one instanced draw. Bake ambient occlusion and cool
// edge light into the castings, independent of headlight and shadow tiers.
function enamel(g:T.BufferGeometry,hex:number) {
  const n=g.getAttribute('normal'),base=new T.Color(hex)
  const rgb=new T.BufferAttribute(new Float32Array(n.count*3),3)
  for(let i=0;i<n.count;i++){
    const k=.72+.29*n.getY(i)-.14*n.getX(i)+.18*Math.abs(n.getZ(i))
    rgb.setXYZ(i,base.r*k,base.g*k,base.b*k)
  }
  g.setAttribute('color',rgb)
  return g.index ? g.toNonIndexed() : g
}
const tau=2*Math.PI

// High shares one program for the rolling tools and parcels. The local coordinates
// keep the grain on the object, while the light stays above the road.
const enum Surface { Film, Tape, Straw, Rubber, Bead, Tread, Paper, Ribbon }
function lacquer(g:T.BufferGeometry,hex:number,surface:Surface) {
  const count=g.getAttribute('position').count,base=new T.Color(hex)
  const rgb=new T.BufferAttribute(new Float32Array(count*3),3)
  for(let i=0;i<count;i++)rgb.setXYZ(i,base.r,base.g,base.b)
  g.setAttribute('color',rgb)
  g.setAttribute('surface',new T.Uint8BufferAttribute(new Uint8Array(count).fill(surface),1))
  return g.index?g.toNonIndexed():g
}

export function toolFinish(track:Track,light:SkyLight) {
  const sunlight=light==='aurora'?.49:light==='rain'?.72:light==='sunset'?.84:1
  return new T.ShaderMaterial({
    vertexColors:true,toneMapped:false,
    uniforms:{sunlight:{value:sunlight},direction:{value:skyDirection(track,light)}},
    vertexShader:/* glsl */`
      attribute float surface;
      varying vec3 p,n,base;
      varying float coat,small;
      void main(){
        p=position;
        n=mat3(instanceMatrix)*normal;
        base=color;
        coat=surface;
        // Project a 1.44 m roll once around its centre. A common fade for
        // every facet prevents the spiral and shoulder pulsing as it rolls.
        float depth=-(modelViewMatrix*instanceMatrix[3]).z;
        float height=.72*projectionMatrix[1][1]/max(depth,.01);
        small=1.-smoothstep(.031,.065,height);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec3 p,n,base;
      varying float coat,small;
      uniform float sunlight;
      uniform vec3 direction;
      void main(){
        vec3 normal=normalize(n);
        float top=.5+.5*normal.y;
        float key=clamp(.5+.27*normal.y+.37*dot(normal,direction),0.,1.);
        float shine=pow(key,12.);
        float r=length(p.yz);
        vec3 lit=mix(vec3(.24,.35,.52),vec3(1.02,.97,.86),key);
        vec3 c=base*lit*(.54+.46*top)*sunlight;
        if(coat<1.5){
          // Overlapping silage wrap, broken by a reflective turquoise tie.
          float fold=p.x*86.+.8*p.z+1.6*sin(p.y*7.+p.x*4.);
          float film=1.-smoothstep(.55,2.4,fwidth(fold));
          // Keep the white wrap and rolled lip distinct from blue snow
          // even when the moon is on the far side of the bale.
          float rim=smoothstep(.661,.71,abs(p.x));
          c+=base*((.09+.21*(1.-sunlight))*(.54+.46*top)+.34*rim);
          c*=1.-film*.095*(.5+.5*cos(fold));
          c+=vec3(.33,.42,.51)*shine*sunlight;
          if(coat>.5)c+=base*.36;
          c=mix(c,base*vec3(1.,.995,.942),small);
        }else if(coat<2.5){
          // Wound fibres and pale cut ends. Fade the grain at a distance
          // so the whole spiral still reads from the next bend.
          float fibre=r*252.+2.1*sin(18.*p.y+8.*p.z);
          float closeUp=1.-smoothstep(.7,2.66,fwidth(fibre));
          c=base*(.32+.67*key+.27*sunlight);
          c*=1.+.24*closeUp*sin(fibre);
          c+=vec3(.31,.21,.08)*shine;
          c=mix(c,base,small);
        }else if(coat<3.5){
          float band=abs(abs(r-.485)-.052);
          float aa=clamp(.5*fwidth(r),.003,.043);
          float ridge=1.-smoothstep(.006-aa,.006+aa,band);
          c+=vec3(.062,.084,.124)*(.96*ridge+.66*shine)*(.48+.52*top);
        }else if(coat<4.5){
          c+=base*.72+vec3(.64,.35,.14)*shine;
        }else if(coat<5.5){
          c+=base*.32+vec3(.082,.096,.149)*shine;
        }else{
          // Keep the paper bright in moonlight. Only the satin bow and
          // bands pick up a long, warm highlight on their folded edges.
          float satin=step(6.5,coat);
          c+=base*(.34+.26*key+.22*satin);
          c+=vec3(1.,.87,.58)*(.055*shine+.34*satin*pow(key,6.));
          c=mix(c,base,small*.76);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function hayRoll(polished=false) {
  const paint=polished?lacquer:enamel
  // The rounded shoulders and overlapping white film match the silage
  // rolls in the fields. Leave the two cut ends open to show wound straw.
  const profile=[[-.71,.538],[-.65,.628],[-.57,.692],[-.42,.724],
    [.42,.724],[.57,.692],[.65,.628],[.71,.538]]
  const skin=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),24).rotateZ(-Math.PI/2)
  const parts=[paint(skin,0xfdfef3,Surface.Film)]
  for(const x of [-.38,-.19,0,.19,.38]) {
    const marker=x===0
    parts.push(paint(new T.CylinderGeometry(.728,.729,marker?.084:.017,24,1,true)
      .rotateZ(Math.PI/2).rotateY(-.036).translate(x,0,0),marker?0x149eab:0xc1c9ca,marker?Surface.Tape:Surface.Film))
  }
  const stalks=[]
  for(let i=0;i<=56;i++){
    const a=i*tau/19,r=.031+i*.0087
    stalks.push(new T.Vector3(.717,r*Math.sin(a),r*Math.cos(a)))
  }
  const spiral=new T.TubeGeometry(new T.CatmullRomCurve3(stalks),56,.052,5,false)
  for(const s of [-1,1]) {
    parts.push(paint(new T.CylinderGeometry(.574,.574,.052,24).rotateZ(Math.PI/2).translate(s*.684,0,0),0x9f561b,Surface.Straw))
    parts.push(paint(new T.TorusGeometry(.556,.034,5,24).rotateY(Math.PI/2).translate(s*.704,0,0),0xfffbea,Surface.Film))
    parts.push(paint(spiral.clone().rotateY(s>0?0:Math.PI),0xffdc76,Surface.Straw))
  }
  return mergeGeometries(parts)
}

export function rallyTyre(polished=false) {
  const paint=polished?lacquer:enamel
  const parts=[paint(new T.TorusGeometry(.49,.193,10,28).rotateY(Math.PI/2),0x161c29,Surface.Rubber)]
  for(const s of [-1,1]){
    parts.push(paint(new T.TorusGeometry(.393,.04,7,24).rotateY(Math.PI/2).translate(.176*s,0,0),0xff6431,Surface.Bead))
    for(let i=0;i<19;i++) parts.push(paint(new T.BoxGeometry(.264,.079,.122)
      .rotateY(s*.42).translate(s*.126,.669,0).rotateX(i*tau/19),i%5===0?0xf69135:0x334050,Surface.Tread))
  }
  return mergeGeometries(parts)
}

// One solid, instanced parcel. Model the hollow loops and overhanging lid
// so the bow is recognisable from the side and from a low bumper camera.
export function wrappedParcel(polished=false) {
  const paint=polished?lacquer:enamel
  const parts:T.BufferGeometry[]=[]
  const ribbon=0xffbc23,edge=0xffef91
  function box(w:number,h:number,d:number,y:number,tint:number,satin=false,radius=0) {
    const g=radius?new RoundedBoxGeometry(w,h,d,1,radius):new T.BoxGeometry(w,h,d)
    parts.push(paint(g.translate(0,y,0),tint,satin?Surface.Ribbon:Surface.Paper))
  }
  box(1.34,.93,1.34,.465,0xe31843,false,.054)
  box(1.36,.058,1.36,.899,0x8a1231)
  box(1.43,.278,1.43,1.059,0xff3545,false,.045)
  // Raised bands follow both steps of the box. A narrow selvedge stays
  // pale at grazing angles and the cross on top has a single upper fold.
  for(const [span,h,y] of [[1.36,.93,.473],[1.441,.294,1.066]]){
    box(.292,h,span,y,edge,true)
    box(.23,h+.005,span+.008,y,ribbon,true)
    box(span,h+.011,.292,y,edge,true)
    box(span+.008,h+.016,.23,y,ribbon,true)
  }
  for(let i=0;i<4;i++){
    for(const side of [-1,1]){
      const star=new T.PlaneGeometry(.15,.15).rotateZ(Math.PI/4).scale(1,1.4,1)
        .translate(side*.41,.48,.674).rotateY(i*Math.PI*.5)
      parts.push(paint(star,edge,Surface.Ribbon))
    }
  }
  const loop=new T.Shape()
  loop.moveTo(.02,.035)
  loop.bezierCurveTo(.31,.68,.72,.48,.589,.186)
  loop.bezierCurveTo(.515,.012,.235,-.018,.02,.035)
  const hollow=new T.Path()
  hollow.moveTo(.15,.11)
  hollow.bezierCurveTo(.39,.5,.59,.377,.499,.23)
  hollow.bezierCurveTo(.435,.118,.265,.083,.15,.11)
  loop.holes.push(hollow)
  for(const side of [-1,1]){
    const bow=new T.ExtrudeGeometry(loop,{depth:.194,curveSegments:8,bevelSegments:1,bevelThickness:.012,bevelSize:.012})
      .translate(0,1.211,-.097).rotateY(side===1?-.16:Math.PI+.16)
    parts.push(paint(bow,ribbon,Surface.Ribbon))
  }
  box(.291,.226,.334,1.349,edge,true,.079)
  return mergeGeometries(parts)
}
