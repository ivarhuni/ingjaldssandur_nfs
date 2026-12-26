import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import './shore-today'
import { plain } from './shore-today'
import { MiniElement, miniDocument, shownText } from './mini-dom'
import { Inputs } from '../src/input'
import { setLanguage, tr } from '../src/i18n'
import type { MusicPlace, MusicTrack } from '../src/music-library'
import type { Soundtrack } from '../src/audio'
import { rowsOf } from '../src/shore/page'

const {showBindings} = await import('../src/bindings')
const {musicRoom} = await import('../src/music-room')
const {ControlsRoom} = await import('../src/shore/controls-page')
const {MusicRoom} = await import('../src/shore/music-page')

type Pad = {id:string, index:number, axes:number[], buttons:number[], mapping:string}
const pad = (id:string, index = 0, mapping = 'standard'):Pad => ({id, index, axes:[0,0,0,0], buttons:Array<number>(18).fill(0), mapping})
function machine(pads:Pad[], saved?:string) {
  const memory = new Map<string, string>(saved ? [['inputs', saved]] : [])
  const bus = Object.assign(new EventTarget(), {
    sandur:{getJoysticks:() => []}, navigator:{getGamepads:() => pads.map(d => ({...d, connected:true, buttons:d.buttons.map(value => ({value, pressed:value > .5}))}))},
    localStorage:{getItem:(key:string) => memory.get(key), setItem:(key:string, value:string) => memory.set(key, value)},
  }) as unknown as Window
  const input = new Inputs(bus)
  input.poll()
  return {input, key:(code:string) => { for (const type of ['keydown','keyup']) (bus as unknown as EventTarget).dispatchEvent(Object.assign(new Event(type, {cancelable:true}), {code, repeat:false})) }}
}

/** The old page and the new one, each with a machine of its own, and what is done to one is done to the other. */
function sideBySide(t:TestContext, pads:() => Pad[]) {
  miniDocument(t)
  const frames:(() => void)[] = [], g = globalThis as unknown as Record<string, unknown>
  g.requestAnimationFrame = (f:() => void) => frames.push(f)
  g.cancelAnimationFrame = () => undefined
  ;(MiniElement.prototype as unknown as Record<string, unknown>).scrollIntoView = () => undefined
  const here = [pads(), pads()], a = machine(here[0]), b = machine(here[1])
  const ui = new MiniElement('main')
  ;(document.body as unknown as MiniElement).append(ui)
  const close = showBindings(ui as unknown as HTMLElement, a.input, () => undefined), room = new ControlsRoom(b.input)
  const text = (el:MiniElement|null) => el ? plain(shownText(el).join(' ')) : ''
  const buttons = () => ui.querySelectorAll('button[data-io]').map(el => ({id:el.dataset.io!, words:text(el), on:el.getAttribute('aria-pressed')}))
  // Two buttons, or three, that are one row now.
  const twin:Record<string, string> = {less:'dead', more:'dead', keyboard:'tab', controller:'tab', wheel:'tab'}
  const next = () => { a.input.poll();b.input.poll();for (const f of frames.splice(0)) f();return room.frame() }
  const compare = (where:string) => {
    const page = room.page(), rows = rowsOf(page), old = buttons().filter(b => b.id !== 'close')
    assert.deepEqual([...new Set(old.map(b => 'io-' + (twin[b.id] ?? b.id)))].sort(), rows.map(r => r.id).sort(), where)
    for (const {id, words, on} of old) {
      const row = rows.find(r => r.id === 'io-' + (twin[id] ?? id))!
      if (!twin[id]) assert.equal(plain(row.name + ' ' + (row.value ?? '')), words, where + ' ' + id)
      if (row.id === 'io-tab') { if (on === 'true') assert.equal(plain(row.value!), words, where) }
      else if (on !== null) assert.equal(row.at === 1, on === 'true', where + ' ' + id)
    }
    const strong = ui.querySelector('.io-adjust strong')
    if (strong) assert.equal(rows.find(r => r.id === 'io-dead')!.value, text(strong), where)
    // The words around them.
    const words = plain([...page.over ?? [], page.title, ...page.say ?? [], page.status ?? '', ...page.notes ?? []].join(' '))
    for (const one of ['.io-editor h2','.io-editor p','.io-editor .io-mark','[role=status]','[data-save]']) {
      const said = text(ui.querySelector(one))
      // How a tab is used says nothing about the question whether to restore it.
      if (page.asks && one.startsWith('[')) continue
      assert.ok(words.includes(said), where + ' ' + one + ': "' + said + '" is not in "' + words + '"')
    }
    if (page.id === 'controls') assert.equal(plain(page.over!.join(' ')), text(ui.querySelector('[data-devices]')), where)
  }
  return {a, b, here, room, next, compare, page:() => room.page(),
    press(id:string) {
      ui.querySelector('button[data-io="' + id + '"]')!.click()
      if (twin[id] === 'tab') while (rowsOf(room.page())[0].value !== tabs()[id]) room.act('io-tab', 1)
      else room.act('io-' + (twin[id] ?? id), id === 'less' ? -1 : 1)
      next()
    }, close() { close();room.dispose() }}
}

