import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Matrix4, Quaternion, Vector3, type InstancedMesh, type Object3D } from 'three'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { Flight } from '../src/flight'
import { crashIds, waysOut } from '../src/flight-crash-plan'
import type { FlightId } from '../src/flight-routes'
import { tidy } from '../src/meadow-tidy'
import { road624 } from '../src/road-624'
import type { Drive } from '../src/types'
import { miniDocument } from './mini-dom'

const ground=drivingSurface(road624)
const still:Drive={throttle:0,steer:0,brake:0,reset:false,handbrake:false,boost:false,clutch:0,shiftUp:false,shiftDown:false}

test('one crash is short and calm: from the lever back to the flight in at most fourteen seconds, with at most eleven sounds, in all twenty pairs',t=>{
  const body=miniDocument(t)
  const page=document as unknown as {createElement:(tag:string)=>unknown}, make=page.createElement
  const pixels=(...size:number[])=>{const [w,h]=typeof size[2]==='number'?size.slice(2):size;return {width:w,height:h,data:new Uint8ClampedArray(Math.max(1,w*h)*4)}}
  const pen:object=new Proxy({},{set:()=>true,get:(_,key)=>key==='measureText'?()=>({width:0}):key==='getImageData'||key==='createImageData'?pixels:
    String(key).startsWith('create')?()=>({addColorStop:()=>{}}):()=>{}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{...page,createElement:(tag:string)=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>pen}:make(tag)}})
  const art=Object.getOwnPropertyDescriptor(globalThis,'Path2D')
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {}})
  t.after(()=>{if(art)Object.defineProperty(globalThis,'Path2D',art);else Reflect.deleteProperty(globalThis,'Path2D')})
  const long:string[]=[]
  const kinds:FlightId[]=['plane','heli','haywing']
  for(const kind of kinds) {
    let heard:string[]=[], last=new Vector3(), low=Infinity, cloth=Infinity, hen=Infinity, bush=0, apart=Infinity, near=Infinity, bale=Infinity, veil=Infinity, over=Infinity, blades=Infinity, shed:Flight['crash']['barn']|undefined, hens:Object3D[]=[]
    const place=new Matrix4(), top=new Vector3(), size=new Vector3(), back=new Quaternion()
    const eyes=(eye:Vector3,aim:Vector3,fov:number)=>{
      assert.ok([...eye.toArray(),...aim.toArray(),fov].every(Number.isFinite),'the lens is lost')
      low=Math.min(low,eye.y-ground(eye.x,eye.z));last=eye
      const film=shed&&crash['phase']==='film'?crash['film']:undefined
      // The lens stands well off the machine and off every bale, but for the pictures in the cabin.
      if(film&&crash['phase']==='film') {
        const {frame,half}=crash['wreck'], shot=film.shots.findLast(s=>crash['t']>=s.from), gag=film.since>=film.joke.from
        if(gag||film.since<0&&shot?.lens&&!shot.inside) {
          top.copy(eye).sub(frame.position).applyQuaternion(back.copy(frame.quaternion).invert())
          near=Math.min(near,Math.hypot(...(['x','y','z'] as const).map(k=>Math.max(0,Math.abs(top[k])-half[k]))))
        }
        // The propeller that flies off goes another way than the two.
        const loose=crash['wreck'].part('spin')?.body
        if(film.id==='snow'&&film.since<0&&crash['left']&&crash['t']>film.leave+1&&loose)blades=Math.min(blades,loose.p.distanceTo(crash['way']['middle']))
        // In the haystack of the last look sits the machine, and it is seen.
        if(film.id==='snow'&&gag)over=Math.min(over,frame.position.y+half.y-film.rest.y-4.4)
        const hits=(film as unknown as {hits?:{x:number,y:number,z:number,gone:boolean}[]}).hits
        if(film.id==='hay')for(const h of hits??[])if(!h.gone) {
          bale=Math.min(bale,eye.distanceTo(top.set(h.x,h.y,h.z)))
          // Of the last joke more is seen than hay.
          if(gag) {
            const x=aim.x-eye.x, z=aim.z-eye.z, k=Math.max(0,Math.min(.6,((h.x-eye.x)*x+(h.z-eye.z)*z)/(x*x+z*z)))
            veil=Math.min(veil,Math.hypot(eye.x+x*k-h.x,eye.z+z*k-h.z))
          }
        }
      }
      // Where the lens stands no bush does.
      if(film&&film.id!=='sea'&&eye.y-ground(eye.x,eye.z)<7&&!tidy.holds(eye.x,eye.z,-2))bush=Math.max(bush,Math.hypot(eye.x-film.rest.x,eye.z-film.rest.z))
      // The machine that comes down behind the two comes down beside Afi's head.
      if((film?.id==='bits'||film?.id==='hay')&&film.since>.8&&film.since<2.4) {
        const {to}=crash['way'].arc.leap, afi=Math.atan2(to.x+Math.cos(to.yaw)*.4-eye.x,to.z-Math.sin(to.yaw)*.4-eye.z), far=Math.atan2(film.rest.x-eye.x,film.rest.z-eye.z)
        apart=Math.min(apart,Math.abs(Math.atan2(Math.sin(far-afi),Math.cos(far-afi))))
      }
      // The hens keep to the walls, whatever comes through the barn.
      if(shed?.root.visible)for(const h of hens)hen=Math.min(hen,h.getWorldPosition(top).distanceTo(crash['wreck'].frame.position))
      // The parachutes of the parts stay out of the lens: metres of air between the two, over the radius of the cloth.
      const caps=ctx.root.getObjectByName('Crash | polite parachutes') as InstancedMesh|undefined
      for(let n=0;caps?.visible&&n<caps.count;n++) {
        caps.getMatrixAt(n,place)
        const r=size.setFromMatrixScale(place).y
        if(r>.1)cloth=Math.min(cloth,top.set(0,1.9,0).applyMatrix4(place).distanceTo(eye)/r)
      }
    }
    const ctx={track:road624,ground,root:new Group(),light:'sunset',hud:body,car:{id:'cx30'},hint:(key:string)=>key==='item'?'V':'W',draw:eyes,end:()=>{},
      sceneCue:(name:string)=>{heard.push(name)},impact:(name:string)=>{heard.push('boom '+name)}} as unknown as FieldContext
    const flight=new Flight(ctx,false,kind), {crash}=flight, spot=[flight.play.x,flight.play.y,flight.play.z]
    // The first picture is drawn before there is any barn.
    shed=crash['barn'];hens=shed.hens.map(h=>h.root)
    // The aeroplane in all twenty, the other two in five each.
    for(const [n,what] of crashIds.entries())for(const way of kind==='plane'?waysOut:[waysOut[n%waysOut.length]]) {
      heard=[];low=cloth=hen=apart=near=bale=veil=over=blades=Infinity;bush=0
      const lawns=tidy.lawns.length
      crash.show(what,way)
      let s=0
      while(crash.busy&&s<60){crash.update(1/20,still);s+=1/20}
      const name=kind+' '+what+' '+way+': '
      t.diagnostic(name+s.toFixed(1)+' s, lens '+near.toFixed(1)+' m, bale '+bale.toFixed(1)+' m, off the last look '+veil.toFixed(1)+' m, '+heard.join(', '))
      if(s>14.01)long.push(name+s.toFixed(1)+' s')
      assert.ok(heard.length<=11,name+heard.join(', '))
      assert.equal(new Set(heard).size,heard.length,name+'one sound comes twice: '+heard.join(', '))
      assert.ok(heard.some(x=>x.startsWith('boom'))&&heard.includes('cheer')&&heard.includes('thump'),name+heard.join(', '))
      assert.ok(hen>2.9,name+'a hen is '+hen.toFixed(1)+' m from the machine')
      assert.ok(cloth>1.15,name+'the lens is in a parachute, '+cloth.toFixed(2)+' of its radius')
      assert.ok(near>4.5,name+'the lens is '+near.toFixed(1)+' m from the machine')
      assert.ok(bale>3.2,name+'the lens is '+bale.toFixed(1)+' m from a bale')
      assert.ok(veil>1.5,name+'a bale stands before the last picture, '+veil.toFixed(1)+' m off its middle')
      assert.ok(blades>7,name+'the propeller flies '+blades.toFixed(1)+' m from the two')
      assert.ok(over>.6,name+'the machine is '+over.toFixed(1)+' m over the hay')
      assert.ok(low>.2,name+'the lens is in the ground, '+low)
      assert.equal(bush,0,name+'a bush may stand before the lens, '+bush.toFixed(0)+' m from where it ends')
      assert.equal(tidy.lawns.length,lawns,name+'the bushes come back')
      assert.ok(apart>.17,name+'the wreck sits on his head, '+apart.toFixed(2))
      assert.ok(flight.play.x===spot[0]&&flight.play.y===spot[1]&&flight.play.z===spot[2],name+'the flight goes on where it was')
      for(let i=0;i<14;i++)crash.update(1/20,still,false)
    }
    assert.ok(last)
    // Somebody leaves for the map in the middle of a film.
    crash.show('hay','wings')
    for(let i=0;i<80;i++)crash.update(1/20,still)
    flight.dispose()
    assert.deepEqual(tidy.lawns,[],'nothing of it stays in the valley')
  }
  assert.deepEqual(long,[])
})
