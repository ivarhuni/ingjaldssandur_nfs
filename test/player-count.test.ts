import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { choosesPlayers, partyAction, playerCount, playerCountOf, playerMove, playsTwo, type Party } from '../src/player-count'

test('only modes with a second local seat ask for the player count',()=>{
  for(const mode of ['cup','race','map','story'])assert.equal(choosesPlayers(mode),true)
  for(const mode of ['trial','tour','pass','events','garage','settings','split-quick'])assert.equal(choosesPlayers(mode),false)
})

test('one player comes first and two players is one press away, in both languages',()=>{
  for(const [lang,one,two,split,together] of [
    ['is','1 leikmaður','2 leikmenn','Skiptur skjár','Annar keyrir, hinn hjálpar'],
    ['en','1 player','2 players','Split screen','One drives, one helps'],
  ] as const) {
    setLanguage(lang)
    const race=playerCount('cup')
    assert.deepEqual(Array.from(race.matchAll(/data-act="([^"]+)"/g),m=>m[1]),['players-1','players-2'])
    assert.ok(race.indexOf(one)<race.indexOf(two))
    assert.ok(race.includes(split))
    // Up to four sit down on one screen in the arena, and only there.
    assert.match(playerCount('arena'),lang==='is' ? /<strong>2 til 4 leikmenn<\/strong>/ : /<strong>2 to 4 players<\/strong>/)
    assert.doesNotMatch(race,/til 4|to 4/)
    const story=playerCount('story')
    assert.ok(story.includes(together))
    assert.ok(!story.includes(split))
  }
  setLanguage('is')
})

test('arrows move between the two counts and Up reaches Back',()=>{
  assert.equal(playerCountOf('players-1'),1)
  assert.equal(playerCountOf('players-2'),2)
  assert.equal(playerCountOf('players-3'),undefined)
  assert.equal(playerMove('players-1','right'),'players-2')
  assert.equal(playerMove('players-2','left'),'players-1')
  assert.equal(playerMove('players-2','right'),'players-2')
  assert.equal(playerMove('players-1','up'),'back')
  assert.equal(playerMove('back','down'),'players-1')
  assert.equal(playerMove('back','right'),'players-1')
  assert.equal(playerMove('','left'),'players-1')
})

test('two players chosen for the cup or the map still start two players from Hlaða',()=>{
  const cup:Party={mode:'cup',players:2}
  const map:Party={mode:'map',players:2}
  const at=(screen:string,from:string,party:Party|undefined,passMode=false)=>({screen,from,party,passMode})
  assert.equal(partyAction('cup-start',at('cup','home',cup)),'split-cup')
  assert.equal(partyAction('cup-resume',at('cup','home',cup)),'split-resume')
  assert.equal(partyAction('cup-start',at('garage','cup',cup)),'split-cup')
  assert.equal(partyAction('race',at('garage','map',map)),'split-quick')
  assert.equal(partyAction('race',at('map','home',map)),'split-quick')
  // One player, pass and play, or a count chosen for another mode leave the action alone.
  assert.equal(partyAction('cup-start',at('garage','cup',{mode:'cup',players:1})),'cup-start')
  assert.equal(partyAction('race',at('garage','map',map,true)),'race')
  assert.equal(partyAction('race',at('garage','map',undefined)),'race')
  assert.equal(partyAction('race',at('garage','cup',cup)),'race')
  assert.equal(partyAction('cup-start',at('garage','map',map)),'cup-start')
  assert.equal(partyAction('race',at('garage','home',map)),'race')
  assert.equal(playsTwo(cup,'cup'),true)
  assert.equal(playsTwo(cup,'map'),false)
  assert.equal(playsTwo(undefined,'cup'),false)
})

test('a saved cup shows on the card of the count that owns it',()=>{
  for(const [lang,line] of [['is','Vistuð keppni · 2/3 · Sæból'],['en','Saved cup · 2/3 · Sæból']] as const) {
    setLanguage(lang)
    const html=playerCount('cup',{2:{round:2,track:'Sæból'}})
    const [one,two]=html.split('data-act="players-2"')
    assert.ok(!one.includes(line))
    assert.ok(two.includes(line))
    assert.match(two,/aria-describedby="[^"]*players-2-saved/)
    assert.ok(!playerCount('cup').includes(line))
  }
  setLanguage('is')
})

test('the step is labelled by its question, announces the device line and follows the motion setting',()=>{
  setLanguage('is')
  const html=playerCount('race',{},true)
  assert.match(html,/role="group" aria-label="Hve margir spila\?"/)
  assert.match(html,/aria-describedby="players-2-devices"/)
  assert.match(html,/id="players-2-devices"[^>]*>Fjarstýringar eða sama lyklaborðið</)
  assert.ok(html.includes('players-motion'))
  assert.ok(!playerCount('race',{},false).includes('players-motion'))
  assert.ok(playerCount('story').includes('Þú keyrir og hjálpar'))
})

// Design section 6, test 17: the two-player picture shows the chosen layout.
test('17: the split screen picture follows the layout; story and arena pictures do not',()=>{
  const picture=(html:string)=>html.split('data-players="2"')[1].match(/data-layout="([^"]+)"/)?.[1]
  for(const layout of ['side','stack','dynamic'] as const) {
    assert.equal(picture(playerCount('race',{},true,layout)),layout)
    assert.equal(picture(playerCount('cup',{},true,layout)),layout)
    assert.equal(picture(playerCount('story',{},true,layout)),undefined)
    assert.equal(picture(playerCount('arena',{},true,layout)),undefined)
  }
  assert.equal(picture(playerCount('map')),'side')
})
