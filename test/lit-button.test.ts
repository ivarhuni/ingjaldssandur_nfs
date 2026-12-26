import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lightAgain, noteLit, readOn } from '../src/lit-button'
import { MiniElement, miniDocument, parse } from './mini-dom'

test('with nothing lit the first press lights the same button again and chooses nothing', t => {
  const body = miniDocument(t), page = new MiniElement('main'), ui = page as unknown as HTMLElement
  page.append(...parse('<button>Til baka</button><button>Hljóð</button>'))
  body.append(page)
  const [, sound] = page.querySelectorAll('button'), doc = document as unknown as { held?: MiniElement, activeElement: MiniElement }
  assert.equal(lightAgain(ui), false, 'nothing was ever lit here')
  sound.focus()
  noteLit(sound as unknown as EventTarget)
  assert.equal(lightAgain(ui), false, 'a button is lit: the press is for it')
  // A click on the paper beside the buttons.
  doc.held = undefined
  assert.equal(lightAgain(ui), true)
  assert.equal(doc.activeElement, sound)
  assert.equal(lightAgain(ui), false, 'the next press is for it')
  // Another page: the button is gone, and the press goes on as before.
  page.replaceChildren(...parse('<button>Áfram</button>'))
  doc.held = undefined
  assert.equal(lightAgain(ui), false)
})

test('every button that is lit in the menus is remembered, and asked for before a press falls on the first', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  const nav = main.slice(main.indexOf('function nav(a:Nav)'))
  assert.match(main, /ui\.addEventListener\('focusin',e=>\{\s*noteLit\(e\.target\)/)
  assert.ok(nav.indexOf('if(lightAgain(ui))') > 0 && nav.indexOf('if(lightAgain(ui))') < nav.indexOf("'button[data-act]:enabled')?.click()"))
})

test('the sources can be read to the end with nothing but a pad', () => {
  const text = { scrollTop: 0, clientHeight: 500 } as HTMLElement
  readOn(text, true)
  readOn(text, true)
  assert.equal(text.scrollTop, 400)
  readOn(text, false)
  assert.equal(text.scrollTop, 200)
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  assert.match(main, /if\(screen==='credits' && \(a==='up'\|\|a==='down'\)\) \{readOn\(ui\.querySelector<HTMLElement>\('\.credits'\)!,a==='down'\)/)
})

test('Back from the board, the film house and the barn lights the door that was opened', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  assert.match(main, /case 'ladder':case 'films':shelf\(shelfAt,screen\);break/)
  assert.match(main, /if\(fromGarage==='shelf'\) shelf\(shelfAt,'garage'\)/)
  assert.match(main, /if\(screen==='garage'\)shelf\(shelfAt,'garage'\)/)
})
