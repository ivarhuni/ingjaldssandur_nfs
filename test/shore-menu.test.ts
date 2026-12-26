import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import './shore-today'
import { MiniElement, miniDocument } from './mini-dom'
import type { MenuHand, Nav } from '../src/input'
import type { Live, Page, Room, Row, Sea } from '../src/shore/page'
import type { Host, Sight } from '../src/shore/shore'

const {Shore, ebbRest, seaRest} = await import('../src/shore/shore')
const {View} = await import('../src/shore/view')
const {Motion} = await import('../src/shore/motion')
const {shoreOn, shoreReady} = await import('../src/shore/switch')

const rows = (level = .5):Row[] => [
  {id:'master', kind:'amount', name:'Sound', value:Math.round(level * 100) + '%', level, sea:{show:'volume', of:'master', at:level}},
  {id:'camera', kind:'choice', name:'Camera', value:'Near', at:0, of:5, sea:{show:'camera', at:0}},
  {id:'level', kind:'choice', name:'Opponents', value:'Club', locked:'In race'},
  {id:'next', kind:'action', name:'Next', idle:true},
  {id:'graphics', kind:'page', name:'Graphics'},
]
const page = (more:Partial<Page> = {}, level?:number):Page => ({id:'one', title:'One', groups:[{id:'all', rows:rows(level)}], ...more})

/** The menu with hands that the test holds and a sea that only takes notes. */
function menu(seats?:Record<string, number>) {
  const did:string[] = [], seen:string[] = [], held:Record<string, Nav[]> = {wasd:[], arrows:[]}, taps:Record<string, Nav[]> = {}
  let now = 0
  const host:Host = {
    hands:() => Object.entries(held).map(([id, held]):MenuHand => ({id, name:id, held, taps:(taps[id] ?? []).splice(0)})), act:(id, d) => { did.push(id + ' ' + d) }, back:() => { did.push('back') },
    pour:(id, share, settled) => { did.push('pour ' + id + ' ' + Math.round(share * 1000) / 10 + (settled ? ' settled' : '')) }, told:id => { did.push('told ' + id) }, seat:hand => seats?.[hand.id], cue:what => { seen.push('cue ' + what) }, keys:() => [],
  }
  const sight:Sight = {page:(p, course) => { seen.push('page ' + p.id + ' ' + course) }, at:(id, actor) => { seen.push('at ' + id + ' ' + actor) }, pour:(id, _, words) => { seen.push('words ' + id + ' ' + words) },
    ebb:on => { seen.push('ebb ' + on + ' ' + now) }, refuse:(id, d) => { seen.push('refuse ' + id + ' ' + d) }, sea:(sea?:Sea) => { seen.push('sea ' + (sea?.show ?? 'none') + ' ' + now) }, live:(_?:Live) => undefined,
    keys:() => undefined, read:() => false, legible:() => true, reveal:() => false, drop:() => { seen.push('drop') }, frame:() => undefined, close:() => { seen.push('close') }}
  const shore = new Shore(host, sight)
  const take = (list:string[]) => list.splice(0)
  return {shore, held, taps, did:() => take(did), seen:() => take(seen), now:() => now,
    run(ms:number) { for (const end = now + ms; now < end;) shore.frame(now = Math.min(end, now + 10)) },
    /** One picture that comes this long after the last. */
    late(ms:number) { shore.frame(now += ms) },
    press(nav:Nav, hand = 'wasd') { held[hand] = [nav];shore.frame(now += 10);held[hand] = [];shore.frame(now += 10) }}
}
const only = (list:string[], start:string) => list.filter(s => s.startsWith(start))

test('Settings and pause open on the shoreline, and ?shore=0 still opens the old pages', () => {
  assert.equal(shoreReady, true)
  assert.deepEqual(['', '?shore=1', '?shore=0', '?motion=0&shore=0'].map(s => shoreOn(s)), [true, true, false, false])
  assert.deepEqual(['', '?shore=1'].map(s => shoreOn(s, false)), [false, true])
  // Only 1 and 0 are answers. Whatever else stands there leaves the game as it is.
  for (const what of ['?shore=', '?shore=false', '?shore=true', '?shore=01', '?shore']) assert.deepEqual([shoreOn(what, false), shoreOn(what, true)], [false, true], what)
})

