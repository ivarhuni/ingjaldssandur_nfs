import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { EarthBox } from '../src/earth-box'
import { EarthFall } from '../src/earth-fall'
import { EarthField } from '../src/earth-field'

const field=()=>new EarthField({long:16,wide:16,cell:.1,x:-8,z:-8,fx:1,fz:0,ground:()=>0})
const bucket=()=>new EarthBox({wide:1.3,long:1.05,nx:11,nz:9,floor:z=>z<.3?.55*(1-z/.3)**2:0,side:z=>.62-.45*z,back:.62,lip:.08})

test('a bucket keeps what it carries, and what it pours is on the ground afterwards',()=>{
  const f=field(), fall=new EarthFall(f), box=bucket(), holder=new T.Group()
  holder.add(box.root)
  holder.position.set(0,2,0)
  holder.updateMatrixWorld(true)
  for(let i=0;i<30;i++)box.fill((i%5-2)*.2,.3+(i%4)*.18,.018,[0,1,0,0],.3)
  const full=box.volume
  assert(Math.abs(full-.54)<1e-3,String(full))
  const spill=(...a:Parameters<EarthFall['pour']>)=>fall.pour(...a)
  for(let i=0;i<120;i++)box.step(1/60,spill)
  const kept=box.volume
  assert(kept>.36,'it keeps a heaped load: '+kept)
  // Tip it: the lip goes down.
  for(let i=0;i<240;i++) {
    holder.rotation.x=Math.min(1.9,i/60*2)
    holder.updateMatrixWorld(true)
    box.step(1/60,spill)
    fall.update(1/60);f.settle()
  }
  for(let i=0;i<120;i++){fall.update(1/60);f.settle()}
  assert(box.volume<.02,'empty: '+box.volume)
  assert(Math.abs(f.balance()+box.volume-full)<.004,'all of it lies on the ground: '+f.balance())
})

test('brown earth stays as brown as it was, however often it falls and runs',()=>{
  const f=field(), fall=new EarthFall(f), mix=[.05,.60,.10,.25], sum=[0,0,0,0]
  for(let i=0;i<150;i++) {fall.pour(0,3,0,0,0,0,.02,mix,.3);for(let k=0;k<4;k++){fall.update(1/60);f.settle()}}
  for(let i=0;i<240;i++){fall.update(1/60);f.settle()}
  let deep=0
  for(let k=0;k<f.loose.length;k++)if(f.loose[k]>.05){deep++;for(let c=0;c<4;c++)sum[c]+=f.kind[4*k+c]/255}
  assert(deep>100)
  assert(Math.abs(sum.reduce((a,b)=>a+b)/deep-1)<.01,'the four shares are the whole of it: '+sum.map(v=>(v/deep).toFixed(2)))
  for(let c=0;c<4;c++)assert(Math.abs(sum[c]/deep-mix[c])<.04,sum.map(v=>(v/deep).toFixed(2)).join(' '))
})

test('a clod that falls into a bed is in the bed',()=>{
  const f=field(), fall=new EarthFall(f), bed=new EarthBox({wide:2.6,long:4,nx:13,nz:20,floor:()=>0,side:()=>1.2,back:1.2,lip:1.1})
  bed.root.position.set(0,1.5,-2)
  bed.root.updateMatrixWorld(true)
  fall.catchers.push((x,y,z,_vx,_vy,_vz,v,mix,wet)=>y<1.5+1&&Math.abs(x)<1.3&&bed.fill(x,z+2,v,mix,wet))
  for(let i=0;i<60;i++)fall.pour(0,4,0,0,0,0,.02,[0,.5,0,.5],.3)
  for(let i=0;i<240;i++){fall.update(1/60);bed.step(1/60,(...a)=>fall.pour(...a))}
  assert(Math.abs(bed.volume+f.balance()-1.2)<.004)
  assert(bed.volume>1.15)
})
