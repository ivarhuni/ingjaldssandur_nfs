import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { christmasRounds, christmasSlots } from '../src/christmas-games'
import { finaleGame } from '../src/christmas-games-finale'
import { isIcelandic, setLanguage } from '../src/i18n'

test('both winter finales give a distinct one-button instruction in each language',t=>{
  const language=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(language))
  setLanguage('is')
  const choir=finaleGame(2),lantern=finaleGame(3)
  assert.equal(choir.title,'Stjórnaðu kórnum')
  assert.match(choir.helper,/Flautaðu/)
  assert.equal(lantern.title,'Stjörnuljósið')
  assert.match(lantern.helper,/luktina/)
  setLanguage('en')
  assert.match(finaleGame(2).helper,/Honk/)
  assert.match(finaleGame(3).helper,/lantern/)
  assert.equal(finaleGame(2).draw,choir.draw)
  assert.equal(finaleGame(3).draw,lantern.draw)
})

// Compare the actual paint commands, including paths, colours and transforms.
// There is no pixel snapshot here, so art refinements need no fixture update.
function picture(stop:2|3,round:number,phase:number,hit=0,seed=624,time=0) {
  let depth=0
  const marks:unknown[]=[]
  const gradient={addColorStop(at:number,color:string){marks.push(at,color)}}
  const c=new Proxy({
    save(){depth++;marks.push('save')},
    restore(){assert.ok(depth>0);depth--;marks.push('restore')},
    createLinearGradient:()=>gradient,
    createRadialGradient:()=>gradient,
  },{
    get:(object,property)=>Reflect.get(object,property)??((...args:unknown[])=>{
      for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n))
      marks.push(property,args)
    }),
    set(_,property,value){marks.push(property,value);return true}
  })
  finaleGame(stop).draw(c as unknown as CanvasRenderingContext2D,time,round,phase,hit,seed)
  assert.equal(depth,0)
  return createHash('sha256').update(JSON.stringify(marks)).digest('hex')
}

test('each earned round restores the same picture, holds on cue, and celebrates its own catch',t=>{
  const original=globalThis.Path2D
  Object.assign(globalThis,{Path2D:class {constructor(readonly d:string){}}})
  t.after(()=>{
    if(original)globalThis.Path2D=original
    else Reflect.deleteProperty(globalThis,'Path2D')
  })
  for(const stop of [2,3] as const) {
    const {total}=finaleGame(stop)
    assert.equal(total,christmasRounds)
    const cues=new Set<string>()
    for(let round=0;round<christmasSlots;round++){
      const cue=picture(stop,round,.5)
      cues.add(cue)
      assert.equal(picture(stop,round,.38),cue)
      assert.equal(picture(stop,round,.62),cue)
      assert.notEqual(picture(stop,round,0),cue)
      assert.notEqual(picture(stop,round,.5,.51),cue)
      assert.equal(picture(stop,round,.5,.1),picture(stop,round,.5,.9),'reduced motion holds the success pose')
      assert.notEqual(picture(stop,round,.5,0,625),cue)
      assert.notEqual(picture(stop,round,.5,0,624,3),cue)
      assert.equal(picture(stop,round,.5),cue)
    }
    assert.equal(cues.size,christmasSlots)
  }
})