const tabs = ():Record<string, string> => ({keyboard:tr('Keyboard','Lyklaborð'), controller:tr('Controller','Fjarstýring'), wheel:tr('Wheel & pedals','Stýri og pedalar')})
const machines:Record<string, () => Pad[]> = {
  keyboard:() => [], pad:() => [pad('DualSense Wireless Controller')], two:() => [pad('Xbox Wireless Controller (STANDARD GAMEPAD)'), pad('Unknown pad', 1)],
  joycons:() => [pad('Joy-Con L+R (Vendor: 057e Product: 200e)')], wheel:() => [pad('G29 Driving Force Racing Wheel', 0, '')],
}

test('Controls has every key, tab and tool of the old page, says the same and does the same, with whatever is connected', t => {
  for (const language of ['is','en'] as const) for (const [what, pads] of Object.entries(machines)) {
    setLanguage(language)
    const both = sideBySide(t, pads)
    both.next()
    both.compare(language + ' ' + what)
    for (const tab of ['keyboard','controller','wheel']) {
      both.press(tab)
      both.compare([language, what, tab].join(' '))
      const actions = rowsOf(both.page()).filter(r => r.value && r.id !== 'io-tab').map(r => r.id.slice(3))
      // Every one of them in one language. In the other the words of a few.
      for (const action of new Set(actions)) if ((language === 'is' && what !== 'two' || ['steer','throttle','confirm'].includes(action)) && !['rumble','joycon'].includes(action)) {
        const where = [language, what, tab, action].join(' ')
        both.press(action)
        both.compare(where)
        if (both.b.input.capture) { both.press('stop');both.compare(where + ' stopped') }
        for (const id of ['more','more','less','invert']) if (rowsOf(both.page()).some(r => r.id === (id === 'invert' ? 'io-invert' : 'io-dead'))) { both.press(id);both.compare(where + ' ' + id) }
        both.press('done')
        both.compare(where + ' done')
      }
      both.press('defaults')
      both.compare(tab + ' defaults')
      both.press('cancel')
      both.press('defaults')
      both.press('restore')
      both.compare(tab + ' restored')
    }
    both.press('controller')
    if (rowsOf(both.page()).some(r => r.id === 'io-joycon')) for (let n = 0; n < 3; n++) { both.press('joycon');both.compare(language + ' joycon ' + n) }
    assert.deepEqual(both.b.input.config, both.a.input.config, what)
    both.close()
  }
  setLanguage('en')
})

test('a key is taken away and given anew, and the page says what happened', t => {
  const both = sideBySide(t, machines.keyboard)
  both.press('throttle')
  both.press('clear')
  both.compare('unbound')
  assert.equal(rowsOf(both.page()).find(r => r.id === 'io-throttle')!.value, tr('Assign +','Tengja +'))
  // Nothing on it: the page asks for a key at once.
  both.press('throttle')
  assert.equal(both.page().id, 'controls-listen')
  assert.equal(both.room.focus, 'io-stop')
  both.a.key('KeyU');both.b.key('KeyU')
  both.next();both.next()
  both.compare('bound')
  assert.equal(both.page().id, 'controls-edit')
  assert.equal(both.room.back(), true)
  assert.equal(both.page().id, 'controls')
  assert.equal(both.room.back(), false, 'and now the way back is the game’s')
  both.close()
})

test('a pad that is plugged in while Controls is open is on the page in the same moment', t => {
  const both = sideBySide(t, machines.keyboard)
  both.press('controller')
  both.compare('none')
  for (const here of both.here) here.push(pad('DualSense Wireless Controller'))
  assert.equal(both.next(), true)
  both.next()
  both.compare('one')
  assert.equal(both.next(), false, 'and nothing is told again while nothing changes')
  both.close()
})