test('a held volume runs at 60 % a second, rests on a step of 5 and is saved once, there', () => {
  const m = menu()
  m.shore.show(page())
  m.run(20)
  m.held.wasd = ['right']
  m.run(10)
  assert.deepEqual(m.did(), ['master 1'], 'the first press is one step, at once')
  m.shore.show(page({}, .55))
  m.run(330 + 200)
  const on = m.did()
  assert.ok(on.length > 10 && on.every(s => s.startsWith('pour') && !s.includes('settled')))
  m.held.wasd = []
  m.run(200)
  const last = m.did()
  assert.equal(only(last, 'pour').filter(s => s.includes('settled')).length, 1)
  assert.match(only(last, 'pour').at(-1)!, /^pour master (65|70) settled$/)
  m.run(1000)
  assert.deepEqual(m.did(), [])
})

test('the tide goes out while a value is held and comes in 300 ms after it was let go', () => {
  const m = menu()
  m.shore.show(page())
  m.run(20)
  m.held.wasd = ['left']
  m.run(500)
  assert.equal(only(m.seen(), 'ebb true').length, 1)
  m.held.wasd = []
  const from = m.now()
  m.run(1000)
  const [back, ...rest] = only(m.seen(), 'ebb'), after = Number(back.split(' ')[2]) - from
  assert.equal(rest.length, 0)
  assert.ok(after >= ebbRest && after < ebbRest + 120, String(after))
})

test('the sea follows a focus that has rested 150 ms, and goes straight to where it stopped', () => {
  const m = menu()
  m.shore.show(page())
  m.run(10)
  assert.deepEqual(only(m.seen(), 'sea'), [])
  m.run(seaRest)
  assert.deepEqual(only(m.seen(), 'sea').map(s => s.split(' ')[1]), ['volume'])
  m.press('down');m.press('up');m.press('down')
  assert.deepEqual(only(m.seen(), 'sea'), [])
  m.run(200)
  assert.deepEqual(only(m.seen(), 'sea').map(s => s.split(' ')[1]), ['camera'])
})

test('what cannot be changed says so once and changes nothing, and what has nothing to press is passed over', () => {
  const m = menu()
  m.shore.show(page(), 'level')
  m.run(20)
  m.held.wasd = ['right']
  m.run(900)
  assert.deepEqual(m.did(), [])
  assert.deepEqual(only(m.seen(), 'refuse'), ['refuse level 1'])
  m.held.wasd = []
  m.run(10)
  m.press('confirm')
  assert.deepEqual([m.did(), only(m.seen(), 'refuse')], [[], ['refuse level 0']])
  m.press('down')
  assert.equal(m.shore.focus, 'graphics')
  m.shore.point('next')
  assert.equal(m.shore.focus, 'graphics')
  m.press('right')
  assert.deepEqual(m.did(), ['graphics 1'])
})

test('a full volume does not start again from nothing', () => {
  const m = menu()
  m.shore.show(page({}, 1))
  m.run(20)
  m.press('right')
  assert.deepEqual([m.did(), only(m.seen(), 'refuse')], [[], ['refuse master 1']])
  m.press('left')
  assert.deepEqual(m.did(), ['master -1'])
})

test('the marker has the colour of whoever pressed, in the same frame, and two hold two things without a quarrel', () => {
  const m = menu({wasd:0, arrows:1})
  m.shore.show(page())
  m.run(20)
  m.seen()
  m.held.arrows = ['down']
  m.run(10)
  assert.deepEqual(only(m.seen(), 'at'), ['at master 1', 'at camera 1'])
  m.held.arrows = []
  m.press('up')
  assert.equal(m.shore.actor, 0)
  assert.equal(m.shore.focus, 'master')
})

test('a key that is still down when a page opens does nothing on it, and a running volume is saved before it is left', () => {
  const m = menu()
  m.shore.show(page())
  m.run(20)
  m.held.wasd = ['right']
  m.run(600)
  m.did()
  m.shore.show(page({id:'two'}))
  const left = m.did()
  assert.equal(left.length, 1)
  assert.match(left[0], /settled$/)
  m.run(2000)
  assert.deepEqual(m.did(), [])
  assert.deepEqual(only(m.seen(), 'page'), ['page one in', 'page two in'])
  m.shore.show(page(), 'camera', true)
  assert.deepEqual(only(m.seen(), 'page'), ['page one back'])
  assert.equal(m.shore.focus, 'camera')
})

test('a second press in the same moment is not heard on the next page', () => {
  const m = menu({wasd:0, arrows:1})
  m.shore.show(page(), 'graphics')
  m.run(20)
  const act = m.shore as unknown as {host:Host}
  const had = act.host.act
  act.host.act = (id, d) => { had(id, d);if (id === 'graphics') m.shore.show(page({id:'two'}), 'graphics') }
  m.held.wasd = m.held.arrows = ['confirm']
  m.run(300)
  assert.deepEqual(m.did(), ['graphics 1'])
})

