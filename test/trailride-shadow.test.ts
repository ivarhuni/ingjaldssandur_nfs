import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,Vector3} from 'three'
import {cars,makeTune} from '../src/cars'
import {drivingSurface} from '../src/field-session'
import {road624} from '../src/road-624'
import {Trailride} from '../src/trailride'

test('the sled keeps one contact patch on the snow through takeoff, flight, landing and rejoin',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  const node=():object=>({style:{},dataset:{},classList:{toggle(){}},children:[{style:{}}]})
  const panel={dataset:{},querySelector:node,hasAttribute:()=>false,toggleAttribute(){},remove(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>panel}})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const car=cars.find(c=>c.id==='motorbike')!,ground=drivingSurface(road624)
  const gas={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
    handbrake:false,reset:false,item:false}
  for(const motion of [true,false]){
    const root=new Group()
    const ride=new Trailride({root,ground,car,tune:makeTune,track:road624,winter:true,light:'aurora',motion,
      hud:{append(){}} as unknown as HTMLElement,draw(){},end(){}},false,()=>'', 'sled')
    const {play}=ride
    ride.advance()
    const [shadow,...extra]=root.getObjectsByProperty('name','Tyre shadows and sill light')
    assert.ok(shadow instanceof Mesh&&!extra.length&&!shadow.castShadow)
    root.updateMatrixWorld(true)
    const atRest=shadow.matrix.clone(),opacity=shadow.material.opacity
    for(let i=0;i<1800&&!play.lift;i++)ride.update(1/60,gas)
    assert.ok(play.lift>0&&play.altitude===0,'takeoff has pitch before it has height')
    let peak=0
    for(let i=0;i<60&&play.lift;i++){
      root.updateMatrixWorld(true)
      for(const along of [.897,0,-.722]){
        const p=new Vector3(0,along,0).applyMatrix4(shadow.matrixWorld)
        const gap=p.y-ground(p.x,p.z)
        assert.ok(gap>.025&&gap<.075,'shadow clearance '+gap)
      }
      if(play.altitude>1){
        peak++
        assert.ok(shadow.visible&&shadow.material.opacity>0&&shadow.material.opacity<opacity)
        assert.ok(new Vector3().setFromMatrixColumn(shadow.matrixWorld,0).length()<1)
      }
      ride.update(1/60,gas)
    }
    assert.ok(peak>0)
    assert.equal(play.lift,0)
    const restored=()=>{
      root.updateMatrixWorld(true)
      assert.equal(shadow.matrixAutoUpdate,true)
      assert.deepEqual(shadow.matrix,atRest)
      assert.equal(shadow.material.opacity,opacity)
    }
    restored()
    play.lift=.46
    ride.update(1/60,gas)
    assert.ok(shadow.material.opacity<opacity)
    ride.update(1/60,{...gas,reset:true})
    restored()
    ride.dispose()
  }
})
