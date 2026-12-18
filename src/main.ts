import { splitSetup } from './split-setup'
import { splitResults } from './split-results'
import { SplitControls } from './split-controls'
import { SplitSession } from './split-session'
import { splitRivals } from './cup'
import { cupRouteIndex, cupRouteName, cupRoutes } from './cup-routes'
import { readCupSave, writeCupSave } from './cup-saves'
import { actionIndex, cupAction, cupGrid, cupHeading, cupMove, cupRounds } from './cup-selector'
import './split-play.css'
import { musicRoom } from './music-room'
import { Waypoints, Tractor, Truck, Motorbike, Wifi, ListMusic } from 'lucide'
import { cupStandings, quickStandings, changeStandings, placeName, raceNumber } from './race-results'
import { Cup, cupName, cupLaps, defaultCup, cycleCup, restoreRounds, roundsKey } from './cup'
import type { Drive } from './types'
import type { FieldMode, FieldContext, FieldSeatResult } from './field'
import { seatColours } from './arena-seats'
import { fieldMotor, drivingSurface } from './field-session'
import { Drift, driftVenues, driftBest } from './drift'
import { Arena, arenaTrack } from './arena'
import { arenaLayoutCopy, arenaLayoutName } from './arena-guidance'
import { arenaLayout, type ArenaLayout } from './arena-sim'
import { startDebrisPhysics } from './arena-debris'
import { NetworkCircuit } from './network-circuit'
import { openLobby, standingsMarkup, type LanRace } from './lan'
import { drawEventAtlas } from './event-atlas'
import { BookOpen, SkipBack } from 'lucide'
import { Story } from './story'
import { storyBook, storyTitle } from './story-book'
import { readStory, readStoryJournal } from './story-play'
import { pausedChapter, pausedPage, storyPageReplay, storyPicker, storyResult } from './story-hud'
import { restoreProgress, awardFinish, awardStory } from './progression'
import './story.css'
import { wheelCue } from './story-wheels'
import './story-wheels.css'
import './handset.css'
import { StorySeatMemory, changeStorySeats, storySetup, navigateStorySeats, StorySeatHud } from './story-seats'
import { StoryControls, type StoryInput } from './story-controls'
import { hornAnswer, hornVoice, type HornVoice } from './story-horn'
import './story-seats.css'
import { choosesPlayers, partyAction, playerAction, playerCount, playerCountOf, playerMove, playsTwo, type PlayerCount, type PlayerMode } from './player-count'
import './player-count.css'
import { menuPicture } from './menu-pictures'
import './menu-pictures.css'
import { storyAtlas, atlasPicture, atlasIds, mountStoryAtlas, navigateStoryAtlas, selectedAtlasId, type AtlasId } from './story-atlas'
import './story-atlas.css'
import { Christmas } from './christmas'
import { christmasPages } from './christmas-games'
import { readChristmas } from './christmas-drive'
import { christmasResult } from './christmas-hud'
import { adventure, beginAdventure, chapterPhase, hostIndex, lineEnded, advanceHost, recoversToRoad, stampOutro, sagaTitle, type FamilyField } from './saga'
import { ValleyDrive } from './valley-drive'
import './valley-drive.css'
import { ValleyJournal } from './story-journal'
import './progression.css'
import { FreeRoam } from './roam'
import { decimal, isIcelandic, setLanguage, tr } from './i18n'
import { arenaHeading, arenaMenuName, arenaName, arenaStart } from './arena-name'
import type { Track, Tune } from "./types"
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-900.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './style.css'
import { changeGraphics, graphicsPanel, graphicsSummary, graphicsTitle, updateGraphicsSize } from './graphics-panel'
import './tour.css'
import './time-trial.css'
import { prepareHay } from './hayfields'
import { Check, Lightbulb, Paintbrush, Palette, Timer, Undo2, Zap } from 'lucide'
import { changePart, isSlot, paintSample, paintStrip, partDetail, partRail, partStrip, slotNames, stats } from './garage'
import { brandBadge } from './brand-badge'
import { performance as buildSpec } from './performance'
import './garage.css'
import './events.css'
import './cup-selector.css'
import { illustrateSettings } from './settings-art'
import './settings-art.css'
import { isDescent } from './descent'
import { road624 } from './road-624'
import { drawDescent, prepareMaps, cancelMapPrep } from './descent-map'
import { StageClock, checkpoints, timeGap } from './descent-timing'
import { TerrainDraft } from './terrain-height'
import { tourStops, ValleyTour } from './tour'
import { MountainSnow, Users, Camera, Download, CarFront, Settings, Map as MapIcon, Flag, Trophy, Volume2, VolumeX, ChevronLeft, ChevronRight, ChevronsRight, ArrowLeft, Wrench, Gauge, Route, RotateCcw, Gamepad2, Home, Play, Pause, Medal, createElement, type IconNode } from 'lucide'
import { cars, makeTune, isTractor } from './cars'
import { racingTracks as tracks } from './tracks'
import { logo, flag } from './wordmark'
import { applyDriverPlate, installTitlePlate } from './plates'
import { DriverDraft, driverById, driverKey, drivers, readDriver, type DriverCard } from './drivers'
import { driverPortrait } from './driver-art'
import { driverScreen, editDriverPlate, editPlateStyle, handleDriverEdit, mountDriverScreen, navigateDriver } from './driver-select'
import { Inputs, actionLabel, dpadName, type Action, type Nav } from './input'
import { navigateBindings, showBindings } from './bindings'
import { Soundtrack } from './audio'
import { playImpactsThrough } from './impact-sound'
import { Race, localGridSize, descentTarget } from './race'
import { LapGhost } from './lap-ghost'
import { FinishReplay, Motion } from './replay'
import { Photo } from './photo'
import { Stage } from './stage'
import { menuRefresh } from './adaptive-resolution'
import { Hud } from './hud'
import type { DriveHint } from './hud-powers'
import { Training } from './training'
import { trainingTrack } from './training-course'
import { TrainingHud } from './training-hud'
import { showTrainingControls } from './training-controls'
import './training-hud.css'
import './training-controls.css'
import { drawAtlas } from './atlas'
import { activationEvents, startMenuMusic } from './menu-music-start'
import { archivedRecord, circuitRecords, circuitWon, clock, ghostKey, key, palette, liveryColors, readProfile, record, skies, stageRecords } from './profile'

const ui = document.querySelector<HTMLElement>('#ui')!
const scene = document.querySelector<HTMLElement>('#scene')!
const telemetry = document.querySelector<HTMLElement>('#telemetry')!
const flash = document.querySelector<HTMLElement>('#flash')!
const audio = new Soundtrack()
playImpactsThrough(audio)
const input = new Inputs()
const raceHint:DriveHint = action=>action==='aimingBack'
  ? input.drivingHeld('itemBack')?'1':''
  : input.driveLabel(action)
const p = readProfile((()=>{ try {return localStorage.getItem(key)} catch {return null} })())
// Carry mute over a menu rebuild without changing the next session's volume.
const reloadMute='sandur.reload.muted'
let muted = history.state?.[reloadMute]===true
if(muted) {
  const state={...history.state}
  delete state[reloadMute]
  history.replaceState(state,'')
}
let car = cars.find(c=>c.id===p.car)!
// The valley tour uses scenic roads. Every race entry, including the tour
// shortcut, must select the timed layout before loading its terrain or records.
const raceAt = (id:string) => tracks.find(t=>t.id===id) ?? tracks[0]
let track = raceAt(p.track)
let photo: Photo | undefined
let tour: ValleyTour | undefined
let course: TerrainDraft | undefined
let preloading = true
// The town's debris physics starts in the menu, long before a round needs it.
void startDebrisPhysics()
let race: Race | undefined
let stage: Stage | undefined
let hud: Hud | TrainingHud | undefined
let cleanup: (()=>void) | undefined
let replay = new FinishReplay()
let playback = 0
let finishViewport = -1
let motion:Motion | undefined
let drivingHints:HTMLElement | null = null
let step = 0
let lastTime = 0
let notifyTimer = 0
let lastInput = ''
let passMode=false
type SplitPlan = {source:'cup'|'map'|'home', card:DriverCard, car:typeof car}
let splitSource:'home'|'map'='home'
let pair:SplitPlan|undefined
// Set by the player-count step of a mode. Leaving for the main menu forgets it.
let party:{mode:PlayerMode,players:PlayerCount}|undefined
const twoIn=(mode:PlayerMode)=>!passMode && playsTwo(party,mode)
let localControls:SplitControls|undefined
// K13: two people in Karmageddon hold the circuits' two seats; the view is
// one shared lens or a split screen.
let arenaPair:SplitControls|undefined
let arenaSplit=false
const arenaTwo=()=>!link && playsTwo(party,'arena')
let localRace:SplitSession|undefined
function clearPair() {
  localControls?.dispose()
  localControls=undefined
  pair=undefined
}
let duel:{ghost:LapGhost,first?:number}|undefined
let attempt:{clock:StageClock,ghost:LapGhost}|undefined
// Each car has independent standard and assisted session ghosts. Timings persist.
const shadows = new Map<string,{time:number,ghost:LapGhost}>()
let showGhost = true
let gapLabel:HTMLElement|null=null
let gapUpdated=-1
let previous: 'pause'|'home' = 'home'
type Screen = 'players'|'split'|'training-controls'|'story-setup'|'story-atlas'|'story'|'driver'|'playlist'|'cup'|'events'|'activity'|'language'|'field'|'field-pause'|'field-finish'|'lan'|'home'|'tour'|'map'|'trial'|'garage'|'settings'|'graphics'|'controls'|'credits'|'loading'|'recovery'|'race'|'pause'|'photo'|'finish'
let screen:Screen = 'home'
const raceUi = ()=>localRace?`<button class="pause-icon split-pause" aria-label="${tr('Pause','Hlé')}" data-act="pause">${icon(Pause)}</button>`:`${attempt?'<div class="pace" data-pace aria-live="polite"></div>':''}${
  ghostRun?'<div class="duel-target">'+tr('Ghost','Draugur')+' <span data-gap></span></div>':''}${race?.turn===2?'<div class="duel-target">P1 &nbsp; '+clock(duel?.first)+' <span data-gap></span></div>':''}<button class="pause-icon" aria-label="${tr('Pause','Hlé')}" data-act="pause">${icon(Pause)}</button>${race instanceof Training?'':'<div class="hints driving"></div>'}`
const levelName=(level:typeof p.level)=>tr(level,{rookie:'Byrjandi',club:'Vanur',pro:'Atvinnumaður'}[level])
const cupLevel=(series:Cup)=>series.champion?tr('Pro+','Atvinnumaður+'):levelName(series.level)
const checkpointName=(name:string)=>name==='Finish'?tr(name,'Endamark'):name==='Switchbacks'?tr(name,'Krókaleið'):name
const cameras = [tr('Chase','Elta'),tr('Wide chase','Víð sýn'),tr('Bumper','Stuðari')]
const icon = (name:IconNode) => createElement(name, {'aria-hidden':'true'}).outerHTML
const pad = (v:number)=>String(v).padStart(2,'0')
const current = ()=>p.tunes[car.id]
const cycle = <T>(array:readonly T[],value:T,d:number)=>array[(array.indexOf(value)+array.length+d)%array.length]
const raceLaps = (t:Track)=>passMode?1:cup?cupLaps:t.laps
const distance = (t:Track)=> decimal(t.length*raceLaps(t)/1000,2)+' km'
const volume = ()=>audio.settings(muted?0:p.master,p.music,p.sfx)
volume()
function notify(text:string) {
  flash.textContent = text
  window.clearTimeout(notifyTimer)
  notifyTimer = window.setTimeout(()=>flash.textContent='',2150)
}
function save() {
  p.car = car.id
  if(track!==trainingTrack && !isDescent(track) && !cup && screen!=='cup' && !(screen==='garage'&&fromGarage==='cup')) p.track = track.id
  persist()
}
function persist() {
  try { localStorage.setItem(key,JSON.stringify(p)) } catch { notify(tr('Storage unavailable. This session only.','Ekki tókst að vista. Þú getur haldið áfram að spila.')) }
}
function unlock() { audio.unlock() }
for(const type of activationEvents) window.addEventListener(type,unlock)
function control(name:string, label:string, symbol:IconNode, cls='') {
  return `<button data-act="${name}" class="action ${cls}">${icon(symbol)}<span>${label}</span><i>${icon(ChevronsRight)}</i></button>`
}
const back = `<button class="go-back" aria-label="${tr('Back','Til baka')}" data-act="back">${icon(ArrowLeft)}</button>`
const head = (title:string,note='')=>`<header class="inner-head">${back}<h1>${title}</h1>${note?'<b>'+note+'</b>':''}</header>`
const cover = '<div class="cover"><i class="grille"></i></div>'
const footer = `<div class="hints"></div>`
function hint(label:string,text:string) {
  const key = document.createElement('kbd')
  if(['×','○','□','△'].includes(label))key.dataset.glyph='true'
  key.textContent = label
  return '<span>'+key.outerHTML+text+'</span>'
}
function refreshHints() {
  if(lastInput===input.device) return
  lastInput = input.device
  const profile = input.device==='Keyboard'?'keyboard':
    input.devices.some(d=>d.standard&&d.label===input.device)?'controller':'wheel'
  const shortcut=ui.querySelector<HTMLElement>('[data-atlas-shortcut]')
  if(shortcut) {
    const key=input.bindingLabel(profile,'camera',true).split(' / ')[0]
    shortcut.textContent=key
    shortcut.hidden=!key
  }
  const driving = ui.querySelector('.driving')
  if(driving) {
    const actions: Action[] = ['throttle','brake','boost']
    if(screen==='pause') {
      if(race?.items.competitive) actions.push('item')
      actions.push('handbrake','camera','reset','restart')
      if(p.manual) actions.push('shiftDown','shiftUp','clutch')
    }
    driving.innerHTML = actions.map(action=>{
      const label = input.bindingLabel(profile,action,true) || (input.singleJoyCon?'':input.bindingLabel('keyboard',action,true))
      return label?hint(label.split(' / ')[0],actionLabel[action]):''
    }).join('')
  }
  const lens = ui.querySelector('.lens-hints')
  if(lens) lens.innerHTML = profile==='controller'&&!input.singleJoyCon?tr('D-pad to change view and zoom · Right stick to orbit','Stefnuhnappar til að velja sýn og þysja · Hægri pinni til að snúa'):tr('Drag or Q / E to orbit · R / F to tilt · Scroll to zoom · H to hide','Dragðu eða ýttu á Q / E til að snúa · R / F hallar · Skrunaðu til að þysja · H felur valmynd')
  const orbit = ui.querySelector('.orbit')
  if(orbit) orbit.textContent = profile==='controller'&&!input.singleJoyCon?tr('Right stick to rotate','Snúðu með hægri pinna'):tr('Q / E · Drag to rotate','Q / E · Dragðu til að snúa')
  const target = ui.querySelector('.hints:not(.driving)')
  if(!target) return
  const dpad = dpadName()+' '
  const pair = (a:'left'|'up',b:'right'|'down')=>{
    const first = input.navLabel(a), second = input.navLabel(b)
    return first+' '+(first.startsWith(dpad)?second.replace(dpad,''):second)
  }
  const onBoard=screen==='cup' && !editingCup && !document.activeElement?.matches('[data-cycle]')
  const arrows=onBoard?pair('up','down')+' '+pair('left','right').replace(dpad,''):
    screen==='players'?pair('left','right'):pair('up','down')
  target.innerHTML = hint(arrows,tr('Navigate','Fletta'))+
    (!onBoard&&['split','settings','graphics','map','trial','garage','cup','activity','playlist','driver','story-setup','story-atlas'].includes(screen)?hint(pair('left','right'),tr('Change','Breyta')):'')+
    hint(input.navLabel('confirm'),tr('Select','Velja'))+
    (screen==='home'?'':hint(input.navLabel('back'),tr('Back','Til baka')))
}
function focus(name:string) {
  const el = ui.querySelector<HTMLElement>('[data-act="'+name+'"]') ?? ui.querySelector<HTMLElement>('button:enabled')
  el?.focus({preventScroll:true})
}
function render(next:Screen,html:string,active='') {
  leaveRoom=undefined
  cleanup?.()
  if(next==='tour' || next==='loading') cancelMapPrep()
  cleanup = undefined
  if(next!==screen) input.clear(next==='race'||next==='loading'||next==='field')
  if(next!==screen && (next==='finish'||next==='field-finish')) {
    waitingForRelease=input.handoffHeld
    padResultReady=performance.now()+(localRace?1000:700)
  }
  screen = next
  document.body.dataset.screen = next
  ui.innerHTML = html
  gapLabel = next==='race'?ui.querySelector('[data-gap]'):null
  gapUpdated=-1
  drivingHints = next==='race'?ui.querySelector('.driving'):null
  lastInput = ''
  refreshHints()
  // Leave Pause in the Tab order without taking focus on launch or resume.
  if(next!=='race'||active) focus(active)
}
function leaveRace(closeRoom=true) {
  opening++
  if(field instanceof Story) restoreProgress(p,readStory().completed.length,true)
  audio.storyLine(undefined)
  audio.storyHost(undefined)
  localRace?.dispose()
  localRace=undefined
  arenaPair?.dispose()
  arenaPair=undefined
  seatHud?.dispose()
  seatHud=undefined
  crew?.dispose()
  crew=undefined
  familyField=undefined
  field?.dispose()
  field=undefined
  if(closeRoom) { link?.close();link=undefined }
  ghostRun=undefined
  departure=undefined
  waitingForRelease=false
  telemetry.hidden=true
  attempt=undefined
  stage?.stop()
  hud?.dispose()
  telemetry.removeAttribute('data-transmitting')
  telemetry.removeAttribute('data-horn')
  telemetry.replaceChildren()
  race = hud = motion = undefined
  audio.mode('menu')
}
restoreProgress(p,readStory().completed.length,true)
const readyKey='sandur.driver-ready'
let driver=readDriver((()=>{try{return localStorage.getItem(driverKey)}catch{return null}})())
let guest:DriverCard|undefined
let pickedThisVisit=false
try {pickedThisVisit=sessionStorage.getItem(readyKey)==='1'} catch { /* session memory only */ }
let sessionSeed=window.crypto.getRandomValues(new Uint32Array(1))[0] || 624
applyDriverPlate(car.id,driver.plate,driver.style)
type Selection = {
  source:Screen, action:string, draft:DriverDraft, vehicle:typeof car, tourTrack?:Track, locked:boolean
}
let selection:Selection|undefined

