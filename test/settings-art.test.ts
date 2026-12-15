import assert from 'node:assert/strict'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import { readProfile } from '../src/profile'
import { settingIndicator, settingPicture, type SettingName } from '../src/settings-art'

const rows:SettingName[]=['controls','level','assist','gearbox','camera','motion','quality',
  'master','music','sfx','language','playlist','credits']

test('each setting has a distinct picture, separate from the accessible button text',t=>{
  const p=readProfile(null)
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  setLanguage('is')
  const pictures=rows.map(name=>settingPicture(name,p))
  assert.equal(new Set(pictures).size,rows.length)
  setLanguage('en')
  for(const [i,name] of rows.entries()) {
    const art=settingPicture(name,p)
    assert.match(art,/^<svg .*aria-hidden="true" focusable="false"/)
    assert.doesNotMatch(art,/undefined|NaN|<text|<title|href=|url\(/)
    assert.equal(art===pictures[i],name!=='language',name)
  }
})

test('a listener can distinguish silence and see each five percent volume change',()=>{
  const p=readProfile(null)
  for(const name of ['master','music','sfx'] as const) {
    const silent=settingPicture(name,{...p,[name]:0})
    for(let i=0;i<=20;i++) {
      const state={...p,[name]:i/20}
      assert.equal(settingPicture(name,state)===silent,i===0,name)
      assert.ok(settingIndicator(name,state).includes('--volume:'+i*5+'%'),name)
    }
  }
})

test('camera, gearbox, steering help, effects and opponent changes give a visual response',()=>{
  const p=readProfile(null)
  for(const name of ['assist','motion'] as const) {
    for(const on of [true,false])
      assert.ok(settingIndicator(name,{...p,[name]:on}).includes('data-on="'+on+'"'))
  }
  for(const [i,level] of (['rookie','club','pro'] as const).entries())
    assert.ok(settingIndicator('level',{...p,level}).includes('data-count="'+(i+1)+'"'))
  assert.equal(new Set([0,1,2].map(camera=>settingPicture('camera',{...p,camera}))).size,3)
  assert.notEqual(settingPicture('gearbox',{...p,manual:false}),settingPicture('gearbox',{...p,manual:true}))
})
