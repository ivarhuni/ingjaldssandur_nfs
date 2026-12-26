// Every page of the shoreline menu by itself, without the game: scripts/check-shore.mjs --pages opens it.
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '../src/style.css'
import { setLanguage, tr } from '../src/i18n'
import { Inputs, type Nav } from '../src/input'
import { readProfile } from '../src/profile'
import type { MusicTrack } from '../src/music-library'
import type { Soundtrack } from '../src/audio'
import type { Page, Room } from '../src/shore/page'
import * as shore from '../src/shore'
import { coastAt } from '../src/shore/land'

const input = new Inputs(), p = readProfile(null)
const songs = ['Vor í dalnum','Á leið yfir heiðina með allt of langt nafn á laginu','Rok'].map((title, i) => ({id:'s' + i, title, artist:i ? 'Hljómsveitin' : '', place:'both'}) as MusicTrack)
const audio = (tracks:MusicTrack[]) => ({library:{tracks, persisted:true, ready:Promise.resolve(), subscribe:() => () => undefined}, gamePlaylist:true, gamePlaylistSaved:true, canSkipSong:true,
  nowPlaying:tracks[1], onSongChange:() => () => undefined}) as unknown as Soundtrack
const hint = (keys:string) => keys + ' · ' + [tr('Drift','Skrið') + ' Space', tr('Boost','Nitró') + ' LShift', tr('Item','Hlutur') + ' Q', tr('Rear','Aftur') + ' S+Q', tr('Switch','Skipta') + ' Tab'].join(' · ')
const seats = () => [{name:'WASD', keys:hint('W/S · A/D')}, {name:'←↑↓→', keys:hint('↑/↓ · ←/→')}]
const guide = () => shore.drivingKeys(input, {items:true, manual:true})
const race = () => ({p, camera:0, split:false, crew:false, track:'Sandsheiði', clock:'1:12.400', assisted:true, guide:guide()})
const field = () => ({p, room:false, crew:true, split:false, skipLap:false, road:true, skipParty:false, again:{id:'story-retry', name:tr('Retry','Reyna aftur')},
  leave:{id:'story-menu', name:tr('Valley map','Kort af Sandinum')}, say:tr('Bring the sheep home','Sækið féð')}) satisfies shore.FieldPause