test('a room keeps its own way back, is told again when it changes, and is shut once', () => {
  const m = menu(), did:string[] = []
  let deep = true, fresh = false
  const room:Room = {page:() => ({id:deep ? 'deep' : 'room', title:'Room', groups:[{id:'g', rows:[{id:'io-a', kind:'action', name:'A'}, {id:'io-b', kind:'action', name:'B'}]}]}), act:id => { did.push(id) },
    back:() => { const was = deep;deep = false;if (was) room.focus = 'io-b';return was }, frame:() => { const was = fresh;fresh = false;return was }, dispose:() => { did.push('shut') }}
  m.shore.show(room)
  m.run(20)
  m.press('confirm')
  assert.deepEqual([did.splice(0), m.did()], [['io-a'], []])
  m.press('back')
  assert.equal(m.shore.page?.id, 'room')
  assert.equal(m.shore.focus, 'io-b')
  assert.deepEqual(only(m.seen(), 'page').at(-1), 'page room back')
  fresh = true
  m.run(20)
  assert.equal(only(m.seen(), 'page').length, 1)
  m.press('back')
  assert.deepEqual(m.did(), ['back'])
  m.shore.show(page())
  m.shore.leave()
  m.shore.leave()
  assert.deepEqual(did, ['shut'])
  assert.deepEqual(only(m.seen(), 'close'), ['close'])
})

const asks = ():Page => ({id:'departure', title:'Leave?', asks:true, groups:[{id:'all', rows:[{id:'keep', kind:'action', name:'Keep'}, {id:'abandon', kind:'action', name:'Leave'}]}]})
test('two hands in one moment: nothing is chosen that had not been seen, whoever comes first', () => {
  for (const order of [['one','two'], ['two','one']]) for (const how of ['held','taps'] as const) {
    const m = menu()
    for (const id in m.held) delete m.held[id]
    for (const id of order) m.held[id] = []
    m.shore.show(asks())
    m.run(200)
    Object.assign(how === 'held' ? m.held : m.taps, {one:['confirm'], two:['down']} satisfies Record<string, Nav[]>)
    m.late(10)
    assert.ok(!m.did().includes('abandon 1'), order.join() + ' ' + how)
    for (const id of order) m.held[id] = []
    m.run(20)
    m.shore.point('abandon');m.run(20)
    m.press('confirm', 'one')
    assert.deepEqual(m.did(), ['abandon 1'], 'pressed anew it counts')
  }
  // The same on one keyboard, and with a key that has been held so long that it says it again.
  const m = menu()
  m.shore.show(asks());m.run(20)
  m.taps.wasd = ['down','confirm'];m.late(10)
  assert.deepEqual([m.did(), m.shore.focus], [[], 'abandon'])
  m.held.wasd = ['down']
  for (let n = 0; n < 200; n++) {
    const from = m.shore.focus
    m.held.arrows = n % 2 ? [] : ['confirm']
    m.late(10)
    const [did] = m.did()
    if (did) assert.equal(did, from + ' 1')
  }
})

test('an answer that throws something away counts only once it could be read, at any speed, for a key and for the mouse', t => {
  const question = ():Page => ({id:'departure', title:'Leave?', asks:true, say:['This round is lost.'], groups:[{id:'all', rows:[{id:'keep', kind:'action', name:'Keep'}, {id:'abandon', kind:'action', name:'Leave'}]}]})
  const at = (hertz:number) => {
    const {view, root} = land(t), did:string[] = [], held:Record<string, Nav[]> = {one:[], two:[]}
    const shore = new Shore({hands:() => Object.entries(held).map(([id, held]):MenuHand => ({id, name:id, held, taps:[]})), act:id => { did.push(id) }, back() {}, pour() {}, told() {}, seat:() => undefined, cue() {}, keys:() => []}, view)
    let now = 1000
    const picture = () => shore.frame(now += 1000 / hertz)
    shore.show(page());for (let n = 0; n < hertz; n++) picture()
    shore.show(question())
    return {shore, did, held, picture, leave:() => { const row = root.querySelector('[data-page=departure]')!.querySelector('[data-row=abandon]')!;return Number(row.style.opacity || 1) }}
  }
  for (const hertz of [60, 120]) {
    const m = at(hertz)
    m.picture()
    m.held.two = ['down'];m.picture()
    m.held.two = ['confirm'];m.picture()
    assert.ok(m.leave() < .5)
    assert.deepEqual([m.shore.focus, m.did], ['abandon', []], 'nobody has seen what it says yet, ' + hertz)
    m.held.two = []
    for (let n = 0; n < hertz / 4; n++) m.picture()
    assert.equal(m.leave(), 1)
    m.held.two = ['confirm'];m.picture()
    assert.deepEqual(m.did, ['abandon'], 'pressed anew it counts')
    // The second click of two finds the answer where the row was that opened the question.
    const c = at(hertz)
    c.picture();c.shore.choose('abandon', 1)
    assert.deepEqual(c.did, [])
    // Whoever stays need not wait: that answer is there from the first picture.
    const k = at(hertz)
    k.picture();k.held.one = ['confirm'];k.picture()
    assert.deepEqual(k.did, ['keep'])
  }
})

