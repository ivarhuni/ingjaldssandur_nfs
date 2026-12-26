import { makeJumpPose, stuntFrame } from './stunt-pose'
import { directCamera, landingLift, makeLens, makeRide, rideAt } from './set-piece-director'
import { PieceThumps } from './set-piece-cues'
import { stuntCourse } from './stunt-course'
import { MathUtils, Matrix4, Mesh, type Object3D, PerspectiveCamera, Vector3 } from 'three'
import { cars, hasBolt, hasTallCab, makeTune } from './cars'
import { CameraTrauma } from './camera-trauma'
import { ContactOnset, LandingOnset, impacts, type ImpactCause } from './impact-events'
import { Chase } from './chase'
import { gridVapour } from './grid-vapour'
import { Hud } from './hud'
import type { DriveHint } from './hud-powers'
import { tr } from './i18n'
import { CircuitHost, CircuitPlayback, lapPercent, snapshotTicks, tickRate } from './network-circuit-sim'
import { gapText, placing } from './network-circuit-text'
import { clock } from './profile'
import { makeRain } from './rain'
import { rainLight } from './rain-light'
import { applyRainFinish } from './rain-paint'
import { fitRoadContact } from './road-contact'
import { applyReaction, pressCar } from './reaction-pose'
import { elfSize } from './item-elf'
import { running } from './item-seam'
import { HitLens } from './item-hit-lens'
import { makeSpray } from './spray'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { TrackPowers } from './track-powers'
import { trickRise } from './trick-pose'
import { TrickSigns } from './trick-signs'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { aimLamps, lampPower } from './vehicle-light'
import type { FieldContext, FieldMode } from './field'
import { withLanPlate, type LanRace } from './lan'
import type { SceneState } from './replay'
import type { Drive, VehicleModel } from './types'
import './network-circuit.css'

// Four tyre wakes use one shared particle ring. Keep each car in the same
// slot from the grid to the line, even if a driver disconnects or falls back.
function wake(ctx:FieldContext, view:CircuitPlayback, cars:VehicleModel[], offset:number) {
  // Only the first four-car ring includes the camera car.
  const spray = makeSpray(ctx.track,ctx.light,ctx.motion,undefined,ctx.winter,offset===0)
  const vapour = gridVapour(ctx.light)
  const pack = cars.slice(offset,offset+4)
  const racers = view.racers.slice(offset,offset+4)
  const state: SceneState = {
    track:view.track, racers, player:racers[0], impact:0, time:0, countdown:3, drifting:false,
  }
  ctx.root.add(spray.root,vapour.root)
  return (dt:number)=>{
    state.impact = offset ? 0 : view.impact
    state.drifting = !offset && view.drifting
    state.countdown = view.countdown
    state.time = view.time
    state.rpm = offset ? view.latest?.seats[view.order[offset]].rpm : view.rpm
    vapour.update(dt,state,pack,ctx.motion!==false)
    spray.update(dt,state,ctx.motion,pack)
  }
}

// The HUD uses the same speedometer, map, corner calls and boost meter as a
// solo race. Add one live timing line, leaving the vanishing point clear.
export class NetworkCircuit implements FieldMode {
  private readonly link:LanRace
  private readonly sim?:CircuitHost
  readonly view:CircuitPlayback
  private readonly controls:(Drive|undefined)[]=[]
  private readonly online:boolean[]=[]
  private readonly hud:Hud
  private readonly markers:NodeListOf<SVGGElement>
  private following:number
  private readonly info=document.createElement('div')
  private readonly message=document.createElement('div')
  private readonly models:VehicleModel[]
  private readonly pools:(Object3D|undefined)[]=[]
  private readonly powers:TrackPowers
  private readonly wakes:((dt:number)=>void)[]
  private readonly chase = new Chase()
  private readonly trauma = new CameraTrauma(1)
  private readonly contact = new ContactOnset()
  private readonly landing = new LandingOnset()
  private readonly thumps = new PieceThumps()
  private hearing?:()=>void
  private readonly shift = new Vector3()
  private readonly camera = new PerspectiveCamera(59,1,.11,6500)
  private readonly rain?:ReturnType<typeof makeRain>
  private readonly stunts:ReturnType<typeof stuntCourse>
  private readonly signs?:TrickSigns
  private readonly jump=makeJumpPose()
  private readonly ride=makeRide()
  private readonly lens=makeLens()
  private readonly hitLens=new HitLens()
  private readonly local = makeTrackFrame()
  private readonly rival = makeTrackFrame()
  private readonly ahead = makeTrackFrame()
  private readonly up = new Vector3()
  private readonly facing = new Vector3()
  private readonly eye = new Vector3()
  private readonly target = new Vector3()
  private readonly basis = new Matrix4()
  private readonly lamps:number
  private nextBroadcast=0
  private doneAt=0
  private ended=false

