import * as T from 'three'
import { airstrip } from './airstrip'
import { Glows } from './cutscenes/night-lights'
import { parcels } from './farm-parcels'
import type { FieldContext } from './field'
import { FlightCraft } from './flight-craft'
import { runway, runwayYaw } from './flight-routes'
import { road624 } from './road-624'
import { Parts, pivot, tau } from './story-machinery-parts'

// The cellar pin and runway are from the valley. The footprints, workshop
// light and the flock on the strand are story inventions.
const [,lat,lon]=parcels.find(p=>p[0]==='cellar')!
const cellar={x:(lon-road624.lon)*45400,z:(road624.lat-lat)*111500}
const mid=airstrip.length/2
// At 2.2 seconds both ends are in view even on a 4:3 display. Hold the
// whole ring through Gummi's question (3.3965 s) and a beat of silence.
export const ovalReveal=2.2
export function ovalPoint(angle:number) {
  return runway.at(mid+(mid+27)*Math.cos(angle),68*Math.sin(angle))
}

function hoofprints(root:T.Group,ground:FieldContext['ground']) {
  const n=920,mat=new T.MeshBasicMaterial({color:0x392a20,transparent:true,opacity:.72,depthWrite:false})
  const geom=new T.CircleGeometry(1,8).rotateX(-Math.PI/2)
  const prints=new T.InstancedMesh(geom,mat,n*2),matrix=new T.Matrix4()
  const longShadow=new T.InstancedMesh(geom,new T.MeshBasicMaterial({color:0x251921,transparent:true,opacity:.64,depthWrite:false}),n)
  const rim=new T.InstancedMesh(geom,new T.MeshBasicMaterial({color:0xffaf51,transparent:true,opacity:.65,depthWrite:false}),n)
  // Project each step and each long sunset shadow onto its own piece of the
  // hillside. In a close view the two halves of a hoof stay distinct.
  for(let i=0;i<n;i++) {
    const a=i*tau/n-Math.PI/2,{x,z}=ovalPoint(a),q=ovalPoint(a+.003)
    const yaw=Math.atan2(q.x-x,q.z-z),dx=Math.cos(yaw),dz=-Math.sin(yaw)
    const y=ground(x,z)
    for(const s of [-1,1]) {
      const d=s*.21+(i%2?.23:-.23)
      matrix.makeRotationY(yaw+s*.21).scale(new T.Vector3(.19,1,.48)).setPosition(x+dx*d,y+.16,z+dz*d)
      prints.setMatrixAt(2*i+(s+1)/2,matrix)
    }
    // The low sun catches the lip of each divot. Keep the broken rim
    // separate from the long shadows so it reads from the high camera.
    const edge=1.85+.22*Math.sin(i*3.4),rx=x+edge*dx,rz=z+edge*dz
    matrix.makeRotationY(yaw).scale(new T.Vector3(.66,1,1.31)).setPosition(rx,ground(rx,rz)+.18,rz)
    rim.setMatrixAt(i,matrix)
    matrix.makeRotationY(yaw).scale(new T.Vector3(1.94,1,2.47)).setPosition(x+.18,y+.16,z-.13)
    longShadow.setMatrixAt(i,matrix)
  }
  longShadow.name='Sporin · sunset shadows'
  root.add(prints,longShadow,rim)
  // The footprints are permanent. A break in the clouds lets the sun
  // pick out the final arc, closing it on the first syllable on any lens.
  return (t:number)=>{
    const sun=T.MathUtils.clamp((t-.52)/(ovalReveal-.52),0,1)
    longShadow.count=rim.count=Math.floor(n*(.69+.31*sun))
  }
}