test('two who choose the same thing in one moment choose it once', () => {
  const m = menu()
  m.shore.show(page(), 'camera')
  m.run(20)
  Object.assign(m.held, {wasd:['confirm'], arrows:['confirm']});m.late(10)
  assert.deepEqual(m.did(), ['camera 1'])
  Object.assign(m.held, {wasd:[], arrows:[]});m.run(20)
  Object.assign(m.held, {wasd:['right'], arrows:['right']});m.late(10)
  assert.deepEqual(m.did(), ['camera 1'])
})

test('a window that is put away takes nothing along: the volume rests where it was seen last', () => {
  for (const how of ['blur','gap'] as const) {
    const m = menu()
    m.shore.show(page());m.run(20)
    m.held.wasd = ['right'];m.run(560)
    const last = Number(only(m.did(), 'pour').at(-1)!.split(' ')[2])
    if (how === 'blur') { m.shore.rest();m.held.wasd = [];m.taps.wasd = ['down','confirm'] }
    m.late(8000)
    const [rest] = only(m.did(), 'pour').filter(s => s.endsWith('settled')), at = Number(rest.split(' ')[2])
    assert.ok(at >= last - 2 && at - last <= 5, how + ': ' + last + ' became ' + at)
    assert.equal(m.shore.focus, 'master', 'and what was pressed meanwhile was not for this page')
  }
  // What is still down when it is back says nothing until it is let go.
  const m = menu()
  m.shore.show(page());m.run(20)
  m.held.wasd = ['down'];m.shore.rest();m.run(1000)
  assert.equal(m.shore.focus, 'master')
  m.held.wasd = [];m.run(20);m.press('down')
  assert.equal(m.shore.focus, 'camera')
})

test('a finger that holds the volume lets go of it once, whatever becomes of the page', () => {
  for (const [what, leave] of [['another page', m => m.shore.show(page({id:'two'}))], ['shut', m => m.shore.leave()], ['blur', m => m.shore.rest()], ['the way back', m => m.shore.back()]] as [string, (m:ReturnType<typeof menu>) => void][]) {
    const m = menu()
    m.shore.show(page());m.run(20)
    m.shore.drag('master', .62, false);m.run(20)
    assert.equal(only(m.seen(), 'ebb true').length, 1)
    m.did()
    leave(m)
    assert.deepEqual(only(m.did(), 'pour'), ['pour master 60 settled'], what)
    assert.equal(only(m.seen(), 'drop').length, 1, what)
    m.run(1000)
    m.shore.leave()
    assert.deepEqual(only(m.did(), 'pour'), [], what)
  }
})

test('a volume that comes to rest does not take the marker back from the next row', () => {
  const m = menu()
  m.shore.show(page());m.run(20)
  m.held.wasd = ['right'];m.run(560)
  m.held.wasd = ['down'];m.run(300)
  const did = m.did()
  assert.equal(only(did, 'told').length, 1)
  assert.equal(m.shore.focus, 'camera')
  // The game tells the page again and names no row.
  m.shore.show(page({}, .8), m.shore.focus)
  assert.equal(m.shore.focus, 'camera')
})

test('what a pad presses right after a page has changed counts there, and what it held does not', () => {
  const m = menu()
  m.shore.show(page());m.run(20)
  m.held.wasd = ['confirm'];m.late(10)
  m.shore.show(page({id:'two'}))
  m.held.wasd = ['confirm','down'];m.late(10)
  assert.equal(m.shore.focus, 'camera')
  assert.deepEqual(m.did(), ['master 1'])
})

test('the word that leads back is walked to like a row, and Enter does what is under the marker', () => {
  const m = menu()
  m.shore.show(page({up:'Back'}));m.run(200)
  m.did()
  m.shore.point('‹');m.run(20)
  assert.equal(m.shore.focus, '‹')
  m.press('confirm')
  assert.deepEqual(m.did(), ['back'], 'once, and no volume with it')
  m.press('down')
  assert.equal(m.shore.focus, 'master')
  // A page of text has nothing else.
  m.shore.show(page({id:'text', up:'Settings', groups:[], text:[{lines:['words']}]}));m.run(20)
  assert.equal(m.shore.focus, '‹')
  m.press('confirm')
  assert.deepEqual(m.did(), ['back'])
  // A question has no way above it.
  m.shore.show(asks());m.shore.point('‹')
  assert.equal(m.shore.focus, 'keep')
})

