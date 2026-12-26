import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as S from '../src/shore/seats'

// Rules 27 to 34 of the menus, with every check of the prototype's own table (hands.js) and the ones the game adds.
const menu:S.Place = {capacity:2, racing:false, shown:true}, karm:S.Place = {...menu, capacity:4}
const race:S.Place = {...menu, racing:true}, settings:S.Place = {...menu, shown:false}
const kb = (t:S.Table, cmd:S.Command, side:S.Side = 'arrows', at = menu) => S.press(t, {dev:'kb', side, cmd}, at)
const pad = (t:S.Table, n:number, cmd:S.Command = 'ok', at = menu) => S.press(t, {dev:'pad', pad:n, cmd}, at)
const plug = (t:S.Table, ...pads:number[]) => { for (const n of pads) { S.connect(t, n);S.rest(t, n) } }
const fresh = (...pads:number[]) => { const t = S.create();plug(t, ...pads);return t }
const who = (t:S.Table) => t.seats.filter(s => s.joined).map(s => 'P' + (s.i + 1) + ':' + (s.lost ? 'lost' : S.padOf(s.st) ?? s.st))
const turn = (type:'join'|'leave'|'took'|'nudge'|'lost', seat:number) => ({type, seat})
const cmd = (seat:number, c:S.Command) => ({type:'cmd', seat, cmd:c})
/** In every state: one station each, no controller twice, two on the keys at the most. */
function sound(t:S.Table) {
  const held = t.seats.filter(s => s.joined && !s.lost), pads = held.map(s => S.padOf(s.st)).filter(p => p !== undefined)
  assert.ok(held.every(s => s.st === 'kb' || S.padOf(s.st) !== undefined))
  assert.equal(new Set(pads).size, pads.length)
  assert.ok(S.onKeys(t).length <= 2)
}

test('one keyboard: 2 sits down on the other half, 1 is alone again', () => {
  const t = fresh()
  assert.deepEqual(who(t), ['P1:kb'])
  assert.deepEqual([kb(t, 'down'), kb(t, 'down', 'wasd')], [cmd(0, 'down'), cmd(0, 'down')])
  assert.equal(S.invite(t, 1), 'key')
  assert.deepEqual(kb(t, 'two'), turn('join', 1))
  assert.deepEqual(who(t), ['P1:kb','P2:kb'])
  assert.deepEqual([kb(t, 'down', 'wasd'), kb(t, 'down')], [cmd(0, 'down'), cmd(1, 'down')])
  assert.deepEqual([S.device(t, 0), S.device(t, 1)], [{kind:'wasd'}, {kind:'arrows'}])
  assert.deepEqual(kb(t, 'two'), turn('nudge', 1))
  assert.deepEqual(kb(t, 'one'), turn('leave', 1))
  assert.deepEqual(S.device(t, 0), {kind:'kb'})
  sound(t)
})

test('27: the only controller steers for player one, alone', () => {
  const t = fresh(0)
  assert.deepEqual(pad(t, 0, 'down'), cmd(0, 'down'))
  assert.deepEqual(who(t), ['P1:0'])
  assert.deepEqual(kb(t, 'down'), cmd(0, 'down'))
  assert.deepEqual(pad(t, 0, 'down'), cmd(0, 'down'))
})

test('27: a press of a controller that nobody has only takes a seat', () => {
  let t = fresh(0, 1)
  assert.deepEqual(pad(t, 1), turn('join', 1))
  assert.deepEqual(who(t), ['P1:kb','P2:1'])
  assert.deepEqual(pad(t, 0), turn('took', 0), 'the other becomes player one’s')
  assert.deepEqual(who(t), ['P1:0','P2:1'])
  assert.deepEqual(pad(t, 0, 'down'), cmd(0, 'down'))
  sound(t)
  t = fresh(0);pad(t, 0, 'down');plug(t, 1)
  assert.deepEqual(pad(t, 1), turn('join', 1))
  assert.deepEqual(who(t), ['P1:0','P2:1'])
  t = fresh();kb(t, 'two');plug(t, 0)
  assert.deepEqual(pad(t, 0), turn('took', 0), 'two sit at the keyboard')
  assert.deepEqual(who(t), ['P1:0','P2:kb'])
  assert.deepEqual([kb(t, 'down', 'wasd'), kb(t, 'down')], [cmd(1, 'down'), cmd(1, 'down')], 'both halves are player two’s now')
  plug(t, 1)
  assert.deepEqual(pad(t, 1), turn('took', 1))
  assert.deepEqual(who(t), ['P1:0','P2:1'])
  sound(t)
})

