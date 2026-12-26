import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, type MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { FlightPlay } from '../src/flight-play'
import { FlightCamera } from '../src/flight-world-camera'
import { makeFlightWorld } from '../src/flight-world'
import { flightStart, homeOf, underHoist } from '../src/flight-routes'
import { winchEye } from '../src/flight-winch-eye'
import { road624 } from '../src/road-624'

const ground=drivingSurface(road624)
const gas={throttle:1,steer:0,brake:0,boost:false,reset:false,handbrake:false,clutch:0,shiftUp:false,shiftDown:false}

test('chase and delivery shots keep the pilot, searchlight and mailbag in view',()=>{
  const lens=new PerspectiveCamera(54,16/9,.1,6000)
  const pt=new Vector3()
  for(const kind of ['heli','plane','haywing'] as const){
    const camera=new FlightCamera(),p=new FlightPlay(kind,ground,false)
    camera.update(p,ground,0)
    while(p.phase==='intro')p.advance()
    const actions=new Set<string>()
    for(let frame=0;frame<600*30 && p.phase==='drive';frame++){
      p.update(1/30,{...gas,item:p.canAct})
      camera.update(p,ground,1/30)
      assert.ok(camera.eye.y>=ground(camera.eye.x,camera.eye.z)+1)
      lens.position.copy(camera.eye)
      lens.lookAt(camera.aim)
      lens.fov=camera.lens
      lens.updateProjectionMatrix()
      lens.updateMatrixWorld()
      const visible=(x:number,y:number,z:number)=>{
        pt.set(x,y,z).project(lens)
        assert.ok(Math.abs(pt.x)<1&&Math.abs(pt.y)<1&&pt.z<1,
          kind+' '+p.target+' '+p.goal.action+' is outside shot '+pt.toArray())
      }
      // While the winch eye hangs beside him it is the load that is looked at.
      const beside=winchEye(p)
      if(!beside)visible(p.x,p.y+1.6,p.z)
      if(beside>.99) {
        const {x,z}=underHoist(p.goal)
        visible(x,ground(x,z)+.6,z)
      }
      if(p.goal.action==='land'){
        const wide=5.6/(camera.eye.distanceTo(pt.set(p.x,p.y+1.2,p.z))*Math.tan(camera.lens*Math.PI/360)*16/9)
        assert.ok(wide>.12&&wide<.8,kind+' lands '+wide.toFixed(2)+' of half the picture wide')
      }
      if(p.progress){
        actions.add(p.goal.action)
        if(p.goal.action==='search'){
          const crate=p.goals[p.target+1]
          visible(crate.x,ground(crate.x,crate.z)+1,crate.z)
        }
        if(p.goal.action==='mail'){
          const {x,z}=p.goal
          const t=p.progress
          visible(x,p.y+(ground(x,z)-p.y)*t*t*(2-t)+2,z)
          // Its circle lies above the action bar and clear of the dial.
          visible(x,ground(x,z),z)
          assert.ok(pt.y>-.7&&pt.x<.55,p.goal.place+' circle is behind the glass '+pt.toArray())
          // Once the lens stands beside it, the house the bag is for is in the picture too.
          const home=homeOf(p.goal)
          visible(home.x,ground(home.x,home.z)+4,home.z)
        }
      }
    }
    assert.equal(p.phase,'outro')
    assert.equal(actions.size,kind==='heli'?4:1)
  }
})

test('a bag taken back before it is down gets its heart when it lands, once',()=>{
  const p=new FlightPlay('plane',ground,false),craft=new Group()
  const ctx={track:road624,ground,root:new Group(),light:'day'} as FieldContext
  const draw=makeFlightWorld(ctx,p,craft)
  while(p.phase==='intro')p.advance()
  const index=p.goals.findIndex(g=>g.action==='mail')
  p.target=index
  let time=0
  const at=(progress:number,seconds=.1)=>{
    p.progress=progress
    for(let t=0;t<seconds;t+=.05){time+=.05;draw(time,.05)}
    return ctx.root.getObjectByName('Flight · thank you from home')!.visible
  }
  assert.equal(at(.3),false)
  assert.equal(at(.5),true,'it rises while the bag comes down')
  // Back to the ring before: nothing has landed yet.
  assert.equal(at(0),false)
  assert.equal(at(.3,6),false)
  assert.equal(at(.5),true,'and it comes again with the bag')
  p.target++
  assert.equal(at(0),true,'it finishes rising')
  assert.equal(at(0,4),false)
  assert.equal(at(0,4),false,'once')
})