function eider(parent:T.Group,i:number) {
  const row=pivot(parent,'Æðarkolla')
  const b=new Parts()
  b.oval(0x916240,[.215,.226,.41],[0,.25,0])
  b.oval(0xc49c6e,[0.191,.192,.213],[0,.25,.249])
  for(const s of [-1,1]) {
    b.oval(0x6e4831,[.071,.153,.3],[s*.155,.27,-.05],-.14)
    for(let j=0;j<6;j++)b.oval(0xb28c5a,[.031,.068,.014],[s*.197,.29,-.236+j*.068],.37)
    b.oval(0x724424,[.058,.023,.105],[s*.092,.025,.031])
    b.bar(0x724424,.017,[s*.092,.027,0],[s*.092,.172,0])
  }
  b.finish(row,'Dappled feathers')
  const neck=pivot(row,'A raised eyebrow',0,.41,.223)
  b.oval(0x624333,[.122,.136,.142],[0,.086,.03])
  b.oval(0xb68c61,[.123,.087,.146],[0,.066,.04])
  b.oval(0x6f6044,[.078,.038,.125],[0,.05,.182])
  b.oval(0xecc881,[.065,.017,.082],[0,.046,.231])
  for(const s of [-1,1]) {
    b.oval(0x171921,[.024,.029,.025],[s*.086,.113,.133])
    b.oval(0xffffff,[.006,.008,.007],[s*.091,.123,.155])
    b.bar(0x35232b,.012,[s*.111,.16,.12],[s*.059,.137,.161])
  }
  b.finish(neck,'Hen · bill and eyes')
  return {row,frame(t:number){
    const g=T.MathUtils.smoothstep(t,.54+i*.13,1.04+i*.13)
    // The centre bird turns back to deliver the last look. The others
    // shuffle away in a stagger, as if discussing the interruption.
    const h=i===2?T.MathUtils.smoothstep(t,2.24,3.16):0
    const walk=T.MathUtils.smoothstep(t,1.66+i*.11,4.58+i*.12)*(1-h)
    neck.rotation.set(-.31*g+.12*h*Math.sin(t*5),.72*Math.sin(t*2+i)*(1-g)-.45*g+.58*h,.25*Math.sin(i*8.1)*g-.4*h)
    row.rotation.y=.14*Math.sin(t*2+i)+g*2.24-h*2.4
    row.position.z=-.35*walk
    row.position.y=.062*Math.sin(g*Math.PI)+.055*Math.abs(Math.sin(4*Math.PI*walk))
    row.rotation.z=.11*Math.sin(4*Math.PI*walk)
  }}
}

export function flightClues(ctx:Pick<FieldContext,'ground'|'draw'|'prepareCraft'>) {
  const {ground}=ctx,root=new T.Group(),strip=new T.Group(),flock=new T.Group()
  root.name='Sporin · from the helicopter'
  root.add(strip,flock)
  flock.add(new T.HemisphereLight(0xffefc8,0xfac795,1.3))
  const heli=new FlightCraft('heli','joi','FÁLKI')
  strip.add(heli.root,new T.HemisphereLight(0xffe6a4,0xf4b588,1.28))
  ctx.prepareCraft?.(heli.root)
  const shadows=hoofprints(strip,ground)
  const shore={x:-920,z:-2650}
  const ducks=Array.from({length:5},(_,i)=>{
    const x=shore.x+(i-2)*.78,z=shore.z+.23*Math.cos(i*3.76)
    const ledge=pivot(flock,'Strönd',x,ground(x,z),z)
    return eider(ledge,i)
  })
  const doorway=new Glows(2)
  const {x,z}=cellar,y=ground(x,z)
  doorway.add(0x6ddaff,7,.01,x+4.15,y+1.19,z,.65,1)
  doorway.add(0x3065df,15,.01,x+4.2,y+.9,z,.7,0)
  root.add(doorway.mesh)
  const eye=new T.Vector3(),aim=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const sky=new T.Vector3(0,1,0)
  return {root,frame(part:'ducks'|'flashes'|'oval',t:number,dt:number) {
    strip.visible=part==='oval';flock.visible=part==='ducks';doorway.mesh.visible=part==='flashes'
    if(part==='ducks') {
      ducks.forEach(d=>d.frame(t))
      eye.set(shore.x+.18,ground(shore.x,shore.z)+.65,shore.z+4.44)
      aim.set(shore.x,ground(shore.x,shore.z)+.33,shore.z)
      ctx.draw(eye,aim,38,dt)
    } else if(part==='flashes') {
      const strength=t<2?.16+.67*(.5+.5*Math.sin(9.6*t))**2:0
      doorway.dim(0,strength);doorway.dim(1,strength)
      eye.set(x+42,y+18,z+8-t*3.9);aim.set(x,y+1.9,z)
      ctx.draw(eye,aim,27,dt)
    } else {
      shadows(t)
      const u=T.MathUtils.smoothstep(t,0,ovalReveal),drift=T.MathUtils.smoothstep(t,ovalReveal,6)
      const focus=runway.at(mid,0),a=runway.at(mid-54+u*46+drift*36,87+u*87-drift*43)
      const lift=62+u*513+drift*29
      eye.set(a.x,ground(a.x,a.z)+lift,a.z)
      aim.set(focus.x,ground(focus.x,focus.z),focus.z)
      // Track across the same sight line as the crane rises. Keep the
      // rotor clear of both the book at left and the oval underneath it.
      forward.subVectors(aim,eye).normalize()
      right.crossVectors(forward,sky).normalize()
      up.crossVectors(right,forward)
      const range=28+u*26
      heli.root.position.copy(eye).addScaledVector(forward,range)
        .addScaledVector(right,range*(-.24+.3*u+.22*drift)).addScaledVector(up,range*(.04+.19*u))
      heli.root.rotation.set(.042,-runwayYaw,.14*Math.sin(.6*t),'YXZ')
      heli.update(t,14,1,'joi')
      ctx.draw(eye,aim,54,dt)
    }
  }}
}
