import * as T from 'three'
import type { Glasshouse } from '../cabin-glass'
import { fastNormals } from '../fast-normals'
import { free, type Linking } from './bench'
import { barCount, foremost, type CabinLight } from './material'
import { smears } from './smears'
import type { SunMap } from './sunlight'
import { mix, shell, type P, type Trim } from './trim'
import { water } from './water'
import type { SideGlass } from './side-glass'
import { spots, strokeTime, Weathering, type Weather } from './weathering'

// The windscreen. Its black rim is printed with fading dots, the top is
// tinted, the pad of the dash lies mirrored in it. The road leaves dust on it,
// a hard landing mud and the winter ice, until the wipers come. In rain the
// drops grow, run with the wind and make way for the blades: the shader knows
// for every point how long ago a blade went by, so nothing is stored.

/** Two arms that sweep together. Lengths in metres on the glass, angles in radians. */
const arms=[{x:-.385,y:-.012,long:.60},{x:.045,y:-.012,long:.55}] as const
// One stroke there and back takes as long as the wipers sound in rain-audio.
export const wiperPeriod=strokeTime
const from=.045, to=1.66, period=wiperPeriod

/** The pad under the glass, for what is mirrored in it: how high it lies, its rear edge, half its width, its paint, and the middle, half length and depth of the band of light on it. */
export interface Shelf { high:number, edge:number, half:number, paint:number, band?:[x:number,half:number,z:number],
  /** Rounded things that stand on it: middle, half sizes, paint. And the screen with the map. */
  things?:readonly (readonly [at:P, half:P, paint:number])[], screen?:{ mount:T.Object3D, wide:number, high:number, picture:T.Texture } }
const thingCount=3

