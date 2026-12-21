import * as T from 'three'
import type { FieldContext } from '../field'
import { FarmKit, type Frame } from '../farm-kit'
import { parcels } from '../farm-parcels'
import { findSigns } from '../neon-scene'
import { road624 } from '../road-624'
import { hash, wornGround } from './hall-day-set'
import { Glows } from './night-lights'

// Ástún at the end of a day: Gummi's workshop with its door open, the light
// from inside on the gravel, the spanner on the roof and the ridge behind.
// The barn, the house and the sign belong to the world.
const smooth=T.MathUtils.smoothstep

export interface AstunSet {
  root:T.Group
  /** The workshop's own frame: x to the right of somebody who faces the door, z out of it, y above the yard. */
  at(x:number,y:number,z:number):T.Vector3
  /** Which way the door faces, clockwise from north. */
  yaw:number
  /** Where the spanner turns. */
  sign:T.Vector3
  /** Everything for scene time t. night 0 is dusk, 1 is the middle of the night. */
  frame(t:number,night?:number):void
}

export function astunWorkshop(ctx:FieldContext):AstunSet {
  const root=new T.Group()
  root.name='Ástún · verkstæðið'
  const [,lat,lon,bearing,,d]=parcels.find(([id])=>id==='astunBarn')!
  const x=(lon-road624.lon)*45400, z=(road624.lat-lat)*111500
  const kit=new FarmKit(ctx.ground,ctx.light), p=kit.world.ground(x,z,(180-bearing)*Math.PI/180)
  p.origin.y=Math.max(...[-1,0,1].map(s=>{const q=p.point(s*3,0,d/2);return ctx.ground(q.x,q.z)}))
  const front=p.at(0,0,d/2), at=(a:number,b:number,c:number)=>front.point(a,b,c)
  // The door stands open: two dark red leaves folded back on the wall and a
  // lit room painted into the opening, deep enough to look into at dusk.
  const wide=3.1, high=2.62, door=0x7a2a24, room=front.at(0,0,.21)
  const lit=new T.Mesh(new T.PlaneGeometry(wide,high,14,12),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const g=lit.geometry, warm=new T.Color(0xffc877), deep=new T.Color(0x6b3516), dusk=new T.Color(0x2a1710), c=new T.Color(), colour:number[]=[]
  for(let i=0;i<g.attributes.position.count;i++) {
    const u=g.attributes.position.getX(i)/wide*2, v=g.attributes.position.getY(i)/high+.5
    const lamp=Math.exp(-((u-.12)**2*2.2+(v-.82)**2*4.4)), floor=smooth(v,.34,0)*.5*Math.exp(-u*u*1.4)
    c.lerpColors(dusk,deep,Math.min(1,.35+.9*lamp+floor)).lerp(warm,Math.min(.92,1.05*lamp**1.6+.4*floor))
    colour.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  lit.name='Verkstæðið · ljós inni'
  lit.position.copy(room.point(0,high/2,0))
  lit.rotation.y=front.yaw
  root.add(lit)
  const sill=(f:Frame,hex:number,...box:[number,number,number,number,number,number])=>f.box(hex,...box)
  for(const s of [-1,1]) {
    sill(room,0xe7e2d2,s*(wide/2+.07),high/2,.02,.15,high+.1,.12)
    // A leaf, planked, with its brace, turned out to a right angle.
    const leaf=room.at(s*(wide/2+.13),0,.02,s*1.16)
    sill(leaf,door,s*.78,high/2,.05,1.5,high-.08,.06)
    for(let i=0;i<5;i++)sill(leaf,0x662019,s*(.18+i*.3),high/2,.083,.02,high-.12,.012)
    leaf.beam(0x8d3a31,[s*.12,.35,.095],[s*1.44,high-.35,.095],.1,.03)
    for(const y of [.32,high-.32])sill(leaf,0x8d3a31,s*.78,y,.095,1.44,.11,.03)
  }
  sill(room,0xe7e2d2,0,high+.07,.02,wide+.3,.15,.12)
  // What is in there, black against the lamp: a bench with a vice, an engine
  // on its hoist, tyres, a wall of spanners.
  const ink=0x120c0a, half=0x2f1a10
  sill(room,ink,-.98,.44,.07,.98,.09,.05)
  for(const s of [-1.38,-.6])sill(room,ink,s,.2,.07,.07,.42,.04)
  sill(room,ink,-1.12,.58,.07,.2,.2,.05);sill(room,ink,-1.12,.7,.07,.32,.05,.05)
  for(let i=0;i<6;i++)room.beam(half,[-1.36+i*.15,1.28,.05],[-1.36+i*.15,1.72-.03*i,.05],.035,.02)
  sill(room,half,-.99,1.8,.045,.96,.045,.02)
  room.beam(ink,[.86,high,.06],[.86,1.36,.06],.025);sill(room,ink,.86,1.1,.07,.62,.42,.08);sill(room,ink,.7,.84,.07,.2,.22,.07);room.shape('ring',ink,1.02,1.32,.07,.24,.24,.1)
  for(let i=0;i<3;i++)room.shape('drum',ink,1.14,.1+i*.2,.3,.58,.18,.58)
  // The yard in front of the door.
  front.at(.5,0,2.3).pool(6.4,6.2,.62)
  front.at(1.95,0,1.4).shape('drum',0x2f5e8c,0,.44,0,.58,.88,.58)
  front.at(1.95,0,1.4).shape('drum',0x274c70,0,.66,0,.6,.04,.6)
  const tyre=front.at(-2.05,0,1)
  for(let i=0;i<2;i++)tyre.shape('drum',i?0x23272c:0x1b1f24,.04*i,.13+i*.25,0,.78,.24,.78)
  root.add(kit.finish())
  const centre=front.at(0,0,5.5).origin
  root.add(wornGround(ctx,[centre.x-9,centre.z-9,centre.x+9,centre.z+9],(px,pz)=>1.5*(1-Math.hypot(px-centre.x,pz-centre.z)/8.4),{hex:0x867a69,dark:0x574e42}))

  const glows=new Glows(4,'Ástún · ljós')
  const lamp=at(.2,2.05,.35), spill=at(.3,1.1,1.2)
  const inside=glows.add(0xffb45c,1.7,0,lamp.x,lamp.y,lamp.z,.5,.25), low=glows.add(0xff9a3c,2.9,0,spill.x,spill.y,spill.z,.2,0)
  root.add(glows.mesh)
  const mounted=findSigns(ctx.root)?.mounted.get('astun')
  return {root,at,yaw:Math.PI-front.yaw,sign:mounted?.site.clone()??at(0,5.6,-1.2),
    frame(t,night=0) {
      // One lamp on a long flex, never quite still.
      const flicker=.94+.06*Math.sin(t*2.1)+.03*Math.sin(t*13.7)
      ;(lit.material as T.MeshBasicMaterial).color.setScalar(flicker*(1-.18*night))
      glows.dim(inside,.5*flicker)
      glows.dim(low,(.2+.1*night)*flicker)
    }}
}

/**
 * The last of the day over a world that is lit for the night: an amber edge in
 * the north-west, violet above it and the lights a shade warmer. on(false) is
 * the night the world was built with, so one scene can let it fall.
 */
export function duskOver(ctx:FieldContext) {
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec3 way;void main(){way=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:`
      varying vec3 way;
      float bank(vec2 p){return .5+.5*sin(p.x*3.1+1.7*sin(p.y*2.3+p.x))*sin(p.y*7.3+1.3*sin(p.x*4.1));}
      void main(){
        vec3 d=normalize(way);
        float h=max(0.,d.y), west=.5+.5*dot(normalize(d.xz+1e-4),normalize(vec2(-.61,-.776)));
        vec3 low=mix(vec3(.50,.36,.52),vec3(1.,.56,.27),pow(west,2.2)), middle=mix(vec3(.25,.24,.46),vec3(.62,.36,.48),pow(west,3.)), high=vec3(.085,.12,.29);
        vec3 c=mix(low,middle,smoothstep(0.,.17,h));
        c=mix(c,high,smoothstep(.1,.62,h));
        vec2 q=d.xz/(h+.16);
        float cloud=smoothstep(.52,.92,bank(q*.8)*.65+bank(q*1.9+3.)*.35)*smoothstep(.02,.1,h)*(1.-smoothstep(.35,.75,h));
        c=mix(c,mix(vec3(.23,.17,.33),vec3(.98,.47,.36),pow(west,2.5)),.62*cloud);
        gl_FragColor=vec4(c,1.);
      }`}))
  mesh.name='Rökkur'
  mesh.frustumCulled=false
  mesh.renderOrder=10_001
  const lights:{light:T.Light,colour:T.Color,power:number,ground?:T.Color}[]=[]
  ctx.root.parent?.traverse(o=>{
    if(o instanceof T.DirectionalLight||o instanceof T.HemisphereLight)
      lights.push({light:o,colour:o.color.clone(),power:o.intensity,ground:o instanceof T.HemisphereLight?o.groundColor.clone():undefined})
  })
  const amber=new T.Color(0xffb27a), rose=new T.Color(0xf0cfe0)
  const on=(yes:boolean)=>{
    mesh.visible=yes
    for(const {light,colour,power} of lights) {
      light.color.copy(colour)
      if(yes)light.color.lerp(light instanceof T.HemisphereLight?rose:amber,.72)
      light.intensity=power*(yes?light instanceof T.HemisphereLight?1.45:1.3:1)
    }
  }
  return {mesh,on,dispose:()=>on(false)}
}

