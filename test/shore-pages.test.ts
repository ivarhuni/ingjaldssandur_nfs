import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setLanguage, tr, decimal, type Language } from '../src/i18n'
import { drawings, isRoom, mainOf, plain, readNew, readOld, type Seen, type Told } from './shore-today'
import { MiniElement, miniDocument } from './mini-dom'
import type { Page, Room, Row } from '../src/shore/page'
import type { Profile } from '../src/profile'

// After the hooks of shore-today: these bring their stylesheets with them.
const {clock, readProfile} = await import('../src/profile')
const {splitChoices, splitName} = await import('../src/split-layout')
const {titleSeasonName} = await import('../src/title-season')
const {graphicsPanel, graphicsSummary, graphicsTitle} = await import('../src/graphics-panel')
const {setGraphics, setPreset} = await import('../src/graphics')
const {trainingTrack} = await import('../src/training-course')
const {descentTarget} = await import('../src/race')
const {boardTitle} = await import('../src/kappalisti-board')
const {storyPageReplay} = await import('../src/story-hud')
const {seatColours} = await import('../src/arena-seats')
const shoreline = await import('../src/shore')

class Training {}
class Arena { hold() {} }
class Story { story:object = {} }
class SceneField {}
class NeonScene {}
class ValleyDrive {}
class Cup {}
type World = Record<string, unknown>
const nothing = () => undefined
const languages:readonly Language[] = ['is','en']

/** What stands around the functions of main.ts, in the middle of a quiet title screen. */
const around = (ui:MiniElement, world:World):World => ({tr, decimal, clock, splitName, titleSeasonName, graphicsPanel, graphicsSummary, graphicsTitle, trainingTrack, descentTarget, boardTitle,
  storyPageReplay, seatColours, shoreline, Training, Arena, Story, SceneField, NeonScene, ValleyDrive, Cup, Race:Object,
  ...Object.fromEntries(drawings.map(name => [name, name])), createElement:() => ({outerHTML:''}),
  ui, telemetry:{removeAttribute:nothing}, scene:{}, audio:{mode:nothing, cue:nothing, ui:nothing}, show:{finishing:false, stop:nothing}, world:{answer:nothing},
  p:readProfile(null), race:undefined, track:{id:'brekka', name:'Brekka'}, cup:undefined, cupLaps:3, challenge:undefined, localRace:undefined, crew:undefined, stage:undefined, seating:undefined,
  isDescent:(track:{id:string}) => track.id === 'descent', restoreCup:nothing, field:undefined, familyField:undefined, mission:undefined, excursion:undefined, kit:undefined, link:undefined,
  arenaPair:undefined, arenaSplit:false, activity:'arena', storyIndex:0, departure:undefined, leaveRoom:undefined, screen:'home', languageFrom:undefined, cleanup:undefined, flowDir:'fwd',
  recoversToRoad:(field:{road?:boolean}) => !!field.road, pauseErrand:(field:{errand?:string}) => field.errand ?? '', sideTitle:() => tr('Valley map','Kort af Sandinum'), sideIcon:nothing,
  menuPicture:() => '', settingPicture:() => '', illustrateSettings:nothing, readValues:nothing, tweenValue:nothing, moveSlab:nothing, mountGraphicsPreview:nothing, graphicsPreset:nothing,
  updateGraphicsSize:nothing, preset:nothing, focus:nothing, pausedPage:nothing, pausedChapter:nothing,
  drivingKeys:() => [{key:'W', word:tr('Throttle','Gjöf')}], innerWidth:1600, innerHeight:900, devicePixelRatio:1,
  render:(next:string, html:string) => { ui.innerHTML = html }, ...world})
/** The old page and the new one of the same moment. */
function both(t:TestContext, call:string, args:unknown[], world:World) {
  miniDocument(t)
  const ui = new MiniElement('main')
  let told:Page|Room|undefined
  const base = around(ui, world)
  const old = {...base, shore:undefined}, fresh = {...base, shore:{open:true}, ashore:(_:string, page:Page|Room) => { told = page;return true }}
  // The room's question is asked over the page that is open.
  ui.innerHTML = '<section class="overlay"></section>'
  mainOf(old)[call as 'pause'](...args)
  const before = readOld(ui.innerHTML)
  mainOf(fresh)[call as 'pause'](...args)
  assert.ok(told, call + ' has no page on the shoreline')
  const page:Page = isRoom(told) ? told.page() : told
  return {before, after:readNew(page), page}
}