function openDriver(action='') {
  const saved=action==='cup-resume'?restoreCup():action==='split-resume'?restoreCup(true):undefined
  const alternate=drivers.find(d=>d.id!==driver.id && d.plate!==driver.plate)!
  const seat=action==='handoff'?guest??{id:alternate.id,plate:alternate.plate}:driver
  selection={source:screen,action,draft:new DriverDraft(seat),vehicle:saved?.player??car,
    tourTrack:tour?.track,locked:action==='cup-resume'||action==='split-resume'||action==='handoff'}
  if(screen==='garage'||screen==='tour') stage?.stop()
  displayDriver(action?'driver-confirm':'pick-'+driver.id)
}
function displayDriver(active:string) {
  if(!selection)return
  const {draft,vehicle,action,locked}=selection
  const {id,plate,style}=draft.card
  render('driver',driverScreen(id,plate,vehicle,!!action,locked,draft.options,action==='handoff',style),active)
  mountDriverScreen(ui,vehicle,plate=>{
    if(!selection?.draft.write(plate))return
    displayDriver('driver-confirm')
  },design=>{
    draft.card.style=design
    displayDriver('driver-style')
  })
}
function closeDriver(accepted:boolean) {
  if(!selection)return
  const {source,action,draft:{card},vehicle,tourTrack}=selection
  selection=undefined
  if(action==='handoff' && race && duel) {
    if(accepted){guest=card;start(2)}
    else results(race,true)
    return
  }
  if(accepted) {
    driver=card
    pickedThisVisit=true
    car=vehicle
    applyDriverPlate(car.id,card.plate,card.style)
    try {
      localStorage.setItem(driverKey,JSON.stringify(driver))
      sessionStorage.setItem(readyKey,'1')
    } catch {notify(tr('Driver saved for this session only','Ökumaður valinn fyrir þessa lotu'))}
    void installTitlePlate(ui,driver.plate,driver.style)
    // Keep the saved circuit independent of the selected driver.
    p.car=car.id
    persist()
    if(action==='tour-race'&&tourTrack) {track=raceAt(tourTrack.id);save();start();return}
    if(action) {act(action);return}
  }
  switch(source) {
    case 'split':showPair('split-driver1');break
    case 'players':if(party)showPlayers(party.mode);else home();break
    case 'garage':garage(action||'car');break
    case 'map':trackMap(action);break
    case 'cup':cupMenu(action);break
    case 'trial':timeTrial(action);break
    case 'activity':chooseActivity(action);break
    case 'events':events(action);break
    case 'tour':openTour();break
    default:home(action||'driver')
  }
}
function pickDriver(name:string,delta:number) {
  if(!selection)return
  if(name==='driver-confirm') {closeDriver(true);return}
  if(name==='driver-write') {editDriverPlate(ui,input.device!=='Keyboard');return}
  if(name==='driver-style') {editPlateStyle(ui);return}
  const {draft}=selection
  if(name==='driver-plate') {
    draft.choose(cycle(draft.options,draft.card.plate,delta))
    displayDriver(name)
  } else if(name.startsWith('pick-')) {
    const next=driverById(name.slice(5))
    if(!selection.locked && next.id!==draft.card.id)selection.vehicle=cars.find(c=>c.id===next.car)!
    draft.pick(next)
    displayDriver('driver-plate')
  }
}
const vehicleIcon=()=>car.id==='toggi'?Truck:car.id==='motorbike'?Motorbike:isTractor(car)?Tractor:CarFront
const tuneLabel=()=>car.id==='toggi'?tr('Tune truck','Breyta bílnum'):car.id==='motorbike'?tr('Tune bike','Breyta hjólinu'):
  isTractor(car)?tr('Tune tractor','Breyta vélinni'):tr('Customize','Breyta bílnum')
function launchButton(name:string,label:string) {
  return `<button data-act="${name}" class="action">${menuPicture(name)}<span>${label}</span><i>${icon(ChevronsRight)}</i></button>`
}
function home(active='cup') {
  clearPair()
  party=undefined
  leaveRace()
  cup=undefined
  track = raceAt(p.track)
  passMode=false
  duel=undefined
  const wins = tracks.filter(t=>circuitWon(p,t.id)).length
  render('home',`
    ${cover}
    <header class="mast"><div class="location">${flag()}Ingjaldssandur <span>Vestfirðir</span></div>
      <div class="badges"><span class="trophy" title="${p.assist?tr('Assisted circuits won','Sigrar með aðstoð'):tr('Circuits won','Unnar brautir')}">${p.assist?'<small class="assist-label">'+tr('Assist','Aðstoð')+'</small>':''}${icon(Trophy)} ${wins}<em>/ ${tracks.length}</em></span>
      <button class="language" data-act="language" aria-label="${tr('Íslenska · Switch to Icelandic','English · Skipta yfir á ensku')}">${tr('Íslenska','English')}</button>
      <button data-act="mute" aria-label="${muted?tr('Enable sound','Kveikja á hljóði'):tr('Mute sound','Slökkva á hljóði')}">${icon(muted?VolumeX:Volume2)}</button></div>
    </header>
    <section class="launch">
      <h1>${logo}</h1>
      <nav class="menu" aria-label="${tr('Main menu','Aðalvalmynd')}">
        ${launchButton('cup',cupName)}
        ${launchButton('race',tr('Quick race','Hraðkeppni'))}
        ${launchButton('map',tr('Track map','Brautarkort'))}
        ${launchButton('story',tr('Story','Saga'))}
        ${launchButton('garage',tr('Hlaða · Garage','Hlaða'))}
        ${launchButton('pass',tr('Pass & play','Skiptast á'))}
        ${launchButton('events',tr('More modes','Fleiri leikleiðir'))}
        ${launchButton('tour',tr('Valley tour','Útsýnisferð'))}
        ${launchButton('trial',tr('Time trial <small>624</small>','Tímataka <small>624</small>'))}
        ${launchButton('settings',tr('Settings','Stillingar'))}
      </nav>
    </section>
    <footer>${footer}<div class="loadout"><button class="pilot" data-act="driver" aria-label="${tr('Driver and number plate','Ökumaður og númeraplata')} · ${driverById(driver.id).name}">
      ${driverPortrait(driver.id)}<span>${driverById(driver.id).name}</span></button><button data-act="track-change" aria-label="${tr('Change track','Skipta um braut')}">${icon(Route)} ${track.name}</button>
    <button data-act="garage" aria-label="${tr('Change vehicle','Skipta um farartæki')}">${icon(vehicleIcon())} ${car.make} ${car.model}</button></div></footer>`,active)
}
const modeName=(mode:PlayerMode)=>mode==='cup'?cupName:mode==='race'?tr('Quick race','Hraðkeppni'):
  mode==='map'?tr('Track map','Brautarkort'):mode==='arena'?arenaName():tr('Story','Saga')
const partyNote=()=>`<p class="party-note">${icon(Users)}<span>${tr('2 players','2 leikmenn')} · ${tr('Split screen','Skiptur skjár')}</span></p>`
function showPlayers(mode:PlayerMode,active?:string) {
  clearPair()
  leaveRace()
  if(party?.mode!==mode)party={mode,players:1}
  // The latest checkpoint of each count, whatever its route.
  const savedCup=(split:boolean)=>{
    if(mode!=='cup')return
    try { const saved=readCupSave(localStorage,split,p.level); return saved&&{round:saved.round,track:saved.track.name} } catch { return }
  }
  render('players',`${cover}${head(tr('How many players?','Hve margir spila?'),modeName(mode))}${playerCount(mode,{1:savedCup(false),2:savedCup(true)},p.motion)}
    <footer>${footer}</footer>`,active??playerAction(party.players))
}
function beginMode(players:PlayerCount) {
  if(!party)return
  party.players=players
  switch(party.mode) {
    case 'cup':editingCup=false;cupMenu();break
    case 'map':passMode=false;trackMap();break
    case 'race':act(players===2?'split-quick':'race');break
    case 'story':enterStory();break
    case 'arena':activity='arena';chooseActivity();break
  }
}
// Back from a mode's settings returns to its player-count step.
function backTo(mode:PlayerMode) {
  if(party?.mode===mode)showPlayers(mode)
  else home(mode)
}
function openTour() {
  try {
    stage ??= new Stage(scene,p)
    render('tour',`
      <div class="tour-veil"></div>
      <section class="tour-frame">
        <header class="mast"><div class="location">${back}${flag()}Ingjaldssandur<span>Vestfirðir</span></div>
          <button class="tour-save" data-act="tour-save" aria-label="${tr('Save landscape photo','Vista landslagsmynd')}">${icon(Download)}<span>${tr('Save photo','Vista mynd')}</span></button>
        </header>
        <footer>
          <div class="tour-caption">
            <div class="tour-index"><b data-stop></b> / ${pad(tourStops.length)}<div class="tour-meter">${tourStops.map(()=>'<i></i>').join('')}</div></div>
            <h2 aria-live="polite"></h2>
          </div>
          <div class="tour-actions">
            <nav aria-label="${tr('Valley tour','Útsýnisferð')}">
              <button data-act="prev-stop" aria-label="${tr('Previous view','Fyrri sýn')}">${icon(ChevronLeft)}</button>
              <button data-act="tour-play" aria-label="${tr('Play tour','Hefja ferð')}">${icon(Play)}${icon(Pause)}</button>
              <button data-act="next-stop" aria-label="${tr('Next view','Næsta sýn')}">${icon(ChevronRight)}</button>
            </nav>
            ${control('tour-race',tr('Race','Keppa'),Flag,'primary')}
          </div>
        </footer>
      </section>`, 'tour-play')
    tour = new ValleyTour(stage,ui,p.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches,course)
    course=undefined
    cleanup=()=>{
      tour?.dispose()
      tour=undefined
      ui.classList.remove('clean')
    }
    audio.mode('tour')
  } catch(e) { fail(e) }
}
function adjust(act:string,label:string,setting:string,style='') {
  return `<button class="adjust ${style}" data-act="${act}" data-cycle="true"><span>${label}</span>
    <strong><i data-delta="-1">${icon(ChevronLeft)}</i>${setting}<i data-delta="1">${icon(ChevronRight)}</i></strong></button>`
}
function assistControl() {
  if (race) return `<div class="locked">${tr('Corner assist','Beygjuaðstoð')} <b>${race.assisted?tr('On','Á'):tr('Off','Af')} · ${tr('In race','Í keppni')}</b></div>`
  return adjust('assist',tr('Corner assist<small>Steering &amp; braking</small>','Beygjuaðstoð<small>Stýri og hemlar</small>'),p.assist?tr('On','Á'):tr('Off','Af'),p.assist?'assist enabled':'assist')
}
const assistLabel = (r?:Race)=>r?.assisted?tr(' &nbsp; / &nbsp; Assisted',' &nbsp; / &nbsp; Með aðstoð'):''
function skyControl(light:typeof p.light) {
  return adjust('light',tr('Sky','Birta'),light==='day'?tr('Daylight','Dagur'):light==='aurora'?tr('Night','Nótt'):light==='rain'?tr('Rain','Rigning'):tr('Sunset','Sólsetur'),'sky sky-'+light)
}
function variant(what:string,thing:string,sub:string) {
  return `<button data-act="${what}" data-cycle="true" class="selector">
    <i data-delta="-1">${icon(ChevronLeft)}</i><span${thing.length>12?' class="long-name"':''}><em>${sub}</em>${thing}</span><i data-delta="1">${icon(ChevronRight)}</i></button>`
}
type Activity = 'drift'|'arena'|'roam'|'circuit'
const scoreText=(n:number)=>n.toLocaleString('en-US').replaceAll(',',tr(',','.'))
const activities={drift:'Drift',arena:arenaName(),roam:tr('Free Roam','Frjáls akstur'),circuit:tr('Circuit','Hringkeppni')}
const activityCopy={
  drift:tr('Hold the throttle and steer to slide. Pass between the flags to keep your multiplier.','Gefðu í og beygðu til að drifta. Farðu milli fánanna til að halda margfaldaranum.'),
  arena:arenaLayoutCopy('ring'),
  roam:tr('Set off from Brekka. Follow 624 down to the beach or head up to Sandsheiði.','Leggðu af stað frá Brekku. Fylgdu vegi 624 niður í fjöru eða upp á Sandsheiði.'),
  circuit:tr('Race the other drivers in your room.','Kepptu við aðra í herberginu.')
}
let activity:Activity='drift'
let venue=0
// D3: Kassaveisla is the arena default; a LAN room still plays the ring.
let arenaChoice:ArenaLayout='town'
// K9: "Bumps only" removes the item pickups from the crate town.
let arenaPickups=true
let field:FieldMode|undefined
let link:LanRace|undefined
let lobby:ReturnType<typeof openLobby>|undefined
let cup:Cup|undefined
let rounds=takeRounds()
let editingCup=false
let customRounds:Track[]|undefined
let fromGarage:Screen='home'
let languageFrom:Screen='home'
let departure:string|undefined
let leaveRoom:{panel:HTMLElement,target:'field-exit'|'home'}|undefined
let waitingForRelease=false
let padResultReady=0
let paceUntil=0
let ghostRun:LapGhost|undefined
let opening=0
// The race load yields while shader programs link, so a blur or hide can
// arrive on the loading screen. grid() pauses as soon as the race appears.
let unfocusedWhileLoading=false
const neutral:Drive={steer:0,throttle:0,brake:0,handbrake:false,clutch:0,boost:false,shiftUp:false,shiftDown:false,reset:false}
const conditions=(light:typeof p.light)=>'<div class="conditions">'+skyControl(light)+
  adjust('season',tr('Season','Árstíð'),p.winter?tr('Winter','Vetur'):tr('Summer','Sumar'))+'</div>'

