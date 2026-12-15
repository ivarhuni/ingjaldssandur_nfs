import test from 'node:test'
import assert from 'node:assert/strict'
import { drivers } from '../src/drivers'
import { isIcelandic, setLanguage } from '../src/i18n'
import { storyCast } from '../src/story-book'

test('Jói Afi is 62 in the garage and the story in both languages', t => {
  const before=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(before))
  const driver=drivers.find(d=>d.id==='joi')!
  for (const language of ['is','en'] as const) {
    setLanguage(language)
    assert.equal(driver.name,storyCast.joi.name)
    assert.equal(driver.name,'Jói Afi')
    assert.equal(driver.car,'cx30')
    for(const description of [driver.tag,storyCast.joi.role])
      assert.match(description,language==='is'?/62 ára/:/\b62\b/)
    assert.equal(storyCast.aron.name,'Aron Máni')
  }
})
