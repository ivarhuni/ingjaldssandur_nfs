import type { FieldContext } from './field'
import type { Car, Drive, Tune, VehicleModel } from './types'
import { cars } from './cars'
import { crash } from './crash-guard'
import { plateNames, plateStyle, withPlate } from './plates'
import { terrainFor } from './terrain-height'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { makeTrailVehicle } from './trail-vehicles'
import { RoamDrive } from './roam-drive'
import { roamFinds } from './roam-discoveries'
import { Shadows } from './shadows'
import { SeaCraft } from './sea-craft'
import { openStrand } from './sea-play'

type Field=Pick<FieldContext,'root'|'track'|'ground'|'car'|'tune'|'prepareVehicle'|'driverHero'|'chime'>
type Station={readonly id:'quad'|'six',readonly x:number,readonly z:number,readonly radius:number}
export type RoamRide='car'|Station['id']
export const rideStations:readonly Station[]=roamFinds.flatMap(({kind,x,z,radius})=>
  kind==='quad'||kind==='six'?[{id:kind,x,z,radius}]:[])

type Rig={car:Car,tune:Tune,model:VehicleModel}
const range=(point:Station,run:RoamDrive)=>(point.x-run.x)**2+(point.z-run.z)**2

// Share the trail rigs and their headlamps, steered wheels and helmeted
// riders. A parked rig rests beside the stop with its saddle empty.
function borrow(ctx:Field,site:Station) {
  const six=site.id==='six',bike=cars.find(car=>car.id==='motorbike')!
  const car={...bike,voice:site.id,model:six?'6×6':'4×4',topSpeed:(six?24:22)*3.6,
    grip:1.23,acceleration:six?7.2:10.4}
  const tune=ctx.tune(bike)
  const model=withPlate(bike.id,plateNames[ctx.car.id],
    ()=>makeTrailVehicle(site.id,car,tune,ctx.ground,ctx.driverHero),plateStyle(ctx.car.id))
  const {root,axles}=model
  const riders=root.getObjectsByProperty('name','Snow helmet').map(helmet=>helmet.parent!)
  const x=site.x+3.8,z=site.z+1.9,yaw=-.72
  const dx=Math.sin(yaw),dz=-Math.cos(yaw),a=-axles.front,b=axles.rear
  const f=ctx.ground(x+a*dx,z+a*dz),r=ctx.ground(x-b*dx,z-b*dz)
  const bank=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
  const height=(f*b+r*a)/(a+b)+.023
  function park(){
    root.position.set(x,height,z)
    root.rotation.set(Math.atan2(f-r,a+b),-yaw,Math.atan2(bank,2),'YXZ')
    model.resetMotion?.()
    model.update(1/60,0,0,false,false,false)
    for(const rider of riders)rider.visible=false
  }
  function mount(){
    for(const rider of riders)rider.visible=true
    root.visible=true
  }
  park()
  return {car,tune,model,park,mount}
}

// Only the active ride advances. Returning a loan anywhere keeps the same
// world pose and fuel, even after recovering to the road a valley away.
export class RoamRides {
  private readonly land
  private readonly rigs
  private current:RoamRide='car'
  private driving:RoamDrive
  private readonly crafts
  private pressed=true

  constructor(private readonly ctx:Field) {
    const land=terrainFor(ctx.track)
    this.land={...openStrand(land),pace:{road:land.nearbyRoad,height:land.height}}
    const car=ctx.car,tune=ctx.tune(car)
    const loan=(id:Station['id'])=>borrow(ctx,rideStations.find(s=>s.id===id)!)
    this.rigs={car:{car,tune,model:makeVehicle(car,tune)},quad:loan('quad'),six:loan('six')}
    dressSagaCar(car,this.rigs.car.model)
    this.driving=new RoamDrive(this.land,car,tune)
    // Each of them has a boat folded away in it, for the sea (src/sea-play.ts).
    this.crafts={car:new SeaCraft(this.rigs.car.model,car),quad:new SeaCraft(this.rigs.quad.model,this.rigs.quad.car,'quad'),six:new SeaCraft(this.rigs.six.model,this.rigs.six.car,'six')}
    for(const {model} of Object.values(this.rigs)){
      model.clean=true
      ctx.prepareVehicle?.(model)
      Shadows.prepare(model.root)
      ctx.root.add(model.root)
    }
    this.previews()
  }

  get ride(){return this.current}
  get run(){return this.driving}
  get model(){return this.rigs[this.current].model}
  get car(){return this.rigs[this.current].car}
  get tune(){return this.rigs[this.current].tune}
  get craft(){return this.crafts[this.current]}
  get nearby(){return rideStations.find(site=>range(site,this.driving)<=site.radius**2)}
  get offer():RoamRide|undefined {
    if(Math.abs(this.driving.speed)>2)return
    return this.current==='car'?this.nearby?.id:'car'
  }

  private previews(){
    for(const {id} of rideStations){
      if(id===this.current)continue
      const {root}=this.rigs[id].model
      const d=(root.position.x-this.driving.x)**2+(root.position.z-this.driving.z)**2
      root.visible=d>3.5**2&&d<145**2
    }
  }

  swap():boolean {
    const next=this.offer
    if(!next)return false
    const old=this.driving
    const {car,tune,model}:Rig=this.rigs[next]
    model.root.position.copy(this.model.root.position)
    model.root.quaternion.copy(this.model.root.quaternion)
    if(this.current!=='car')this.rigs[this.current].park()
    if(next!=='car')this.rigs[next].mount()
    this.rigs.car.model.root.visible=next==='car'
    this.current=next
    model.resetMotion?.()
    crash.guard?.retired?.(old)
    const run=this.driving=new RoamDrive(this.land,car,tune)
    run.x=old.x;run.z=old.z;run.yaw=old.yaw
    run.nitro=old.nitro;run.speed=old.speed;run.steer=old.steer
    this.previews()
    this.ctx.chime?.(next==='car'?523.25:next==='six'?783.99:659.26)
    return true
  }

  update(dt:number,input:Drive):boolean {
    const press=input.item&&!this.pressed
    this.pressed=!!input.item
    if(press&&!input.reset&&this.swap())return true
    this.driving.update(dt,input)
    this.previews()
    return false
  }
}
