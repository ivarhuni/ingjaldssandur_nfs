import * as T from 'three'
import type { DriverId } from '../driver-roster'
import type { ItemKind } from '../item-core'
import type { BodyLoad } from '../sprung-body'
import type { Car, Racer, Track, Vehicle } from '../types'
import { bikeInterior } from './bike'
import { roadInterior } from './cabin'
import type { Linking } from './bench'
import type { Dot, Song } from './instruments'
import type { Reading } from './signals'
import type { Interior } from './interior'
import { atRest, feel, Head } from './motion'
import { paints } from './sunlight'
import { tractorInterior } from './tractor'
import { ease } from './trim'
export { roomOf } from './cabin'

// The view from the driver's seat. A cockpit belongs to one car and stays
// hidden until its driver asks for it: then the painted glass goes, the cabin
// appears, and the lens sits where the driver's eyes are.

export interface CockpitFrame {
  player:Racer
  track:Track
  reading:Reading
  dots:readonly Dot[]
  song?:Song
  /** How far the road turns within the next second, radians. Right is positive. */
  bend:number
  motion:boolean
  /** What pushes the body about, how far the car slides (0..1), and how far its nose points away from its way, radians, right positive. */
  load?:Readonly<BodyLoad>
  slide:number
  slip:number
  /** Rain, 0..1, and its clock. */
  wet:number
  time:number
}

const up=new T.Vector3(0,1,0)

export class Cockpit {
  private readonly shell:T.Object3D
  private shown=false
  // Somebody looked from elsewhere for a while: the head has not felt what the car did.
  private away=true
  private turned=0
  private gear=1
  private reach=1
  private beat=0
  private readonly head=new Head()
  private readonly pressed=new T.Vector3(1,1,1)
  private readonly touch=atRest()
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Quaternion()
  private readonly level=new T.Quaternion()

  /** alone: one driver has the whole screen, so there is time to draw the road behind for the mirrors. */
  static for(car:Car, vehicle:Vehicle, alone=true, person?:DriverId):Cockpit|undefined {
    const fit=tractorInterior(car,vehicle,alone,person) ?? bikeInterior(car,vehicle,alone,person) ?? roadInterior(car,vehicle,alone)
    return fit && new Cockpit(fit,vehicle.root)
  }

  private constructor(private readonly fit:Interior, private readonly car:T.Object3D) {
    this.shell=fit.body.shell
    fit.bench.root.add(fit.arms.root)
    this.shell.add(fit.bench.root)
    this.pose(0)
  }

  get root() { return this.fit.bench.root }
  get seat() { return this.fit.seat }
  get visible() { return this.shown }
  /** The dash has a screen with the course on it. */
  get charted() { return !!this.fit.screen }
  /** seated: only this picture is another driver's, the one in this seat has not left it. */
  show(on:boolean, seated=false) {
    this.away||=!on && !seated
    if (this.shown===on) return
    this.shown=on
    this.root.visible=on
    this.fit.body.make(on)
  }

  /** Work out the light of the cabin, once the car stands in its scene. */
  prepare(renderer?:T.WebGLRenderer, deck:readonly ItemKind[]=[]) {
    const {bench}=this.fit
    bench.shine(renderer)
    // Its program has to be there before the first look out of the seat.
    if (paints(renderer)) { bench.root.visible=true; bench.sun.draw(renderer,bench.root,bench.light.sun.value,true); bench.root.visible=this.shown }
    this.fit.holder?.stock(deck)
    this.fit.cluster.reset?.()
  }

  /** The sun comes in anew every frame. Call before a picture from this seat, once the car stands where it will be drawn. */
  shine(renderer:T.WebGLRenderer, scene:T.Scene) {
    if (!this.shown) return
    const {light,sun,root}=this.fit.bench, key=this.key?.parent===scene ? this.key : this.key=scene.children.find(o=>o instanceof T.DirectionalLight) as T.DirectionalLight|undefined
    root.updateWorldMatrix(true,true)
    if (key) {
      light.sunward.value.setFromMatrixPosition(key.matrixWorld).sub(spot.setFromMatrixPosition(key.target.matrixWorld)).normalize()
      light.sun.value.copy(light.sunward.value).transformDirection(light.frame.value)
    }
    sun.draw(renderer,root,light.sun.value,!!key && key.intensity>.02)
  }
  private key?:T.DirectionalLight

  /** Draw what the mirrors see. Call before the picture itself, once the cars stand in place. */
  reflect(renderer:T.WebGLRenderer, scene:T.Scene, own:T.Object3D) { if (this.shown) this.fit.rear?.draw(renderer,scene,this.shell,own) }

  /** At rest: a new line-up, a retry. */
  reset() {
    this.fit.rear?.fresh()
    this.turned=0
    this.reach=1
    this.head.reset()
    for (const a of this.fit.alive) a.reset()
    this.fit.cluster.reset?.()
    this.fit.holder?.reset()
    this.fit.windscreen?.reset()
    this.away=true
    this.pose(0)
  }