test('27: at Karmageddon the third and the fourth sit down', () => {
  let t = fresh();kb(t, 'two');plug(t, 0)
  assert.deepEqual(pad(t, 0, 'ok', karm), turn('join', 2))
  assert.deepEqual(who(t), ['P1:kb','P2:kb','P3:0'])
  t = fresh(0);pad(t, 0, 'menu')
  assert.deepEqual(who(t), ['P1:kb','P2:0'])
  plug(t, 1)
  assert.deepEqual(pad(t, 1, 'ok', karm), turn('join', 2))
  plug(t, 2, 3)
  assert.deepEqual(pad(t, 2, 'ok', karm), turn('join', 3))
  assert.deepEqual(pad(t, 3, 'ok', karm), turn('took', 0), 'a fifth: player one takes it from the keys')
  sound(t)
  t = fresh(0);pad(t, 0, 'down');plug(t, 1);pad(t, 1)
  assert.deepEqual(kb(t, 'ok', 'arrows', karm), turn('join', 2), 'the keys, which nobody has')
})

test('27: who has no seat to take moves nobody', () => {
  const t = fresh(0);pad(t, 0, 'down');plug(t, 1);pad(t, 1);plug(t, 2)
  assert.equal(pad(t, 2), undefined)
  assert.deepEqual(who(t), ['P1:0','P2:1'])
  assert.deepEqual(kb(t, 'ok'), turn('took', 0))
  assert.deepEqual(who(t), ['P1:kb','P2:1'])
})

test('2 gives the friend what player one is not steering with', () => {
  let t = fresh(0);pad(t, 0, 'down');kb(t, 'two')
  assert.deepEqual(who(t), ['P1:0','P2:kb'])
  t = fresh(0);pad(t, 0, 'down');kb(t, 'down');kb(t, 'two')
  assert.deepEqual(who(t), ['P1:kb','P2:0'])
})

test('nobody sits down where the seats are not seen, with a held button, or on a road', () => {
  const t = fresh(0, 1)
  assert.equal(pad(t, 1, 'ok', settings), undefined)
  assert.equal(kb(t, 'two', 'arrows', settings), undefined)
  assert.equal(kb(t, 'two', 'arrows', race), undefined)
  const held = fresh(0);S.connect(held, 1)
  assert.equal(pad(held, 1), undefined)
  S.rest(held, 1)
  assert.deepEqual(pad(held, 1), turn('join', 1))
  S.disarm(held)
  assert.equal(pad(held, 1, 'down'), undefined, 'the window was away')
  assert.deepEqual(S.click(fresh(), 1), turn('join', 1))
  assert.equal(S.click(fresh(), 2), undefined, 'seat three has no keys')
})

test('28: whoever loses a controller on the road is waited for', () => {
  let t = fresh(0);pad(t, 0, 'down')
  assert.deepEqual(S.disconnect(t, 0, true), turn('lost', 0))
  assert.deepEqual(who(t), ['P1:lost'])
  plug(t, 2)
  assert.deepEqual(pad(t, 2, 'ok', race), turn('took', 0))
  assert.deepEqual(who(t), ['P1:2'])
  t = fresh(0);pad(t, 0, 'down');S.disconnect(t, 0, true)
  assert.deepEqual(kb(t, 'ok', 'arrows', race), turn('took', 0))
  assert.deepEqual(who(t), ['P1:kb'])
  t = fresh(0, 1);pad(t, 1);pad(t, 0);S.disconnect(t, 0, true)
  assert.deepEqual(who(t), ['P1:lost','P2:1'])
  plug(t, 0)
  assert.deepEqual(pad(t, 0, 'ok', race), turn('took', 0))
  S.disconnect(t, 1, true)
  assert.deepEqual(pad(t, 0, 'ok', race), cmd(0, 'ok'), 'player one’s button is not player two’s')
  assert.equal(S.lostSeats(t).length, 1)
  assert.deepEqual(kb(t, 'ok', 'arrows', race), turn('took', 1))
  assert.deepEqual(who(t), ['P1:0','P2:kb'])
  sound(t)
})

