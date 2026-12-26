import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, makeTune } from '../src/cars'
import { drivingSurface } from '../src/field-session'
import { Actor } from '../src/missions/vindkarlinn/acting'
import { girth, head, rings } from '../src/missions/vindkarlinn/body'
import { Lens } from '../src/missions/vindkarlinn/lens'
import { lines } from '../src/missions/vindkarlinn/lines'
import { facing } from '../src/missions/vindkarlinn/line'
import { men, passes, Play, stop, type Event } from '../src/missions/vindkarlinn/play'
import { flapSamples, humSamples } from '../src/missions/vindkarlinn/sound'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const car=cars.find(c=>c.id==='cx30')!,tune=makeTune(car),land=terrainFor(road624),ground=drivingSurface(road624),dt=1/30
const none:Drive={throttle:0,brake:0,clutch:0,steer:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const flat=()=>0
const high=(a:Actor)=>a.body.at[3*head+1]*a.size
/** Radius of every ring, in body lengths. */
const wide=Array.from({length:rings},(_,n)=>n<14?girth[0][n]:n<30?girth[1][(n-14)%8]:girth[2][(n-30)%11])

/** How much of the picture is cloth, and how near the lens the nearest of it is. */
function seen(lens:Lens,play:Play) {
  const {eye,aim}=lens,fx=aim.x-eye.x,fy=aim.y-eye.y,fz=aim.z-eye.z,f=Math.hypot(fx,fy,fz),ax=fx/f,ay=fy/f,az=fz/f,h=Math.hypot(ax,az),rx=-az/h,rz=ax/h,ux=-rz*ay,uy=rz*ax-rx*az,uz=rx*ay
  const k=1/Math.tan(lens.fov*Math.PI/360),grid=new Uint8Array(32*18);let near=99
  for(const a of play.actors)for(let n=0;n<rings;n++) {
    const {at,press}=a.body,x=at[3*n]*a.size-eye.x,y=at[3*n+1]*a.size-eye.y,z=at[3*n+2]*a.size-eye.z,r=wide[n]*a.size*(.62+.38*press[n]);near=Math.min(near,Math.hypot(x,y,z)-r)
    const deep=x*ax+y*ay+z*az;if(deep<.2)continue
    const px=(x*rx+z*rz)*k/deep*9+16,py=9-(x*ux+y*uy+z*uz)*k/deep*9,q=r*k/deep*9
    for(let j=Math.max(0,Math.floor(py-q));j<=Math.min(17,py+q);j++)for(let i=Math.max(0,Math.floor(px-q));i<=Math.min(31,px+q);i++)if((i+.5-px)**2+(j+.5-py)**2<q*q)grid[j*32+i]=1
  }
  return {much:grid.reduce((s,v)=>s+v,0)/grid.length,near}
}
/** Plays with the films as they are, seen through the lens. */
function drive(input:Partial<Drive>|((t:number)=>Partial<Drive>),{part=0,fan=false}={}) {
  const events:string[]=[],times:number[]=[];let t=0,film=0,cloth=0,worst=0,near=99,far=0
  const play=new Play(land,car,tune,ground,(e:Event)=>{events.push(e);times.push(t);if(e==='blow')film=men[play.man].fill+2})
  play.skipTo(part);const lens=new Lens(play)
  while(play.step!=='end'&&t<600) {
    film-=dt;play.update(dt,{...none,...typeof input==='function'?input(t):input},film>0,fan);lens.update(dt);t+=dt
    const s=seen(lens,play);cloth=s.much>.5?cloth+dt:0;worst=Math.max(worst,cloth);near=Math.min(near,s.near);far=Math.max(far,Math.hypot(lens.eye.x-play.ride.x,lens.eye.z-play.ride.z))
  }
  return {play,events,times,t,worst,near,far}
}

test('a heap of cloth fills from the feet and stands in 5, 7 and 9 seconds, and nothing goes through the ground',()=>{
  men.forEach((m,i)=>{
    const a=new Actor(m.size,i);a.lay(0,0,0,flat)
    assert.ok(high(a)<.35*m.size,'lies: '+high(a).toFixed(2))
    a.blow(m.fill);const full:number[]=[];let up=0
    for(let t=0;t<m.fill+3;t+=dt) {
      a.update(dt,flat)
      for(const [k,n] of [[0,21],[1,0],[2,7],[3,head]])if(full[k]===undefined&&a.body.press[n]>.6)full[k]=t
      if(!up&&high(a)>.82*m.size)up=t
      for(let n=0;n<rings;n++)assert.ok(a.body.at[3*n+1]*m.size>-.02*m.size,'ring '+n+' of '+m.size)
    }
    assert.ok(full.length===4&&full.every((v,k)=>!k||v>full[k-1]),'from the feet up: '+full.map(v=>v.toFixed(1)))
    assert.ok(Math.abs(up-m.fill)<1.3,m.size+' m stands after '+up.toFixed(1)+' s')
    assert.ok(a.up)
  })
})

test('twenty drives through each man from four sides leave the car as it was, and he stands up again',()=>{
  men.forEach((m,i)=>{
    const play=new Play(land,car,tune,ground)
    for(let side=0;side<4;side++)for(const kmh of [16,24,32,40.5,42]) {
      const v=kmh/3.6,yaw=side*Math.PI/2+.2
      play.skipTo(i+1);play.step='fold';play.actors[i].stand(play.floor)
      play.ride.put(m.x-Math.sin(yaw)*17,m.z+Math.cos(yaw)*17,facing({x:m.x-Math.sin(yaw)*24,z:m.z+Math.cos(yaw)*24},m),v)
      const plan=play as unknown as {plan():void};plan.plan()
      const lens=new Lens(play),name=m.size+' m, side '+side+', '+kmh+' km/h';let before=v,after=0,since=-1,cloth=0,stood=-1
      for(let t=0;t<12&&(since<0||since<2.6||stood<0);t+=dt) {
        play.update(dt,{...none,throttle:v/(car.topSpeed/3.6)});lens.update(dt)
        const {ride}=play
        if(since<0)before=ride.speed
        if(play.folded<1&&since<0)since=0
        if(since>=0){since+=dt;if(after===0&&Math.hypot(ride.x-m.x,ride.z-m.z)>7)after=ride.speed;if(stood<0&&since>.3&&high(play.actors[i])>play.floor(m.x,m.z)+.75*m.size)stood=since}
        assert.ok(Math.abs(ride.y-play.floor(ride.x,ride.z))<.2,name+': on its wheels')
        assert.ok(Math.abs(ride.pitch)<.3&&Math.abs(ride.roll)<.3,name+': level')
        const s=seen(lens,play);cloth=s.much>.5?cloth+dt:0;assert.ok(cloth<=.5,name+': cloth over the picture');assert.ok(s.near>.4,name+': the lens is in the cloth, '+s.near.toFixed(2))
      }
      assert.ok(since>0,name+': he folds')
      assert.ok(Math.abs(after-before)*3.6<2,name+': '+(before*3.6).toFixed(1)+' in, '+(after*3.6).toFixed(1)+' out')
      assert.ok(stood>0&&stood<(kmh>30?2+.12*m.size:9),name+': up again after '+stood.toFixed(1))
    }
  })
})

const whole=(['blow','up','fold','fold','done'] as const)
test('W alone: every step is done in its turn, the lens stays out of the cloth, and it ends at the hall',()=>{
  const {play,events,times,t,worst,near,far}=drive({throttle:1})
  assert.deepEqual(events,[...whole,...whole,...whole,'end'])
  assert.ok(Math.hypot(play.ride.x-stop.x,play.ride.z-stop.z)<4)
  // No man takes longer than a minute, and with the opening, the last picture and the celebration, 25 seconds, it is two and a half to three and a half.
  const done=times.filter((_,i)=>events[i]==='done');done.forEach((s,i)=>assert.ok(s-(done[i-1]??0)<60,'man '+(i+1)+': '+(s-(done[i-1]??0)).toFixed(0)+' s'))
  assert.ok(t>125&&t<185,'seconds: '+t.toFixed(0));assert.ok(worst<=.5,'cloth over the picture: '+worst.toFixed(2));assert.ok(near>2,'nearest cloth: '+near.toFixed(2));assert.ok(far<27,'the lens falls back '+far.toFixed(0)+' m')
})
test('with no key at all the game does it by itself, and with a hand on the wheel it finds its way back',()=>{
  const idle=drive({});assert.deepEqual(idle.events,[...whole,...whole,...whole,'end']);assert.ok(idle.t<270,'seconds: '+idle.t.toFixed(0))
  for(const [hand,steer] of [['twenty seconds to the right',(t:number)=>t<20?1:0],['now and then',(t:number)=>t%12<4?.5:0]] as const) {
    const {events,t}=drive(s=>({throttle:1,steer:steer(s)}));assert.equal(events.at(-1),'end',hand);assert.ok(t<300,hand+': '+t.toFixed(0)+' s')
  }
})
test('the second seat blows him up faster, and an idle one stops nothing',()=>{
  // Before the plate as well: the heap stirs under the fan, and lies down again.
  const early=new Play(land,car,tune,ground),[heap]=early.actors,top=()=>{let y=-Infinity;for(let n=0;n<rings;n++)y=Math.max(y,heap.body.at[3*n+1]);return y*heap.size-ground(men[0].x,men[0].z)}
  const low=top();for(let i=0;i<90;i++)early.update(dt,none,false,true)
  const stirred=top();assert.ok(stirred>low+.1&&stirred<men[0].size*.6,'the heap lifts from '+low.toFixed(2)+' to '+stirred.toFixed(2));assert.equal(heap.mood,'heap')
  for(let i=0;i<240;i++)early.update(dt,none)
  assert.ok(top()<low+.1,'and lies down: '+top().toFixed(2))
  const quick=drive({throttle:1},{part:3,fan:true}),rise=quick.times[1]-quick.times[0]
  assert.equal(quick.events.at(-1),'end');assert.ok(rise<men[2].fill-1,'stands after '+rise.toFixed(1))
})
test('every part begins with the ones before it done',()=>{
  const play=new Play(land,car,tune,ground)
  for(let part=0;part<=men.length;part++) {
    play.skipTo(part);const man=Math.max(0,part-1)
    assert.equal(play.man,man);assert.equal(play.step,'plate');play.actors.forEach((a,i)=>assert.equal(a.up,i<man))
    // Whoever comes back sees his car, and not a man's back.
    const lens=new Lens(play),{eye}=lens,{ride}=play,x=ride.x-eye.x,z=ride.z-eye.z,far=Math.hypot(x,z)
    men.forEach((m,i)=>{const u=Math.min(1,Math.max(0,((m.x-eye.x)*x+(m.z-eye.z)*z)/far**2)),off=Math.hypot(eye.x+u*x-m.x,eye.z+u*z-m.z);assert.ok(off>1.5*m.size,'part '+part+': man '+(i+1)+' stands '+off.toFixed(1)+' m from the lens')})
  }
  const {events}=drive({throttle:1},{part:3});assert.equal(events.filter(e=>e==='fold').length,passes);assert.equal(events.at(-1),'end')
})

test('the fan is even and has no tone, and the flap is short and soft',()=>{
  const rate=16000,hum=humSamples(rate),loud=(from:number,to:number,s:Float32Array)=>Math.sqrt(s.subarray(from,to).reduce((v,x)=>v+x*x,0)/(to-from))
  const all=loud(0,hum.length,hum)
  for(let i=0;i+rate/2<=hum.length;i+=rate/2)assert.ok(Math.abs(loud(i,i+rate/2,hum)/all-1)<.25,'even at '+i/rate)
  assert.ok(Math.abs(hum[0]-hum[hum.length-1])<.12,'closes on itself')
  // The strongest of any narrow band between 250 Hz and 6 kHz is far below the whole.
  for(let hz=250;hz<6000;hz*=1.03){let c=0,s=0;for(let i=0;i<hum.length;i++){c+=hum[i]*Math.cos(2*Math.PI*hz*i/rate);s+=hum[i]*Math.sin(2*Math.PI*hz*i/rate)}assert.ok(Math.hypot(c,s)/hum.length<.05*all,'tone at '+hz.toFixed(0))}
  const flap=flapSamples(rate);assert.ok(flap.length/rate<.5);assert.ok(Math.abs(flap[0])<.05&&Math.abs(flap[flap.length-1])<.05);assert.ok(loud(flap.length*3/4,flap.length,flap)<.25*loud(0,flap.length/4,flap))
})
test('three lines, short enough to hear while driving',()=>{
  assert.equal(Object.keys(lines).length,3)
  for(const l of Object.values(lines)){assert.ok(l.is.length<=48,l.is);assert.ok(l.is.split(' ').length<=8,l.is)}
})