/** The land itself, in the small document. */
function land(t:TestContext) {
  const body = miniDocument(t), g = globalThis as unknown as Record<string, unknown>, had = ['HTMLElement','innerWidth','innerHeight'].map(k => [k, g[k]] as const)
  Object.assign(g, {HTMLElement:MiniElement, innerWidth:1920, innerHeight:1080})
  Object.defineProperties(MiniElement.prototype, Object.fromEntries(['offsetTop','offsetHeight','offsetLeft','clientHeight'].map(k => [k, {configurable:true, get:() => 0}])))
  Object.assign(MiniElement.prototype, {offsetParent:null, blur() { (document as unknown as {held?:unknown}).held = undefined }})
  t.after(() => { for (const [k, v] of had) g[k] = v })
  const ui = new MiniElement('main')
  body.append(ui)
  const motion = new Motion(), view = new View(motion, ui as unknown as Element), root = view.el as unknown as MiniElement
  let now = 0
  return {view, root, ui, body, run(ms:number) { for (const end = now + ms; now < end;) view.frame(now += 1000 / 60) },
    row:(id:string) => root.querySelector('[data-row=' + id + ']')!, pages:() => root.querySelectorAll('.sl-page').map(p => p.dataset.page)}
}

test('the land stands beside the old page, and nothing that is drawn there takes it away', t => {
  const {view, root, ui, body} = land(t)
  assert.equal(body.children[1], root)
  view.page(page(), 'in')
  ui.replaceChildren()
  assert.ok(root.isConnected && !root.hidden)
  assert.equal(body.dataset.shore, 'open')
  view.close()
  assert.equal(body.dataset.shore, undefined)
})

test('a value that changes is written where it stands: the row and its focus are the same ones', t => {
  const {view, row, run} = land(t)
  view.page(page(), 'in');view.at('master', 0);run(500)
  const before = row('master')
  assert.equal(document.activeElement, before)
  view.page(page({}, .6), 'here');view.at('master', 0)
  assert.equal(row('master'), before)
  assert.equal(document.activeElement, before)
  assert.equal(before.getAttribute('role'), 'slider')
  assert.equal(before.getAttribute('aria-valuenow'), '60')
  assert.equal(before.getAttribute('aria-valuetext'), '60%')
  assert.equal(row('level').getAttribute('aria-disabled'), 'true')
  assert.match(row('level').getAttribute('aria-description')!, /In race/)
  assert.match(row('graphics').getAttribute('aria-label')!, /Graphics/)
})

test('two pages cross: the new one is there in the first frame and the old one is gone soon after', t => {
  const {view, run, pages, root} = land(t)
  view.page(page(), 'in');view.at('master', 0);run(600)
  view.page(page({id:'two'}), 'in');view.at('master', 0);run(16)
  assert.deepEqual(pages(), ['one','two'])
  const [old, fresh] = root.querySelectorAll('.sl-page') as unknown as (MiniElement & {inert?:boolean})[]
  assert.equal(old.inert, true)
  assert.equal(!!fresh.inert, false)
  run(50)
  const first = fresh.querySelector('.sl-row')!
  assert.ok(Number(first.style.opacity) > 0, 'the first row is on its way within 60 ms')
  run(300)
  assert.deepEqual(pages(), ['two'])
  for (const row of root.querySelectorAll('.sl-row')) assert.ok(Number(row.style.opacity) > .97, 'and the page is whole within 320')
})

test('whoever turns back in the middle finds the page that was going', t => {
  const {view, run, pages, row, root} = land(t)
  view.page(page(), 'in');view.at('master', 0);run(600)
  const first = root.querySelector('.sl-page')
  view.page(page({id:'two'}), 'in');view.at('master', 0);run(50)
  view.page(page(), 'back');view.at('graphics', 0);run(16)
  assert.equal(root.querySelector('.sl-page'), first)
  assert.equal(document.activeElement, root.querySelector('[data-page=one] [data-row=graphics]'))
  run(600)
  assert.deepEqual(pages(), ['one'])
  assert.equal((first as unknown as {inert?:boolean}).inert, false)
  assert.ok(row('master'))
})

test('a page that is closed and opened at once does not vanish afterwards', t => {
  const {view, run, root, pages} = land(t)
  view.page(page(), 'in');view.at('master', 0);run(600)
  view.close();run(100)
  view.page(page(), 'in');view.at('master', 0);run(1000)
  assert.equal(root.hidden, false)
  assert.deepEqual(pages(), ['one'])
  view.close();run(1000)
  assert.equal(root.hidden, true)
  assert.deepEqual(pages(), [])
})