test('28: both lost, more than the keyboard can hold, and a controller picked up on the way', () => {
  let t = fresh(0, 1);pad(t, 1);pad(t, 0);S.disconnect(t, 0, true);S.disconnect(t, 1, true)
  assert.equal(S.lostSeats(t).length, 2)
  kb(t, 'ok', 'arrows', race)
  assert.deepEqual(who(t), ['P1:kb','P2:kb'])
  t = fresh();kb(t, 'two');plug(t, 0);pad(t, 0, 'ok', karm);S.disconnect(t, 0, true)
  assert.deepEqual([S.canKeys(t), S.toKeys(t)], [false, false])
  assert.deepEqual(kb(t, 'ok', 'wasd', race), cmd(0, 'ok'), 'the keys are full: nothing is taken')
  t = fresh(0)
  assert.deepEqual(pad(t, 0, 'ok', race), turn('took', 0))
})

test('28: back at the menu nobody waits with nothing in their hands', () => {
  let t = fresh(0, 1);pad(t, 1);pad(t, 0);S.disconnect(t, 1, true)
  assert.deepEqual(S.settle(t), [1])
  assert.deepEqual(who(t), ['P1:0'])
  t = fresh(0);pad(t, 0, 'down');S.disconnect(t, 0, true);S.settle(t)
  assert.deepEqual(who(t), ['P1:kb'])
  t = fresh(0);pad(t, 0, 'down');S.disconnect(t, 0, false)
  assert.deepEqual(who(t), ['P1:kb'])
  t = fresh(0, 1);pad(t, 1);pad(t, 0)
  assert.deepEqual(S.disconnect(t, 1, false), turn('leave', 1))
})

test('the button in the middle belongs to the pause on the road, and to the seats at the menu', () => {
  const t = fresh(0, 1);pad(t, 1);pad(t, 0)
  assert.deepEqual(pad(t, 1, 'menu', race), cmd(1, 'menu'))
  assert.deepEqual(pad(t, 1, 'menu'), turn('nudge', 1))
})

test('three hands never share one keyboard: the last guest gets up', () => {
  const t = fresh(0, 1);pad(t, 1);pad(t, 0);kb(t, 'ok', 'arrows', karm)
  assert.deepEqual(who(t), ['P1:0','P2:1','P3:kb'])
  S.disconnect(t, 1, false);kb(t, 'two')
  assert.deepEqual(who(t), ['P1:0','P2:kb','P3:kb'])
  S.disconnect(t, 0, false)
  assert.deepEqual(who(t), ['P1:kb','P2:kb'])
})

test('29: seats three and four are counted at Karmageddon alone and can always get up', () => {
  const t = fresh();kb(t, 'two');plug(t, 0);pad(t, 0, 'ok', karm)
  assert.equal(S.count(t, 4), 3)
  assert.deepEqual([S.count(t, 2), t.seats[2].joined], [2, true])
  assert.equal(S.backOf(2, {page:'sub', opener:0}), 'leave')
  assert.equal(S.backOf(2, {page:'home', since:0}), 'leave')
  assert.equal(S.clearGuests(t), true)
  assert.deepEqual(who(t), ['P1:kb','P2:kb'])
})

test('31: whoever opened the plate has the whole keyboard', () => {
  const key = (t:S.Table, owner:number, k:string, empty = false) => S.editor(t, owner, {dev:'kb', key:k, empty})
  let t = fresh();kb(t, 'two')
  assert.deepEqual(key(t, 0, 'Enter'), {do:'use'})
  assert.deepEqual(key(t, 0, 'ArrowDown'), {do:'move', way:'down'})
  assert.deepEqual(key(t, 1, 'Escape'), {do:'cancel'})
  assert.deepEqual(key(t, 1, 'Backspace'), {do:'del'})
  assert.deepEqual(key(t, 1, 'Backspace', true), {do:'cancel'})
  assert.deepEqual(key(t, 1, 'w'), {do:'type', ch:'w'})
  t = fresh(0, 1);pad(t, 1)
  assert.equal(key(t, 1, 'a'), undefined, 'the keys are player one’s')
  assert.equal(key(t, 1, 'Escape'), undefined)
  assert.equal(S.editor(t, 1, {dev:'pad', pad:0, cmd:'ok'}), undefined)
  assert.deepEqual(S.editor(t, 1, {dev:'pad', pad:1, cmd:'del'}), {do:'del'})
  t = fresh(0);pad(t, 0, 'down')
  assert.deepEqual(key(t, 0, 'b'), {do:'type', ch:'b'})
})

