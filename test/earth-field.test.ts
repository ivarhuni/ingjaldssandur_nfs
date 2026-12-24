import assert from 'node:assert/strict'
import test from 'node:test'
import { EarthField, scoop, strata } from '../src/earth-field'

const flat=()=>new EarthField({long:12,wide:10,cell:.1,x:3,z:-7,fx:Math.cos(.4),fz:Math.sin(.4),ground:()=>5,road:()=>1})

test('what a bucket cuts out of the ground is exactly what is missing there',()=>{
  const f=flat(), x=f.worldX(3,5), z=f.worldZ(3,5), x1=f.worldX(5,5), z1=f.worldZ(5,5)
  const load=f.cut(x,z,4.7,x1,z1,4.4,1.2)
  assert(load.volume>.7&&load.volume<1.5,String(load.volume))
  assert(Math.abs(f.balance()+load.volume)<1e-4)
  // Gravel first, then the brown earth below it.
  assert(load.mix[0]>.3&&load.mix[1]>.3)
  assert(Math.abs(load.mix.reduce((a,b)=>a+b)-1)<1e-5)
  const volume=load.volume
  f.drop(f.worldX(9,5),f.worldZ(9,5),volume,load.mix,load.wet,.4)
  assert(Math.abs(f.balance())<1e-3)
  for(let i=0;i<400;i++)f.settle()
  assert(Math.abs(f.balance())<2e-3,'running earth stays the same earth: '+f.balance())
})

test('a full bucket leaves the rest where it was',()=>{
  const f=flat(), load=f.cut(f.worldX(3,5),f.worldZ(3,5),4,f.worldX(6,5),f.worldZ(6,5),4,1.4,.5)
  assert(Math.abs(load.volume-.5)<1e-4)
  assert(Math.abs(f.balance()+.5)<1e-4)
})

test('a heap finds its angle and comes to rest',()=>{
  const f=flat(), at=[f.worldX(6,5),f.worldZ(6,5)] as const, earth=scoop(1,0,1)
  for(let i=0;i<100;i++){f.drop(...at,.02,earth.mix,.1,.25);f.settle()}
  let busy=1,n=0
  while(busy&&n++<3000)busy=f.settle()
  assert.equal(busy,0,'still running')
  const top=f.height(...at)-5
  assert(top>.6&&top<1.25,'top '+top)
  // Two cubic metres at 35 degrees reach about 1.4 m out.
  const side=f.height(f.worldX(6+.8,5),f.worldZ(6+.8,5))-5
  assert(Math.abs((top-side)/.8-.7)<.25,'slope '+(top-side)/.8)
})

test('firm walls stand, the blade rolls a bank ahead, and the drum makes it hard and level',()=>{
  const f=flat()
  for(let d=0;d<8;d++)f.cut(f.worldX(3,5),f.worldZ(3,5),5-.2*d,f.worldX(5,5),f.worldZ(5,5),5-.2*d,1.2)
  for(let i=0;i<60;i++)f.settle()
  assert(f.height(f.worldX(4,5),f.worldZ(4,5))<3.75)
  assert(f.height(f.worldX(4,6),f.worldZ(4,6))>4.9,'the wall stands')
  assert(strata.clay<1.4)
  const g=flat()
  for(let i=0;i<30;i++)g.drop(g.worldX(4+i%5*.3,5),g.worldZ(4+i%5*.3,5),.04,[1,0,0,0],.1,.3)
  const before=g.balance()
  for(let s=0;s<80;s++){g.push(g.worldX(3+s*.05,5),g.worldZ(3+s*.05,5),5.05,g.plan.fx,g.plan.fz,2.4,.05);g.settle()}
  assert(Math.abs(g.balance()-before)<2e-3,'nothing lost under the blade')
  assert(g.height(g.worldX(4.6,5),g.worldZ(4.6,5))<5.09,'behind the blade it is level')
  assert(g.height(g.worldX(7.25,5),g.worldZ(7.25,5))>5.2,'and the bank rolls in front')
  for(let n=0;n<20;n++)g.press(g.worldX(7.2,5),g.worldZ(7.2,5),g.plan.fx,g.plan.fz,.8,2,.3)
  const k=g.index(g.worldX(7.2,5),g.worldZ(7.2,5))
  assert(g.state[4*k]>200)
  assert(Math.abs(g.balance()-before)<4e-3,'rolled, not lost '+(g.balance()-before))
})

test('a field of 44 by 40 metres is quick to work',()=>{
  const f=new EarthField({long:44,wide:40,cell:.1,x:0,z:0,fx:1,fz:0,ground:(x,z)=>.1*z})
  f.shape((u,v,_k,o)=>{const d=1-Math.hypot((u-22)/9,(v-20)/14);if(d<=0)return false;o.gone=0;o.loose=3*d;o.mix.set([0,.8,0,.2]);o.wet=.3;return true})
  for(let i=0;i<200;i++)f.settle(1)
  const t=performance.now()
  for(let i=0;i<100;i++){f.cut(20,20-.01*i,1,20,20-.01*i-.05,1,1.4);f.settle(2);f.weather(1/60)}
  const each=(performance.now()-t)/100
  assert(each<12,'a frame took '+each.toFixed(2)+' ms')
})

test('laid out anew, only what is dug now is bare: the turf beside it is whole',()=>{
  const f=flat(), touched=()=>{let n=0;for(let k=1;k<f.state.length;k+=4)if(f.state[k])n++;return n}
  const dig=()=>f.shape((u,v,_k,out)=>{if(Math.hypot(u-4,v-4)>1)return false;out.loose=.5;out.gone=0;out.mix[1]=1;out.wet=.3;return true})
  dig()
  const once=touched()
  f.reset()
  assert.equal(touched(),0)
  dig(); f.reset(); dig()
  assert.equal(touched(),once)
  assert(once<500,'cells '+once)
})