const fragment=/* glsl */`
  #include <common>
  #include <lights_pars_begin>
  varying vec2 onGlass;
  varying vec3 seen, cabinPoint, cabinFace;
  uniform mat4 cabinFrame, cabinSunMap; uniform vec3 cabinSun;
  uniform vec4 cabinBars[${barCount}];
  uniform highp sampler2DShadow cabinShade;
  uniform sampler2D smeared;
  uniform vec2 pane;
  uniform vec4 blades[2];
  uniform vec4 rain;    // wet, seconds, speed, sweep phase or -1 at rest
  uniform vec4 grime;   // dust outside the arcs, dust inside them, ice, seconds since the blades set off
  uniform vec2 wind;    // how far the air has pushed the drops by now, and how fast it does
  uniform float rested; // seconds they lay still before that, or have lain by now
  uniform vec4 mud[${spots}];   // where, how big, 1 fresh .. 0 dry and gone
  uniform vec4 shelf; uniform vec3 shelfPaint;   // height, rear edge, half its width, where the warm air comes out
  uniform vec3 thingAt[${thingCount}], thingHalf[${thingCount}], thingPaint[${thingCount}];
  uniform mat4 screenFrame; uniform vec2 screenHalf; uniform sampler2D screenPicture;
  uniform vec3 band;    // the light on it that fills while the car slides: middle, half length, depth
  uniform vec2 mount;
  ${water}
  // Seconds since a blade passed, how far inside its arc the point lies, the ridge the blade leaves at the end of its reach,
  // and whether the point has been wiped since the blades set off.
  float swept(vec2 p, vec4 blade, out float inside, out float ridge, out float fresh) {
    vec2 d = p-blade.xy;
    float far = length(d), turn = (atan(d.y,d.x)-${from.toFixed(3)})/${(to-from).toFixed(3)};
    inside = smoothstep(0.,.012,blade.z-far)*smoothstep(0.,.012,far-blade.z*.20)*smoothstep(-.004,.012,turn)*smoothstep(1.004,.988,turn);
    float over = far-blade.z, past = (turn-1.)*far*${(to-from).toFixed(3)};
    ridge = max(smoothstep(.007,.002,abs(over-.003))*step(0.,turn)*step(turn,1.),smoothstep(.008,.002,abs(past-.004))*step(blade.z*.25,far)*step(far,blade.z));
    fresh = 0.;
    float at = acos(1.-2.*clamp(turn,0.,1.))/6.2831853, home = rested+at*${period.toFixed(2)};
    if (rain.w < 0.) return home;
    float since = min(fract(rain.w-at),fract(rain.w+at))*${period.toFixed(2)};
    // On the way up for the first time the blade has not been everywhere yet.
    fresh = step(since,grime.w);
    return fresh > .5 ? since : grime.w+home;
  }
  // A flake lands, stays a moment, and melts into a drop. x its white, yzw the drop as in beads.
  vec4 flake(vec2 p, float size, float seed, float dry) {
    vec2 cell = floor(p/size), r = hash2(cell+seed), at = (fract(p/size)-.5-(r-.5)*.5)*size;
    float beat = .10+.12*hash(cell+seed+5.), t = rain.y*beat+r.x, age = fract(t)/beat, luck = step(.52,hash(cell+floor(t)*7.3+seed));
    // The blade takes it along.
    if (luck < .5 || age > dry || age > 5.5) return vec4(0.);
    float far = length(at), a = atan(at.y,at.x)+r.y*6., big = mix(.0042,.0085,hash(cell+seed+2.)), melt = smoothstep(1.2,3.2,age);
    float arms = .52+.48*pow(abs(cos(a*3.)),3.), star = smoothstep(1.,.62,far/(big*arms))*(1.-melt)*smoothstep(0.,.06,age);
    float drop = smoothstep(1.,.78,far/(big*.62))*melt*smoothstep(5.5,4.4,age);
    return vec4(star,at/(big*.62),drop);
  }
  void main() {
    vec2 p = vec2((onGlass.x-.5)*pane.x,onGlass.y*pane.y);
    vec2 q = abs(vec2(p.x,p.y-pane.y*.5))-pane*.5+.045;
    float edge = .045-length(max(q,0.))-min(max(q.x,q.y),0.);
    vec3 eye = normalize(-seen);
    vec3 sky = vec3(.35), ground = vec3(.1), sun = vec3(0.); float glare = 0.;
    #if NUM_HEMI_LIGHTS > 0
      sky = hemisphereLights[0].skyColor*.3183; ground = hemisphereLights[0].groundColor*.3183;
    #endif
    #if NUM_DIR_LIGHTS > 0
      sun = directionalLights[0].color*.3183; glare = max(0.,dot(-eye,directionalLights[0].direction));
    #endif
    float in1, in2, r1, r2, f1, f2, t1 = swept(p,blades[0],in1,r1,f1), t2 = swept(p,blades[1],in2,r2,f2);
    float cleaned = max(in1,in2), wiped = max(in1*f1,in2*f2), dry = min(in1 > .5 ? t1 : 99.,in2 > .5 ? t2 : 99.);
    // Light added, and the share of the view that is held back.
    vec3 add = vec3(0.); float hold = 0.;
    vec4 stuck = texture2D(smeared,p*vec2(.98,1.96)+vec2(.5,.02));
    // Dust outside, wiped away in two clean arcs. It hardly shows until the sun stands behind it.
    float dust = mix(grime.x,mix(grime.y,.03,wiped),cleaned), film = stuck.g*(.35+1.1*stuck.g)*(.55+.9*smoothstep(.20,.0,edge)), towards = pow(glare,5.);
    // Along the ends of the arcs lies what the blades have pushed there.
    dust = max(dust,max(r1,r2)*(1.-cleaned)*min(1.,grime.x*1.5));
    vec3 earth = vec3(1.02,.94,.80);
    add += earth*film*dust*(sky*.085+sun*(.012+.46*towards));
    hold = max(hold,min(.55,film*dust*.34));
    // Inside: the arcs of a cloth and somebody's hand, seen only against the light.
    add += stuck.r*(sky*.010+sun*(.002+.16*pow(glare,9.)));
    // The pad of the dash lies in the glass, with the sun that falls on it and the band of light at its far end.
    {
      vec3 view = normalize(cabinPoint-(cabinFrame*vec4(cameraPosition,1.)).xyz), n = normalize(cabinFace);
      n *= -sign(dot(n,view));
      vec3 way = reflect(view,n);
      // Both faces of the glass give an image. A little more than the real thing: the cabin lies in the shade here.
      float bright = min(.17+.83*pow(1.-abs(dot(view,n)),5.),.26);
      if (way.y < -.02) {
        float away = (cabinPoint.y-shelf.x)/-way.y, on; vec3 hit = cabinPoint+way*away, up = vec3(0.,1.,0.);
        on = smoothstep(shelf.y+.02,shelf.y-.02,hit.z)*smoothstep(shelf.z+.02,shelf.z-.03,abs(hit.x));
        // The slots for the warm air by the foot of the glass.
        float slot = hit.z-shelf.w;
        vec3 paint = shelfPaint*(1.-.85*smoothstep(.024,.020,abs(slot))*smoothstep(shelf.z-.16,shelf.z-.17,abs(hit.x))*smoothstep(.25,.35,abs(fract(hit.x*62.)-.5)));
        for (int i = 0; i < ${thingCount}; i++) {
          vec3 o = (cabinPoint-thingAt[i])/thingHalf[i], w = way/thingHalf[i];
          float a = dot(w,w), b = dot(o,w), c = dot(o,o)-1., deep = b*b-a*c;
          if (deep <= 0.) continue;
          float at = (-b-sqrt(deep))/a;
          if (at < 0. || at > away) continue;
          away = at; hit = cabinPoint+way*at; up = normalize((hit-thingAt[i])/thingHalf[i]/thingHalf[i]); paint = thingPaint[i]; on = .7*smoothstep(0.,.55,-dot(up,way));
        }
        vec3 at = (cabinSunMap*vec4(hit+up*.01,1.)).xyz; at.z -= .006;
        float lit = texture(cabinShade,at)*max(0.,dot(up,cabinSun));
        vec3 seenThere = paint*(sky*(.35+.25*up.y)+sun*lit)*on;
        vec4 bar = cabinBars[1]; float aside = abs(hit.x-band.x);
        if (bar.a > .02 && aside < band.y*bar.a) seenThere += .8*bar.rgb*smoothstep(.010,.003,abs(hit.z-band.z-.05*aside));
        // The screen with the map glows into the glass after dark.
        if (screenHalf.x > 0.) {
          vec3 o = (screenFrame*vec4(cabinPoint,1.)).xyz, w = mat3(screenFrame)*way;
          vec2 s = (o.xy-w.xy*o.z/w.z)/screenHalf;
          if (o.z > 0. && w.z < 0. && max(abs(s.x),abs(s.y)) < 1.) seenThere = texture2D(screenPicture,s*.5+.5).rgb*.55;
        }
        add += bright*seenThere;
      }
    }
    float shade = smoothstep(pane.y-.135,pane.y-.020,p.y);
    add += shade*sky*vec3(.018,.040,.052); hold = max(hold,shade*.46);
    // Ice grows in from the rim, thickest in the lower corners. The heater keeps the middle free.
    if (grime.z > 0.) {
      vec2 low = vec2(pane.x*.5-abs(p.x),p.y);
      float reach = grime.z*(.052+.155*smoothstep(.46,.04,length(low))+.06*stuck.g), ice = smoothstep(reach,reach*.25,edge)*(1.-.88*cleaned*smoothstep(.02,.06,edge));
      ice *= smoothstep(.06,.55,stuck.b+ice*ice*.75);
      add = mix(add,(sky*vec3(.86,.96,1.08)+sun*(.16+.40*towards))*(.62+.50*stuck.b),ice*.85); hold = mix(hold,.96,ice*.78);
      vec4 f = flake(p,.052,3.,dry), g = flake(p+vec2(.021,.013),.071,19.,dry);
      if (g.x+g.w > f.x+f.w) f = g;
      add = mix(add,sky*vec3(1.15,1.22,1.30)+sun*.34,f.x*.90*grime.z); hold = mix(hold,.90,f.x*.85*grime.z);
      vec3 lens = mix(ground*.7+sun*.05,sky*1.2+sun*.12,smoothstep(-.6,.5,-f.z))+(sky+sun*.4)*smoothstep(.34,.12,length(f.yz-vec2(-.28,.36)));
      add = mix(add,lens,f.w*.7*grime.z); hold = mix(hold,.80,f.w*.7*grime.z);
    }
    if (rain.x > 0.) {
      // Fast air climbs the glass and parts in the middle.
      vec3 w = beads(p,.0125,dry,0.), w2 = beads(p+vec2(.0061,.0037),.0064,dry*.8,17.), run = runner(vec2(p.x-p.x*p.y*.55*smoothstep(12.,42.,rain.z),p.y),dry,wind.x,wind.y);
      if (w2.z*.7 > w.z) w = w2;
      if (run.z > w.z) w = run;
      w.z *= rain.x;
      add = mix(add,throughDrop(w.xy,sky,ground,sun),w.z*.86); hold = mix(hold,.94,w.z*.86);
      // Water stands in a thin line where the blades turn round.
      float brim = max(r1,r2)*(1.-cleaned)*rain.x*(.30+.70*stuck.g);
      add += sky*brim*.16; hold = max(hold,brim*.30);
      // Behind the drops a thin film softens the view until the next stroke.
      float mist = .045*smoothstep(.1,.9,min(dry,1.))*rain.x;
      add += sky*mist; hold = max(hold,mist);
    }
    // Mud: a wet heart, a ragged rim and what flew off it.
    for (int i = 0; i < ${spots}; i++) {
      vec4 m = mud[i];
      if (m.w <= 0.) continue;
      vec2 d = p-m.xy; float far = length(d);
      if (far > m.z*3.6) continue;
      // Several lumps that run together, and drops thrown off them, drawn out the way they flew.
      float seed = m.x*37.+m.y*91., lump = .36*m.z*m.z/max(1e-7,far*far), clod = 0.;
      for (int j = 1; j < 9; j++) {
        vec2 r = hash2(vec2(float(j)*3.1,seed)); float turn = r.x*6.2832, big = hash(vec2(seed,float(j)*5.7)); vec2 way = vec2(cos(turn),sin(turn));
        vec2 c = d-way*m.z*(.30+.55*r.y);
        if (j < 6) lump += m.z*m.z*(.03+.11*big*big)/max(1e-7,dot(c,c));
        c = d-way*m.z*(1.35+2.*r.y*r.y); c = vec2(dot(c,way)*mix(.35,.8,big),dot(c,vec2(-way.y,way.x)));
        clod = max(clod,smoothstep(1.,.7,length(c)/(m.z*(.05+.15*big*big))));
      }
      clod = max(clod,smoothstep(.95,1.25,lump+(stuck.g-.5)*.5));
      clod *= smoothstep(0.,.15,m.w)*step(wiped,.5);
      // Dry and pale where it lies thin, wet and dark in its heart.
      float thick = mix(1.25,.62,smoothstep(1.1,3.2,lump))*(.8+.4*stuck.g);
      add = mix(add,vec3(.23,.165,.105)*(sky*.34+sun*(.10+.35*towards))*thick,clod*.95); hold = mix(hold,.985,clod*.95);
    }
    // The printed rim, solid at the edge, then dots that shrink.
    vec2 patchy = abs(p-vec2(mount.x,pane.y))-vec2(.052,.088); float badge = -(length(max(patchy+.03,0.))+min(max(patchy.x,patchy.y)+.03,0.)-.03);
    float rim = min(edge,.013-badge);
    vec2 row = p/.0030; row.x += .5*mod(floor(row.y),2.);
    float dots = length(fract(row)-.5)*.0030, fine = fwidth(p.x)+fwidth(p.y);
    float size = mix(.0016,.0002,clamp((rim-.011)/.013,0.,1.)), printed = smoothstep(.0130,.0116,rim);
    float cover = 3.1416*size*size/(.0030*.0030);
    printed = max(printed,rim < .0245 ? mix(smoothstep(size+fine*.5,size-fine*.5,dots),cover,smoothstep(.0008,.0020,fine)) : 0.);
    add = mix(add,vec3(.004)+sky*.012,printed); hold = mix(hold,1.,printed);
    gl_FragColor = vec4(add,hold);
  }
`