/** Nothing is lost: every old row is there with its name and its value, and what is new was meant to be. */
function same(before:Told, after:Told, page:Page, added:readonly string[] = [], where = '') {
  const locks = new Map(page.groups.flatMap(g => g.rows).map((r:Row) => [r.id, r.locked]))
  const names = after.rows.map(r => r.id)
  assert.equal(new Set(names).size, names.length, where + ': a row stands twice')
  assert.deepEqual([...before.rows.map(r => r.id), ...added].sort(), [...names].sort(), where)
  for (const old of before.rows) {
    const now = after.rows.find(r => r.id === old.id)!
    assert.equal(plain(now.name), plain(old.name), where + ' ' + old.id)
    const values = [now.value, now.value + ' ' + (locks.get(old.id) ?? '')].map(plain)
    assert.ok(values.includes(plain(old.value)), where + ' ' + old.id + ': ' + old.value + ' became ' + values.join(' or '))
  }
  if (before.title) assert.equal(plain(after.title), plain(before.title), where)
  const words = plain([...after.texts, ...after.rows.map(r => r.name)].join(' '))
  for (const text of before.texts) assert.ok(words.includes(plain(text)), where + ': "' + text + '" is not on the new page')
}

const profiles = ():Record<string, Profile> => {
  const make = (more:Partial<Profile>) => Object.assign(readProfile(null), more)
  const own = make({quality:'high'})
  setGraphics(own, {msaa:0, filter:1, model:'low'})
  return {
    new:make({}), other:make({level:'pro', manual:true, assist:false, motion:false, camera:3, pairCamera:1, split:'dynamic', titleSeason:'autumn', master:0, music:.35, sfx:1}),
    third:make({level:'club', split:'stack', titleSeason:'winter', camera:2, quality:'medium'}), own, light:make({quality:'performance'}),
  }
}
const seats = {devices:['WASD','←↑↓→'], hint:(i:number) => 'keys ' + i}
const drive = {time:72.4, difficulty:'club', assisted:true, player:{distance:1200}, lap:2, items:{competitive:true}}
const races = ():Record<string, World> => ({
  none:{}, race:{race:{...drive}}, alone:{race:{...drive, assisted:false, difficulty:'pro'}},
  practice:{race:Object.assign(new Training(), drive), track:trainingTrack}, turns:{race:{...drive, turn:2}}, first:{race:{...drive, turn:1}},
  trial:{race:{...drive}, track:{id:'descent', name:'Sandsheiði'}}, split:{race:{...drive}, localRace:{controls:seats, second:{player:{distance:900}}}},
  cup:{race:{...drive}, cup:{level:'club', champion:false}}, champion:{race:{...drive}, cup:{level:'pro', champion:true}},
})

test('Settings says everything the old page says, before a race and in every kind of race, in both languages', t => {
  for (const language of languages) for (const [who, p] of Object.entries(profiles())) for (const [what, world] of Object.entries(races())) {
    setLanguage(language)
    const {before, after, page} = both(t, 'settings', [], {p, ...world})
    assert.ok(before.rows.length === (world.race ? 13 : 15), 'the old page was read: ' + before.rows.map(r => r.id))
    same(before, after, page, [], [language, who, what].join(' '))
    assert.equal(after.rows[0].id, 'master', 'the sound comes first')
  }
  setLanguage('en')
})

test('Graphics keeps its rows, its explanations, what the card can do and the word about the next event', t => {
  for (const language of languages) for (const [who, p] of Object.entries(profiles())) for (const paused of [false, true]) for (const limits of [undefined, {msaa:8, filter:16, samples:[0,4,8]}]) {
    setLanguage(language)
    const {before, after, page} = both(t, 'graphicsSettings', [], {p, race:paused ? {...drive} : undefined, stage:limits && {graphicsLimits:() => limits}})
    const where = [language, who, paused].join(' ')
    // The old first row writes all three choices side by side. The new one says the one that is chosen.
    const [first, ...rest] = before.rows
    assert.equal(first.id, 'preset')
    const row = page.groups[0].rows[0]
    assert.equal(row.value, graphicsSummary(p))
    same({...before, title:'', rows:rest}, {...after, rows:after.rows.slice(1)}, page, [], where)
    assert.match(page.notes![0], /\d{3,4} × \d{3,4}$/)
  }
  setLanguage('en')
})

