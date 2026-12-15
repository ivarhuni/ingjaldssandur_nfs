import { MathUtils, Spherical, Vector3 } from 'three'
import { terrainFor } from './terrain-height'
import { viewpoints } from './viewpoints'
import type { Stage } from './stage'
import type { Race } from './race'
import { hasTallCab } from './cars'
import { makeJumpPose, stuntFrame } from './stunt-pose'

export class Photo {
  private shots
  private orbit = new Spherical()
  private maxPhi = 1.67
  private index = 0
  private fov = 40
  private dirty = true
  private viewportRevision = -1
  private events = new AbortController()
  private keys = new Set<string>()
  private dragging = false
  private terrain
  constructor(private stage:Stage, private race:Race, private ui:HTMLElement) {
    this.terrain = terrainFor(race.track)
    const {player,track} = race
    const {distance,lateral,speed} = player
    const anchor = track.at(distance)
    // Match the chassis even in bumper view. At the crown of a loop the
    // roof and the camera both belong below the deck.
    const stunt = stuntFrame(track,distance,lateral,speed,anchor,makeJumpPose())
    const up = new Vector3(0,1,0)
    if(stunt) up.crossVectors(anchor.right,anchor.forward).normalize()
    const tall = hasTallCab(player.car)
    const target = anchor.position.clone().addScaledVector(anchor.right,lateral)
      .addScaledVector(up,tall?1.19:.78)
    const position = target.clone().addScaledVector(anchor.forward,tall?7.8:6.45)
      .addScaledVector(anchor.right,lateral>0?-5:5)
      .addScaledVector(up,stunt?2.3:1.18)
    this.shots = [
      {name: player.car.make+' '+player.car.model, position, target, fov:39},
      ...viewpoints(race.track),
    ]
    this.select(0)
    const {signal} = this.events
    ui.addEventListener('pointerdown',e=>{
      if((e.target as Element).closest('button')) return
      this.dragging=true
      ui.setPointerCapture(e.pointerId)
    },{signal})
    ui.addEventListener('lostpointercapture',()=>this.dragging=false,{signal})
    ui.addEventListener('pointermove',e=>{
      if(this.dragging) this.rotate(-.006*e.movementX,-.005*e.movementY)
    },{signal})
    ui.addEventListener('wheel',e=>{
      e.preventDefault()
      this.zoom(MathUtils.clamp(e.deltaY*.035,-6,6))
    },{passive:false,signal})
    window.addEventListener('keydown',e=>{
      this.keys.add(e.code)
      if(e.code==='KeyH' && !e.repeat) ui.classList.toggle('clean')
    },{signal})
    window.addEventListener('keyup',e=>this.keys.delete(e.code),{signal})
    window.addEventListener('blur',()=>this.keys.clear(),{signal})
  }
  select(delta:number) {
    this.index = (this.index+delta+this.shots.length)%this.shots.length
    const shot = this.shots[this.index]
    this.orbit.setFromVector3(shot.position.clone().sub(shot.target))
    // Inverted shots start below the ordinary tilt limit. Let the driver
    // orbit sideways at that height and return to it after tilting.
    this.maxPhi = Math.max(1.67,this.orbit.phi)
    this.fov = shot.fov
    this.ui.querySelector('[data-view]')!.textContent = shot.name
    this.ui.querySelector('[data-shot]')!.textContent = (this.index+1)+' / '+this.shots.length
    this.dirty = true
  }
  private rotate(horizontal:number, vertical:number) {
    this.orbit.theta += horizontal
    this.orbit.phi = MathUtils.clamp(this.orbit.phi+vertical,.065,this.maxPhi)
    this.dirty = true
  }
  zoom(delta:number) {
    this.fov = MathUtils.clamp(this.fov+delta,12,78)
    this.dirty = true
  }
  draw(dt:number, axes:number[] = []) {
    const stick = (i:number)=> Math.abs(axes[i])>.15?axes[i]:0
    const sideways = +this.keys.has('KeyE')-Number(this.keys.has('KeyQ'))-stick(2)
    const pitch = +this.keys.has('KeyF')-Number(this.keys.has('KeyR'))+stick(3)
    if(sideways||pitch) this.rotate(sideways*dt*1.28,pitch*dt*.86)
    if(!this.dirty && this.viewportRevision===this.stage.viewportRevision) return
    const {target} = this.shots[this.index]
    const eye = new Vector3().setFromSpherical(this.orbit).add(target)
    eye.y = Math.max(eye.y,Math.max(this.terrain.water,this.terrain.height(eye.x,eye.z))+.28)
    this.stage.drawPhoto(eye,target,this.fov)
    this.viewportRevision=this.stage.viewportRevision
    this.dirty = false
  }
  save() {
    this.dirty=true
    this.draw(0)
    const stamp=new Date().toISOString().replaceAll(/[-:]/g,'').slice(0,15).toLowerCase()
    this.stage.savePhoto('sandur-'+this.race.track.id+'-'+this.index+'-'+stamp+'.jpg')
  }
  dispose() {
    this.events.abort()
    this.ui.classList.remove('clean')
  }
}