  constructor(private readonly ctx:FieldContext, hint:DriveHint) {
    const link=ctx.lan
    if(!link || link.mode!=='circuit' || link.trackId!==ctx.track.id || !isRacingTrack(ctx.track))
      throw new Error('Missing LAN circuit')
    this.link=link
    const selected=link.players.map(p=>cars.find(car=>car.id===p.car)??cars[0])
    const assisted=link.players.map(p=>p.assisted!==false)
    const handicaps=link.players.map(p=>p.handicap??0)
    if(link.host) this.sim=new CircuitHost(ctx.track,selected,assisted,crypto.getRandomValues(new Uint32Array(1))[0],handicaps)
    const view=this.view=new CircuitPlayback(ctx.track,selected,link.slot,assisted[link.slot],handicaps)
    this.following=link.slot
    this.models=view.racers.map(({car},i)=>{
      // Every car of the room is as it left the factory. Only the lightning comes along, on one's own car and one's own screen.
      const tune=makeTune(car)
      if(view.order[i]===link.slot && hasBolt(car))tune.bolt=ctx.tune(car).bolt
      const vehicle=withLanPlate(link,view.order[i],car.id,()=>makeVehicle(car,tune))
      if(view.order[i]===link.slot)dressSagaCar(car,vehicle)
      if(ctx.prepareVehicle) ctx.prepareVehicle(vehicle)
      else {
        if(ctx.light==='rain') applyRainFinish(vehicle.root)
        const pool=vehicle.root.getObjectByName('Tyre shadows and sill light')
        if(pool instanceof Mesh && ctx.light!=='aurora' && ctx.light!=='rain')
          pool.material.color.multiplyScalar(ctx.light==='day'?.32:.67)
      }
      this.pools.push(vehicle.root.getObjectByName('Tyre shadows and sill light'))
      ctx.root.add(vehicle.root)
      return vehicle
    })
    this.lamps=lampPower[ctx.light]
    if(!ctx.prepareVehicle && ctx.light==='rain') {
      this.rain=makeRain()
      ctx.root.add(this.rain.root,rainLight(this.rain.beams))
    }
    this.wakes=[]
    for(let i=0;i<selected.length;i+=4) this.wakes.push(wake(ctx,view,this.models,i))
    this.powers=new TrackPowers(ctx.track,ctx.light,ctx.winter)
    this.powers.bindCars(this.models.map(({root,lamps},i)=>({root,id:view.racers[i].car.id,paint:lamps.paint,body:lamps.frame,halfWidth:view.racers[i].halfWidth,halfLength:view.racers[i].halfLength})))
    this.stunts=stuntCourse(ctx.track,ctx.light,!!ctx.winter,'forks')
    ctx.root.add(this.powers.root,this.stunts.root)
    if(view.tricks) {
      this.signs=new TrickSigns(ctx.track,ctx.light,!!ctx.winter,[{root:this.models[0].root,tall:hasTallCab(view.racers[0].car)}])
      ctx.root.add(this.signs.root)
    }
    this.hud=new Hud(ctx.hud,view,{camera:0,tunes:{},motion:ctx.motion},this.camera,
      hint,link.driver)
    this.markers=ctx.hud.querySelectorAll<SVGGElement>('.hud-rival')
    this.info.className='circuit-link'
    this.message.className='circuit-message'
    this.message.setAttribute('role','status')
    ctx.hud.append(this.info,this.message)
    this.render(0,false)
  }