test('the preset says the tier that is chosen, and that a mixture is the player’s own', t => {
  const p = readProfile(null)
  setPreset(p, 'medium')
  const at = () => both(t, 'graphicsSettings', [], {p}).page.groups[0].rows[0]
  assert.deepEqual([at().at, at().value], [1, 'Medium'])
  setGraphics(p, {model:'low'})
  assert.deepEqual([at().at, at().value], [1, 'Custom'])
})

test('the sources and the question before the language changes are word for word', t => {
  for (const language of languages) {
    setLanguage(language)
    const credits = both(t, 'credits', [], {})
    same({...credits.before, title:''}, credits.after, credits.page, [], language)
    const question = both(t, 'confirmLanguage', [], {screen:'settings'})
    same(question.before, question.after, question.page, [], language)
    assert.equal(question.after.rows[0].id, 'back')
  }
  setLanguage('en')
})

test('every pause of a race has its rows, its track, its clock and its people, and the sound and the camera besides', t => {
  for (const language of languages) for (const [what, world] of Object.entries(races())) if (world.race) {
    setLanguage(language)
    const {before, after, page} = both(t, 'pause', [], world), split = !!world.localRace
    const guide = before.texts.length
    assert.ok(guide, what)
    same(before, after, page, ['master', 'camera', ...split ? ['split-layout'] : []], language + ' ' + what)
    assert.equal(after.rows[0].id, 'resume')
    assert.deepEqual(page.seats?.map(s => s.name), split ? seats.devices : undefined)
    assert.equal(!!page.guide, !split)
  }
  for (const language of languages) for (const crew of [undefined, {coop:false}, {coop:true}]) {
    setLanguage(language)
    const {before, after, page} = both(t, 'pause', [], {race:{...drive}, challenge:{rung:2}, crew})
    same(before, after, page, ['master', 'camera'], language + ' ladder')
    assert.equal(after.rows.some(r => r.id === 'story-swap'), !!crew?.coop)
  }
  setLanguage('en')
})

test('every pause of a mission, a visit, an arena and a room has its rows and its words', t => {
  const page = (won = false) => ({id:'sheep', won, play:{title:'Smalamennska', score:1, total:3}})
  const story = (more:object = {}) => Object.assign(new Story(), {story:{cancelPenCall:nothing, ...more}})
  const family = (field:object, more:World = {}):World => ({field, familyField:field, ...more})
  const states:Record<string, World> = {
    story:family(story(), {crew:{coop:true}}), storyAlone:family(story(), {crew:{coop:false}}),
    storyPage:family(story({game:page()})), replayed:family(story({replayId:'sheep', game:page()})), replayedRoad:family(story({replayId:'sheep'})),
    drive:family(Object.assign(new ValleyDrive(), {road:true, errand:'Sækið féð'})), prologue:family({}, {excursion:{id:'prologue'}}), visit:family({}, {excursion:{id:'hraun'}}),
    neon:family(new NeonScene(), {crew:{coop:true}}), film:family(new SceneField()),
    mission:family({recovers:true, errand:'Keyrið yfir rauðu plötuna'}, {mission:{id:'jol'}}), missionStill:family({recovers:false}, {mission:{id:'jol'}}),
    seated:family({recovers:true, keepsSeats:true}, {mission:{id:'moka'}, crew:{coop:true}}), unseated:family({recovers:true}, {mission:{id:'jol'}, crew:{coop:true}}),
    party:family({}, {mission:{id:'jol'}, kit:{party:{skippable:true}}}), partyOn:family({}, {mission:{id:'jol'}, kit:{party:{skippable:false}}}),
    shells:family({}, {challenge:{rung:1}}), drift:{field:{}, activity:'drift'}, roam:{field:{}, activity:'roam'}, arena:{field:new Arena()},
    arenaTwo:{field:new Arena(), arenaPair:seats, arenaSplit:true}, arenaShared:{field:new Arena(), arenaPair:seats}, room:{field:new Arena(), link:{host:true}}, guest:{field:{}, link:{host:false}, activity:'circuit'},
  }
  for (const language of languages) for (const [what, world] of Object.entries(states)) {
    setLanguage(language)
    const {before, after, page} = both(t, 'pauseField', [], {screen:'field', ...world})
    same(before, after, page, ['master', ...what === 'arenaTwo' ? ['split-layout'] : []], language + ' ' + what)
    assert.equal(after.rows[0].id, 'field-resume')
    // In the old order: whoever knows the way down the list knows it still.
    const old = before.rows.map(r => r.id)
    assert.deepEqual(after.rows.map(r => r.id).filter(id => old.includes(id)), old, what)
    if (what === 'seated' || what === 'unseated') assert.equal(after.rows.some(r => r.id === 'story-swap'), what === 'unseated')
    if (world.arenaPair) assert.deepEqual(page.seats?.map(s => s.colour), seatColours.slice(0, 2))
    const {game} = (world.field as {story?:{game?:{play:{title:string}}}}).story ?? {}
    if (game) assert.ok(after.texts.includes(game.play.title), what)
  }
  setLanguage('en')
})