  private pose(away:number) {
    const {wheel,column,arms,lever}=this.fit
    wheel.rotation.z=-this.turned
    wheelFrame.makeRotationZ(-this.turned).premultiply(column)
    arms.pose(wheelFrame,lever,away)
  }

  update(dt:number, f:CockpitFrame) {
    const {player,reading}=f, {fit}=this, still=!f.motion
    // A quick rack: a quarter turn in the slow bends, a nudge at speed.
    const want=player.steer*T.MathUtils.lerp(fit.lock[0],fit.lock[1],T.MathUtils.smoothstep(player.speed,8,58))
    this.turned+=(want-this.turned)*(dt>0 ? 1-Math.exp(-dt*15) : 0)
    if (reading.gear!==this.gear) {
      if (reading.gear>this.gear && Math.abs(this.turned)<.5 && reading.speed>4) this.reach=0
      this.gear=reading.gear
    }
    this.reach=Math.min(1,this.reach+dt/.52)
    const away=Math.sin(Math.PI*ease(0,1,this.reach))
    this.pose(this.reach<1 ? Math.min(1,away*1.25) : 0)
    if (this.away && reading.time>0) fit.cluster.settle?.(reading)
    fit.cluster.update(dt,reading)
    this.beat+=dt
    fit.screen?.update(dt,f.track,f.dots,f.song,this.beat,reading)
    fit.warn?.(dt,reading,this.away)
    fit.holder?.update(dt,reading.pockets,this.beat)
    // What the body feels, and with it everything that is not bolted down.
    const {touch}=this
    feel(touch,this.away ? undefined : f.load,0)
    if (dt>0 && this.away) { this.away=false; this.head.reset(); for (const a of fit.alive) a.reset() }
    touch.speed=player.speed; touch.steer=player.steer; touch.slide=f.slide; touch.slip=f.slip; touch.bend=f.bend
    touch.brake=player.brake; touch.boost=reading.boost; touch.still=still
    this.head.update(dt,touch)
    if (dt>0) for (const a of fit.alive) a.update(dt,touch,reading)
    fit.bench.light.night.value=reading.night
    fit.windscreen?.update(dt,{wet:f.wet,time:f.time,speed:player.speed,cold:reading.cold,rough:Math.min(1,Math.abs(this.touch.ground)*70),slam:this.touch.slam})
  }

  /** A knock from below or the side, 0..1. */
  jolt(strength:number) { this.head.jolt(strength) }

  /** Put the lens at the driver's eyes. Call when the car stands where it will be drawn. From here to rise() it has its
   *  own size: however flat the waffle iron pressed it, or small the elves made it, the driver sits in a whole cabin. */
  place(camera:T.PerspectiveCamera, motion:boolean) {
    const {shell,fit}=this
    this.pressed.copy(this.car.scale)
    this.car.scale.setScalar(1)
    shell.updateWorldMatrix(true,false)
    fit.bench.light.frame.value.copy(shell.matrixWorld).invert()
    this.eye.copy(fit.seat.eye)
    if (motion) this.eye.add(this.head.at)
    camera.position.copy(this.eye).applyMatrix4(shell.matrixWorld)
    shell.matrixWorld.decompose(spot,this.aim,scale)
    // The neck takes out some of the roll, as a driver's does, and lets go little by little as the car goes over.
    const hold=.45*T.MathUtils.smoothstep(carUp.set(0,1,0).applyQuaternion(this.aim).y,.1,.95)
    if (hold>0) {
      ahead.set(0,0,-1).applyQuaternion(this.aim)
      right.crossVectors(ahead,up).normalize()
      carUp.crossVectors(right,ahead)
      this.level.setFromRotationMatrix(basis.makeBasis(right,carUp,ahead.negate()))
      this.aim.slerp(this.level,hold)
    }
    const {turn,nod,tilt}=this.head, on=motion ? 1 : 0
    camera.quaternion.copy(this.aim)
    camera.rotateY(-turn*on-.012)
    camera.rotateX(-fit.pitch-nod*on)
    camera.rotateZ(-tilt*on)
    camera.fov=fit.fov+Math.max(0,1.5-camera.aspect)*13
  }

  /** The picture from this seat is drawn: for everybody else the car is as flat or as small as it was. */
  rise() { this.car.scale.copy(this.pressed) }

  /** The race is over. The painted car is whole again, and everything that was only the cabin's goes. */
  dispose(programs?:Linking) {
    this.show(false)
    this.fit.body.dispose()
    this.fit.arms.dispose()
    this.fit.bench.dispose(programs)
  }
}

const wheelFrame=new T.Matrix4(), basis=new T.Matrix4(), spot=new T.Vector3(), scale=new T.Vector3(), ahead=new T.Vector3(), right=new T.Vector3(), carUp=new T.Vector3()
