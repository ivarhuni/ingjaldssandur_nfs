import assert from 'node:assert/strict'
import test from 'node:test'

test('language survives menu reloads when storage is blocked and yields to later saves', async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'window')
  t.after(()=>{
    if(original) Object.defineProperty(globalThis,'window',original)
    else Reflect.deleteProperty(globalThis,'window')
  })
  const history={
    state:{muted:true},
    replaceState(state:{muted:boolean}, _title:string, url?:string) {
      assert.equal(url,undefined)
      this.state=structuredClone(state)
    },
  }
  let saved='is', blocked=true, full=true
  Object.defineProperty(globalThis,'window',{configurable:true,value:{
    history,
    get sessionStorage(){ throw new DOMException('blocked','SecurityError') },
    get localStorage(){
      if(blocked) throw new DOMException('blocked','SecurityError')
      return {
        getItem:()=>saved,
        setItem(_key:string,value:string){
          if(full) throw new DOMException('full','QuotaExceededError')
          saved=value
        },
      }
    },
  }})
  // Re-evaluate the real module on each simulated reload.
  let id=0
  const reload=():Promise<typeof import('../src/i18n')>=>import(`../src/i18n.ts?reload=${++id}`)
  const first=await reload()
  assert.equal(first.isIcelandic(),true)
  first.setLanguage('en')
  assert.equal((await reload()).isIcelandic(),false)

  blocked=false
  saved='en'
  const reopened=await reload()
  assert.equal(reopened.isIcelandic(),false)
  reopened.setLanguage('is')
  const afterQuotaFailure=await reload()
  assert.equal(afterQuotaFailure.isIcelandic(),true)

  full=false
  saved='is'
  afterQuotaFailure.setLanguage('en')
  assert.equal(saved,'en')
  assert.deepEqual(history.state,{muted:true})
  assert.equal((await reload()).isIcelandic(),false)
})