test('every question keeps its words, and the answer that loses nothing comes first', t => {
  const race = {...drive, track:{id:'brekka', name:'Brekka'}}
  const cup = (round:number):World => ({cup:{round, level:'club', serialize:() => 'x'}, race})
  const asked:Record<string, [string, unknown[], World, string]> = {
    page:['confirmStoryReset', [true], {field:new Story()}, 'field-resume'], chapter:['confirmStoryReset', [false], {field:new Story()}, 'field-resume'],
    match:['confirmDeparture', ['home'], {screen:'pause', race}, 'keep'],
    host:['confirmRoomExit', ['home'], {screen:'field-pause', link:{host:true}}, 'room-stay'], guest:['confirmRoomExit', ['field-exit'], {screen:'field-pause', link:{host:false}}, 'room-stay'],
  }
  for (const round of [1, 2]) for (const to of ['home','restart']) for (const saved of [undefined, {serialize:() => 'x'}, {serialize:() => 'y'}])
    asked[['cup', round, to, !!saved, saved?.serialize()].join(' ')] = ['confirmCupDeparture', [cup(round).cup, race, to], {...cup(round), restoreCup:() => saved}, 'keep']
  for (const language of languages) for (const [what, [call, args, world, safe]] of Object.entries(asked)) {
    setLanguage(language)
    const {before, after, page} = both(t, call, args, world)
    same(before, after, page, [], language + ' ' + what)
    assert.equal(after.rows[0].id, safe, what)
    assert.equal(page.asks, true)
    // Only the way back stands over a question: what it says is read out with it and may take the lines it needs.
    assert.equal(page.over, undefined, what)
    if (what.startsWith('cup')) assert.ok(page.say![0].includes(' · '), what + ': how far one has come')
  }
  setLanguage('en')
})

test('the pause tells the keys of a new device, and never comes back over the page that is on its way in its place', t => {
  miniDocument(t)
  const at = (lastInput:string, screen:string, page:string) => {
    const shown:string[] = [], race = {...drive, track:{id:'brekka', name:'Brekka'}}
    mainOf(around(new MiniElement('main'), {race, screen, lastInput, input:{device:'Pad', devices:[{standard:true, label:'Pad'}]}, shore:{open:true, page:{id:page}, focus:'settings'},
      ashore:(next:string) => { shown.push(next);return false }})).refreshHints()
    return shown
  }
  assert.deepEqual(at('Keyboard', 'pause', 'pause'), ['pause'])
  assert.deepEqual(at('Pad', 'pause', 'pause'), [])
  // render() empties lastInput and asks for the hints while the land still has the old page: Settings opened from the pause
  // left the game on the pause, and the way back from there went straight into the race.
  assert.deepEqual(at('', 'settings', 'pause'), [])
  assert.deepEqual(at('', 'pause', 'pause'), [])
  assert.deepEqual(at('Keyboard', 'settings', 'settings'), [])
})

/** The game in the middle of a race in a room, where everybody drives the car that was chosen in the room. */
function room(t:TestContext, screen:string, focus = 'camera') {
  miniDocument(t)
  const p = readProfile(null), kept:string[] = [], told:unknown[] = []
  p.car = 'mine';p.track = 'brekka'
  const world = around(new MiniElement('main'), {p, screen, car:{id:'theirs'}, track:{id:'hals', name:'Háls'}, race:{time:60, assisted:false, items:{}}, link:{}, party:undefined, waitingForRelease:false, homePress:undefined, fromGarage:'home',
    passMode:false, pickedThisVisit:true, muted:false, keepProfile:(now:object) => { kept.push(JSON.stringify(now)) }, notify:nothing, partyAction:(name:string) => name, placeOf:nothing, current:nothing, volume:nothing,
    turnCamera:(p:{camera:number}) => { p.camera++ }, settingAnswer:nothing, changeGraphics:(p:{quality:string}) => { p.quality = 'low' }, crewSeats:nothing, splitChoices,
    cycle:(all:readonly unknown[], now:unknown, d:number) => all[(all.indexOf(now) + d + all.length) % all.length],
    shore:{open:true, focus, water:{turn:nothing}}, ashore:(_:string, page:Page|Room, on:string) => { told.push(on);return false }})
  return {p, kept, told, main:mainOf(world)}
}

