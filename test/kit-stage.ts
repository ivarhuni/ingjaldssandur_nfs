// A mission in its real frame, in Node: the kit with its strip, its host and its
// keys on a small document, run as main.ts runs it. Nothing is drawn.
import type { TestContext } from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext, FieldMode } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { MissionKit, type KitHouse } from '../src/mission-kit'
import { road624 } from '../src/road-624'
import type { StoryInput } from '../src/story-controls'
import { miniDocument, MiniElement } from './mini-dom'
import { clearFarms, deliverFarms, farmShape } from '../src/farm-models'
import { readFileSync } from 'node:fs'

export const hands=(more:Partial<StoryInput>={}):StoryInput=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,item:false,shiftUp:false,shiftDown:false,reset:false,go:false,kvitta:false,...more})

/** A document whose canvases swallow every drawing call. */
export function paperDocument(t:TestContext) {
  const body=miniDocument(t)
  const paint:object=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:key==='data'?new Uint8ClampedArray(4*1024*1024):paint,apply:()=>paint,set:()=>true})
  Object.assign(MiniElement.prototype,{animate:()=>({cancel(){},finished:Promise.resolve()})})
  const saved=Object.getOwnPropertyDescriptor(globalThis,'innerHeight')
  Object.defineProperty(globalThis,'innerHeight',{configurable:true,value:1080})
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'innerHeight',saved);else Reflect.deleteProperty(globalThis,'innerHeight')})
  // Some saves ask the window for their store.
  Object.defineProperty(window,'localStorage',{configurable:true,get:()=>globalThis.localStorage})
  const page=document as unknown as {createElement:(tag:string)=>unknown}, make=page.createElement
  page.createElement=tag=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>paint,toDataURL:()=>''}:make(tag)
  if(!('Path2D' in globalThis)) {
    Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class{addPath(){}}})
    t.after(()=>Reflect.deleteProperty(globalThis,'Path2D'))
  }
  return body
}
export interface StageOptions {
  car?:string
  winter?:boolean
  light?:FieldContext['light']
  /** What the second of two has down. Nobody when it is absent. */
  second?:()=>StoryInput
  house?:Partial<KitHouse>
  ctx?:Partial<FieldContext>
}
export function kitStage(t:TestContext,make:(ctx:FieldContext)=>FieldMode&{readonly phase?:string},{car:id='cx30',winter=false,light='day',second,house,ctx:more}:StageOptions={}) {
  const body=paperDocument(t), car=cars.find(c=>c.id===id)!, ends:string[]=[]
  let now=hands()
  const down=(d:StoryInput)=>d.throttle>=.45
  const ctx={root:new T.Group(),hud:body,track:road624,light,winter,car,motion:true,tune:makeTune,ground:drivingSurface(road624),
    draw(){},end:(text:string)=>{ends.push(text)},driverHero:()=>'aron',heroPedals:()=>({aron:0,joi:0}),
    hint:(key:string,seat?:string)=>seat==='helper'?{throttle:'\u2191',item:'M',steer:'\u2190 / \u2192'}[key]??key:{throttle:'W',item:'V',steer:second?'A / D':'\u25C0 / \u25B6'}[key]??key,
    pedals:()=>second?[down(now),down(second())]:undefined,seats:()=>second?{driver:now,helper:second()}:undefined,second:()=>second?.(),...more} as unknown as FieldContext
  const world=new T.Scene()
  world.add(ctx.root)
  yard(t,world)
  const kit=ctx.kit=new MissionKit(ctx,{id:'t',title:'Verkið',picture:'<path d="M0 0"/>',feast:false,over(){},idles:true,...house})
  ctx.draw=kit.draw
  const field=make(ctx)
  kit.begins(field.phase)
  let clock=0
  /** One frame, in the order of main.ts. */
  const frame=(input:StoryInput=hands(),dt=1/30)=>{
    now=input
    const mate=second?.(), merged=mate?{...input,throttle:Math.max(input.throttle,mate.throttle),item:mate.item,boost:mate.boost}:input
    clock+=dt
    const own=kit.frame(dt,merged)
    if(!kit.still)field.update(own,kit.pedals(merged))
  }
  const keys=()=>body.querySelectorAll('.glass-key').filter(key=>visible(key)).map(key=>({cap:key.querySelector('kbd')!.textContent,seat:key.dataset.seat,hand:key.dataset.hand===''}))
  return {body,ctx,kit,field,ends,frame,keys,get clock() {return clock},
    run(seconds:number,input:StoryInput=hands(),each?:()=>void) {for(let i=0;i<Math.round(seconds*30)&&!kit.winning;i++){frame(input);each?.()}}}
}
/** The houses of Brekka as the valley has them, for whoever washes them. */
function yard(t:TestContext,world:T.Scene) {
  const file=readFileSync(new URL('../public/farms/brekka.farm',import.meta.url))
  deliverFarms(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength) as ArrayBuffer)
  t.after(clearFarms)
  for(const [name,id,x,y,z,yaw] of [['Farms · brekka','brekka',-7.43,41.52,-18.35,.129],['Farms · brekka-garage','brekka-garage',17.73,39.42,-27.73,.230]] as const) {
    const lod=new T.LOD()
    lod.name=name;lod.position.set(x,y,z);lod.rotation.y=yaw
    lod.addLevel(new T.Mesh(farmShape(id,0)!,new T.MeshStandardMaterial()))
    world.add(lod)
  }
}
/** Nothing above it is hidden either. */
export function visible(node:MiniElement):boolean {for(let at:MiniElement|undefined=node;at;at=at.parent)if(at.hidden)return false;return true}
/** The file a mission begins in, without what its card loads beside it: the rock physics does not run in Node. */
export async function entry(name:string) {
  const {card}=await import('../src/missions/'+name+'/card') as {card:{load():Promise<unknown>}}
  return String(card.load).match(/import\((?:"|')\.\/([\w-]+)/)![1]
}
