import assert from 'node:assert/strict'
import { driverPortrait } from '../src/driver-art'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Cup, defaultCup, splitRivals } from '../src/cup'
import { setLanguage } from '../src/i18n'
import { clock } from '../src/profile'
import { Race } from '../src/race'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ? {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { splitResults } = await import('../src/split-results')
const { placeName } = await import('../src/place-name')
const [first,second] = cars
const pair = [{id:'aron',name:'Aron Máni'},{id:'joi',name:'Jói Afi'}] as const

function race(cup?:Cup) {
  const track = cup?.raceTrack ?? defaultCup()[0]
  const field = cup?.rivals ?? splitRivals(first,second,track)
  const r = new Race(track,first,makeTune(first),false,'rookie',0,true,field)
  for (const [seat,driver] of r.racers.entries()) {
    driver.finished = 125.123 + seat
    driver.distance = track.length * track.laps
  }
  return r
}

function board(html:string) {
  const players = [...html.matchAll(/<article [^>]*data-seat="(\d+)">([\s\S]*?)<\/article>/g)]
  const field = [...html.matchAll(/<div class="(?:me)?" data-seat="(\d+)"[^>]*>([\s\S]*?)<\/div>/g)]
  assert.deepEqual(players.map(p=>Number(p[1])),[0,1])
  assert.equal(field.length,12)
  assert.equal(new Set(field.map(row=>row[1])).size,12)
  assert.doesNotMatch(html,/<(?:button|nav|a |input)|tabindex|data-act|NaN|undefined/)
  return {players:players.map(p=>p[2]),field}
}

test('Quick keeps both players together and lists the whole race by time then progress, without points',()=>{
  const r = race()
  r.racers[1].finished = 123.456
  for (const seat of [9,10,11])r.racers[seat].finished = null
  r.racers[9].distance -= 501
  r.racers[10].distance -= 500
  r.racers[11].distance -= 499
  for (const language of ['is','en'] as const) {
    setLanguage(language)
    const html = splitResults(r,undefined,undefined,pair)
    // A Tailwind badge sits beside its own driver and nowhere else.
    const windy = splitResults(r,undefined,undefined,pair,false,[0,40])
    assert.equal(windy.match(/wind-badge/g)?.length,1)
    assert.match(board(windy).players[1],/Jói Afi<\/bdi><span class="wind-badge" data-wind="40"/)
    assert.doesNotMatch(html,/wind-badge/)
    assert.doesNotMatch(html,/data-salute/)
    assert.equal(splitResults(r,undefined,undefined,pair,true).replace(' data-salute',''),html)
    const heading=html.split('</header>')[0]
    assert.ok(heading.includes(driverPortrait('aron')) && heading.includes(driverPortrait('joi')))
    assert.ok(heading.indexOf(driverPortrait('aron'))<heading.indexOf(driverPortrait('joi')))
    const {players,field} = board(html)
    assert.deepEqual(field.map(row=>Number(row[1])),[1,0,2,3,4,5,6,7,8,11,10,9])
    assert.ok(players[0].includes(placeName(2)) && players[0].includes('2:05.123'))
    assert.ok(players[1].includes(placeName(1)) && players[1].includes('2:03.456'))
    assert.ok(field[9][2].includes(language==='is'?'499 m eftir':'499 m left'))
    assert.ok(html.includes(language==='is'?'Vel ekið!':'Well driven!'))
    assert.ok(html.includes(language==='is'?'Með aðstoð':'Assisted'))
    assert.doesNotMatch(html,/split-points|pts|stig|Points|DNF/i)
  }
})

test('all Cup rounds distinguish race place and time from cumulative place, earned and total points',()=>{
  for (const language of ['is','en'] as const) {
    setLanguage(language)
    const cup = new Cup(first,undefined,'rookie',false,second)
    for (let round=1;round<=3;round++) {
      const r = race(cup)
      r.racers[0].finished = round===1 ? 165.789 : 121.456
      r.racers[1].finished = round===1 ? 120.123 : 122.789
      const rows = cup.record(r)
      const html = splitResults(r,cup,rows,pair)
      const {players,field} = board(html)
      assert.equal(html,splitResults(r,cup,undefined,pair))
      assert.deepEqual(field.map(row=>Number(row[1])),rows.map(row=>row.seat))
      assert.ok(html.includes((language==='is'?'Umferð ':'Round ')+round+'/3'))
      if (round===3)assert.ok(html.includes(language==='is'?'Lokastaða':'Final standings'))
      for (const seat of [0,1]) {
        const standing = rows.find(row=>row.seat===seat)!
        const player = players[seat]
        assert.ok(player.includes(pair[seat].name) && player.includes(r.racers[seat].car.model))
        assert.ok(player.includes(clock(r.racers[seat].finished!)))
        assert.ok(player.includes(placeName(standing.finishes.at(-1)!)))
        assert.ok(player.includes('· '+placeName(standing.place)))
        assert.ok(player.includes('+'+standing.earned))
        assert.ok(player.includes(standing.points+(language==='is'?' stig':' pts')))
        assert.ok(field[standing.place-1][2].includes('+'+standing.earned))
      }
      if (round===2)assert.notEqual(rows[0].seat,0,'the race winner is not the Cup leader')
      if (round<3)assert.ok(cup.next())
    }
  }
})

test('identical names and exact ties keep P1 and P2 distinct without interpreting names as markup',()=>{
  const r = race()
  r.racers[1].finished = r.racers[0].finished
  const label = 'A & <button>Ö</button>'
  const driver={name:label,id:'logi'} as const
  const html = splitResults(r,undefined,undefined,[driver,driver])
  const {players,field} = board(html)
  assert.deepEqual(field.slice(0,2).map(row=>row[1]),['0','1'])
  assert.equal(html.match(/A &amp; &lt;button&gt;Ö&lt;\/button&gt;/g)?.length,4)
  for (const seat of [0,1])assert.ok(players[seat].includes('P'+(seat+1)))
})

test('whoever put the pad away has a place and no time, and hears no word about it',()=>{
  for (const language of ['is','en'] as const) for (const away of [0,1]) {
    setLanguage(language)
    const r = race()
    r.racers[away].finished = null
    r.racers[away].distance = 812
    const html = splitResults(r,undefined,undefined,pair), {players,field} = board(html)
    assert.ok(players[away].includes(placeName(12)) && players[away].includes('<span></span>'))
    assert.ok(players[1-away].includes(placeName(1)))
    assert.equal(field.length,12)
    assert.doesNotMatch(html,/ m eftir| m left|null|NaN|DNF/)
    assert.ok(html.includes(language==='is'?'Vel ekið!':'Well driven!'))
  }
})