  update(dt:number, input:Drive) {
    if(this.ended) return
    const { link, sim, view } = this
    const ready=link.ready()
    if(ready && !view.latest?.done) {
      if(sim) {
        for(let i=0;i<link.players.length;i++) {
          this.online[i]=link.connected(i)
          this.controls[i]=i===link.slot?input:link.input(i)
        }
        sim.advance(dt,this.controls,this.online)
        if(view.latest?.tick!==sim.tick) {
          const snapshot=sim.snapshot()
          view.accept(snapshot)
          if(sim.tick>=this.nextBroadcast || sim.done) {
            link.publish(snapshot)
            this.nextBroadcast=sim.tick-sim.tick%snapshotTicks+snapshotTicks
          }
        }
      } else {
        link.send(input)
        view.accept(link.snapshot)
      }
    }
    view.sample(dt)
    // Nitro audio follows the local button edge, even when assist briefly
    // trims the boost or a guest is interpolating between host snapshots.
    view.boostRequested=input.boost
    this.render(dt,ready)
    const final=view.latest
    if(final?.done && (this.doneAt+=dt)>=1.4) {
      this.ended=true
      link.results=final
      const first=view.standings[0]
      const winner=final.seats[first].finished===null?tr('Time limit','Tíminn er liðinn'):
        link.players[first].name+tr(' wins',' sigrar')
      const {finished,distance}=final.seats[link.slot]
      const result=finished===null?lapPercent(distance,view.track.length)+tr('% of lap','% af hring'):clock(finished)
      this.ctx.end(winner+' · '+placing(view.position)+' · '+result)
    }
  }

