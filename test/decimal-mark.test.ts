import assert from 'node:assert/strict'
import test from 'node:test'
import { decimal, setLanguage } from '../src/i18n'

test('distances use the decimal comma in Icelandic and the decimal point in English',()=>{
  try {
    setLanguage('is')
    assert.equal(decimal(4.236,2),'4,24')
    assert.equal(decimal(12.05,1),'12,1')
    assert.equal(decimal(3,1),'3,0')
    setLanguage('en')
    assert.equal(decimal(4.236,2),'4.24')
    assert.equal(decimal(3,0),'3')
  } finally {setLanguage('en')}
})
