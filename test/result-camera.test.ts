import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import type { Photo } from '../src/photo'
import { MiniElement, miniDocument, parse } from './mini-dom'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})

test('after a photograph of the podium the same button is lit as before', async t => {
  const body = miniDocument(t), page = new MiniElement('main')
  page.append(...parse('<nav><button data-act="next">1</button><button data-act="restart">2</button></nav>'))
  body.append(page)
  // The plates draw lots as they load.
  Object.assign(globalThis.window, { crypto: globalThis.crypto })
  const { RaceShow } = await import('../src/show/race-show')
  const audio = { mode() {} }, input = { device: 'Keyboard', flying: true as boolean | 'camera', actions: () => [], bindingLabel: () => 'C' }, stage = {}
  const show = new RaceShow({ stage: () => stage, audio, input, still: () => false,
    photographer: () => { input.flying = 'camera'; return { strange: false, dispose() {} } as unknown as Photo } } as never, body as never)
  // The results stand over the podium, as they do after settle().
  Object.assign(show, { finale: { show: { showing: true, state: {}, heart: undefined }, race: {}, won: [2], honks: 0 } })
  ;(show as unknown as { offer(): void }).offer()
  const retry = page.querySelector('[data-act=restart]')!, lit = () => document.activeElement as unknown as MiniElement
  const chip = () => body.querySelector('.show-chip')!
  retry.focus()
  // A mouse: the press takes the focus, and the studio takes the camera away.
  chip().send('pointerdown')
  chip().focus()
  chip().click()
  assert.ok(body.querySelector('.show-studio'))
  body.querySelector('.show-back')!.focus()
  body.querySelector('.show-back')!.click()
  assert.equal(body.querySelector('.show-studio'), null)
  assert.equal(lit(), retry)
  assert.equal(input.flying, true, 'the driving keys still choose nothing here')
  // The camera button of a pad: the page is hidden, and what is hidden loses the focus.
  assert.ok(show.portrait())
  ;(document as unknown as { held?: MiniElement }).held = undefined
  show.steer('back')
  assert.equal(lit(), retry)
})
