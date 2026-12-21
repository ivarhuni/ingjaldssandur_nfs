import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { activity } from '../src/bakery-art'
import { BakePlay } from '../src/bakery-play'
import { driverPortrait } from '../src/driver-art'
import { logbook } from '../src/story-cinema-props'
import { flockGame } from '../src/story-games-flock'
import { hayGame } from '../src/story-games-hay'

function drawingTools(t:TestContext) {
  const marks:string[]=[],images:string[]=[]
  const gradient=()=>({addColorStop(){}})
  const c=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    drawImage(img:{src:string}){images.push(img.src)}
  },{
    get:(obj,key)=>Reflect.get(obj,key)??(()=>{}),
    set(obj,key,value){
      if(key==='fillStyle'||key==='strokeStyle')marks.push(value)
      return Reflect.set(obj,key,value)
    }
  }) as unknown as CanvasRenderingContext2D
  const mocks={Path2D:class {},Image:class {naturalWidth=240},document:{createElement:()=>({getContext:()=>c})}}
  for(const [key,value] of Object.entries(mocks)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original)
      else Reflect.deleteProperty(globalThis,key)
    })
  }
  return {c,marks,images}
}

test('Afi and Aron keep their own hair, eyes and smiles in the cab, on the sled and in the book',t=>{
  const {c,marks}=drawingTools(t)
  const brown='#593923',brows='#674026',blond='#e0b656',iris='#3d8fd6',teeth='#fffaf1'
  const checkPair=(tips=true)=>{
    assert.equal(marks.filter(m=>m===brown).length,1)
    assert.equal(marks.filter(m=>m===brows).length,2)
    assert.ok(!marks.includes('#465064')&&!marks.includes('#c6cfd2'),'remove the old beard and silver streaks')
    assert.ok(marks.includes(blond))
    assert.equal(marks.includes('#f8e2a0'),tips,'pale tips on the wave')
    assert.equal(marks.filter(m=>m==='#a07030').length,2,'Aron’s straight brows')
    // Aron's mouth rests closed: blue eyes and no teeth.
    assert.deepEqual(marks.filter(m=>m===iris||m===teeth),[iris,iris])
  }
  for(const id of ['mow','rake','bale'] as const) {
    marks.length=0
    hayGame(id).draw(c,0,true)
    checkPair()
    assert.ok(marks.indexOf(brown)<marks.indexOf(blond)) // Aron is drawn second.
  }
  marks.length=0
  flockGame('snowmobile').draw(c,0,true)
  checkPair(false) // The helmet covers all but one end of the wave.
  const faces=marks.filter(m=>m==='#ffca9d'||m===brown||m===blond)
  assert.deepEqual(faces,['#ffca9d',blond,'#ffca9d',brown]) // Aron rides behind Afi, drawn first.
  marks.length=0
  logbook(false)
  assert.ok(!marks.includes(brown)&&!marks.includes(blond))
  logbook(true)
  checkPair()
})

test('Aron’s blue eyes are drawn at a natural size on the sled and in the tractor cab',t=>{
  drawingTools(t)
  const irises:number[][]=[]
  let last:number[]|undefined
  const c=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    ellipse(_x:number,_y:number,rx:number,ry:number){last=[rx,ry]},
    beginPath(){last=undefined}
  },{
    get:(obj,key)=>Reflect.get(obj,key)??(()=>{}),
    set(obj,key,value){
      if(key==='fillStyle'&&value==='#3d8fd6'&&last)irises.push(last)
      return Reflect.set(obj,key,value)
    }
  }) as unknown as CanvasRenderingContext2D
  flockGame('snowmobile').draw(c,0,true)
  assert.deepEqual(irises,[[3.6,3.4],[3.6,3.4]])
  irises.length=0
  hayGame('mow').draw(c,0,true)
  assert.deepEqual(irises,[[2.4,2.3],[2.4,2.3]])
})

test('the rally and Ástún share Afi’s current driver portrait',async t=>{
  const {c,images}=drawingTools(t)
  const {festivalGame}=await import('../src/story-games-festival')
  festivalGame('rally').draw(c,0,true)
  assert.deepEqual(images,['data:image/svg+xml;charset=utf-8,'+encodeURIComponent(driverPortrait('joi'))])

  const play=new BakePlay(false)
  play.page.step='share'
  const table=activity(play)
  for(const id of ['joi','aron','gummi']) {
    const svg=driverPortrait(id)
    assert.ok(table.includes(svg.slice(svg.indexOf('>'))),id)
  }
})