/** The glass laid flat: metres across from its middle and up from its foot, and where a mirror sticks to it. */
export function layOf(h:Glasshouse, mirror:number) {
  const across=(v:number)=>{ let sum=0; for (let i=0;i<24;i++) sum+=dist(h.screen(-1,...h.pane(-1,i/24,v)),h.screen(-1,...h.pane(-1,(i+1)/24,v))); return sum }
  const wide=across(.35), tall=dist(h.screen(-1,...h.pane(-1,.5,0)),h.screen(-1,...h.pane(-1,.5,1)))
  return { wide, tall, mount:mirror/Math.abs(h.screen(-1,1,.8)[0])*wide*.5, put:(x:number,y:number,out:number)=>h.screen(-1,...h.pane(-1,x/wide+.5,y/tall),out) as P }
}

/** The solid heart of the black patch behind the mirror. What drifts past outside must not be drawn over it. */
export function patch(t:Trim, h:Glasshouse, mirror:number) {
  const {tall,mount,put}=layOf(h,mirror)
  t.sheet(shell(0x040405,.6),24,8,(u,v)=>{ const a=u*2*Math.PI, c=Math.cos(a), s=Math.sin(a), k=(1e-3+v)/Math.pow(c**6+s**6,1/6); return put(mount+c*k*.050,Math.min(tall,tall-.036+s*k*.050),.0045) },{to:[0,0,1],shade:()=>.6})
}