test('a song’s or a track’s name is a text on the page and never markup', t => {
  const {view, row} = land(t)
  view.page(page({title:'<img>', groups:[{id:'g', rows:[{id:'x', kind:'action', name:'<b>Rok</b>', value:'&amp;'}]}]}), 'in')
  assert.equal(row('x').querySelector('b b'), null)
  assert.equal(row('x').querySelector('.sl-name span')!.textContent, '<b>Rok</b>')
})

test('one finger holds a volume and another one takes nothing from it', t => {
  const {view, row, run} = land(t), told:string[] = []
  Object.assign(MiniElement.prototype, {getBoundingClientRect:() => ({left:100, top:0, width:200, height:20})})
  t.after(() => { MiniElement.prototype.getBoundingClientRect = () => ({left:0, top:0, width:0, height:0}) })
  view.listen({point:id => told.push('point ' + id), choose:(id, d) => told.push('choose ' + id + d), nudge:(id, d) => told.push('nudge ' + id + d), back:() => told.push('back'),
    drag:(id, share, done) => told.push(id + ' ' + share + (done ? ' done' : ''))})
  view.page(page(), 'in');view.at('master', 0);run(500)
  told.length = 0
  const bar = row('master').querySelector('.sl-bar')!, name = row('camera').querySelector('.sl-name')!, finger = (type:string, pointerId:number, clientX:number, on = bar) => on.send(type, {pointerId, clientX, clientY:0, button:0, pointerType:'touch'})
  finger('pointerdown', 1, 200)
  finger('pointerdown', 2, 104, name);finger('pointermove', 2, 104, name);finger('pointerup', 2, 104, name)
  assert.deepEqual(told, ['master 0.5'])
  finger('pointermove', 1, 220)
  // The browser takes the finger away and says nothing true about where it was.
  finger('pointercancel', 1, 0)
  finger('lostpointercapture', 1, 0);finger('pointerup', 1, 260)
  assert.deepEqual(told.slice(1), ['master 0.6', 'master 0.6 done'])
  told.length = 0
  finger('pointerdown', 3, 200);view.drop();finger('pointermove', 3, 280);finger('pointerup', 3, 280)
  assert.deepEqual(told, ['master 0.5'], 'and a hold that the menu has ended is over')
})

test('Tab reaches the word that leads back, and the marker stands there and nowhere else', t => {
  const {view, root, run} = land(t), told:string[] = []
  view.listen({point:id => { told.push(id);view.at(id, 0) }, choose() {}, nudge() {}, drag() {}, back() {}})
  view.page(page({up:'Back'}), 'in');view.at('master', 0);run(500)
  const back = root.querySelector('[data-back]')!, marker = root.querySelector('.sl-mark')!, was = marker.style.transform
  back.focus();back.send('focusin')
  run(500)
  assert.deepEqual(told, ['‹'])
  assert.ok(back.classList.contains('sl-lit') && !root.querySelector('.sl-row.sl-lit'))
  assert.notEqual(marker.style.transform, was)
  view.at('master', 0);run(500)
  assert.ok(!back.classList.contains('sl-lit') && marker.style.transform === was)
  view.page(page({id:'text', up:'Settings', groups:[], text:[{lines:['words']}]}), 'in');view.at('‹', 0);run(500)
  assert.equal((document.activeElement as unknown as MiniElement).closest('.sl-page')!.dataset.page, 'text')
})

const many = (n:number):Page => ({id:'playlist', title:'Songs', groups:[{id:'songs', rows:Array.from({length:n}, (_, i) => ({id:'s' + i, kind:'choice' as const, name:'Song ' + i, value:'Both'}))}], notes:['The warning'], up:'Settings'})
test('a row that was scrolled out of sight is brought back by the first press, and only the next one changes it', t => {
  const {view, root} = land(t), did:string[] = [], held:Record<string, Nav[]> = {one:[]}
  view.listen({point:id => shore.point(id), choose() {}, nudge() {}, drag() {}, back() {}})
  const shore = new Shore({hands:() => [{id:'one', name:'one', held:held.one, taps:[]}], act:(id, d) => { did.push(id + ' ' + d) }, back() {}, pour() {}, told() {}, seat:() => undefined, cue() {}, keys:() => []}, view)
  let now = 0
  const run = (ms:number) => { for (const end = now + ms; now < end;) shore.frame(now += 1000 / 60) }, mark = () => root.querySelector('.sl-mark')!.hidden
  shore.show(many(24));run(500)
  for (const nav of ['right','confirm'] as const) {
    root.querySelector('[data-row=s3]')!.send('wheel', {deltaY:9000, deltaMode:0});run(300)
    assert.equal(mark(), true)
    held.one = [nav];run(1200)
    assert.deepEqual([did, mark(), shore.focus], [[], false, 's0'], nav + ', held on: it is only seen again')
    held.one = [];run(50);held.one = [nav];run(20);held.one = [];run(50)
    assert.deepEqual(did.splice(0), ['s0 1'])
  }
})