function restoreCup(split=false,route:readonly Track[]=rounds) {
  try { return readCupSave(localStorage,split,p.level,route) } catch { return undefined }
}
function storeCup() {
  if(!cup)return
  const saved=cup.checkpoint()
  if(saved===undefined) return
  try {
    writeCupSave(localStorage,cup,saved)
  } catch { notify(tr('Storage unavailable. This session only.','Ekki tókst að vista. Þú getur haldið áfram að spila.')) }
}
// Unsaved round choices survive a language change or graphics recovery once.
function takeRounds() {
  try {
    const raw=sessionStorage.getItem(roundsKey)
    sessionStorage.removeItem(roundsKey)
    const draft=restoreRounds(raw)
    if(draft)return draft
    const recent=readCupSave(localStorage,false,p.level)??readCupSave(localStorage,true,p.level)
    return recent?[...recent.route]:defaultCup()
  } catch { return defaultCup() }
}
function switchLanguage() {
  setLanguage(isIcelandic()?'en':'is')
  reloadMenu()
}
let reloading=false
function reloadMenu() {
  if(reloading) return
  reloading=true
  if(muted)history.replaceState({...history.state,[reloadMute]:true},'')
  try { sessionStorage.setItem(roundsKey,JSON.stringify(rounds.map(t=>t.id))) } catch { /* Default rounds after reload. */ }
  location.reload()
}
const cupKm=(metres:number)=>decimal(metres/1000,1)+' km'
function cupTime(series:Cup) {
  const split=series.lastTime
  if(!split) return ''
  const margin=split.unit==='m'?Math.round(split.margin)+' m':clock(split.margin)
  const won=series.standings.find(s=>s.player)?.finishes.at(-1)===1
  const gap=won?tr('Lead ','Forskot '):tr('Behind ','Á eftir ')
  return clock(split.time)+' · '+gap+margin
}
function cupSummary(saved:Cup) {
  const me=saved.standings.find(row=>row.player)!
  const time=cupTime(saved)
  return `<section class="cup-saved" id="cup-saved">
    <b>${me.place}/${saved.size} · ${me.points} ${tr('pts','stig')} · ${cupLevel(saved)}${time?' · '+time:''}</b>
    <span>${saved.route.map(t=>t===saved.track?'<b>'+t.name+'</b>':t.name).join(' → ')}</span>
  </section>`
}
function startCupButton(saved:Cup|undefined,two:boolean) {
  const total=cupKm(rounds.reduce((sum,t)=>sum+t.length*cupLaps,0))
  const startLabel=saved?tr('New cup','Ný keppni'):tr('Start cup','Hefja keppni')
  const warning=saved?'<small>'+tr('First finish replaces your saved cup','Fyrri keppni glatast eftir 1. umferð')+'</small>':''
  return control('cup-start',startLabel+' · '+total+warning,two?Users:Trophy,saved?'primary cup-new':'primary')
}

function beginPair(source:SplitPlan['source'],saved?:Cup) {
  const selected=saved?.secondDriver ? driverById(saved.secondDriver) : driverById('joi')
  const co=selected.id!==driver.id && selected.plate!==driver.plate ? selected :
    drivers.find(d=>d.id!==driver.id && d.plate!==driver.plate)!
  saved?.setSecondDriver(co.id)
  const other=saved?.secondCar ?? cars.find(c=>c.id===co.car && c!==car) ?? cars.find(c=>c.id==='massey-rally' && c!==car) ?? cars.find(c=>c!==car)!
  pair={source,card:{id:co.id,plate:co.plate},car:other}
  passMode=false
  duel=undefined
}

function showPair(active='split-go') {
  if(!pair)return
  const inCup=pair.source==='cup'
  const saved=inCup?restoreCup(true):undefined
  const resume=saved?control('split-resume',resumeLabel(saved)+' · '+saved.round+'/3 · '+saved.track.name,Play,'split-resume'):''
  render('split',`${cover}${head(tr('Split screen','Skiptur skjár'),inCup?cupRouteName(rounds):track.name)}${resume}
    ${splitSetup(driver,car,pair.card,pair.car)}
    <footer>${footer}${saved?'<span class="split-warning">'+tr('Finishing round 1 replaces this save.','Fyrsta umferð kemur í stað vistunar.')+'</span>':''}</footer>`,active)
}

function pairAction(name:string,d:number) {
  if(!pair)return
  if(name==='split-driver1') {openDriver('split-return');return}
  if(name==='split-driver2'||name==='split-return') {
    const options=drivers.filter(v=>v.id!==driver.id && v.plate!==driver.plate)
    const selected=options.find(v=>v.id===pair!.card.id)
    const next=selected && name==='split-driver2'?cycle(options,selected,d):selected??options[0]
    pair.card={id:next.id,plate:next.plate}
    if(name==='split-driver2')pair.car=cars.find(v=>v.id===next.car && v!==car)??pair.car
    if(pair.car===car)pair.car=cars.find(v=>v!==car)!
    if(name==='split-return')name='split-driver1'
  } else if(name==='split-car1') {
    const other=pair.car
    car=cycle(cars.filter(c=>c!==other),car,d)
  } else if(name==='split-car2') {
    pair.car=cycle(cars.filter(c=>c!==car),pair.car,d)
  } else if(name==='split-go') {
    cup=pair.source==='cup'?new Cup(car,rounds,p.level,false,pair.car,pair.card.id):undefined
    if(cup)track=cup.track
    p.car=car.id
    persist()
    start(0)
    return
  }
  showPair(name)
}

function customCup() {
  return restoreCup(false,[])?.route??restoreCup(true,[])?.route??customRounds
}
function sameRounds(saved:Cup) {
  return saved.route.every((t,i)=>rounds[i].id===t.id)
}
function resumeLabel(saved:Cup) {
  return sameRounds(saved)?tr('Resume','Halda áfram'):tr('View saved cup','Sjá vistaðan bikar')
}
function chooseCup(index:number,confirmed:boolean) {
  rounds=[...cupRoutes[index].tracks]
  cupMenu(confirmed?(restoreCup(twoIn('cup'))?'cup-resume':'cup-start'):cupAction(index))
}

function cupMenu(active?:string) {
  clearPair()
  // One Start and one Resume serve both counts. The step chooses the save.
  const two=twoIn('cup')
  if(active==='split-cup')active='cup-start'
  else if(active==='split-resume')active='cup-resume'
  const saved=restoreCup(two)
  const index=cupRouteIndex(rounds)
  if(index<0)customRounds=rounds.slice()
  if(screen!=='cup')leaveRace()
  cup=undefined
  track=rounds[0]
  const resume=saved?control('cup-resume',resumeLabel(saved)+' · '+saved.round+'/3 · '+saved.track.name,Play,'secondary'):''
  const savedCup=()=>ui.querySelector('[data-act="cup-resume"]')?.setAttribute('aria-describedby','cup-saved')
  if(!editingCup) {
    const start=saved?'cup-resume':'cup-start'
    const custom=index>=0 && !!customCup()
    const target=active??(saved||index<0?start:cupAction(index))
    const lineup=`
      ${cupHeading(rounds)}
      ${cupRounds(rounds,icon(ChevronLeft),icon(ChevronRight))}
      ${saved?cupSummary(saved)+resume:''}
      ${two?partyNote():''}
      ${startCupButton(saved,two)}`
    // Keep the eight detailed SVGs and save flags mounted during browsing.
    const current=ui.querySelector<HTMLElement>('.cup-lineup')
    if(current && custom===!!ui.querySelector('[data-act=cup-custom]')) {
      ui.querySelectorAll('.cup-grid button').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)))
      current.innerHTML=lineup
      savedCup()
      focus(target)
      return
    }
    render('cup',`
      ${head(cupName)}
      <div class="cup-info"><b>${tr('3 circuits × 3 laps','3 brautir × 3 hringir')}</b>
        <span>${tr('Saves between rounds','Vistast milli umferða')}</span></div>
      <section class="cup-board">
        <div class="cup-choices">
          ${cupGrid(index,restoreCup)}
          <div class="cup-tools">
            ${control('cup-edit',tr('Map & setup','Kort og stillingar'),MapIcon)}
            ${custom?control('cup-custom',tr('Custom cup','Eigin bikar'),Route):''}
            ${control('garage',car.make+' '+car.model,vehicleIcon())}
          </div>
        </div>
        <div class="cup-lineup">${lineup}</div>
      </section>
      <footer>${footer}</footer>`,target)
    savedCup()
    const hints=()=>{lastInput='';refreshHints()}
    ui.querySelector('.cup-board')!.addEventListener('focusin',hints)
    hints()
    return
  }
  active??=saved?'cup-resume':'round-1'
  render('cup',`
    ${head(cupName)}
    <div class="map-space">${saved?cupSummary(saved):''}<canvas></canvas></div>
    <section class="side-panel">
      ${resume}
      <p class="cup-info"><b>${saved?tr('New cup · 3 × 3 laps','Ný keppni · 3 × 3 hringir'):tr('3 circuits × 3 laps','3 brautir × 3 hringir')}</b>
        <span>${tr('Saves between rounds','Vistast milli umferða')}</span></p>
      <div class="rounds">${rounds.map((r,i)=>adjust('round-'+(i+1),tr('Round ','Umferð ')+(i+1),r.name)).join('')}</div>
      ${adjust('level',tr('Opponents','Mótherjar'),levelName(p.level))}
      ${assistControl()}
      ${conditions(p.light)}
      ${two?partyNote():''}
      ${startCupButton(saved,two)}
      ${control('garage',car.make+' '+car.model,vehicleIcon(),'secondary')}
      ${control('preset',tr('Reset tracks','Upphaflegar brautir'),RotateCcw,'secondary')}
    </section>
    <footer>${footer}</footer>`,active)
  const canvas=ui.querySelector('canvas')!
  savedCup()
  let shown:Track|undefined, slot=0
  // Resume previews the stored grid. The selectors and Start always describe
  // the editable route, which may differ after returning from another session.
  function preview(action:string) {
    slot=action.startsWith('round-')?Number(action.slice(-1))-1:0
    const next=action==='cup-resume' && saved?saved.track:rounds[slot]
    if(next===shown)return
    shown=next
    cleanup?.()
    canvas.setAttribute('aria-label',tr('Circuit map · ','Brautarkort · ')+next.name)
    cleanup=drawAtlas(canvas,tracks,next,t=>{
      const old=rounds.indexOf(t)
      if(old!==-1) rounds[old]=rounds[slot]
      rounds[slot]=t
      cupMenu('round-'+(slot+1))
    })
  }
  preview(active)
  ui.querySelector<HTMLElement>('.side-panel')!.addEventListener('focusin',e=>{
    preview((e.target as HTMLElement).dataset.act??'')
  })
}

function cupResults(r:Race, series:Cup) {
  const order=series.record(r)
  const finish=order.find(row=>row.player)!.finishes.at(-1)
  storeCup()
  const done=series.complete
  const win=series.winner===car
  const challenge=series.challengeFor(p.level)
  const harder=challenge==='champion'?
    series.champion?tr('Rematch Pro+','Aftur · Atvinnumaður+'):tr('Try Pro+','Prófa · Atvinnumaður+'):
    challenge?tr('Try ','Prófa · ')+levelName(challenge):''
  const replay=!series.champion && series.level===p.level?tr('New cup','Ný keppni'):
    tr('New cup · ','Ný keppni · ')+levelName(p.level)
  const championName=tr('Drift champion','Skriðmeistari')
  const badge=`<i class="cup-ace" role="img" aria-label="${championName}">${icon(Gauge)}</i>`
  const tip=challenge==='champion'?championName+' · '+tr(
    'Hold the handbrake in turns to drift. Release it for a boost.',
    'Náðu skriði með handbremsunni í beygjum. Slepptu henni til að fá aukaafl.'):''
  const winText=series.champion?tr('You beat the drift champion!','Þú vannst skriðmeistarann!'):
    tr('You won the '+cupName+'!','Þú vannst Vorblómsbikarinn!')
  const headline=done?(win?tr('Cup winner','Bikarmeistari'):tr('Cup complete','Keppni lokið')):tr('Round ','Umferð ')+series.round+tr(' of 3',' af 3')
  render('finish',`<section class="overlay cup-results">
    <div class="overline">${cupName} · ${cupRouteName(series.route)} · ${track.name}${assistLabel(r)}</div>
    <h2>${headline}</h2>
    <p>${done?(win?winText:raceNumber(order[0].seat)+' '+order[0].car.model+tr(' takes the cup',' vinnur bikarinn')):tr('Up next · ','Næst · ')+series.route[series.round].name}</p>
    ${cupStandings(order,series.level==='pro'?badge:'',adjust)}
    <div class="retries">${tr('Finish','Í mark')} ${finish}/${series.size} · ${cupLevel(series)} · ${cupTime(series)} · ${tr('Retries','Endurtekningar')} ${series.retries}</div>
    ${tip?`<div id="cup-drift-tip">${icon(Gauge)}${tip}</div>`:''}
    <nav class="menu">
      ${done?control('cup-again',replay,Trophy):control('cup-next',tr('Next round','Næsta umferð'),Flag)}
      ${harder?control('cup-harder',harder,Gauge):''}
      ${control('restart',tr('Retry round','Endurtaka umferð'),RotateCcw)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
    </nav></section>`,done?(series.champion?'cup-harder':'cup-again'):'cup-next')
  if(tip)ui.querySelector('[data-act=cup-harder]')?.setAttribute('aria-describedby','cup-drift-tip')
}

function events(active='drift') {
  leaveRace()
  track=raceAt(p.track)
  render('events',`<div class="cover"></div>${head(tr('More modes','Fleiri leikleiðir'))}
    <nav class="menu event-menu">
      ${control('drift',tr('Drift<small>Airstrip or beach</small>','Drift<small>Flugbrautin eða fjaran</small>'),Waypoints)}
      ${control('training',tr('Training Ground<small>Try every control · Ástún</small>','Æfingasvæði<small>Prófaðu stýringarnar · Ástún</small>'),Gamepad2)}
      ${control('roam',tr('Free Roam<small>Explore the valley</small>','Frjáls akstur<small>Kannaðu dalinn</small>'),Route)}
      ${control('arena',arenaMenuName()+'<small>'+tr('Battle against bots','Á móti tölvunni')+'</small>',Zap)}
      ${control('lan',tr('Multiplayer<small>LAN · 2–12 drivers</small>','Fjölspilun<small>Heimanet · 2–12 ökumenn</small>'),Wifi)}
    </nav><footer>${footer}</footer>`,active)
}
function activityTrack() {
  return activity==='drift'?driftVenues[venue].track:activity==='roam'?road624:
    activity==='circuit'?tracks.find(t=>t.id===link?.trackId) ?? tracks[0]:arenaTrack
}
// Session ghosts live only in memory, and a language change reloads the page.
function confirmLanguage() {
  languageFrom=screen
  render('language',`${cover}<section class="overlay abandon">
    <h2>${tr('Switch to Icelandic?','Skipta yfir á ensku?')}</h2>
    <p>${tr('Time trial ghosts from this session will be cleared.','Draugarnir úr tímatökunni hverfa.')}</p>
    <nav class="menu">
      ${control('back',tr('Keep ghosts','Halda draugunum'),ArrowLeft)}
      ${control('switch-language',tr('Íslenska','English'),Check)}
    </nav></section>`,'back')
}
function startActivityButton() {
  const label=activity==='roam'?tr('Explore','Leggja af stað')
    :activity==='arena'?arenaStart():tr('Start '+activities[activity],'Hefja drift')
  return control('play-field',label,Flag,'primary')
}
function chooseActivity(active='play-field') {
  leaveRace()
  const target=activityTrack()
  const high=activity==='drift'?driftBest(target):0
  render('activity',`
    ${head(activity==='arena'?arenaHeading():activities[activity])}
    <div class="map-space"><canvas aria-label="${tr('Map of Ingjaldssandur','Kort af Ingjaldssandi')}"></canvas></div>
    <section class="side-panel">
      ${activity==='drift'?adjust('venue',tr('Course','Braut'),driftVenues[venue].name):
        '<h2>'+(activity==='roam'?'Brekka':'Flugvöllur')+'</h2>'}
      ${activity==='arena'?adjust('arena-layout',tr('Mode','Leikur'),arenaLayoutName(arenaChoice)):''}
      ${activity==='arena'&&arenaChoice==='town'?adjust('arena-items',tr('Items','Hlutir'),arenaPickups?tr('On','Á'):tr('Bumps only','Bara árekstrar')):''}
      ${activity==='arena'&&arenaTwo()?`<p class="party-note">${icon(Users)}<span>${tr('2 players','2 leikmenn')}</span></p>`+adjust('arena-view',tr('View','Sýn'),arenaSplit?tr('Split screen','Skiptur skjár'):tr('One screen','Sami skjár')):''}
      <p class="event-copy">${activity==='arena'?arenaLayoutCopy(arenaChoice):activityCopy[activity]}</p>
      ${activity==='drift'?'<div class="record">'+tr('Target','Markmið')+' '+scoreText(driftVenues[venue].target)+'<strong>'+tr('Best','Met')+' '+(high?scoreText(high):'—')+'</strong></div>':''}
      ${conditions(activity==='roam'?p.roamLight:p.light)}
      ${startActivityButton()}
      ${control('garage',car.make+' '+car.model,vehicleIcon(),'secondary')}
    </section><footer>${footer}</footer>`,active)
  const canvas=ui.querySelector('canvas')!
  cleanup=activity==='circuit'?drawAtlas(canvas,tracks,target,()=>{}):
    drawEventAtlas(canvas,activity,venue,i=>{venue=i;chooseActivity('venue')},arenaChoice)
}
function online() {
  applyDriverPlate(car.id,driver.plate,driver.style)
  link=undefined
  leaveRace()
  render('lan','')
  lobby=openLobby(ui,car,room=>{
    link=room
    car=cars.find(c=>c.id===room.players[room.slot].car)??car
    room.onLobby=online
    room.onDisconnect=reason=>{link=undefined;home('events');notify(reason)}
    activity=room.mode
    runActivity()
  },()=>events('lan'),driverById(driver.id))
  cleanup=()=>{lobby?.dispose();lobby=undefined}
}

