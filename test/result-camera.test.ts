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

test('the signs under a replay do what they show: its square ends it, its camera takes a picture', async t => {
  const body = miniDocument(t)
  Object.assign(globalThis.window, { crypto: globalThis.crypto })
  const { RaceShow } = await import('../src/show/race-show')
  const done: string[] = [], input = { device: 'pad', flying: false, actions: () => [], bindingLabel: () => 'Stefnuhnappur niður / R3', navLabel: (a: string) => a === 'back' ? 'Hægri' : 'Neðri' }
  const show = new RaceShow({ stage: () => ({}), audio: { mode() {} }, input, still: () => false, photographer: () => { done.push('photo'); return { strange: false, dispose() {} } } } as never, body as never)
  const inside = show as unknown as { signs(chapters: object[]): void, click(e: object): void }
  Object.assign(show, { rerun: { show: { showing: true, cut: { car: 0 }, end: () => done.push('end'), next: () => done.push('next') } } })
  inside.signs([{ kind: 'start' }])
  const keys = body.querySelector('.show-keys')!, press = (target: MiniElement) => inside.click({ target })
  press(keys.querySelectorAll('svg').at(-1)!)
  press(keys.querySelectorAll('span').at(-1)!)
  press(body)
  press(keys.querySelector('button')!)
  assert.deepEqual(done, ['end', 'next', 'next', 'photo'])
  // A name is written whole: three letters of it are the name of nothing.
  assert.deepEqual(keys.querySelectorAll('b').map(b => b.textContent), ['Stefnuhnappur niður', 'Neðri', 'Hægri'])
})

test('on a keyboard the replay names the keys it hears, and keeps its own sound', async t => {
  const body = miniDocument(t)
  Object.assign(globalThis.window, { crypto: globalThis.crypto })
  const { RaceShow } = await import('../src/show/race-show')
  let next = 0
  const names: Record<string, string> = { confirm: 'Enter', back: 'Esc' }, input = { device: 'Keyboard', bindingLabel: () => 'C', navLabel: (a: string) => names[a] }
  const show = new RaceShow({ stage: () => ({}), audio: { mode() {} }, input, still: () => false, photographer: () => ({}) } as never, body as never)
  assert.equal(show.sound, undefined)
  Object.assign(show, { rerun: { show: { showing: true, next: () => next++ } } })
  assert.equal(show.sound, 'race', 'whoever leaves the window and comes back hears the replay, not the results')
  ;(show as unknown as { signs(chapters: object[]): void }).signs([{ kind: 'start' }])
  assert.deepEqual(body.querySelector('.show-keys')!.querySelectorAll('b').map(b => b.textContent), ['C', 'Enter', 'Esc'])
  show.steer('confirm')
  assert.equal(next, 1)
})

test('for two the last picture of the arrival melts over the shared screen, for one the race just goes on', async t => {
  const body = miniDocument(t)
  Object.assign(globalThis.window, { crypto: globalThis.crypto })
  const { RaceShow } = await import('../src/show/race-show')
  for (const pair of [true, false]) {
    let drawn = 0
    const stage = { drawShow: () => drawn++, keep: () => new MiniElement('canvas') }, film = { done: false, scene: 'hero', skip() { this.done = true } }
    const show = new RaceShow({ stage: () => stage, audio: { mode() {}, update() {} }, input: { device: 'Keyboard', actions: () => [] }, still: () => false } as never, body as never)
    Object.assign(show, { arrival: { show: film, race: { track: {} }, pair, view: {}, scene: 'hero' }, age: 1, pressed: true })
    assert.equal(show.frame(1 / 60), false, 'the race has the picture')
    assert.equal(show.active, false)
    assert.equal(drawn, Number(pair))
    const last = body.querySelectorAll('.show-last')
    assert.equal(last.length, Number(pair))
    for (const picture of last) { picture.send('animationend'); assert.equal(body.querySelector('.show-last'), null) }
  }
})