/** The line where the ground meets the sky, seen from an eye, between two bearings in degrees from north. */
export function skyline(ground:(x:number,z:number)=>number,eye:{x:number,y:number,z:number},from:number,to:number,count=12,reach=[25,320] as const) {
  return Array.from({length:count},(_,i)=>{
    const a=(from+(to-from)*i/(count-1))*Math.PI/180, s=Math.sin(a), c=-Math.cos(a)
    let steep=-Infinity, best=reach[0]
    for(let d=reach[0];d<=reach[1];d+=2) {
      const h=(ground(eye.x+d*s,eye.z+d*c)-eye.y)/d
      if(h>steep){steep=h;best=d}
    }
    return {x:eye.x+best*s,z:eye.z+best*c}
  })
}

/** The lowest height over each place that an eye still sees: the ground itself, or the line over the crest in front of it. */
export function inSight(ground:(x:number,z:number)=>number,eye:{x:number,y:number,z:number},step=5) {
  return (x:number,z:number)=>{
    const dx=x-eye.x, dz=z-eye.z, far=Math.hypot(dx,dz)
    let steep=-Infinity
    for(let d=step;d<far;d+=step)steep=Math.max(steep,(ground(eye.x+dx*d/far,eye.z+dz*d/far)-eye.y)/d)
    return Math.max(ground(x,z),eye.y+steep*far)
  }
}