const seatMemory=new StorySeatMemory()
const journey=new ValleyJournal(atlasIds)
let seats=seatMemory.read(driver)
let crew:StoryControls|undefined
let seatHud:StorySeatHud|undefined
let familyField:FamilyField|undefined
// Kvitta sounds this vehicle's horn. "Back on the road" sends one reset.
let sagaHorn:HornVoice='car'
let roadReset=false
let confirmed=false
let swapped=false
let storyIndex=0
// A visit and a map highlight are distinct. Changing a destination never
// teleports the family or marks that activity complete.
let previousSite:AtlasId|undefined
function driveTo(target:AtlasId) {
  runActivity(target,true,true)
}
function setupStory(active='story-continue') {
  render('story-setup',cover+head(tr('Who’s driving?', 'Hver keyrir?'))+
    storySetup(seats,p.motion,driver.style)+`<footer>${footer}</footer>`,active)
}
function enterStory() {
  seats=seatMemory.read(driver)
  seats.players=party?.mode==='story'?party.players:1
  swapped=false
  setupStory()
}
function valley(active=journey.last) {
  leaveRace()
  const count=readStory().completed.length
  const lights=readChristmas()
  if(lights.completed)journey.finish("christmas",lights.best)
  render('story-atlas',storyAtlas(active,journey.stamps(count),count),'atlas-'+active)
  const detach=mountStoryAtlas(ui,p.motion)
  const guide=()=>{
    const marker=(document.activeElement as HTMLElement|null)?.dataset.marker
    audio.storyPin(atlasIds.find(id=>id===marker))
  }
  ui.addEventListener('focusin',guide)
  guide()
  cleanup=()=>{
    ui.removeEventListener('focusin',guide)
    audio.storyPin(undefined)
    detach()
  }
}
function special(id:AtlasId,resume=true) {
  journey.visit(id)
  if(id==='year') chapters()
  else runActivity(id,resume)
}
function spokenLineEnded() {
  if(screen==='field' && familyField)lineEnded(familyField)
}
function retryEpisode() {
  if(field instanceof ValleyDrive) {driveTo(journey.last);return}
  if(journey.last==='year')runChapter(storyIndex,false)
  else special(journey.last,false)
}
function storyMenu() {
  if(field instanceof ValleyDrive) valley(journey.last)
  else if(journey.last==='year' || screen==='garage')chapters(storyIndex)
  else valley()
}
function chapters(index?:number) {
  leaveRace()
  const {completed,active,checkpoints}=readStoryJournal()
  const next=storyBook.findIndex(c=>active?active.id===c.id:!completed.includes(c.id))
  storyIndex=index??Math.max(0,next)
  render('story',cover+head(storyTitle())+storyPicker(storyIndex,completed,checkpoints,p.motion)+`<footer>${footer}</footer>`,'story-'+storyIndex)
}
function runChapter(index:number,resume=true) {
  if(!storyBook[index]) return
  storyIndex=index
  journey.visit('year')
  runActivity('year',resume)
}
function runActivity(episode?:AtlasId,resume=true,travelling=false) {
  leaveRace(false)
  const visit=travelling?{car:'cx30',winter:false,light:'day',title:tr('Drive through the valley','Ekið um Sandinn')} as const:
    episode?adventure(episode,storyIndex):undefined
  const flying=!travelling && (episode==='plane'||episode==='heli'||episode==='haywing')?episode:undefined
  const vehicle=visit?cars.find(c=>c.id===visit.car)!:car
  const winter=visit?.winter??p.winter
  applyDriverPlate(vehicle.id,episode?seats.plate:driver.plate,driver.style)
  const t=episode?road624:activityTrack(), token=++opening
  const light=visit?.light??(link?'day':activity==='roam'?p.roamLight:p.light)
  render('loading',`${cover}<div class="loading"><span>${visit?sagaTitle():activities[activity]}</span><h2>${visit?.title??(activity==='roam'?'Brekka':t.name)}</h2></div>`)
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(screen!=='loading'||token!==opening) return
    try {
      stage ??= new Stage(scene,p)
      course=undefined
      render('field',fieldControls())
      telemetry.hidden=false
      if(episode) {
        crew=new StoryControls(input,seats.first,seats.players===2)
        if(swapped && crew.coop)crew.swap()
        sagaHorn=hornVoice(vehicle.id,!!flying)
      }
      roadReset=false
      const world=stage.field(t,light,!episode&&(activity==='arena'||activity==='circuit'),winter)
      const ctx:FieldContext={
        root:world,hud:telemetry,track:t,light,winter,car:vehicle,lan:link,motion:p.motion,portrait:driver.id,
        tune:c=>p.tunes[c.id],ground:drivingSurface(t),
        driverHero:()=>crew?.driver??seats.first,
        itemHeld:()=>crew?.itemHeld??false,
        chime:frequency=>audio.chime(frequency),
        horn:voice=>audio.horn(voice),
        hint:(action,seat)=>crew?crew.label(action,seat):input.bindingLabel(input.device==='Keyboard'?'keyboard':input.devices.some(d=>d.standard&&d.label===input.device)?'controller':'wheel',action,true).split(' / ')[0] || actionLabel[action],
        prepareVehicle:model=>stage!.prepareVehicle(model),
        trick:(kind,level,pan)=>audio.trick(kind,level,pan),
        townSound:(kind,level,pan)=>audio.town(kind,level,pan),
        impact:(kind,intensity,position,mix)=>{audio.playImpact(kind,intensity,position,mix)},
        grid:n=>stage!.fieldLights(n),draw:(...args)=>stage!.drawField(...args),
        engine:(dt,r)=>{audio.update(dt,r);if(screen==='field')input.feedback(r,p.motion)},motor:flying?audio.flightMotor(flying):fieldMotor(audio,t,vehicle,p.tunes[vehicle.id]),
        end:(summary,score,seats)=>{ if(token===opening) finishField(summary,score,seats) }
      }
      if(episode) {
        const confirm=()=>input.navLabel('confirm')
        if(travelling) {
          const arrive=(id:AtlasId)=>queueMicrotask(()=>{
            if(token!==opening || screen!=='field' || !(field instanceof ValleyDrive))return
            previousSite=id
            special(id)
          })
          familyField=new ValleyDrive(ctx,episode,previousSite,journey.stamps(readStory().completed.length),arrive,
            ()=>input.pedalNavigation('confirm') ? ctx.hint?.('item') || 'Enter' : confirm())
          journey.visit(episode)
        } else {
          familyField=beginAdventure(episode,storyIndex,ctx,resume,confirm)
          previousSite=episode
        }
        field=familyField
      } else {
        const two=activity==='arena' && arenaTwo()
        if(two) arenaPair=new SplitControls(input)
        field=activity==='arena'?new Arena(ctx,arenaLayout(arenaChoice,!!link),{pickups:arenaPickups,seats:two?2:1,
          view:arenaSplit?'split':'shared',seatHint:(seat,action)=>arenaPair?.binding(seat,action) ?? '—',
          drawPair:(top,bottom,dt,driver)=>stage!.drawFieldPair(top,bottom,dt,driver)}):activity==='roam'?new FreeRoam(ctx):
          activity==='circuit'?new NetworkCircuit(ctx,raceHint):new Drift(ctx)
      }
      if(crew) seatHud=new StorySeatHud(telemetry,crew,p.motion)
      stage.prepareField(world)
      if(!flying) audio.prepareDrive(t,vehicle)
      lastTime=performance.now()
      audio.weather(light==='rain',winter)
      audio.mode('race')
    } catch(e) { fail(e) }
  }))
}
function fieldControls() {
  return `<button class="pause-icon" aria-label="${tr('Pause','Hlé')}" data-act="field-pause">${icon(Pause)}</button>`
}
function pauseField() {
  if(!field || screen!=='field') return
  if(field instanceof Arena) field.hold()
  telemetry.hidden=true
  telemetry.removeAttribute('data-transmitting')
  telemetry.removeAttribute('data-horn')
  audio.mode('pause')
  const story=field instanceof Story?field.story:undefined
  story?.cancelPenCall()
  const replay=story?.replayId
  const retry=familyField
    ? control('story-retry',field instanceof ValleyDrive?tr('Restart drive','Hefja akstur aftur'):tr('Restart chapter','Byrja kafla aftur'),replay?SkipBack:RotateCcw)
    : link?'':control('play-field',activity==='roam'?tr('Back to Brekka','Aftur á Brekku'):tr('Retry','Reyna aftur'),RotateCcw)
  render('field-pause',`<section class="overlay"><h2>${link?tr('Still racing','Keppnin heldur áfram'):tr('Paused','Hlé')}</h2>
    <nav class="menu">${control('field-resume',tr('Resume','Halda áfram'),Play)}
    ${crew?.coop?control('story-swap',tr('Swap roles','Skipta um hlutverk'),Users):''}
    ${familyField&&recoversToRoad(familyField)?control('story-road',tr('Back on the road','Aftur á veginn'),Route):''}
    ${replay?storyPageReplay(story?.game,replay):retry}
    ${familyField?control('story-menu',field instanceof Story?tr('Chapters','Kaflar'):tr('Valley map','Kort af Sandinum'),BookOpen):control('field-exit',link?tr('Leave room','Fara úr herbergi'):tr('Event menu','Velja leik'),ArrowLeft)}
    ${replay?retry:''}
    ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav>${arenaPair?'<div class="split-guide"><div></div><div></div></div>':''}</section>`,'field-resume')
  if(story?.game)pausedPage(ui,telemetry,story.game)
  if(arenaPair) seatGuide(arenaPair,seatColours)
}
function confirmStoryReset(page:boolean) {
  const action=page?control('story-confirm-page',tr('Start game over','Byrja leik aftur'),RotateCcw)
    :control('story-confirm-chapter',tr('Restart chapter','Byrja kafla aftur'),SkipBack)
  render('field-pause',`<section class="overlay story-confirm">
    <h2>${page?tr('Start over?','Byrja aftur?'):tr('Whole chapter?','Allur kaflinn?')}</h2>
    <nav class="menu">${control('field-resume',tr('Keep playing','Spila áfram'),Play)}${action}</nav></section>`,'field-resume')
  if(!page)pausedChapter(ui,storyIndex)
  else if(field instanceof Story && field.story.game)pausedPage(ui,telemetry,field.story.game)
}
function finishField(summary:string,score?:number,seats?:readonly FieldSeatResult[]) {
  if(screen!=='field' && screen!=='field-pause') return
  telemetry.hidden=true
  audio.mode('finish')
  if(field instanceof Story) {
    render('field-finish',storyResult(storyIndex),storyIndex+1<storyBook.length?'story-next':'story-menu')
    awardStory(readStory().completed.length)
    return
  }
  if(familyField) {
    audio.storyHost(undefined)
    journey.finish(journey.last,score)
    if(field instanceof Christmas) {
      render('field-finish',christmasResult(field.drive.score,field.drive.bonus,p.motion),'story-menu')
    } else {
      render('field-finish',`<section class="overlay family-reward"><div class="family-cup">${atlasPicture(journey.last)}${icon(Trophy)}</div>
        <h2>${adventure(journey.last,storyIndex).title}</h2>
        <p class="field-summary"></p><nav class="menu">
        ${control('story-menu',tr('Valley map','Kort af Sandinum'),MapIcon)}
        ${control('story-retry',tr('Play again','Spila aftur'),RotateCcw)}
        ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav></section>`,'story-menu')
      ui.querySelector('.field-summary')!.textContent=summary
    }
    audio.ui('success')
    return
  }
  if(activity!=='roam') awardFinish(activity)
  render('field-finish',`<section class="overlay"><h2>${activities[activity]}</h2>
    ${seats?'<ol class="arena-results"></ol>':`<div class="time">${score!==undefined?scoreText(score)+tr(' pts',' stig'):''}</div>`}
    <p class="field-summary"${seats?' hidden':''}></p>${standingsMarkup(link)}<nav class="menu">
    ${link?(link.host?control('lobby',tr('Back to room','Aftur í herbergi'),Users):`<p class="room-wait" data-act="room-wait" tabindex="0" role="status">${tr('Waiting for host','Bíð eftir gestgjafa')}</p>`):control('play-field',tr('Retry','Reyna aftur'),RotateCcw)}
    ${control('field-exit',link?tr('Leave room','Fara úr herbergi'):tr('Event menu','Velja leik'),ArrowLeft)}
    ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav></section>`,link?(link.host?'lobby':'room-wait'):'play-field')
  ui.querySelector('.field-summary')!.textContent=summary
  if(seats) seatResults(ui.querySelector('.arena-results')!,seats)
}
// A local pair's result: one row per seat, led by the seat badge in its
// colour, with the place, what it did and the points; the trophy marks the
// better placed of the two.
function seatResults(list:Element,seats:readonly FieldSeatResult[]) {
  for(const row of seats) {
    const item=document.createElement('li')
    item.className='arena-result'+(row.trophy?' best':'')
    item.style.setProperty('--seat',row.colour)
    const badge=document.createElement('b')
    badge.className='arena-seat'
    badge.textContent=String(row.seat+1)
    badge.setAttribute('aria-label',tr('Player','Leikmaður')+' '+(row.seat+1))
    const finish=document.createElement('span')
    finish.className='arena-result-place'
    finish.textContent=row.finish
    const did=document.createElement('span')
    did.textContent=row.did
    const points=document.createElement('strong')
    points.textContent=row.points
    item.append(badge,finish,did,points)
    if(row.trophy) item.insertAdjacentHTML('beforeend','<i class="arena-result-cup">'+icon(Trophy)+'</i>')
    list.append(item)
  }
}