  private render(dt:number, ready:boolean) {
    const { ctx, view, chase, eye, target, camera }=this
    const { track }=view
    // After the finish rollout, keep the family watching the next driver
    // home. Hold that shot through the last crossing and results transition.
    const follow=view.latest?.done?this.following:view.watching
    if(follow!==this.following) {
      this.following=follow
      this.chase.reset()
      this.trauma.reset()
      this.contact.reset()
      this.landing.reset()
      this.thumps.reset()
      ctx.hud.classList.toggle('circuit-watching',follow!==this.link.slot)
      this.markers.forEach((marker,i)=>marker.classList.toggle('circuit-focus',view.order[i+1]===follow))
    }
    const focus=view.order.indexOf(follow)
    const player=view.bySlot[follow]
    const motion=ctx.motion!==false
    const tall=hasTallCab(player.car)
    let lift=0, pitch=0
    const frame=track.at(player.distance,this.local)
    const ahead=track.at(player.distance+14,this.ahead)
    let hidden=0
    for(let i=0;i<this.models.length;i++) {
      const model=this.models[i], r=view.racers[i]
      const gap=r.distance-player.distance
      // A following bumper can sit directly between the camera and the
      // local roof. Keep that rival on the map, out of the chase lens.
      const obscures=gap<0 && gap>-(tall?11:9) && Math.abs(r.lateral-player.lateral)<1.6
      model.root.visible=i===focus || (!obscures && Math.abs(gap)<350 &&
        (r.finished===null || view.time-r.finished<2))
      if(!model.root.visible) { hidden|=1<<i; continue }
      const at=track.at(r.distance,this.rival)
      const elevated=stuntFrame(track,r.distance,r.lateral,r.speed,at,this.jump)
      if(i===focus) {
        lift=this.jump.lift
        pitch=this.jump.pitch
      }
      model.root.position.copy(at.position).addScaledVector(at.right,r.lateral)
      this.up.crossVectors(at.right,at.forward).normalize()
      model.root.position.addScaledVector(this.up,.013)
      const pool=this.pools[i]
      if(pool)pool.visible=!this.jump.airborne
      pressCar(model.root,view.items.states[i]?.reaction,view.items.states[i]?.react,motion,1-(motion?.046*this.jump.compression:0),elfSize(running(view.items.states[i],'elf')))
      this.facing.copy(at.forward).negate()
      model.root.quaternion.setFromRotationMatrix(this.basis.makeBasis(at.right,this.up,this.facing))
      model.root.rotateY(-r.yaw)
      const twist=applyReaction(model.root,view.items.states[i]?.reaction,view.items.states[i]?.react,r,track,view.order[i],motion,elevated)||elevated?0:fitRoadContact(model.root,track,at,r)
      if(motion) model.root.position.y+=view.hops[view.order[i]]*.16
      model.update(dt,r.speed,r.steer,r.brake,r.boost,motion,twist,view.countdown>0&&!i?view.rpm:undefined)
    }
    if(this.lamps) aimLamps(this.models[focus],{power:this.lamps,others:this.models,skirt:1})
    for(const update of this.wakes) update(dt)
    const scene:SceneState=focus===0?view:{player,track,racers:view.racers,countdown:0,time:view.time,impact:0,drifting:false}
    // After finishing, see the cogs and oil warnings of the driver on camera.
    // HUD and engine feedback still belong to the local seat.
    view.items.playerIndex=focus
    this.stunts.update(dt,scene,motion,false,NaN,NaN,hidden)
    this.signs?.update(dt,scene,undefined,motion)
    this.powers.update(view,scene,motion)
    view.items.playerIndex=0
    chase.update(scene,frame,ahead,dt,motion,tall,false,false)
    const intro=motion?MathUtils.smootherstep(view.countdown,.4,3):0
    eye.copy(frame.position).addScaledVector(frame.right,player.lateral+chase.side-.52*player.yaw-1.26*intro)
      .addScaledVector(frame.forward,-((tall?8.75:6.85)+chase.back-.75*intro))
    eye.y+=(tall?4.25:2.94)+chase.height-.56*intro
    const bend=(ahead.position.x-frame.position.x)*frame.right.x+(ahead.position.z-frame.position.z)*frame.right.z
    target.copy(frame.position).addScaledVector(frame.forward,12-6*intro)
      .addScaledVector(frame.right,player.lateral+MathUtils.clamp(bend*.42,-2.2,2.2)+player.yaw*2)
    target.y+=tall?.45:-.06
    const here=this.models[focus].root.position
    // The set-piece director places eye and target; a ring takes the side view.
    const ride=rideAt(track,player.distance,this.ride)
    const loop=ride.side
    // Refilled in place: no allocation per frame. The eye and target are
    // built on the base road, so the chase block raises them by the lift.
    const lens=this.lens
    lens.here=here; lens.eye=eye; lens.target=target; lens.forward=frame.forward; lens.right=frame.right
    lens.lift=lift; lens.pitch=pitch; lens.raise=lift; lens.bumper=false; lens.rider=false; lens.reach=0
    lens.split=false; lens.motion=motion; lens.lateral=player.lateral; lens.rise=trickRise(player.trick,player.distance)
    const thrown=view.items.states[focus]
    const shot=directCamera(track,player.distance,ride,lens)+(motion ? this.hitLens.place(dt,thrown?.reaction,thrown?.react ?? 0,this.models[focus].root,frame.position.y+lift,eye,target,frame.forward,frame.right,false,elfSize(running(thrown,'elf'))) : 0)
    // A surface piece's lift is no airtime: it thumps on its cues instead.
    this.shake(dt,scene.impact,loop ? 0 : lift,loop ? 0 : landingLift(ride.spec,lift),player.distance,player.speed,
      motion,eye,target,loop ? .5 : 1,here,
      focus===0 ? view.impactKind : 'car')
    // Match Stage.landscapeView for the projected roof/door indicators
    // and camera-relative rain, without a second render or a readback.
    const fov=59+chase.zoom+this.trauma.fov+shot
    camera.aspect=window.innerWidth/Math.max(1,window.innerHeight)
    camera.fov=MathUtils.radToDeg(2*Math.atan(Math.tan(MathUtils.degToRad(fov*.5))*Math.max(1,1.23/camera.aspect)))
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    this.rain?.update(camera,this.models,view.time-view.countdown,player.speed,motion,this.models.length>4)
    ctx.grid?.(view.countdown)
    ctx.draw(eye,target,fov,dt,this.models[focus],player.speed)
    ctx.engine?.(dt,view)
    this.hud.update(view)
    this.timing(ready)
  }