function sound(songs:Partial<MusicTrack>[] = []) {
  const tracks = songs.map((s, i) => ({id:'s' + i, title:'Song ' + i, artist:'', place:'both', ...s}) as MusicTrack), hears = new Set<() => void>(), plays = new Set<() => void>(), did:string[] = []
  const tell = () => { for (const f of hears) f() }
  const audio = {
    library:{tracks, persisted:true, ready:Promise.resolve(), subscribe:(f:() => void) => { hears.add(f);return () => hears.delete(f) },
      async add(files:File[]) { for (const f of files.slice(0, -1)) tracks.push({id:f.name, title:f.name, artist:'New', place:'menu'} as MusicTrack);tell();return files.length - 1 },
      async assign(id:string, place:MusicPlace) { did.push('assign ' + id + ' ' + place);Object.assign(tracks.find(s => s.id === id)!, {place});tell() },
      async remove(id:string) { did.push('remove ' + id);tracks.splice(tracks.findIndex(s => s.id === id), 1);tell() }},
    gamePlaylist:true, gamePlaylistSaved:true, canSkipSong:songs.length > 1, nowPlaying:tracks[1] as MusicTrack|undefined,
    onSongChange:(f:() => void) => { plays.add(f);return () => plays.delete(f) }, toggleGamePlaylist() { audio.gamePlaylist = !audio.gamePlaylist }, nextSong() { did.push('next') }, ui() {},
  }
  return {audio:audio as typeof audio & Soundtrack, did, hears, plays}
}

test('My music has every song, place and word of the old page, and the same things can be done', async t => {
  const g = globalThis as unknown as Record<string, unknown>, had = [g.HTMLElement, g.Node]
  g.HTMLElement = g.Node = MiniElement
  ;(MiniElement.prototype as unknown as Record<string, unknown>).scrollIntoView = () => undefined
  t.after(() => { [g.HTMLElement, g.Node] = had })
  for (const language of ['is','en'] as const) for (const songs of [[], [{title:'Vor', artist:'Vorblóm', place:'menu'}, {title:'<b>Rok</b>', place:'race'}, {artist:'A', place:'off'}]] as Partial<MusicTrack>[][]) {
    setLanguage(language)
    miniDocument(t)
    Object.assign(document, {createElementNS:() => ({setAttribute() {}, appendChild() {}, outerHTML:''})})
    const ui = new MiniElement('main'), old = sound(songs.map(s => ({...s}))), now = sound(songs.map(s => ({...s})))
    ui.innerHTML = '<section id="music-room"></section>'
    ;(document.body as unknown as MiniElement).append(ui)
    const before = musicRoom(ui as unknown as HTMLElement, old.audio)
    let told = 0, give:(files:File[]) => void = () => undefined, off = false
    const room = new MusicRoom(now.audio, () => { told++ }, take => { give = take;return {choose() {}, dispose() { off = true }} })
    await now.audio.library.ready
    const compare = (where:string) => {
      const page = room.page(), rows = rowsOf(page), words = plain([page.title, ...page.say ?? [], page.status ?? '', ...page.notes ?? [],
        ...page.groups.flatMap(g => [g.name ?? '', g.note ?? '', g.noted ?? '']), ...rows.flatMap(r => [r.name, r.spoken ?? '', r.value ?? '', r.also?.name ?? ''])].join(' '))
      const buttons = ui.querySelectorAll('button[data-act]').filter(b => !b.disabled).map(b => b.dataset.act!)
      const ids = [...rows.filter(r => !r.idle).flatMap(r => [r.id, ...r.also ? [r.also.id] : []])]
      // The old page asked in the middle of the list, the new one asks on a page of its own.
      if (page.asks) for (const id of ids) assert.ok(buttons.includes(id), where + ' ' + id)
      else {
        assert.deepEqual([...ids].sort(), [...buttons].sort(), where)
        for (const said of shownText(ui.querySelector('#music-room')!)) if (!/^(\d+|624)$/.test(said) && said !== '· 0') {
          if (!page.groups.some(g => g.id === 'songs') && said === tr('Play in','Spila í')) continue
          assert.ok(words.includes(plain(said)), where + ': "' + said + '" in ' + words)
        }
      }
    }
    compare(language + ' opened')
    const act = (id:string, d:1|-1 = 1) => { before.act(id, d);room.act(id, d);compare(language + ' ' + id) }
    act('music-built-in')
    act('music-next')
    if (songs.length) {
      act('music-place-s0');act('music-place-s1', -1)
      act('music-remove-s1')
      assert.equal(room.page().asks, true)
      assert.equal(room.focus, 'music-cancel')
      act('music-cancel')
      act('music-remove-s1');act('music-confirm')
      assert.equal(room.focus, 'music-place-s2')
      await Promise.resolve()
      compare(language + ' removed')
    }
    assert.deepEqual(now.did, old.did)
    give([{name:'one'}, {name:'two'}] as File[])
    await new Promise(done => setTimeout(done))
    assert.ok(rowsOf(room.page()).some(r => r.id === 'music-place-one'))
    assert.match(room.page().status!, /1 \/ 2/)
    before.dispose();room.dispose()
    const last = told
    for (const f of [...now.hears, ...now.plays]) f()
    assert.equal(told, last, 'nobody is listening any more')
    assert.ok(off && !now.hears.size && !now.plays.size)
  }
  setLanguage('en')
})