test('geographic airfield and mission effects follow progress, including a restored visit',()=>{
  for(const kind of ['heli','plane','haywing'] as const){
    const p=new FlightPlay(kind,ground,false)
    const ctx={track:road624,ground,root:new Group(),light:kind==='plane'?'sunset':'day'} as FieldContext
    const craft=new Group()
    const draw=makeFlightWorld(ctx,p,craft)
    const find=(name:string)=>ctx.root.getObjectByName('Flight · '+name)!
    draw(0,0)
    assert.ok(ctx.root.getObjectByName('Runway · windsock'))
    assert.equal(find('active station').visible,false)
    assert.equal(find('shadow').position.x,flightStart.x)
    while(p.phase==='intro')p.advance()
    draw(.01,.01)
    assert.equal(find('active station').visible,true)
    // A ring is whole from afar and gone before it fills the picture.
    const gate=p.goals.findIndex(g=>g.action==='ring'),at=p.goals[gate],was={target:p.target,x:p.x,y:p.y,z:p.z}
    for(const [away,shown] of [[60,1],[10,0]]) {
      Object.assign(p,{target:gate,x:at.x-Math.sin(at.yaw)*away,y:at.y,z:at.z+Math.cos(at.yaw)*away})
      draw(.02,.01)
      assert.equal(find('active station').visible,!!shown)
      if(shown)assert.equal(((find('air gate') as Mesh).material as MeshBasicMaterial).opacity,1)
    }
    Object.assign(p,was)
    const index=p.goals.findIndex(g=>g.action===(kind==='heli'?'deliver':kind==='plane'?'mail':'streamer'))
    const goal=p.goals[index]
    p.target=index
    p.x=goal.x;p.y=goal.y;p.z=goal.z
    craft.position.set(p.x,p.y,p.z)
    p.progress=.55
    p.cargo=kind==='heli'
    draw(1,.033)
    assert.equal(find('active station').visible,false)
    if(kind==='haywing'){
      const silk=find('silk streamers') as Mesh,point=silk.geometry.getAttribute('position')
      assert.equal(silk.visible,true)
      for(let i=1;i<point.count/2;i++)assert.ok(Math.hypot(point.getX(i)-point.getX(0),point.getY(i)-point.getY(0),point.getZ(i)-point.getZ(0))<.01,'they open from the wing tip, not as a heap')
      // He paints: the pair hangs there when he is well past it, until he has landed.
      for(let i=0;i<30;i++){p.x+=3;craft.position.x=p.x;draw(1+i/30,.033)}
      assert.equal(ctx.root.getObjectByName('Flight · painted ribbons'),undefined)
      p.target++
      p.progress=0
      draw(2,.033)
      const ribbons=find('painted ribbons') as Mesh
      assert.equal(ribbons.visible,false,'never near the lens')
      p.x+=70
      draw(2.1,.033)
      assert.equal(ribbons.visible,true)
      const at=ribbons.geometry.getAttribute('position')
      for(let i=0;i<at.count;i++)assert.ok(Number.isFinite(at.getX(i)+at.getY(i)+at.getZ(i)))
      p.x-=70
      draw(2.2,.033)
      assert.equal(ribbons.visible,true,'he may fly back to it')
      p.phase='outro'
      draw(2.3,.033)
      assert.equal(ribbons.visible,false)
      continue
    }
    if(kind==='heli'){
      // Gummi's wheel comes down on the hoist cable; the rest of the rescue
      // scene is in flight-heli.test.ts.
      assert.ok(find('Cable').visible && find('Cable').scale.y>3)
      assert.ok(find('Wheel').position.y<p.y)
      continue
    }
    assert.equal(find('delivery zone').visible,true)
    assert.equal(find('delivered '+index).visible,false)
    assert.equal(find('airmail').visible,true)
    p.target++
    p.cargo=false
    p.progress=0
    draw(3,.033)
    assert.equal(find('delivered '+index).visible,true)
    ctx.root.traverse(node=>{
      if(node instanceof Mesh) {
        const a=node.geometry.getAttribute('position')
        for(let i=0;i<a.count;i++)assert.ok(Number.isFinite(a.getX(i)+a.getY(i)+a.getZ(i)),node.name)
      }
    })
  }
})