/** What stands on the dash, as the shader looks for it. */
function mirrored({things=[],screen}:Shelf) {
  const at:T.Vector3[]=[], half:T.Vector3[]=[], paint:T.Color[]=[], frame=new T.Matrix4(), size=new T.Vector2()
  for (let i=0;i<thingCount;i++) {
    const [p,h,c]=things[i] ?? [[0,-9,0],[.01,.01,.01],0]
    at.push(new T.Vector3(...p)); half.push(new T.Vector3(...h)); paint.push(new T.Color(c))
  }
  if (screen) {
    screen.mount.updateMatrix()
    frame.copy(screen.mount.matrix).invert()
    size.set(screen.wide/2,screen.high/2)
  }
  return { thingAt:{value:at}, thingHalf:{value:half}, thingPaint:{value:paint}, screenFrame:{value:frame}, screenHalf:{value:size}, screenPicture:{value:screen?.picture ?? null} }
}

export class Windscreen {
  readonly root=new T.Group()
  private readonly material:T.ShaderMaterial
  readonly weathering:Weathering
  /** The windows in the doors get wet with it. */
  sides?:SideGlass
  private readonly rain=new T.Vector4(0,0,0,-1)
  private readonly grime=new T.Vector4()
  private readonly pane:T.Vector2
  private readonly blades:T.Mesh[]=[]
  private readonly glass:T.Mesh
  private readonly put:(x:number,y:number,out:number)=>P