  // The field draw aims its lens from an eye and a target, which cannot
  // carry a roll. Shift both by the trauma offset and keep the horizon level.
  private shake(dt:number, impact:number, lift:number, carried:number, distance:number, speed:number, motion:boolean,
    eye:Vector3, target:Vector3, travel:number, at:Vector3, cause:ImpactCause) {
    const { trauma, camera }=this
    this.hearing ??= impacts.subscribe(e=>trauma.hear(e,0,camera.position))
    if(dt>0) {
      // RaceFoley and StuntSound already play these with the same rule.
      const contact=this.contact.step(impact,dt)
      if(contact) impacts.emit({kind:'crash',intensity:contact,cause,seat:0,audio:false,x:at.x,y:at.y,z:at.z})
      const landing=Math.max(this.landing.step(carried,dt),this.thumps.step(this.view.track,distance,speed,dt,this.view.time))
      if(landing) impacts.emit({kind:'landing',intensity:landing,cause:'landing',seat:0,audio:false,
        x:at.x,y:at.y,z:at.z})
    }
    trauma.rumble=lift>.05 ? 0 : MathUtils.smoothstep(speed,12,45)*(this.view.track.id==='airport' ? .25 : 1)
    trauma.update(dt,motion)
    camera.position.copy(eye)
    camera.lookAt(target)
    trauma.apply(camera,0,travel)
    this.shift.subVectors(camera.position,eye)
    eye.add(this.shift)
    target.add(this.shift)
    const {x,y,z,w}=camera.quaternion
    impacts.listen(camera.position.x,camera.position.y,camera.position.z,1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w))
  }

  private timing(ready:boolean) {
    const { view, link }=this
    const frame=view.latest
    const local=frame?.seats[link.slot]
    const info = !frame || view.countdown>0 ? link.players.length+tr(' drivers · Stock builds',' ökumenn · Óbreyttir bílar') :
      frame.done ? tr('Final order · ','Úrslit · ')+placing(view.position) :
      local?.finished!=null ? tr('Finished · ','Í mark · ')+clock(local.finished) : this.gap()
    if(this.info.textContent!==info) this.info.textContent=info
    const left=frame ? Math.ceil((frame.deadline-frame.tick)/tickRate) : 0
    const watching=this.following
    const message=!ready?tr('Waiting for drivers','Beðið eftir ökumönnum'):frame?.done?tr('Finish','Keppni lokið'):
      view.stalled?tr('Waiting for host','Beðið eftir gestgjafa'):frame && watching!==link.slot?
        tr('Watching ','Á braut · ')+link.players[watching].name+' · '+lapPercent(frame.seats[watching].distance,view.track.length)+'%':
      local?.finished!=null?tr('Finished · ','Í mark · ')+placing(view.position):
      frame && left<=30?tr('Finish in '+left+' s',left+' sek. eftir'):''
    if(this.message.textContent!==message) this.message.textContent=message
    this.ctx.hud.classList.toggle('circuit-wait',!ready)
  }

  private gap() {
    const rival=this.view.rivalGap
    if(!rival) return tr('Last driver on track','Aðeins þú á braut')
    const {slot,position,distance,ahead,finished}=rival
    return gapText(this.link.players[slot].name,position,distance,ahead,finished)
  }

  dispose() {
    this.ended=true
    this.hearing?.()
    this.hud.dispose()
    this.ctx.hud.classList.remove('circuit-wait','circuit-watching')
    this.info.remove()
    this.message.remove()
    // Stage owns and disposes the complete group, including hidden vehicles.
  }
}