/**
 * A string of pale lights at the height of a sheep, trotting along a line of
 * ground: Kolla, for anybody who does not know it yet. The lens is so far off
 * that the lamps are all there is of her; gap is what lies between two of them
 * in metres and far makes them larger the further away they are.
 */
export function trottingLights(ground:(x:number,z:number)=>number,path:readonly {x:number,z:number}[],{count=9,size=.55,gap=.21,far=1,lift=0}:{count?:number,size?:number,gap?:number,far?:number,lift?:number}={}) {
  const curve=new T.CatmullRomCurve3(path.map(({x,z})=>new T.Vector3(x,0,z)),false,'centripetal'), length=curve.getLength()
  const glows=new Glows(count*2,'Fölu ljósin'), tints=[0xfff1c9,0xdff4ff,0xffe0a8,0xf3e4ff]
  const lamps=Array.from({length:count},(_,i)=>({core:glows.add(tints[i%tints.length],size*.5,.0036*far,0,-90,0,1,1),halo:glows.add(tints[i%tints.length],size*1.6,.009*far,0,-90,0,.3,0)}))
  const p=new T.Vector3()
  return {mesh:glows.mesh,length,
    /** distance: metres along the line of her nose. power 0 to 1. */
    frame(t:number,distance:number,power=1) {
      lamps.forEach(({core,halo},i)=>{
        const s=distance-i*gap, u=s/length
        const on=power*smooth(u,0,.03)*(1-smooth(u,.97,1))*(.72+.28*Math.sin(t*5.3+i*1.9))
        curve.getPointAt(Math.min(1,Math.max(0,u)),p)
        // Two beats a stride, and the string swings a little behind her.
        p.y=ground(p.x,p.z)+lift+.62+.16*Math.sin(i*1.25)+.1*Math.abs(Math.sin(distance*3.1-i*.35))+.04*hash(i)
        glows.move(core,p);glows.move(halo,p)
        glows.dim(core,on);glows.dim(halo,.42*on)
      })
    }}
}
