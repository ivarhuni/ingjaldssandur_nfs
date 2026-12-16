import assert from 'node:assert/strict'
import test, {type TestContext} from 'node:test'
import {cars,makeTune} from '../src/cars'
import type {FieldContext} from '../src/field'
import {setLanguage} from '../src/i18n'
import {TrailDrive} from '../src/trailride-drive'
import {trailPanel} from '../src/trailride-hud'

const gas={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
  handbrake:false,reset:false,item:false}

function ride(t:TestContext,language:'is'|'en'){
  const car=cars.find(c=>c.id==='motorbike')!
  const play=new TrailDrive('sled',car,makeTune(car),false,{getItem:()=>null,setItem(){}})
  play.advance()
  setLanguage(language)
  const nodes=new Map<string,{textContent:string,style:{}}>()
  const root={dataset:{},innerHTML:'',hasAttribute:()=>false,toggleAttribute(){},
    querySelector(selector:string){
      if(!nodes.has(selector))nodes.set(selector,{textContent:'',style:{}})
      return nodes.get(selector)!
    }}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>root}})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
    setLanguage('en')
  })
  const ctx={hud:{append(){}},hint:(key:string)=>key==='item'?'L1':'R2'} as unknown as FieldContext
  const panel=trailPanel(ctx,play,()=>'',()=>{})
  const command=()=>{
    panel.update()
    return ['kbd','b'].map(tag=>root.querySelector('.story-command '+tag).textContent)
  }
  return {play,root,command}
}

test('one press clears the star prompt until the next target, even across a midair pickup',t=>{
  const {play,root,command}=ride(t,'is')
  assert.match(root.innerHTML,/aria-label="Bónus tilbúinn"/)
  for(let i=0;i<1800&&!play.ready;i++)play.update(1/60,gas)
  assert.deepEqual(command(),['L1','Hoppaðu!'])
  play.update(1/60,{...gas,item:true})
  assert.equal(play.altitude,0)
  assert.ok(play.lift>0)
  let peak=0
  for(let i=0;i<60&&!play.target;i++){
    assert.deepEqual(command(),['',''])
    assert.equal(play.score,0)
    peak=Math.max(peak,play.altitude)
    play.update(1/60,gas)
  }
  assert.ok(peak>1)
  assert.equal(play.target,1)
  assert.equal(play.score,3)
  assert.ok(play.altitude>0)
  assert.deepEqual(command(),['R2','Fylgdu örvunum'])
})

test('a slow accepted star action stays acknowledged on reapproach and clears on rejoin',t=>{
  const {play,root,command}=ride(t,'en')
  assert.match(root.innerHTML,/aria-label="Bonus ready"/)
  Object.assign(play.run,{x:play.goal.x,z:play.goal.z+11,speed:0})
  play.update(1/60,{...gas,item:true,throttle:0})
  assert.equal(play.lift,0)
  assert.deepEqual(command(),['',''])
  play.run.z+=10
  assert.deepEqual(command(),['R2','Follow the arrows'])
  play.run.z-=10
  assert.deepEqual(command(),['',''])
  play.update(1/60,{...gas,reset:true})
  Object.assign(play.run,{x:play.goal.x,z:play.goal.z+11})
  assert.deepEqual(command(),['L1','Jump!'])
})