const controls = (...acts:string[]) => () => {
  const room = new shore.ControlsRoom(input)
  for (const act of acts) for (let n = 0; n < Number(act.split(':')[1] ?? 1); n++) room.act(act.split(':')[0], 1)
  return room
}
const music = (tracks:MusicTrack[], act?:string) => () => {
  const room = new shore.MusicRoom(audio(tracks), () => undefined, () => ({choose() {}, dispose() {}}))
  if (act) room.act(act, 1)
  return room
}
const glass = () => ({width:innerWidth, height:innerHeight, dpr:1})
const pages:Record<string, () => Page|Room> = {
  settings:() => shore.settingsPage({p, split:false, camera:0}),
  'settings-race':() => shore.settingsPage({p, split:true, camera:3, race:{kind:'race', level:tr('Club','Klúbbur'), at:'club', assisted:true}}),
  'settings-practice':() => shore.settingsPage({p, split:false, camera:1, race:{kind:'practice', course:'Æfingabrautin', assisted:false}}),
  graphics:() => shore.graphicsPage(p, glass(), undefined, false),
  'graphics-paused':() => shore.graphicsPage(p, glass(), {msaa:4, filter:16, samples:[0,2,4,8]} as Parameters<typeof shore.graphicsPage>[2], true),
  language:shore.languagePage, credits:shore.creditsPage,
  controls:controls('io-tab:0'), 'controls-pad':controls('io-tab:1'), 'controls-wheel':controls('io-tab:2'),
  'controls-edit':controls('io-tab:0','io-throttle'), 'controls-listen':controls('io-tab:0','io-throttle','io-bind'), 'controls-restore':controls('io-tab:1','io-defaults'),
  playlist:music([]), 'playlist-songs':music(songs), 'playlist-many':music([...songs, ...songs, ...songs, ...songs].map((s, i) => ({...s, id:'m' + i}))), 'playlist-remove':music(songs, 'music-remove-s1'),
  pause:() => shore.racePause({...race(), run:'race'}), 'pause-practice':() => shore.racePause({...race(), run:'practice'}), 'pause-trial':() => shore.racePause({...race(), run:'trial'}),
  'pause-split':() => shore.racePause({...race(), run:'race', split:true, guide:undefined, seats:seats()}), 'pause-ladder':() => shore.racePause({p, camera:0, split:false, crew:true, run:'ladder', board:tr('Ladder','Kappalisti')}),
  'pause-lost':() => shore.racePause({...race(), run:'race', waiting:{seats:[0], many:false, keys:true}}),
  'pause-lost-two':() => shore.racePause({...race(), run:'race', split:true, guide:undefined, seats:seats(), waiting:{seats:[1], many:true, keys:true}}),
  'field-lost':() => shore.fieldPause({...field(), crew:false, split:true, road:false, say:undefined, seats:seats(), waiting:{seats:[0,1], many:true, keys:false}}),
  field:() => shore.fieldPause(field()), 'field-room':() => shore.fieldPause({...field(), room:true, crew:false, road:false, say:undefined, again:undefined, leave:{id:'field-exit', name:tr('Leave room','Fara úr herbergi')}}),
  'field-two':() => shore.fieldPause({...field(), crew:false, split:true, road:false, say:undefined, seats:seats()}),
  'field-page':() => shore.fieldPause({...field(), page:{title:'Smalamennska'}, say:'Smalamennska', skipLap:true}),
  'ask-chapter':() => shore.storyResetPage(false), 'ask-room':() => shore.roomExitPage(true), 'ask-match':shore.departurePage,
  'ask-cup':() => shore.cupDeparturePage(false, tr('The cup continues from the last round you finished.','Bikarinn heldur áfram frá síðustu umferð sem þið kláruðuð.'), ['Sandsheiði', tr('Lap ','Hringur ') + '2/3', '4,2 km', '1:12.400']),
}
const did:string[] = [], taps:Nav[] = []
const menu = shore.landfall(document.querySelector('#ui')!, document.querySelector('#scene')!, {hands:() => [{id:'keys', name:'keys', held:[], taps:taps.splice(0)}], act:(id, d) => { did.push(id + ' ' + d) }, back:() => { did.push('back') }, pour:() => undefined, told:() => undefined,
  seat:() => undefined, cue:() => undefined, keys:row => shore.menuKeys(input, row),
  grid:{p, quiet:() => false, winterTitle:() => false, race:() => { throw Error('nobody races here') }},
  painting:{el:document.createElement('div'), rest:() => undefined, shown:() => true}}, true)
let now = 0
Object.assign(window, {lab:{
  names:Object.keys(pages), did,
  show(name:string, language:'is'|'en') {
    setLanguage(language)
    document.documentElement.lang = language
    menu.leave()
    menu.show(pages[name]())
    this.settle()
    return menu.ids
  },
  settle() { for (let n = 0; n < 4; n++) menu.frame(now += 1000) },
  /** Where the coast is on this line of the picture. */
  coast(y:number) {
    const root = document.getElementById('shore')!, u = parseFloat(root.style.getPropertyValue('--u')), oy = parseFloat(root.style.getPropertyValue('--oy')), k = Number(root.style.getPropertyValue('--stretch'))
    return k * u * coastAt(540 + ((y - oy) / u - 540) / k)
  },
  focus(id:string) { menu.point(id);this.settle();return menu.focus },
  /** How much of the page is below the line where it must stop, in units. */
  get up() { return (menu as unknown as {sight:{now?:{up:number}}}).sight.now?.up ?? 0 },
  get over() { return (menu as unknown as {sight:{now?:{lay:{over:number}}}}).sight.now?.lay.over ?? 0 },
  /** A page of text is read on, as the keys do it. */
  read(d:1|-1) { taps.push(d > 0 ? 'down' : 'up');this.settle() },
}})