test('a long list goes with the wheel and a finger, changes nothing, and its last row brings the words under it', t => {
  const {view, root, run} = land(t), told:string[] = []
  Object.defineProperty(MiniElement.prototype, 'offsetHeight', {configurable:true, get(this:MiniElement) { return this.classList.contains('sl-notes') ? 160 : 0 }})
  view.listen({point:id => { told.push(id);view.at(id, 0) }, choose:id => told.push('choose ' + id), nudge() {}, drag() {}, back() {}})
  view.page(many(24), 'in');view.at('s0', 0);run(500)
  const list = root.querySelector('.sl-scroll')!, at = () => Math.abs(Number(/,([-.\d]+)px/.exec(list.style.transform ?? '')?.[1] ?? 0)), row = (id:string) => root.querySelector('[data-row=' + id + ']')!
  assert.equal(at(), 0)
  row('s3').send('wheel', {deltaY:300, deltaMode:0});run(300)
  assert.equal(at(), 300)
  view.page(many(24), 'here');view.at('s0', 0);run(300)
  assert.equal(at(), 300, 'and it stays there when the page is told again')
  assert.equal(root.querySelector('.sl-mark')!.hidden, true, 'the row in hand is out of sight, and its mark too')
  const finger = (type:string, clientY:number) => row('s9').send(type, {pointerId:1, clientX:0, clientY, button:0, pointerType:'touch'})
  finger('pointerdown', 500);finger('pointermove', 400);finger('pointerup', 400);row('s9').send('click', {});run(600)
  assert.ok(at() >= 400)
  assert.deepEqual(told, [], 'no row was chosen by it')
  row('s9').send('pointerdown', {pointerId:2, clientX:0, clientY:500, button:0, pointerType:'touch'});row('s9').send('pointerup', {pointerId:2, clientX:0, clientY:500, button:0, pointerType:'touch'});row('s9').send('click', {})
  assert.deepEqual(told, ['choose s9'], 'a finger that stays where it is chooses')
  view.at('s23', 0);run(500)
  const end = (view as unknown as {now:{lay:{over:number}}}).now.lay.over
  assert.ok(end > 160)
  assert.equal(at(), end, 'the last row brings everything that stands under it')
})

test('a page that is told again while a value is held leaves every other value in its column', t => {
  const {view, root, run} = land(t), made = document.createElement.bind(document)
  // Words have a width here: eleven pixels to a letter.
  document.createElement = ((tag:string) => { const el = made(tag);Object.defineProperty(el, 'offsetWidth', {get:() => (el.textContent ?? '').length * 11});return el }) as typeof document.createElement
  const rows = (share:number):Page => ({id:'settings', title:'Settings', groups:[{id:'all', rows:Array.from({length:14}, (_, i) => i
    ? {id:'s' + i, kind:'choice' as const, name:'Transmission', value:'Automatic', at:0, of:2} : {id:'s0', kind:'amount' as const, name:'Volume', level:share})}]})
  const values = () => Array.from({length:13}, (_, i) => root.querySelector('[data-row=s' + (i + 1) + '] .sl-value')!.style.transform)
  view.page(rows(.5), 'in');view.at('s0', 0);run(900)
  const before = values()
  view.ebb(true);run(300)
  view.page(rows(.6), 'here');view.at('s0', 0);run(300)
  view.ebb(false);run(20)
  assert.deepEqual(values(), before, 'also in the picture where they come back')
  run(900)
  assert.deepEqual(values(), before)
})

test('players keep their colour and their plate on every page under the pause', t => {
  const {view, root} = land(t), seats = [{name:'A', keys:'a', colour:'red'}, {name:'B', keys:'b', colour:'blue'}]
  view.page(page({seats}), 'in');view.at('master', 1)
  view.page(page({id:'two'}), 'in');view.at('master', 1)
  const plate = root.querySelector('.sl-plate')!
  assert.deepEqual([plate.textContent, !!plate.hidden, root.style['--hand']], ['P2', false, 'blue'])
  view.close()
  view.page(page(), 'in');view.at('master', 0)
  assert.deepEqual([!!plate.hidden, root.style['--hand']], [true, ''])
})

