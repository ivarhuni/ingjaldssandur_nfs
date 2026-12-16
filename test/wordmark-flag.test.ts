import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { flag } from '../src/wordmark'

test('the menu flag is named in the game language for screen readers',()=>{
  try {
    setLanguage('is')
    assert.match(flag(),/role="img" aria-label="Ísland"/)
    setLanguage('en')
    assert.match(flag(),/role="img" aria-label="Iceland"/)
  } finally {setLanguage('en')}
})
