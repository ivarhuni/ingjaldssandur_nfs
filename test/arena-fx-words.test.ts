import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import * as T from 'three'
import { townFx } from '../src/arena-fx'

// A canvas whose 2D calls do nothing, and a font set that is already loaded.
function withCanvas(t:TestContext) {
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(saved)Object.defineProperty(globalThis,'document',saved)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const context=new Proxy({},{get:(_,key)=>key==='getImageData'?()=>({data:new Uint8ClampedArray(4)}):()=>{}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:()=>({width:0,height:0,getContext:()=>context}),
    fonts:{check:()=>true,ready:Promise.resolve()},
  }})
}
const words=(root:T.Group)=>root.children.filter((c):c is T.Sprite=>c instanceof T.Sprite && c.name==='Comic word')

test('two live words of one kind fade on their own clocks',t=>{
  withCanvas(t)
  const root=new T.Group(), fx=townFx(root)
  fx.pop('break',-8,0)
  fx.update(.75,true)
  fx.pop('break',8,0)
  fx.update(.01,true)
  const shown=words(root).filter(s=>s.visible)
  assert.equal(shown.length,2)
  const [older,newer]=[...shown].sort((a,b)=>Math.abs(a.position.x+8)-Math.abs(b.position.x+8))
  assert.ok((older.material as T.SpriteMaterial).opacity<.7,'the older word fades')
  assert.equal((newer.material as T.SpriteMaterial).opacity,1,'the newer word is whole')
  fx.dispose()
})

test('the comic word signs start on six different words, so the warm draw uploads every texture once',async t=>{
  withCanvas(t)
  const root=new T.Group(), fx=townFx(root)
  const maps=words(root).map(s=>(s.material as T.SpriteMaterial).map!)
  assert.equal(maps.length,6)
  assert.ok(maps.every(Boolean))
  assert.equal(new Set(maps).size,6,'each sign binds its own word texture')
  const versions=maps.map(m=>m.version)
  await new Promise(resolve=>setTimeout(resolve,0))
  assert.deepEqual(maps.map(m=>m.version),versions,'a loaded font does not repaint and re-upload the words')
  fx.dispose()
})