/** A pause for two with real hands and the real land. lose: what src/main.ts does when a controller goes. */
function pauseForTwo(t:TestContext) {
  const {view, root} = land(t), did:string[] = [], held:Record<string, Nav[]> = {wasd:[], arrows:[]}
  let level = .9, now = 0
  const page = (waits = false):Page => ({id:'pause', title:'Paused', groups:[{id:'all', rows:[{id:'resume', kind:'action', name:'Resume'},
    {id:'master', kind:'amount', name:'Sound', value:Math.round(level * 100) + '%', level}, {id:'home', kind:'action', name:'Main menu'}]}],
    ...waits ? {say:['Controller lost','Press a button.'], waits:{seats:[1], go:'resume', enter:'Enter: drive on.'}} : {}})
  const shore = new Shore({hands:() => Object.entries(held).map(([id, held]) => ({id, name:id, held, taps:[]})), act:(id, d) => { did.push(id + ' ' + d);if (id === 'master') { level += d * .05;shore.show(page()) } }, back() {},
    pour(id, share, settled) { level = share;if (settled) did.push('saved ' + id + ' ' + Math.round(share * 100)) }, told() { shore.show(page(), shore.focus) }, seat:() => undefined, cue() {}, keys:() => []}, view)
  const run = (ms:number) => { for (const end = now + ms; now < end;) shore.frame(now += 1000 / 60) }
  shore.show(page());run(500)
  return {shore, root, did, held, run, level:() => level, lose() { shore.halt();shore.show(page(true), 'resume') }}
}

test('a key that is held when a controller is lost walks no further, and Enter is only spoken of on Resume', t => {
  for (const more of [170, 1500]) {
    const m = pauseForTwo(t), enter = () => !m.root.querySelector('.sl-say')!.classList.contains('sl-elsewhere')
    m.held.wasd = ['up'];m.run(200)
    assert.equal(m.shore.focus, 'home')
    m.lose()
    assert.equal(m.shore.focus, 'resume')
    m.run(more);m.held.wasd = [];m.run(500)
    assert.deepEqual([m.shore.focus, m.did, enter()], ['resume', [], true])
    assert.equal(m.root.querySelector('.sl-enter')!.textContent, ' Enter: drive on.')
    // Whoever walks away from there on purpose is not told that Enter drives on.
    m.held.wasd = ['up'];m.run(20);m.held.wasd = [];m.run(300)
    assert.deepEqual([m.shore.focus, enter()], ['home', false])
    m.held.wasd = ['down'];m.run(20);m.held.wasd = [];m.run(300)
    assert.deepEqual([m.shore.focus, enter()], ['resume', true])
  }
})

test('a volume that runs when a controller is lost is saved once, there, and what is said can be read at once', t => {
  const m = pauseForTwo(t)
  m.held.wasd = ['down'];m.run(20);m.held.wasd = [];m.run(300)
  m.held.wasd = ['left'];m.run(550)
  m.did.length = 0
  m.lose()
  const kept = m.level()
  assert.ok(kept > .6 && kept < .85);assert.deepEqual(m.did, ['saved master ' + Math.round(kept * 100)])
  m.run(700)
  assert.deepEqual([m.level(), m.did.length, m.shore.focus], [kept, 1, 'resume'], 'held on, it runs no further')
  assert.equal(Number(m.root.querySelector('.sl-say')!.style.opacity || 1), 1)
  assert.equal(m.root.querySelector('[data-row=master] .sl-value')!.textContent.includes(Math.round(kept * 100) + '%'), true)
  m.held.wasd = [];m.run(500)
  assert.deepEqual([m.level(), m.did.length], [kept, 1])
})

test('two hands in one moment on a row that is out of sight: it is shown, and neither changes it', t => {
  for (const kind of ['choice','amount'] as const) for (const nav of ['right','confirm'] as const) {
    const {view, root} = land(t), did:string[] = [], held:Record<string, Nav[]> = {wasd:[], arrows:[]}
    view.listen({point() {}, choose() {}, nudge() {}, drag() {}, back() {}})
    const list = many(24), shore = new Shore({hands:() => Object.entries(held).map(([id, held]) => ({id, name:id, held, taps:[]})), act:(id, d) => { did.push(id + ' ' + d) }, back() {}, pour() {}, told() {}, seat:() => undefined, cue() {}, keys:() => []}, view)
    let now = 0
    const run = (ms:number) => { for (const end = now + ms; now < end;) shore.frame(now += 1000 / 60) }
    if (kind === 'amount') Object.assign(list.groups[0].rows[0], {kind, level:.5, value:'50%'})
    shore.show(list);run(500)
    root.querySelector('[data-row=s3]')!.send('wheel', {deltaY:9000, deltaMode:0});run(300)
    held.wasd = held.arrows = [nav];run(1000)
    assert.deepEqual([did, root.querySelector('.sl-mark')!.hidden], [[], false], kind + ' ' + nav)
  }
})