// Preserve the results while confirming. A host rematch or fresh finish
// can still take over and invalidate this prompt through render().
function confirmRoomExit(target:'field-exit'|'home') {
  const panel=ui.querySelector<HTMLElement>('section.overlay')
  if(!panel || !link)return
  leaveRoom={panel,target}
  const title=link.host?tr('Close room?','Loka herbergi?'):tr('Leave room?','Fara úr herbergi?')
  const message=link.host?tr('All drivers will disconnect.','Allir ökumenn aftengjast.'):
    tr('You will need an invitation to join again.','Þú þarft boð til að komast aftur inn.')
  ui.innerHTML=`<section class="overlay room-exit" role="dialog" aria-labelledby="room-question" aria-describedby="room-effect">
    <h2 id="room-question">${title}</h2><p id="room-effect">${message}</p>
    <nav class="menu">
      ${control('room-stay',tr('Stay in room','Vera áfram'),Users)}
      ${control('room-leave',link.host?tr('Close room','Loka herbergi'):tr('Leave room','Fara úr herbergi'),ArrowLeft)}
    </nav></section>`
  focus('room-stay')
}
function stayInRoom() {
  if(!leaveRoom)return
  ui.replaceChildren(leaveRoom.panel)
  leaveRoom=undefined
  focus(screen==='field-pause'?'field-resume':link?.host?'lobby':'room-wait')
}

function trackMap(active='track') {
  clearPair()
  leaveRace()
  duel=undefined
  const two=twoIn('map')
  const begin=two?'split-quick':'race'
  if(active==='race'||active==='split-quick')active=begin
  const best = circuitRecords(p)[track.id]
  const earlier = archivedRecord(p,track.id)
  render('map',`
    ${head(passMode?tr('Pass & play','Skiptast á'):tr('Track map','Brautarkort'),pad(tracks.indexOf(track)+1)+' / '+pad(tracks.length))}
    <div class="map-space"><canvas aria-label="${tr('Ingjaldssandur topographic map','Landakort af Ingjaldssandi')}"></canvas></div>
    <section class="side-panel">
      ${variant('track',track.name,track.title)}
      <p class="description">${track.description}</p>
      <div class="specs">
        <div>${tr('Distance','Vegalengd')}<b>${distance(track)}</b></div><div>${tr('Laps','Hringir')}<b>${passMode?1:track.laps}</b></div><div>${tr('Difficulty','Erfiðleiki')}<b>${[tr('Easy','Létt'),tr('Medium','Miðlungs'),tr('Hard','Erfið')][track.difficulty-1]}</b></div>
      </div>
      ${passMode?`<div class="duel-info">${icon(Users)}<div>${tr('Same vehicle and assists for both. Player 2 chases Player 1’s ghost. Fastest lap wins.','Sama farartæki og sama aðstoð. Seinni keppandi eltir draug þess fyrri. Besti tími vinnur.')}</div></div>`:`
      <div class="record">${icon(circuitWon(p,track.id)?Trophy:Gauge)} ${!best&&earlier?tr('Old layout','Eldri braut'):p.assist?tr('Assisted best','Met með aðstoð'):tr('Personal best','Persónulegt met')} <strong>${clock(best?.time??earlier?.time)}</strong></div>
      ${adjust('level',tr('Opponents','Mótherjar'),levelName(p.level))}`}
      ${assistControl()}
      ${conditions(p.light)}
      ${two?partyNote():''}
      ${control(begin,passMode?tr('Start player 1','Fyrri keppandi'):tr('Start race','Hefja keppni'),two?Users:Flag,'primary')}
      ${control('garage',car.make+' '+car.model,vehicleIcon(),'secondary')}
    </section>
    <footer>${footer}</footer>`,active)
  cleanup = drawAtlas(ui.querySelector('canvas')!,tracks,track,t=>{
    track = t
    save()
    audio.ui('move')
    trackMap('race')
  })
}
function timeTrial(active='race') {
  leaveRace()
  passMode = false
  duel = undefined
  track = road624
  const best = stageRecords(p)[car.id]
  const shadow = shadows.get(ghostKey(car,p.assist))
  const target = clock(descentTarget(p.trialLevel)).slice(0,-4)
  render('trial',`
    ${head(tr('Time trial','Tímataka'))}
    <div class="map-space"><canvas aria-label="${tr('Road 624 from Sandsheiði toward Sæból, with elevation profile','Vegur 624 af Sandsheiði að Sæbóli ásamt hæðarsniði')}"></canvas></div>
    <section class="side-panel">
      <div class="trial-title"><span class="overline">${tr('Road 624 &nbsp; / &nbsp; Solo','Vegur 624 &nbsp; / &nbsp; Einn keppandi')}</span><h2>Sandsheiði</h2></div>
      <p class="description">${track.description}</p>
      <div class="specs">
        <div>${tr('Distance','Vegalengd')}<b>${distance(track)}</b></div><div>${tr('Drop','Lækkun')}<b>504 m</b></div><div>${tr('Surface','Undirlag')}<b>${tr('Gravel','Möl')}</b></div>
      </div>
      <div class="record">${icon(Timer)} ${p.assist?tr('Assisted best','Met með aðstoð'):tr(car.model+' best','Met · '+car.model)} <strong>${clock(best ? best.splits[2]/1000 : undefined)}</strong></div>
      ${adjust('goal',tr('Target','Markmið'),levelName(p.trialLevel)+' · '+target)}
      ${assistControl()}
      ${conditions(p.trialLight)}
      ${shadow?adjust('shadow',tr('Session ghost','Draugur'),showGhost?clock(shadow.time):tr('Off','Af')):''}
      ${control('race',tr('Start descent','Hefja tímatöku'),Flag,'primary')}
      ${control('garage',car.make+' '+car.model,vehicleIcon(),'secondary')}
    </section>
    <footer>${footer}</footer>`,active)
  cleanup = drawDescent(ui.querySelector('canvas')!)
}
const restored = new Map<string,Tune>()

function showPart(name:string,burst=false) {
  const info = ui.querySelector('.part-info')!
  const strip = ui.querySelector('.part-strip')!
  const t = current()
  info.innerHTML = isSlot(name) ? partDetail(car,t,name) : ''
  const paint=name==='paint'||name==='accent'
  strip.classList.toggle('paint-strip',paint)
  if(isSlot(name)) {
    strip.innerHTML = partStrip(car,t,name)
    strip.setAttribute('aria-label',slotNames[name])
  } else if(paint) {
    const colors=name==='accent'?liveryColors(car):[...new Set([car.paint,...palette])]
    strip.innerHTML=paintStrip(name,colors,t[name])
    strip.setAttribute('aria-label',name==='accent'?tr('Livery','Skreyting'):tr('Paint','Litur'))
  } else {
    strip.replaceChildren()
    strip.removeAttribute('aria-label')
  }
  const part=isSlot(name)||paint||name==='kit'||name==='neon'?name:''
  stage?.inspectPart(part,burst ? .18 / buildSpec(t).boost.drain : 0)
}