  constructor(h:Glasshouse, black:T.Material, mirror:number, light:CabinLight, sun:SunMap, shelf:Shelf) {
    const {wide,tall,mount,put}=layOf(h,mirror)
    this.pane=new T.Vector2(wide,tall)
    this.put=put
    const g=new T.PlaneGeometry(1,1,44,18), at=g.attributes.position, uv=g.attributes.uv
    for (let i=0;i<at.count;i++) at.setXYZ(i,...h.screen(-1,...h.pane(-1,uv.getX(i),uv.getY(i)),.0035))
    // The wide end of a small car's glass still leaves room for both arms.
    const fit=wide/1.36
    this.material=new T.ShaderMaterial({
      name:'Cockpit windscreen', transparent:true, premultipliedAlpha:true, depthWrite:false, side:T.DoubleSide, lights:true,
      uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,{ rain:{value:null}, pane:{value:null}, blades:{value:null}, mount:{value:new T.Vector2()} }]),
      vertexShader:`varying vec2 onGlass; varying vec3 seen, cabinPoint, cabinFace;
        void main() { onGlass = uv; cabinPoint = position; cabinFace = normal; vec4 at = modelViewMatrix*vec4(position,1.); seen = at.xyz; gl_Position = projectionMatrix*at; ${foremost} }`,
      fragmentShader:fragment,
    })
    fastNormals(g)
    const foot=h.screen(-1,...h.pane(-1,.5,0),0)
    Object.assign(this.material.uniforms,{ cabinFrame:light.frame, cabinSun:light.sun, cabinBars:light.bars, cabinSunMap:sun.frame, cabinShade:sun.map, smeared:{value:smears()}, grime:{value:this.grime}, shelf:{value:new T.Vector4(shelf.high,shelf.edge,shelf.half,foot[2]+.055)},
      ...mirrored(shelf), band:{value:new T.Vector3(...shelf.band ?? [0,0,0])}, rested:{value:99}, wind:{value:new T.Vector2()}, shelfPaint:{value:new T.Color(shelf.paint)} })
    this.material.uniforms.rain.value=this.rain
    this.material.uniforms.pane.value=this.pane
    this.material.uniforms.mount.value.set(mount,0)
    this.material.uniforms.blades.value=arms.map(a=>new T.Vector4(a.x*fit,a.y,a.long*Math.min(1,fit)*Math.min(1,tall/.66),0))
    const blades=this.material.uniforms.blades.value as T.Vector4[]
    this.weathering=new Weathering(wide,tall,(x,y)=>blades.some(b=>{ const far=Math.hypot(x-b.x,y-b.y), a=Math.atan2(y-b.y,x-b.x); return far<b.z && far>b.z*.2 && a>from && a<to }))
    this.material.uniforms.mud={value:this.weathering.mud}
    this.glass=new T.Mesh(g,this.material)
    this.glass.name='Cockpit windscreen'
    this.glass.frustumCulled=false
    this.glass.renderOrder=60
    this.root.add(this.glass)
    for (let i=0;i<arms.length;i++) {
      const mesh=new T.Mesh(bladeGeometry(),black)
      mesh.name='Cockpit wiper'
      mesh.frustumCulled=false
      this.root.add(mesh)
      this.blades.push(mesh)
    }
    this.sweep(from)
  }

  reset() {
    this.weathering.reset()
    this.sweep(from)
  }

  update(dt:number, w:Weather) {
    const s=this.weathering, before=s.phase
    s.update(dt,w)
    this.rain.set(w.wet,w.time,w.speed,s.phase)
    this.grime.set(s.outside,s.inside,s.ice,s.since)
    this.material.uniforms.rested.value=s.rested
    const wind=this.material.uniforms.wind.value as T.Vector2
    wind.y=mix(-.05,.34,T.MathUtils.smoothstep(w.speed,6,34))
    wind.x+=wind.y*dt
    this.sides?.update(dt,w)
    // The last stroke runs home before the arms rest.
    if (before>=0 || s.phase>=0) this.sweep(from+(to-from)*(.5-.5*Math.cos(2*Math.PI*Math.max(0,s.phase))))
  }

  /** Lay both blades along the glass. */
  private sweep(angle:number) {
    const list=this.material.uniforms.blades.value as T.Vector4[]
    this.blades.forEach((mesh,i)=>{
      const {x,y,z:long}=list[i], at=mesh.geometry.attributes.position as T.BufferAttribute, normal=mesh.geometry.attributes.normal as T.BufferAttribute
      const c=Math.cos(angle), s=Math.sin(angle)
      let n=0
      // The rubber blade first, then the arm above it.
      for (const [a,b,half,low,high,taper] of [[.20,1,.0042,.006,.020,.55],[-.02,.62,.0062,.022,.031,.62]] as const) for (let k=0;k<=segments;k++) {
        const share=k/segments, r=long*mix(a,b,share), w=half*mix(1,taper,Math.abs(2*share-1)**2)
        for (const [side,out] of [[-1,low],[-1,high],[1,high],[1,low]]) {
          const q=this.put(x+c*r-s*w*side,y+s*r+c*w*side,.004+out)
          at.setXYZ(n,...q)
          normal.setXYZ(n,-s*side*.8,c*side*.8,out===high ? -.6 : .6)
          n++
        }
      }
      at.needsUpdate=normal.needsUpdate=true
    })
  }

  dispose(programs?:Linking) {
    this.glass.geometry.dispose()
    free(this.material,programs)
    for (const mesh of this.blades) mesh.geometry.dispose()
  }
}

const segments=12
const dist=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
function bladeGeometry() {
  const count=2*4*(segments+1), g=new T.BufferGeometry(), index:number[]=[]
  for (const name of ['position','normal']) {
    const a=new T.BufferAttribute(new Float32Array(count*3),3)
    a.setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,a)
  }
  const paint=new Float32Array(count*3).fill(.006), trim=new Float32Array(count*4)
  for (let i=0;i<count;i++) trim.set([.96,0,0,1],4*i)
  const place=new Float32Array(2*count)
  for (let i=0;i<count;i++) place.set([-1,1],2*i)
  g.setAttribute('color',new T.BufferAttribute(paint,3))
  g.setAttribute('trim',new T.BufferAttribute(trim,4))
  g.setAttribute('skin',new T.BufferAttribute(new Float32Array(4*count),4))
  g.setAttribute('place',new T.BufferAttribute(place,2))
  for (let part=0;part<2;part++) for (let k=0;k<segments;k++) for (let e=0;e<4;e++) {
    const a=part*4*(segments+1)+4*k+e, b=part*4*(segments+1)+4*k+(e+1)%4, c=a+4, d=b+4
    index.push(a,b,c,b,d,c)
  }
  g.setIndex(index)
  return g
}