test('31, crossed: a join, a leave and a lost controller while a plate is written', () => {
  let t = fresh(0);pad(t, 0, 'down');plug(t, 1)
  assert.deepEqual(pad(t, 1), turn('join', 1))
  assert.deepEqual(S.editor(t, 0, {dev:'pad', pad:0, cmd:'ok'}), {do:'press'})
  t = fresh();kb(t, 'two');kb(t, 'one')
  assert.deepEqual(S.editor(t, 0, {dev:'kb', key:'Enter'}), {do:'use'})
  t = fresh(0, 1);pad(t, 1);pad(t, 0);S.disconnect(t, 1, false)
  assert.deepEqual(who(t), ['P1:0'])
})

test('32: Back undoes what is one’s own', () => {
  assert.equal(S.backOf(0, {page:'sub', opener:0}), 'close')
  assert.equal(S.backOf(1, {page:'sub', opener:0}), undefined)
  assert.equal(S.backOf(1, {page:'sub', opener:1}), 'close')
  assert.equal(S.backOf(1, {page:'driver', zone:'name', ready:false}), 'revert')
  assert.equal(S.backOf(1, {page:'driver', zone:'name', ready:true}), 'unready')
  assert.equal(S.backOf(1, {page:'driver', zone:'things', ready:false}), 'names')
  assert.equal(S.backOf(0, {page:'driver', zone:'things', ready:false}), 'names', 'for player one too')
  assert.equal(S.backOf(0, {page:'driver', zone:'name', ready:false}), 'close')
  assert.equal(S.backOf(1, {page:'home', since:2000}), 'leave')
  assert.equal(S.backOf(1, {page:'home', since:180}), undefined)
  assert.equal(S.backOf(1, {page:'home', since:S.upAfter}), 'leave')
  assert.equal(S.leave(fresh(), 0), undefined)
})

test('33: the marker is kept by the name of its row', () => {
  const two = ['resume','round:brekka','round:saebol','round:airport','newcup']
  assert.equal(S.keep(['resume','round:brekka'], 'round:brekka', 0), 1)
  assert.equal(S.keep(two, 'resume', 3), 0)
  assert.equal(S.keep(['a','b'], 'x', 9), 1)
})

test('34: nobody shares a driver, a car or a plate, and player one is never changed', () => {
  const roster = [{id:'aron', name:'Aron Máni', car:'cx30'}, {id:'joi', name:'Jói Afi', car:'cx30'}, {id:'eyrun', name:'Eyrún Mamma', car:'cx3'}, {id:'logi', name:'Logi Bróðir', car:'lancer'}]
  const cars = ['cx30','volvo','lancer','cx3'], pick = (driver:string, car:string, plate:string):S.Pick => ({driver, car, plate, style:'classic', wind:0})
  let c = S.cast([pick('joi','cx30','Jói Afi'), pick('joi','volvo','Jói Afi')], roster, cars)
  assert.deepEqual([c[1].driver, c[1].car, c[1].plate], ['aron','volvo','Aron Máni'])
  assert.deepEqual(c[0], pick('joi','cx30','Jói Afi'))
  c = S.cast([pick('aron','cx30','Aron Máni'), pick('joi','volvo','Jói Afi'), pick('eyrun','cx3','Eyrún Mamma'), pick('logi','lancer','Logi Bróðir')], roster, cars)
  assert.deepEqual(c.map(p => p.driver), ['aron','joi','eyrun','logi'])
})

test('whatever ten thousand hands do, every seat has one station of its own', () => {
  let seed = 624
  const dice = (n:number) => { seed = seed * 1103515245 + 12345 & 0x7fffffff;return Math.floor(seed / 0x80000000 * n) }
  const commands:S.Command[] = ['up','ok','back','menu','two','one'], places = [menu, karm, race, settings]
  const t = S.create()
  for (let n = 0; n < 10000; n++) {
    const p = dice(5), at = places[dice(4)]
    switch (dice(8)) {
      case 0: S.connect(t, p);break
      case 1: S.rest(t, p);break
      case 2: S.disconnect(t, p, at.racing);break
      case 3: S.click(t, dice(4));break
      case 4: if (!at.racing) S.settle(t);break
      case 5: pad(t, p, commands[dice(4)], at);break
      default: kb(t, commands[dice(6)], dice(2) ? 'wasd' : 'arrows', at)
    }
    sound(t)
    assert.ok(t.seats[0].joined)
    for (const s of t.seats) if (S.padOf(s.st) !== undefined) assert.ok(t.pads.has(S.padOf(s.st)!), 'a seat with a controller that is not there')
  }
})