function garage(active='car',previewBoost=false) {
  // A driver gate cancelled from a two-player start returns to the same button.
  if(active==='split-cup')active='cup-start'
  else if(active==='split-quick')active='race'
  applyDriverPlate(car.id,driver.plate,driver.style)
  if(race) leaveRace()
  const t = current()
  const number = pad(cars.indexOf(car)+1)+' / '+pad(cars.length)
  const setup = {street:tr('Balanced','Jafnvægi'),rally:tr('Extra grip','Meira grip'),turbo:tr('More power','Meira afl')}[t.kit]
  const body = `
    ${head(tr('Barn','Hlaða'),number)}
    <section class="side-panel garage-bench">
      <button class="selector" data-act="car" data-cycle="true" aria-label="${car.year} · ${car.make} ${car.model}">
        <i data-delta="-1">${icon(ChevronLeft)}</i>
        ${brandBadge(car)}<span><em>${car.make} <time>${car.year}</time></em>${car.model}</span>
        <i data-delta="1">${icon(ChevronRight)}</i>
      </button>
      ${stats(car,t)}
      <div class="tuning">
        ${adjust('kit',icon(Gauge)+tr('Setup','Stilling')+'<small>'+setup+'</small>',tr(t.kit,{street:'Gata',rally:'Rall',turbo:'Túrbó'}[t.kit]),'setup')}
        ${isTractor(car)?'<div class="locked">'+icon(Paintbrush)+tr('Factory red','Verksmiðjurauður')+' <span class="paint" style="--paint:'+car.paint+'"></span></div>':adjust('paint',icon(Paintbrush)+tr('Paint','Litur'),paintSample(t.paint))}
        ${adjust('accent',icon(Palette)+tr('Livery','Skreyting'),paintSample(t.accent))}
        ${adjust('neon',icon(Lightbulb)+tr('Underglow','Undirlýsing'),t.neon?tr('On','Á'):tr('Off','Af'))}
      </div>
      <section class="garage-parts" aria-labelledby="garage-parts-heading">
        <h2 id="garage-parts-heading">${icon(Wrench)}${tuneLabel()}</h2>
        ${partRail(car,t,icon(ChevronLeft),icon(ChevronRight))}
        <div class="part-info" aria-live="polite"></div>
      </section>
      ${fromGarage==='story'?control('story-menu',tr('Back to story','Aftur í söguna'),ArrowLeft,'primary'):
        fromGarage==='cup'?(twoIn('cup')?partyNote():'')+startCupButton(restoreCup(twoIn('cup')),twoIn('cup')):
        fromGarage==='activity'?startActivityButton():
        (fromGarage==='map'&&twoIn('map')?partyNote():'')+control('race',passMode?tr('Start player 1','Fyrri keppandi'):isDescent(track)?tr('Start descent','Hefja tímatöku'):tr('Race ','Keppa · ')+track.name,fromGarage==='map'&&twoIn('map')?Users:Flag,'primary')}
      ${restored.has(car.id)?control('undo',tr('Undo restore','Hætta við'),Undo2,'secondary'):control('stock',tr('Restore build','Grunnstillingar'),RotateCcw,'secondary')}
    </section>
    <div class="part-strip" role="group"></div>`
  render('garage',body+`<div class="orbit"></div><footer>${footer}</footer>`,active)
  try {
    stage ??= new Stage(scene,p)
    stage.showroom(car,t)
    showPart(active,previewBoost)
    // The strip is outside this listener. Focusing an illustrated choice with
    // the pointer must leave that same button alive until its click arrives.
    ui.querySelector('.garage-bench')!.addEventListener('focusin',e=>{
      showPart((e.target as HTMLElement).dataset.act ?? '')
    })
  } catch(e) { fail(e) }
}
function settings(active='controls') {
  const pc = (x:number)=>Math.round(x*100)+'%'
  const changed = screen==='settings'?active:undefined
  render('settings',`
    ${cover}
    ${head(tr('Settings','Stillingar'))}
    <section class="side-panel settings-book">
    ${control('controls',tr('Controls & calibration','Stýringar og kvörðun'),Gamepad2,'secondary')}
    ${race instanceof Training?'<div class="locked">'+trainingTrack.name+' <b>Ástún</b></div>':race?.turn?'<div class="locked">'+tr('Pass &amp; play','Skiptast á')+' <b>'+tr('Player ','Keppandi ')+race.turn+'</b></div>':race && isDescent(track)?'<div class="locked">'+tr('Time trial','Tímataka')+' <b>'+clock(descentTarget(race.difficulty))+'</b></div>':race?'<div class="locked">'+tr('Opponents','Mótherjar')+' <b>'+(cup?cupLevel(cup):levelName(race.difficulty)).toUpperCase()+' · '+tr('In race','Í keppni')+'</b></div>':adjust('level',tr('Opponents','Mótherjar'),levelName(p.level))}
    ${assistControl()}
    ${localRace?`<div class="locked">${tr('Split screen','Skiptur skjár')} <b>${tr('Automatic','Sjálfskipt')+' · '+cameras[p.camera]}</b></div>`:
      adjust('gearbox',tr('Transmission','Gírskipting'),p.manual?tr('Manual','Beinskipt'):tr('Automatic','Sjálfskipt'))+
      adjust('camera',tr('Camera','Myndavél'), cameras[p.camera])}
    ${adjust('motion',tr('Camera effects','Hreyfiáhrif'),p.motion?tr('On','Á'):tr('Off','Af'))}
    <button class="adjust" data-act="quality"><span>${graphicsTitle()}</span>
      <strong>${graphicsSummary(p)}<i>${icon(ChevronRight)}</i></strong></button>
    ${adjust('master',tr('Master volume','Hljóðstyrkur'),pc(p.master))}
    ${adjust('music',tr('Music','Tónlist'),pc(p.music))}
    ${adjust('sfx',tr('Effects','Hljóðbrellur'),pc(p.sfx))}
    ${race?'':adjust('language',tr('Language','Tungumál · Language'),tr('English','Íslenska'))}
    ${control('playlist',tr('My music','Tónlistin mín'),ListMusic,'secondary')}
    ${control('credits',tr('Map credits','Heimildir'),MapIcon,'secondary')}
    </section>
    <footer>${footer}</footer>`, active)
  illustrateSettings(ui,p,changed)
}
function graphicsSettings(active='preset') {
  render('graphics',`${cover}${head(graphicsTitle())}
    ${graphicsPanel(p,adjust,stage?.graphicsLimits(),!!race)}<footer>${footer}</footer>`,active)
  cleanup=updateGraphicsSize(p,ui)
}
let musicView:ReturnType<typeof musicRoom>|undefined
function playlist() {
  render('playlist',`${cover}${head(tr('My music','Tónlistin mín'))}
    <section id="music-room"></section><footer>${footer}</footer>`,'back')
  const room=musicView=musicRoom(ui,audio)
  cleanup=()=>{room.dispose();musicView=undefined}
}
function credits() {
  render('credits',`${cover}${head(tr('Map credits','Heimildir'))}
    <article class="credits">
    <h2>Ingjaldssandur</h2>
    <p>${tr('Based on Icelandic survey data, local history and farm photography. The race routes include purpose-built links, widened surfaces and temporary race equipment.','Byggt á íslenskum landmælingum, staðháttum og ljósmyndum af bæjunum. Brautirnar eru breikkaðar og tengdar saman fyrir leikinn.')}</p>
    <h3>${tr('Terrain and map','Landslag og kort')}</h3>
    <p>ÍslandsDEM v1.0 and IS 50V © Náttúrufræðistofnun, CC BY 4.0. ${tr('Cropped, projected and resampled. Roads from Vegagerðin. Address points from HMS Staðfangaskrá.','Gögn skorin til, vörpuð og endursýnd. Vegagerðin lagði til vegagögn. Heimilisföng úr staðfangaskrá HMS.')}</p>
    <p>natt.is · creativecommons.org/licenses/by/4.0/</p>
    <h3>${tr('Buildings and approaches','Hús og heimreiðar')}</h3>
    <p>© OpenStreetMap contributors · ODbL 1.0<br>openstreetmap.org/copyright</p>
    <h3>${tr('Place names','Örnefni')}</h3>
    <p>${tr('Kjartan Ólafsson, Sögur og sagnir. Áin means “the river” in Icelandic. Sæból house numbering varies between sources. Vorblóm built the hall marked VONALAND. The old gravel airstrip is paved for racing in the game.','Kjartan Ólafsson, Sögur og sagnir. Heimildum ber ekki saman um númer bæja á Sæbóli. Vorblóm reisti samkomuhúsið sem merkt er VONALAND. Gamla malarflugbrautin er malbikuð fyrir keppni í leiknum.')}</p>
    </article>`, 'back')
}
function controls() {
  render('controls','')
  cleanup = showBindings(ui,input,()=>settings('controls'))
}
// WebGL events don't bubble. Listen in capture on the host before Stage exists.
// A restored renderer has empty baked reflections. Reload to the 2D menu where
// a new Stage is built only when the player chooses another 3D scene.
scene.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  if(screen==='recovery') return
  leaveRace()
  audio.mode('silent')
  render('recovery',`<section class="overlay">
    <div class="overline" role="alert">${tr('Graphics interrupted','Myndin datt út')}</div>
    <p>${tr('The menu will open when graphics return.','Valmyndin opnast þegar myndin kemur aftur.')}</p>
    <nav class="menu">${control('reload',tr('Main menu','Aðalvalmynd'),Home)}</nav>
  </section>`,'reload')
},true)
scene.addEventListener('webglcontextrestored',()=>{
  if(screen==='recovery') reloadMenu()
},true)
function fail(e:unknown) {
  console.error(e)
  home()
  const note=document.createElement('div')
  note.className='graphics-error'
  note.setAttribute('role','alert')
  note.textContent=tr('Could not load the scene. Check WebGL 2 and try Settings → Graphics → Low.',
    'Ekki tókst að birta leikinn. Athugaðu stuðning við WebGL 2 og prófaðu Stillingar → Myndgæði → Lág.')
  ui.append(note)
}
async function grid(restart:boolean,turn:0|1|2=0) {
  const token=opening
  try {
    stage ??= new Stage(scene,p)
    if(course?.track===track) course.activate()
    course=undefined
    const solo = isDescent(track)
    // Carry one ruleset through a complete match, including every retry.
    const assisted = restart && race ? race.assisted : p.assist
    const seat=turn===2 && guest?guest:driver
    const changeSeat=race && race.turn!==turn
    applyDriverPlate(car.id,seat.plate,seat.style)
    const practice = track===trainingTrack
    const gridCars=cup?.rivals??(pair?splitRivals(car,pair.car,track):undefined)
    race = practice ? new Training(car,current(),p.manual) : new Race(restart && race?race.track:cup?.raceTrack??track,car,current(),pair?false:p.manual,
      solo?p.trialLevel:cup?.level??p.level,turn,assisted,gridCars,undefined,cup?.champion,localGridSize,seat.id)
    if(!restart && turn!==2) sessionSeed=window.crypto.getRandomValues(new Uint32Array(1))[0] || 624
    if(!practice) {
      race.items.setSeed(sessionSeed)
      if(!solo && !turn) race.seedGrid(sessionSeed)
    }
    if(turn===1) duel={ghost:new LapGhost(race.track)}
    attempt = solo ? {clock:new StageClock(),ghost:new LapGhost(track)} : undefined
    const sky = solo?p.trialLight:p.light
    const reference = solo && showGhost ? shadows.get(ghostKey(car,assisted))?.ghost : turn===2 ? duel?.ghost : undefined
    ghostRun=solo?reference:undefined
    paceUntil=0
    localRace?.dispose()
    hud?.dispose()
    if(pair) {
      localControls??=new SplitControls(input)
      const tune=p.tunes[pair.car.id]
      localRace=new SplitSession(telemetry,localControls,race,tune,[driverById(driver.id),driverById(pair.card.id)])
      await stage.startSplit(race,localRace.second,current(),tune,pair.card.plate,sky,true)
      if(token!==opening) return
    } else {
      if(restart && !changeSeat) {
        stage.reference=reference
        stage.restart(race)
      } else {
        await stage.start(race,current(),reference,sky,true)
        if(token!==opening) return
      }
      hud = race instanceof Training ? new TrainingHud(telemetry,race,p,input)
        : new Hud(telemetry,race,p,stage.view,raceHint,driverById(seat.id))
      motion = new Motion(race)
    }
    audio.prepareRace(race)
    telemetry.hidden=false
    render('race',raceUi())
    localRace?.resume()
    if(!localRace && race.padHop) input.beginCircuit()
    replay = new FinishReplay()
    playback = 0
    step = 0
    lastTime = performance.now()
    audio.weather(sky==='rain',p.winter)
    audio.mode('race')
    if(unfocusedWhileLoading) {
      unfocusedWhileLoading=false
      pause()
      if(document.hidden) audio.mode('silent')
    }
  } catch(e) { if(token===opening) fail(e) }
}
function start(turn:0|1|2=passMode?race?.turn||1:0) {
  if(screen==='loading') return
  unfocusedWhileLoading=false
  const restarting=!!race && !!stage && race.track.id===track.id && race.player.car===car
  if(restarting && !pair && race!.turn===turn) {
    input.clear(true)
    grid(true,turn)
    return
  }
  // Split views bind two new driver objects, and a pass & play handoff or
  // rematch seats another driver. Paint the loading screen before rebuilding
  // the scene, retaining the same retry seed.
  if(restarting)telemetry.hidden=true
  else leaveRace()
  render('loading',`${cover}<div class="loading"><span>${track===trainingTrack?'Ástún':isDescent(track)?tr('Road 624','Vegur 624'):tr('Starting grid','Rásmark')}</span><h2>${track.name}</h2><p>${track===trainingTrack?tr('No time limit','Án tímamarka'):isDescent(track)?tr('Time trial','Tímataka'):raceLaps(track)===1?tr('One lap','Einn hringur'):raceLaps(track)+tr(' laps',' hringir')} · ${distance(track)} · ${car.make} ${car.model}</p></div>`)
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(screen==='loading') grid(restarting,turn)
  }))
}
function pause(active='resume') {
  if(!race) return
  audio.mode('pause')
  telemetry.hidden = true
  render('pause',`<section class="overlay">
  <div class="overline">${track.name} &nbsp; / &nbsp; ${race instanceof Training?tr('Practice','Æfing'):clock(race.time)}${assistLabel(race)}</div><h2>${tr('Paused','Hlé')}</h2>
  <nav class="menu">
  ${control('resume',tr('Resume','Halda áfram'),Play)}
  ${race instanceof Training?control('training-controls',tr('Button guide','Skoða takkana'),Gamepad2):''}
  ${localRace?'':control('photo',tr('Photo mode','Myndataka'),Camera)}
  ${control('restart',race.turn?tr('Retry lap','Endurtaka hring'):tr('Restart','Byrja aftur'),RotateCcw)}
  ${isDescent(track)?control('trial',tr('Time trial','Tímataka'),Timer):''}
  ${control('settings',tr('Settings','Stillingar'),Settings)}
  ${control('home',tr('Main menu','Aðalvalmynd'),Home)}
  </nav>${localRace?'<div class="split-guide"><div></div><div></div></div>':''}</section>
  ${localRace?'':'<div class="hints driving"></div>'}<footer>${footer}</footer>`,active)
  // Controller names are supplied by the operating system, not markup.
  if(localRace) seatGuide(localRace.controls)
}
// Each seat's device and keys, on the pause screen of a two-player mode.
// colours: each seat's own (the arena's lime seat two); the stylesheet's otherwise.
function seatGuide(controls:SplitControls,colours?:readonly string[]) {
  ui.querySelectorAll('.split-guide div').forEach((row,i)=>{
    const label=document.createElement('b')
    if(colours?.[i]) label.style.color=colours[i]
    label.textContent='P'+(i+1)+' · '+controls.devices[i]
    row.append(label,controls.hint(i===0?0:1))
  })
}
function photoMode() {
  if(!race || !stage) return
  audio.mode('photo')
  render('photo',`
    <header class="inner-head">${back}<h1>${tr('Photo mode','Myndataka')}</h1></header>
    <section class="viewfinder">
      <div class="lens-hints"></div>
      <div class="lenses">
        <button aria-label="${tr('Previous view','Fyrri sýn')}" data-act="prev-view">${icon(ChevronLeft)}</button>
        <span><small data-shot></small><b data-view></b></span>
        <button aria-label="${tr('Next view','Næsta sýn')}" data-act="next-view">${icon(ChevronRight)}</button>
        <button aria-label="${tr('Save photo','Vista mynd')}" data-act="save-photo">${icon(Download)} ${tr('Save photo','Vista mynd')}</button>
      </div>
    </section>`, 'save-photo')
  photo = new Photo(stage,race,ui)
  cleanup=()=>{
    photo?.dispose()
    photo=undefined
    if(race) stage?.drawRace(race,0)
  }
}
function resume() {
  if(!race) return
  render('race',raceUi())
  if(!localRace && race.padHop) input.beginCircuit(true)
  if(localRace) {
    const before=localRace.controls.devices
    localRace.resume()
    const after=localRace.controls.devices
    if(before[0]!==after[0]||before[1]!==after[1])notify('P1 · '+after[0]+'    /    P2 · '+after[1])
  }
  telemetry.hidden = false
  stage?.resize()
  audio.mode('race')
  lastTime=performance.now()
}
function results(r:Race,returning=false) {
  const time = r.player.finished!
  audio.mode('finish')
  if(localRace && pair) {
    audio.ui('success')
    // Everyone playing on this profile shares one stamp collection.
    if(!returning) awardFinish(r.track.id,cup?.round===3)
    telemetry.hidden=true
    const rows=cup?.record(r)
    if(cup)storeCup()
    const next=cup&&!cup.complete?'cup-next':cup?'split-again':'restart'
    const label=next==='cup-next'?tr('Next round','Næsta umferð'):cup?tr('New cup','Ný keppni'):tr('Race again','Keppa aftur')
    render('finish',`<section class="overlay split-results">
      ${splitResults(r,cup,rows,[driverById(driver.id),driverById(pair.card.id)],p.motion&&!returning)}
      <nav class="menu">${control(next,label,Flag)}
        ${cup?control('restart',tr('Retry round','Endurtaka umferð'),RotateCcw):control('map',tr('Track map','Brautarkort'),Route)}
        ${control('home',tr('Main menu','Aðalvalmynd'),Home)}
      </nav></section>`,next)
    return
  }
  if(!returning) {
    audio.ui('success')
    awardFinish(r.track.id,cup?.round===3)
  }
  telemetry.hidden = true
  if(cup){cupResults(r,cup);return}
  if(attempt) {
    const records = stageRecords(p,r.assisted)
    const slot = ghostKey(car,r.assisted)
    const best = records[car.id]
    const splits = attempt.clock.splits
    const target = descentTarget(r.difficulty)
    const margin = splits[2] - target * 1000
    const pb = attempt.clock.store(records,car.id,current().kit)
    if(time < (shadows.get(slot)?.time ?? Infinity)) shadows.set(slot,{time,ghost:attempt.ghost})
    save()
    const rows = checkpoints.map(({name},i)=>{
      const gap = best ? splits[i]-best.splits[i] : undefined
      return `<div><span>${checkpointName(name)}</span><strong>${clock(splits[i]/1000)}</strong>${
        gap===undefined ? '' : '<b class="'+(gap>0?'behind':'ahead')+'">'+timeGap(gap)+'</b>'}</div>`
    }).join('')
    render('finish',`<section class="overlay trial-results">
      <div class="overline">${tr('Road 624','Vegur 624')} &nbsp; / &nbsp; ${levelName(r.difficulty)}${assistLabel(r)}</div>
      <h2>${margin<=0?tr('Target met','Markmiði náð'):tr('Stage complete','Leið lokið')}</h2>
      <div class="time">${clock(time)}${pb?'<b>'+(r.assisted?tr('Assisted best','Met með aðstoð'):tr('Personal best','Persónulegt met'))+'</b>':''}</div>
      <p>${timeGap(margin)} &nbsp; / &nbsp; ${tr('Target','Markmið')} ${clock(target)}</p>
      <div class="standings">
        <div class="trial-heading">${tr('Split','Millitími')}<strong>${tr('Time','Tími')}</strong>${best?'<b>'+tr('vs best','frá meti')+'</b>':''}</div>${rows}
      </div>
      <nav class="menu">
        ${control('restart',showGhost?tr('Chase ghost','Elta draug'):tr('Retry','Reyna aftur'),RotateCcw)}
        ${control('trial',tr('Time trial','Tímataka'),Timer)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
      </nav></section>${p.motion?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,'restart')
    return
  }
  if(duel && r.turn) {
    const first=r.turn===1
    if(first) {
      duel.first=time
      waitingForRelease=input.handoffHeld
    }
    const difference=Math.round(time*1000)-Math.round(duel.first!*1000)
    const winner=difference<0?2:1
    const title=first?tr('Player 2','Seinni keppandi'):difference===0?tr('Draw','Jafntefli'):(tr('Player ','Keppandi ')+winner+tr(' wins',' vinnur'))
    const summary=first
      ?'<p>'+tr('Pass the controls. Pick a driver and beat the ghost.','Réttu næsta keppanda fjarstýringuna. Veldu ökumann og sláðu tímann.')+'</p>'
      :'<p>'+(difference===0?tr('Tied to the millisecond.','Jafnt upp á millisekúndu.'):tr('Winning margin ','Munur ')+(Math.abs(difference)/1000).toFixed(3)+tr(' seconds',' sekúndur'))+'</p>'
    render('finish',`<section class="overlay duel-results">
      <div class="overline">${track.name} &nbsp; / &nbsp; ${tr('Pass &amp; play','Skiptast á')}${assistLabel(r)}</div>
      <h2>${title}</h2>${summary}
      <div class="standings">
        <div class="${first||winner===1?'me':''}">${icon(Flag)} ${tr('Player 1','Keppandi 1')} <strong>${clock(duel.first)}</strong></div>
        ${first?'':'<div class="'+(winner===2?'me':'')+'">'+icon(Flag)+' '+tr('Player 2','Keppandi 2')+' <strong>'+clock(time)+'</strong></div>'}
      </div>
      <nav class="menu">
        ${first?control('handoff',tr('Start player 2','Seinni keppandi'),Play):control('rematch',tr('Rematch','Keppa aftur'),RotateCcw)}
        ${control('map',tr('Track map','Brautarkort'),MapIcon)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
      </nav></section>${p.motion?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,first?'handoff':'rematch')
    return
  }
  const pb = record(p,track,car,r.position,time,r.assisted)
  save()
  render('finish',`<section class="overlay">
    <div class="overline">${track.name} &nbsp; / &nbsp; ${levelName(r.difficulty)}${assistLabel(r)}</div>
    <h2>${r.position===1?tr('Victory','Sigur'): placeName(r.position)}</h2>
    <div class="time">${clock(time)}${pb?'<b>'+(r.assisted?tr('Assisted best','Met með aðstoð'):tr('Personal best','Persónulegt met'))+'</b>':''}</div>
    ${quickStandings(r.racers,adjust)}
    <nav class="menu">${control('next',tr('Next circuit','Næsta braut'),Flag)}${control('restart',tr('Retry','Reyna aftur'),RotateCcw)}${control('map',tr('Track map','Brautarkort'),Medal)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav>
    </section>${p.motion?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,r.position===1?'next':'restart')
}
// Preserve the first lap while a controller changes hands. A fresh press
// is required even if a boost or handbrake binding doubles as a menu key.
function confirmDeparture(destination:string) {
  departure=destination
  render(screen,`<section class="overlay abandon">
    <h2>${tr('Leave match?','Hætta í keppni?')}</h2>
    <p>${tr('Player 1’s lap will be lost.','Tími fyrri keppanda glatast.')}</p>
    <nav class="menu">
      ${control('keep',tr('Keep playing','Halda áfram'),Play)}
      ${control('abandon',tr('Leave match','Hætta í keppni'),ArrowLeft)}
    </nav></section>`,'keep')
}
function cupExitMessage(series:Cup) {
  const saved=restoreCup(!!series.secondCar)
  if(series.round===1) return saved
    ? tr('You’ll lose this round. Your earlier cup is still saved.','Þessi umferð glatast. Fyrri bikarkeppnin er enn vistuð.')
    : tr('You’ll lose this round. The cup saves after you finish it.','Þessi umferð glatast. Keppnin vistast þegar þú lýkur umferðinni.')
  return saved?.serialize()===series.serialize()
    ? tr('Your points are saved. You’ll restart this round from the grid.','Stigin þín eru vistuð. Þú byrjar þessa umferð aftur á rásmarki.')
    : tr('Could not save your points. Leaving ends this cup.','Ekki tókst að vista stigin. Keppninni lýkur ef þú hættir.')
}
function confirmCupDeparture(series:Cup,r:Race,destination:'home'|'restart') {
  departure=destination
  const retry=destination==='restart'
  const leader=localRace && localRace.second.player.distance>r.player.distance?localRace.second:r
  const distance=Math.max(0,leader.player.distance)
  const travelled=distance<1000?Math.round(distance)+' m':cupKm(distance)
  const clockTime=Math.max(r.time,localRace?.second.time??0)
  const message=retry
    ? tr('This round starts over. Earlier scores stay the same.','Umferðin hefst aftur. Fyrri stig haldast.')
    : cupExitMessage(series)
  audio.mode('pause')
  telemetry.hidden=true
  render('pause',`<section class="overlay abandon cup-leave" role="alertdialog" aria-labelledby="cup-question" aria-describedby="cup-progress cup-loss">
    <div id="cup-progress" class="overline">${r.track.name} · ${tr('Lap ','Hringur ')+r.lap}/${cupLaps} · ${travelled} · ${clock(r.time)}</div>
    <h2 id="cup-question">${retry?tr('Restart round?','Byrja umferð aftur?'):tr('Leave round?','Hætta í umferð?')}</h2>
    <p id="cup-loss">${message}</p>
    <nav class="menu">
      ${control('keep',tr('Keep playing','Halda áfram'),Play)}
      ${retry?control('abandon',tr('Restart round','Byrja aftur'),RotateCcw):control('abandon',tr('Main menu','Aðalvalmynd'),Home)}
    </nav></section>`,'keep')
}
function restartRace() {
  if(cup) {cup.retry();storeCup()}
  start()
}
function goBack() {
  if(leaveRoom){stayInRoom();return}
  if(departure) {act('keep');return}
  if(screen==='finish' && race?.turn===1){confirmDeparture('home');return}
  audio.ui('back')
  switch(screen) {
    case 'driver':closeDriver(false);break
    case 'players':if(party?.mode==='arena')events('arena');else home(party?.mode??'cup');break
    case 'story-setup':backTo('story');break
    case 'story-atlas':setupStory();break
    case 'story':valley('year');break
    case 'split':
      if(pair?.source==='cup')cupMenu('cup-start')
      else if(pair?.source==='map')trackMap('split-quick')
      else backTo('race')
      break
    case 'cup':
      if(editingCup) {editingCup=false;cupMenu('cup-edit')}
      else backTo('cup')
      break
    case 'events':home('events');break
    case 'language':if(languageFrom==='settings') settings('language');else home('language');break
    case 'activity':if(activity==='arena' && party?.mode==='arena')showPlayers('arena');else events(activity);break
    case 'field-pause':act('field-resume');break
    case 'field-finish':act('field-exit');break
    case 'recovery': reloadMenu();break
    case 'loading': home();break
    case 'tour': home('tour');break
    case 'controls': settings('controls');break
    case 'graphics': settings('quality');break
    case 'playlist': settings('playlist');break
    case 'credits': settings('credits');break
    case 'training-controls':pause('training-controls');break
    case 'photo':pause('photo');break
    case 'pause':resume();break
    case 'settings':if(previous==='pause') pause('settings');else home('settings');break
    case 'map':if(passMode)home('pass');else backTo('map');break
    case 'trial':home('trial');break
    case 'garage':
      if(fromGarage==='story') chapters(storyIndex)
      else if(fromGarage==='cup') cupMenu('garage')
      else if(fromGarage==='activity') chooseActivity('garage')
      else if(fromGarage==='trial') timeTrial('garage')
      else if(fromGarage==='map') trackMap('garage')
      else home('garage')
      break
    case 'finish': if(cup) home('cup');else if(isDescent(track)) timeTrial();else home(passMode?'pass':'map');break
  }
}
function act(name:string,d=1) {
  if(screen==='recovery') { if(name==='reload' || name==='back') reloadMenu();return }
  if(waitingForRelease && (screen==='finish'||screen==='field-finish')) return
  if(name==='back') { goBack();return }
  if(screen==='driver' && selection) {audio.ui('confirm');pickDriver(name,d);return}
  if(name==='room-wait')return
  if(leaveRoom) {
    if(name==='room-stay')stayInRoom()
    else if(name==='room-leave') {
      if(leaveRoom.target==='home')home()
      else events('lan')
    }
    return
  }
  if(link && (screen==='field-pause'||screen==='field-finish') && (name==='home'||name==='field-exit')){
    confirmRoomExit(name)
    return
  }
  if(name==='driver') {openDriver();return}
  if(screen==='home' && choosesPlayers(name)) {audio.ui('confirm');showPlayers(name);return}
  const count=screen==='players'?playerCountOf(name):undefined
  if(count) {audio.ui('confirm');beginMode(count);return}
  name=partyAction(name,{screen,from:fromGarage,party,passMode})
  if(screen==='story-setup') {
    audio.ui('confirm')
    if(name==='story-continue') {
      seatMemory.confirm(seats)
      swapped=false
      valley()
    } else if(changeStorySeats(seats,name,d))setupStory(name)
    return
  }
  if(screen==='story-atlas') {
    if(name==='atlas-drive'){audio.ui('confirm');driveTo(selectedAtlasId(ui));return}
    const id=atlasIds.find(id=>name==='atlas-'+id)
    if(id){audio.ui('confirm');special(id)}
    return
  }
  if(screen==='story' && /^story-[0-9]+$/.test(name)) {
    audio.ui('confirm')
    runChapter(Number(name.slice(6)))
    return
  }
  if(name==='split-quick' && screen!=='driver')splitSource=screen==='map'||(screen==='garage'&&fromGarage==='map')?'map':'home'
  // A custom draft and an earlier custom checkpoint can have different
  // rounds. Show the saved route before confirming a driver or starting.
  if(name==='cup-resume'||name==='split-resume') {
    const saved=restoreCup(name==='split-resume')
    if(saved && !sameRounds(saved)) {
      rounds=[...saved.route]
      editingCup=false
      cupMenu('cup-resume')
      return
    }
  }
  if(!pickedThisVisit && ['race','cup-start','cup-resume','split-cup','split-quick','split-resume','play-field','lan','tour-race','training'].includes(name)) {openDriver(name);return}
  if(screen==='playlist') {musicView?.act(name,d);return}
  if(cup && race && (screen==='pause'||screen==='race') && (race.player.distance>0 || (localRace?.second.player.distance??0)>0) &&
     (name==='home'||name==='restart')) {
    confirmCupDeparture(cup,race,name)
    return
  }
  if((name==='home'||name==='map') &&
    ((screen==='finish' && race?.turn===1)||(screen==='pause' && race?.turn===2))) {
    confirmDeparture(name)
    return
  }
  audio.ui('confirm')
  if(screen==='cup' && actionIndex(name)>=0){chooseCup(actionIndex(name),true);return}
  if(screen==='graphics') {
    changeGraphics(p,name,d)
    save()
    stage?.applyGraphics()
    graphicsSettings(name)
    return
  }
  const t = current()
  switch(name) {
    case 'keep':
      departure=undefined
      if(cup) resume()
      else if(screen==='pause') pause()
      else if(race) results(race)
      return
    case 'abandon':
      if(cup && departure==='restart') {
        departure=undefined
        restartRace()
      }
      else if(cup) home('cup')
      else if(departure==='map') trackMap()
      else home('pass')
      return
    case 'language':if(shadows.size) confirmLanguage();else switchLanguage();return
    case 'switch-language':switchLanguage();return
    case 'story':enterStory();return
    case 'story-menu':storyMenu();return
    case 'story-retry':
      if(screen==='field-pause' && field instanceof Story && field.story.replayId)confirmStoryReset(false)
      else retryEpisode()
      return
    case 'story-confirm-chapter':
      if(screen==='field-pause' && field instanceof Story && field.story.replayId)retryEpisode()
      return
    case 'christmas':special('christmas');return
    case 'christmas-again':special('christmas',false);return
    case 'story-swap':
      if(crew?.coop) {
        if(field instanceof Story)field.story.baleReady=false
        crew.swap();swapped=!swapped;act('field-resume')
      }
      return
    case 'story-next':runChapter(storyIndex+1);return
    case 'split-quick':case 'split-cup': {
      const from=splitSource
      // Split setup edits a new pair. The checkpoint's cars belong to Resume.
      beginPair(name==='split-cup'?'cup':from)
      showPair('split-go')
      return
    }
    case 'split-driver1':case 'split-driver2':case 'split-car1':case 'split-car2':case 'split-go':case 'split-return':
      pairAction(name,d);return
    case 'split-resume': {
      const saved=restoreCup(true)
      if(!saved) {showPair();return}
      cup=saved
      rounds=[...cup.route]
      car=cup.player
      track=cup.track
      beginPair('cup',saved)
      start(0)
      return
    }
    case 'split-again':
      if(pair) {
        cup=new Cup(car,rounds,p.level,false,pair.car,pair.card.id)
        track=cup.track
        start(0)
      }
      return
    case 'cup':editingCup=false;cupMenu();return
    case 'cup-edit':editingCup=true;cupMenu();return
    case 'cup-custom':rounds=[...(customCup()??rounds)];cupMenu();return
    case 'cup-resume': {
      const saved=restoreCup()
      if(!saved) {cupMenu();return}
      cup=saved
      storeCup()
      rounds=[...cup.route]
      car=cup.player
      track=cup.track
      start()
      return
    }
    case 'cup-harder': {
      const rematch=cup?.rematch(p.level)
      if(rematch){cup=rematch;track=cup.track;start()}
      return
    }
    case 'cup-start':case 'cup-again':
      cup=new Cup(car,rounds,p.level)
      track=cup.track
      start()
      return
    case 'standings-page':changeStandings(ui,d);return
    case 'cup-next':if(cup?.next()){track=cup.track;start()}return
    case 'preset':rounds=defaultCup();cupMenu('preset');return
    case 'round-1':case 'round-2':case 'round-3':
      rounds=cycleCup(rounds,Number(name.slice(-1))-1,d);cupMenu(name);return
    case 'season':p.winter=!p.winter;break
    case 'events':events();return
    case 'lan':online();return
    // Karmageddon asks how many play first, as the circuits do.
    case 'arena':activity=name;showPlayers('arena');return
    case 'drift':case 'roam':activity=name;chooseActivity();return
    case 'arena-layout':arenaChoice=arenaChoice==='town'?'ring':'town';break
    case 'arena-view':arenaSplit=!arenaSplit;break
    case 'arena-items':arenaPickups=!arenaPickups;break
    case 'venue':venue=(venue+driftVenues.length+d)%driftVenues.length;chooseActivity('venue');return
    case 'play-field':runActivity();return
    case 'field-pause':pauseField();return
    case 'story-road':
    case 'story-page-replay':
    case 'story-confirm-page':
    case 'field-resume':
      if(name==='story-road') {
        if(screen!=='field-pause'||!familyField)return
        roadReset=true
      } else if(name!=='field-resume') {
        if(screen!=='field-pause'||!(field instanceof Story))return
        if(name==='story-page-replay' && field.story.game && !field.story.game.won) {
          confirmStoryReset(true)
          return
        }
        if(!field.story.replayPage())return
      }
      crew?.resume()
      if(arenaPair) {
        const before=arenaPair.devices
        arenaPair.resume()
        const after=arenaPair.devices
        if(before[0]!==after[0]||before[1]!==after[1])notify('P1 · '+after[0]+'    /    P2 · '+after[1])
      }
      render('field',fieldControls())
      telemetry.hidden=false
      audio.mode('race')
      lastTime=performance.now()
      return
    case 'field-exit':if(familyField)storyMenu();else if(link)events('lan');else chooseActivity();return
    case 'lobby':link?.rematch();return
    case 'car': car=cycle(cars,car,d);break
    case 'track': track=cycle(tracks,track,d);break
    case 'kit': t.kit=cycle(['street','rally','turbo'] as const,t.kit,d); break
    case 'paint': if(!isTractor(car)) t.paint=cycle([...new Set([car.paint,...palette])],t.paint,d);break
    case 'accent': t.accent=cycle(liveryColors(car),t.accent,d);break
    case 'neon': t.neon=!t.neon;break
    case 'stock':
      restored.set(car.id,t)
      p.tunes[car.id]=makeTune(car)
      save()
      garage('undo')
      return
    case 'undo':
      p.tunes[car.id]=restored.get(car.id) ?? t
      restored.delete(car.id)
      save()
      garage('stock')
      return
    case 'light': {
      const key = screen==='activity'&&activity==='roam'?'roamLight':isDescent(track)?'trialLight':'light'
      p[key] = cycle(skies,p[key],d)
      break
    }
    case 'assist':
      if(race) return
      p.assist=!p.assist
      break
    case 'level': p.level=cycle(['rookie','club','pro'] as const,p.level,d);break
    case 'trial':timeTrial();return
    case 'goal':p.trialLevel=cycle(['rookie','club','pro'] as const,p.trialLevel,d);break
    case 'shadow':showGhost=!showGhost;break
    case 'gearbox': p.manual=!p.manual;race?.setManual(p.manual);break
    case 'camera': p.camera=(p.camera+d+3)%3;break
    case 'motion': p.motion=!p.motion;break
    case 'quality': graphicsSettings();return
    case 'master':case 'sfx':case 'music':
      p[name]=Math.min(1,Math.max(0, Math.round(p[name]*20+d)/20)); muted=false; volume(); break
    case 'mute': muted=!muted; volume();home('mute');return
    case 'tour':openTour();return
    case 'tour-play':tour?.toggle();return
    case 'prev-stop':case 'next-stop':tour?.select(name==='prev-stop'?-1:1);return
    case 'tour-save':tour?.save();return
    case 'tour-race':
      if(tour) { track=raceAt(tour.track.id); save(); start() }
      return
    case 'restart':restartRace();return
    case 'training':
      cup=undefined
      duel=undefined
      passMode=false
      track=trainingTrack
      start(0)
      return
    case 'training-controls':
      if(screen==='pause' && race instanceof Training) {
        render('training-controls','')
        cleanup=showTrainingControls(ui,input,p.manual)
      }
      return
    case 'race':start();return
    case 'pause':pause();return
    case 'photo':photoMode();return
    case 'prev-view':photo?.select(-1);return
    case 'next-view':photo?.select(1);return
    case 'save-photo':photo?.save();return
    case 'resume':resume();return
    case 'home':home();return
    case 'pass':passMode=true;trackMap();return
    case 'handoff':openDriver('handoff');return
    case 'rematch':start(1);return
    case 'map':trackMap();return
    case 'track-change':trackMap();return
    case 'next':track=cycle(tracks,track,1);save();trackMap('race');return
    case 'garage':fromGarage=screen;garage();return
    case 'settings': previous=screen==='pause'?'pause':'home';settings();return
    case 'controls':controls();return
    case 'playlist':playlist();return
    case 'credits':credits();return
    default:
      if(screen!=='garage' || !isSlot(name)) return
      changePart(car,t,name,d)
  }
  save()
  if(screen==='garage') {
    if(name!=='car') restored.delete(car.id)
    garage(name,name==='nitrous')
  }
  else if(screen==='cup') cupMenu(name)
  else if(screen==='activity') chooseActivity(name)
  else if(screen==='trial') timeTrial(name)
  else if(screen==='map') trackMap(name)
  else settings(name)
}
function nav(a:Nav) {
  // The race being built keeps its place: a key there must not drop it.
  if(screen==='loading')return
  if(screen==='training-controls' && (a==='confirm'||a==='back') && input.pedalNavigation(a))return
  if(screen==='story-atlas' && a==='camera'){act('atlas-drive');return}
  if(screen==='story-atlas' && navigateStoryAtlas(ui,a)) {audio.ui('move');return}
  if(screen==='story-setup' && navigateStorySeats(ui,a)) {audio.ui('move');return}
  if(screen==='driver' && (handleDriverEdit(ui,a)||navigateDriver(ui,a)))return
  if(screen==='lan'){lobby?.nav(a);return}
  if(screen==='field') {
    if(a==='pause') pauseField()
    else if(familyField) {
      if(a==='confirm' && field instanceof ValleyDrive && input.pedalNavigation(a))return
      if(a==='confirm' && !confirmed) {confirmed=true;familyField.advance()}
    } else if(a==='restart'&&!link&&!arenaPair) runActivity()
    return
  }
  if(screen==='race') {
    if(a==='pause')pause()
    if(localRace)return
    if(a==='restart')act('restart')
    if(a==='camera') {
      p.camera=(p.camera+1)%3
      if(race instanceof Training) race.cameraChanged()
      save()
      if(!(race instanceof Training)) notify(cameras[p.camera])
    }
    return
  }
  if(screen==='tour') {
    if(a==='camera') { ui.classList.toggle('clean');return }
    if(a==='left'||a==='right') { act(a==='left'?'prev-stop':'next-stop');return }
    if(a==='confirm' && ui.classList.contains('clean')) { tour?.toggle();return }
    if(a==='up'||a==='down') ui.classList.remove('clean')
  }
  if(photo) {
    if(a==='pause'||a==='back') goBack()
    if(a==='left'||a==='right') act(a==='left'?'prev-view':'next-view')
    if(a==='up'||a==='down') photo.zoom(a==='up'?-4:4)
    if(a==='confirm') act('save-photo')
    if(a==='camera') ui.classList.toggle('clean')
    return
  }
  if(screen==='controls' && a!=='camera' && a!=='restart' && a!=='confirm'
    && navigateBindings(ui,a==='pause'?'back':a)) return
  if(a==='back'||a==='pause'){goBack();return}
  if(a==='camera'||a==='restart')return
  if(screen==='players' && a!=='confirm') {
    const from=document.activeElement as HTMLElement|null
    focus(playerMove(from?.dataset.act??'',a))
    if(document.activeElement!==from)audio.ui('move')
    return
  }
  const el = document.activeElement as HTMLElement|null
  if(screen==='cup' && !editingCup) {
    const target=cupMove(el?.dataset.act??'',a,cupRouteIndex(rounds),
      !!ui.querySelector('[data-act=cup-resume]'),!!ui.querySelector('[data-act=cup-custom]'))
    if(target) {
      const index=actionIndex(target)
      const enteringFromCustom=cupRouteIndex(rounds)<0 && actionIndex(el?.dataset.act??'')<0
      if(index>=0 && !enteringFromCustom)chooseCup(index,false)
      else focus(target)
      audio.ui('move')
      return
    }
  }
  if(a==='confirm') {
    if(el?.classList.contains('selector')) {focus(ui.querySelector<HTMLElement>('.action.primary')?.dataset.act ?? 'race');audio.ui('move');return}
    if(el && ui.contains(el))el.click()
    else ui.querySelector<HTMLElement>(screen==='home'?'nav button':'button[data-act]:enabled')?.click()
    return
  }
  // The header is a horizontal shortcut, with Up/Down reserved for the mode list.
  if(screen==='home' && (a==='left'||a==='right')) {
    const header=el?.dataset.act
    focus(header==='language'?(a==='right'?'mute':'cup'):header==='mute'?(a==='left'?'language':'cup'):
      a==='right'?'language':'mute')
    audio.ui('move')
    return
  }
  const d = a==='down'||a==='right'?1:-1
  if(a==='left'||a==='right') {
    if(screen==='settings' && el?.dataset.act==='quality') {
      if(a==='right') act('quality')
      return
    }
    if(el?.dataset.cycle) act(el.dataset.act!,d)
    else if(screen!=='garage' && screen!=='map' && screen!=='trial' && screen!=='cup' && screen!=='activity') return nav(d===1?'down':'up')
    return
  }
  const nodes = [...ui.querySelectorAll<HTMLElement>(screen==='home'?'nav button,.pilot':'button[data-act]:enabled,[data-act="room-wait"]')]
    .filter(b=>b.offsetHeight>0)
  if(!nodes.length)return
  const node = !el||!nodes.includes(el)?(d>0?nodes[0]:nodes.at(-1)!):cycle(nodes,el,d)
  node.focus({preventScroll:true})
  node.scrollIntoView({block:'nearest'})
  audio.ui('move')
}
const orbitKeys = new Set<string>()
window.addEventListener('keydown',e=>{
  if(screen==='driver' && (e.target as Element)?.closest?.('.driver-lettering'))return
  if(screen==='tour' && !e.repeat && e.code==='KeyH') ui.classList.toggle('clean')
  if(screen==='garage' && (e.code==='KeyQ'||e.code==='KeyE')) orbitKeys.add(e.code)
  // The digit on each card answers the question directly.
  if(screen==='players' && !e.repeat && (e.code==='Digit1'||e.code==='Digit2'||e.code==='Numpad1'||e.code==='Numpad2'))
    act(playerAction(e.code.endsWith('1')?1:2))
})
window.addEventListener('keyup',e=>orbitKeys.delete(e.code))
window.addEventListener('blur',()=>orbitKeys.clear())
ui.addEventListener('pointerdown',e=>{
  if(screen==='tour' && ui.classList.contains('clean')) ui.classList.remove('clean')
  // A click on empty space must not leave Back as the implicit confirm action.
  if(screen==='map' || screen==='trial' || screen==='garage') {
    if(!(e.target as Element).closest('button,input,select,label,a'))e.preventDefault()
    return
  }
  if(!(e.target as Element).closest('button,input,article,canvas,select,label,a,.side-panel')) e.preventDefault()
})
ui.addEventListener('click',e=>{
  const target = e.target as HTMLElement
  const choice = target.closest<HTMLButtonElement>('[data-fit]')
  if(choice && screen==='garage') { act(choice.dataset.fit!,Number(choice.dataset.delta));return }
  const button = target.closest<HTMLButtonElement>('button[data-act]')
  if(button) act(button.dataset.act!,Number(target.closest<HTMLElement>('[data-delta]')?.dataset.delta ?? 1))
})
ui.addEventListener('pointermove',e=>{
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.menu button, .garage-part, .player-choice')
  if(target && target!==document.activeElement) {
    target.focus({preventScroll:true})
    audio.ui('move')
  }
})
window.addEventListener('blur',()=>{if(screen==='race')pause();else if(screen==='field')pauseField();else if(screen==='loading')unfocusedWhileLoading=true})
document.addEventListener('visibilitychange',()=>{
  if(screen==='recovery') return
  if(document.hidden && screen==='race')pause()
  if(document.hidden && screen==='field')pauseField()
  if(document.hidden && screen==='loading')unfocusedWhileLoading=true
  audio.mode(document.hidden?'silent':screen==='race'||screen==='field'?'race':screen==='tour'?'tour':screen==='photo'?'photo':screen==='finish'||screen==='field-finish'?'finish':race||field?'pause':'menu')
})
// Five enamel badges play an ascending pentatonic phrase across a jump.
const flightNotes = [523.25,587.33,659.25,783.99,880] as const

function frame(now:number) {
  const dt = Math.max(0,Math.min((now-lastTime)/1000,.125))
  lastTime = now
  if(screen==='home' || screen==='pause' || screen==='settings') menuRefresh.sample(dt)
  input.poll()
  if((localRace?localRace.controls.disconnected:arenaPair?arenaPair.disconnected:input.wasDisconnected || crew?.disconnected) && (screen==='race'||screen==='field')) {
    if(screen==='field')pauseField();else pause()
    notify(tr('Driving device disconnected','Stjórntæki aftengt'))
  } else if(screen==='loading' && input.wasDisconnected) unfocusedWhileLoading=true
  if(waitingForRelease && !input.handoffHeld) waitingForRelease=false
  const before = screen
  const originalDialog=departure, originalRoomPrompt=leaveRoom
  confirmed=false
  const dialogue=screen==='field' && familyField && (chapterPhase(familyField)!=='drive' || (field instanceof ValleyDrive && field.nearby))
  for(const a of input.actions(dialogue?undefined:screen==='race'||screen==='field')) {
    if(waitingForRelease) continue
    if((screen==='finish'||screen==='field-finish') && !departure && (localRace||input.device!=='Keyboard') &&
       performance.now()<padResultReady && (a==='confirm'||a==='back'||a==='pause')) continue
    if(input.device!=='Keyboard') unlock()
    nav(a)
    if(before!==screen||originalDialog!==departure||originalRoomPrompt!==leaveRoom) break
  }
  refreshHints()
  if(screen==='garage') {
    const stick = input.devices.find(d=>d.standard && d.label===input.device)?.axes[2] ?? 0
    stage?.drawGarage(dt, Number(orbitKeys.has('KeyE'))-Number(orbitKeys.has('KeyQ')) || stick)
  }
  if(screen==='tour' && stage && tour && !document.hidden) {
    try {
      tour.draw(dt)
      audio.tour(tour.track,tour.eye.x,tour.eye.z,stage.view.matrixWorld.elements[2])
    } catch(e) { fail(e) }
  }
  if(field && (screen==='field'||(screen==='field-pause'&&link))) {
    try {
      // Two people in the arena: each seat reads its own keys or pad.
      const pairDrives=field instanceof Arena && arenaPair && screen==='field' ? arenaPair.read() : undefined
      const merged=pairDrives?pairDrives[0]:screen==='field'?input.drive():neutral
      const driving=!!familyField && chapterPhase(familyField)==='drive'
      const playing=field instanceof Story && !!field.story.game || field instanceof Christmas && christmasPages(field.open,crew)
      // Kvitta answers the line that was showing, even when that press ends
      // the introduction and the drive starts in this same update.
      const answering=familyField?chapterPhase(familyField):undefined
      let controls:StoryInput=crew?crew.frame(merged,driving,confirmed,playing).drive:merged
      if(roadReset && screen==='field') {
        controls={...controls,reset:true}
        roadReset=false
      }
      if(field instanceof Arena && arenaPair) field.update(Math.min(.1,dt),controls,pairDrives?.[1] ?? neutral)
      else field.update(Math.min(.1,dt),controls)
      if(screen==='field' && field instanceof Story)input.storyFeedback(field,controls,p.motion,crew)
      if(driving && familyField)stampOutro(familyField,journey)
      if(field instanceof Story)audio.storyLine(field.story.quietLeg?undefined:field.story,spokenLineEnded)
      else if(field instanceof ValleyDrive)audio.storyHost(undefined)
      else if(familyField) {
        const host=familyField, phase=chapterPhase(host), index=hostIndex(host)
        if(phase==='intro')audio.storyHost(journey.last,index,()=>{
          if(screen==='field' && familyField===host)advanceHost(host,index)
        })
        else if(phase && !(field instanceof Christmas && field.drive.arrival>0))
          audio.storyActivity(journey.last,phase,index)
        else audio.storyHost(undefined)
      }
      if(familyField && controls.kvitta) {
        const calling=audio.transmitting || (field instanceof Story && field.story.carried) || !!familyField.calling
        const voice=hornAnswer(chapterPhase(familyField),sagaHorn,calling)
        const heard=hornAnswer(answering,voice)
        audio.horn(heard)
        telemetry.dataset.horn=heard
      }
      if(familyField && telemetry.hasAttribute('data-transmitting')!==audio.transmitting)
        telemetry.toggleAttribute('data-transmitting',audio.transmitting)
      seatHud?.update(driving,playing?'item':field instanceof Story?
        wheelCue(field.story)??(crew?.coop?field.story.baleCue:undefined)??(field.story.canHelp?'item':'boost'):
        !(field instanceof ValleyDrive) && ['birds','fishing','roadworks','kubb','bakery'].includes(journey.last)?'item':'both',
        field instanceof Story?field.story.penHint:undefined)
    }
    catch(e){ fail(e) }
  }
  if(screen==='race' && race && stage && localRace) {
    try {
      if(localRace.frame(before==='race'?dt:0,stage,audio))results(race)
    } catch(e) {fail(e)}
  } else if(screen==='race'&&race&&hud&&stage&&motion) {
    // The interval that opened the race belonged to the menu. A or Circle
    // selects Retry and would otherwise accelerate in the first lesson.
    if (before==='race') step += dt
    while(step>=1/120 && race.player.finished===null) {
      motion.beforeTick()
      race.step(1/120,race.padHop?input.circuitDrive():input.drive())
      if(attempt) {
        attempt.ghost.record(race)
        const point = attempt.clock.sample(race)
        if(point && race.player.finished===null) {
          const splits = attempt.clock.splits, i = splits.length-1
          const best = stageRecords(p,race.assisted)[car.id]
          const pace=ui.querySelector<HTMLElement>('[data-pace]')
          if(pace) {
            const goal=Math.round(descentTarget(race.difficulty)*1000*point.at/track.length)
            const difference=splits[i]-goal
            paceUntil=race.time+4.5
            pace.innerHTML='<b>'+checkpointName(point.name)+' · '+clock(splits[i]/1000)+'</b>'+
              '<span class="'+(difference<=0?'early':'late')+'">'+(difference===0?tr('On target','Á áætlun'):timeGap(difference)+(difference<0?tr(' ahead of target',' á undan áætlun'):tr(' behind target',' á eftir áætlun')))+'</span>'+
              (best?'<span>'+timeGap(splits[i]-best.splits[i])+tr(' vs best',' frá meti')+'</span>':'')
          }
        }
      }
      if(race.turn===1) duel?.ghost.record(race)
      if(!(race instanceof Training)) replay.record(race)
      step-=1/120
    }
    if(drivingHints && race.countdown<=0) {
      drivingHints.remove()
      drivingHints=null
    }
    if(paceUntil>0 && race.time>paceUntil) {
      ui.querySelector('[data-pace]')?.replaceChildren()
      paceUntil=0
    }
    const reference=ghostRun??duel?.ghost
    if(gapLabel && reference?.matches(race.track) && race.time>gapUpdated+.08) {
      const delta=reference.delta(race.player.distance,race.time)
      gapUpdated=race.time
      if(delta!==undefined && race.time>0) {
        gapLabel.textContent=(delta>0?'+':'')+delta.toFixed(2)+' s'
        gapLabel.classList.toggle('faster',delta<=0)
      }
    }
    input.feedback(race,p.motion)
    const badge=stage.drawRace(motion.view(step*120),dt)
    if(badge) audio.chime(flightNotes[badge-1])
    hud.update(race)
    audio.update(dt,race)
    if(race.player.finished!==null) results(race)
  }
  if(screen==='photo' && race && photo) {
    photo.draw(dt,input.devices.find(d=>d.standard && d.label===input.device)?.axes)
    audio.update(dt,race)
  }
  // Resizing the window or moving between monitors clears the drawing
  // buffer. Repaint the still once without starting the replay.
  if(screen==='finish' && race && stage && replay.duration &&
    (p.motion || playback===0 || finishViewport!==stage.viewportRevision)) {
    const end=replay.duration
    const t=p.motion?Math.min(end,playback):end
    const pose=replay.sample(t)
    if(pose) stage.drawRace(pose,t<end?dt*.47:0,t/end)
    finishViewport=stage.viewportRevision
    playback=(playback+dt*.47)%(end+.72)
  }
  // A paused race or field, a split-screen result and a field result draw
  // nothing, so repaint their still after a resize.
  if((screen==='pause'||screen==='field-pause'||screen==='field-finish'||(screen==='finish'&&localRace)) && stage?.stale) {
    try { stage.repaint() } catch(e) { fail(e) }
  }
  // Stay out of the race, controller calibration and photo frame budgets.
  if(preloading && !document.hidden && (screen==='home' || screen==='map' || screen==='trial' || screen==='garage')) {
    try {
      if(course?.track!==track) course=new TerrainDraft(track)
      const budget = screen==='home' && !prepareMaps(1) ? 1 : 2
      if(prepareHay(budget) && course.prepare(budget)) course.activate()
    } catch (error) {
      // Keep the menu interactive if an early allocation fails. Starting
      // the race still has the normal loading screen and error recovery.
      course=undefined
      preloading=false
      cancelMapPrep()
      console.warn('Deferring terrain until launch',error)
    }
  }
  requestAnimationFrame(frame)
}
void installTitlePlate(ui,driver.plate,driver.style)
home()
// The desktop app reloads to this menu after its renderer was lost.
window.sandur?.onRecovered?.(()=>notify(tr('The game restarted after a problem.','Leikurinn var endurræstur eftir villu.')))
// The packaged game opens the menu song without waiting for a key. A window
// that is still hidden stays silent and starts the song when it is shown.
void audio.library.ready.then(()=>{
  startMenuMusic(audio,{protocol:location.protocol,muted,master:p.master,music:p.music,screen,hidden:document.hidden})
})
requestAnimationFrame(frame)