test('a setting that is changed in a room is kept by itself, and the car of the room is not taken home', t => {
  for (const [screen, name] of [['pause','master'], ['pause','music'], ['pause','camera'], ['pause','split-layout'], ['graphics','preset']] as const) {
    const g = room(t, screen), before = JSON.parse(JSON.stringify(g.p)) as World
    g.main.act(name, -1)
    assert.equal(g.kept.length, 1, name + ' is saved once')
    const now = JSON.parse(g.kept[0]) as World, other = Object.keys({...before, ...now}).filter(k => JSON.stringify(before[k]) !== JSON.stringify(now[k]))
    assert.deepEqual(other, [name === 'split-layout' ? 'split' : name === 'preset' ? 'quality' : name], screen + ' ' + name)
  }
})

test('a page that is told again keeps the marker where it is now', t => {
  const g = room(t, 'pause')
  g.main.shoreTold('master')
  assert.deepEqual(g.told, ['camera'])
})

test('a controller that is lost: everything in hand comes to rest before the pause that waits is told, on whatever page and row', t => {
  miniDocument(t)
  for (const [screen, page, field] of [['pause','pause'], ['pause','departure'], ['settings','settings'], ['controls','controls'], ['field-pause','field-pause',true], ['field-pause','departure',true]] as const) {
    const order:unknown[] = [], race = {...drive, track:{id:'brekka', name:'Brekka'}}
    // What settles is saved, and only then is the page made that shows it.
    const p = Object.assign(readProfile(null), {master:.72})
    const world = around(new MiniElement('main'), {p, screen, previous:'pause', ...field ? {familyField:{}, field:{}} : {race}, departure:'home', previousPad:undefined,
      seating:{waiting:[1], many:true, canKeys:true}, sofaOpen:() => false,
      shore:{open:true, page:{id:page}, focus:'home', halt() { p.master = .7;order.push('halt') }},
      ashore:(next:string, page:Page, on:string) => { order.push([next, on, page.waits?.seats, page.groups.flatMap(g => g.rows).find(r => r.id === 'master')?.value]);return false }})
    mainOf(world).seatTold({type:'lost', seat:1})
    assert.deepEqual(order, ['halt', field ? ['field-pause', 'field-resume', [1], '70%'] : ['pause', 'resume', [1], '70%']], screen + ' ' + page)
    assert.equal(world.departure, undefined)
  }
})

test('a pause that nobody chose says whose controller is gone, and what goes on', () => {
  const facts = {p:readProfile(null), camera:1, split:true, crew:false, run:'race', track:'Brekka', clock:'1:00'} as Parameters<typeof shoreline.racePause>[0]
  for (const language of languages) {
    setLanguage(language)
    const words = (waiting?:Parameters<typeof shoreline.racePause>[0]['waiting']) => shoreline.racePause({...facts, waiting}), plainly = words()
    assert.equal(plainly.waits, undefined)
    const two = words({seats:[1], many:true, keys:true}), full = words({seats:[1], many:true, keys:false}), one = words({seats:[0], many:false, keys:true})
    assert.deepEqual([two.waits!.tag, two.waits!.colour, two.waits!.seats], ['P2', '#ffd471', [1]])
    assert.equal(one.waits!.tag, undefined, 'alone nobody asks whose it is')
    assert.match(two.waits!.enter!, /^Enter: /);assert.equal(two.waits!.go, 'resume');assert.equal(full.waits!.enter, undefined, 'nothing is promised that the keyboard has no room for')
    assert.deepEqual(readNew(two).rows, readNew(plainly).rows)
    const both = shoreline.fieldPause({...facts, room:false, skipLap:false, road:false, skipParty:false, leave:{id:'home', name:'x'}, waiting:{seats:[0, 2], many:true, keys:false}} as unknown as Parameters<typeof shoreline.fieldPause>[0])
    assert.deepEqual([both.waits!.tag, both.waits!.seats], [undefined, [0, 2]])
    assert.match(both.say![0], / · P1 P3$/, 'there is room for one plate beside the words')
  }
  setLanguage('en')
})
