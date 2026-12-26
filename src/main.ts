import { splitSetup } from './split-setup'
import { splitResults } from './split-results'
import { SplitControls } from './split-controls'
import { SeatsMany } from './seats-many'
import { SplitSession } from './split-session'
import { splitChoices, splitName } from './split-layout'
import { splitRivals } from './cup'
import { cupRouteIndex, cupRouteName, cupRoutes } from './cup-routes'
import { readCupSave, writeCupSave } from './cup-saves'
import { CupFinishes } from './cup-finishes'
import { DriverTimes } from './driver-times'
import { Played } from './shelf/played'
import { actionIndex, cupAction, cupGrid, cupHeading, cupMove, cupRounds, showLegs } from './cup-selector'
import './split-play.css'
import './show/photo.css'
import { musicRoom } from './music-room'
import { Clapperboard, Waypoints, Tractor, Truck, Motorbike, Wifi, ListMusic } from 'lucide'
import { castDone, nameOf } from './race-cast'
import { RivalCalls } from './rival-calls'
import './rival-calls.css'
import { cupStandings, quickStandings } from './race-results'
import { placeName } from './place-name'
import { awardLegs, nextCard, placeCup, playShow, runAwards } from './award-show'
import { Cup, cupName, cupLaps, defaultCup, cycleCup, restoreRounds, roundsKey } from './cup'
import type { Drive } from './types'
import { RaceTape, type Twin } from './show/tape'
import { driveBack, keepRace, takeRace, type KeptRace, type RaceParts } from './race-resume'
import { SplitRace } from './split-race'
import type { FieldMode, FieldContext, FieldSeatResult } from './field'
import { seatColours } from './arena-seats'
import { closeCrash, openCrash } from './crash-world'
import { restPointer } from './pointer-rest'
import { fieldMotor, drivingSurface, circuitChanges } from './field-session'
import { MissionKit } from './mission-kit'
import { housePicture, kitHouse, pauseErrand } from './mission-house'
import { Album } from './party/album'
import { brings } from './farm-parcels'
import { medalDrawing } from './mission-medal'
import { winCard, winTitle } from './mission-card'
import './mission-kit.css'
import './mission-card.css'
import { Drift, driftVenues, driftBest } from './drift'
import { Arena, arenaTrack } from './arena'
import { arenaLayoutCopy, arenaLayoutName } from './arena-guidance'
import { arenaLayout, type ArenaLayout } from './arena-sim'
import { fetchDebrisModule, startDebrisPhysics } from './arena-debris'
import { NetworkCircuit } from './network-circuit'
import { lampField } from './lamp-field'
import { openLobby, standingsMarkup, type LanRace } from './lan'
import { drawEventAtlas } from './event-atlas'
import { LayoutGrid, SkipBack, SkipForward } from 'lucide'
import { Story } from './story'
import { storyBook, storyMode } from './story-book'
import { finishPage, readStory, readStoryJournal } from './story-play'
import { pausedChapter, pausedPage, pressShut, storyPageReplay, storyResult } from './story-hud'
import { SceneField } from './cutscene-field'
import { sceneCues, worldLight } from './cutscene'
import { bioEntry, bioPage, bioTitle, reelTitle } from './cutscene-page'
import { completedRungs, readLadder, finishRung, ladder, nextRung, rungs, type Rung } from './kappalisti'
import { boardTitle, porchBoard, rivalName } from './kappalisti-board'
import { ladderEntry, ladderScreen, mountLadder } from './kappalisti-screen'
import { chalkGhost, fjaran, RivalRun } from './rival-run'
import { rivalHud } from './rival-hud'
import { shellHud } from './skeljar'
import { rivalReel } from './kappakort'
import './kappalisti.css'
import { readSeen } from './cutscene-seen'
import { restingCard } from './cutscene-ui'
import './cutscene-ui.css'
import { pageFilms, reelFor, reels, reelWorld, type Reel } from './cutscenes'
import { restoreProgress, awardFinish, awardStory } from './progression'
import { presentVoice } from './present'
import './story.css'
import './handset.css'
import './portrait-life.css'
import { livePortraits } from './portrait-life'
import { StorySeatMemory, changeStorySeats, passWheel, storySetup, navigateStorySeats, StorySeatHud } from './story-seats'
import { StoryControls, type StoryInput } from './story-controls'
import { hornAnswer, hornVoice, type HornVoice } from './story-horn'
import './story-seats.css'
import { choosesPlayers, oneScreenPlayers, partyAction, playerAction, playerCount, playerCountOf, playerMove, playsTwo, type PlayerCount, type PlayerMode } from './player-count'
import './player-count.css'
import { menuPicture } from './menu-pictures'
import './menu-pictures.css'
import { homeMenu, homeMove, homeStart } from './menu-home'
import './menu-home.css'
import { menuVoice } from './menu-voice'
import { hush } from './menu-sound'
import { storyAtlas, atlasPicture, atlasIds, leverChosen, mountStoryAtlas, navigateStoryAtlas, selectedAtlasId, type AtlasId } from './story-atlas'
import './story-atlas.css'
import './story-atlas-night.css'
import './shelf/shelf.css'
import { onward } from './saga-trail'
import { sagaCar } from './saga-car'
import './saga-trail.css'
import { bridgeReady, chapterOf, isMission, missionPin, pageOpen, placeOf, bookPage, sagaChapters, sagaPath, storyIndexOf, tenthPage, type SagaEvent, type SagaStep } from './saga-chapters'
import { follow, prologue, readyCall, SagaBeats, SagaBook, sagaDrives, sceneProgress, type SagaDrive } from './saga-beats'
import { storyVoiceClips } from './story-voices'
import { plateWords, SagaPlate } from './saga-plate'
import { neon, neonSite, type NeonPlace } from './neon-save'
import { leverWorld, NeonScene } from './neon-scene'
import './neon-lever.css'
import { Christmas } from './christmas'
import { readChristmas } from './christmas-drive'
import { christmasResult } from './christmas-hud'
import { Roadworks, roadworksResult } from './roadworks'
import { rockPhysics } from './rock-body'
import { MissionBook, missionById, missionCards, waiting, type MissionCard, type MissionField } from './missions'
import { christmasStop, halfway } from './shelf/halfway'
import { tellBook } from './missions/grafa/kept'
import { tellShed } from './missions/kassabill/parts'
import { tellAlbum } from './wildlife-play'
import { offered, shelfCards, tallyOf, type ShelfState } from './shelf/cards'
import { backTitle } from './shelf/mast'
import { mountShelf, type ShelfStage } from './shelf/mount'
import { shelfPage } from './shelf/page'
import { missionPicture } from './shelf/chapter-pictures'
import { adventure, beginAdventure, chapterPhase, MissionBeats, hostIndex, lineEnded, advanceHost, recoversToRoad, stampOutro, sagaTitle, type FamilyField } from './saga'
import { ValleyDrive } from './valley-drive'
import { ValleyRadio } from './valley-radio'
import { RadioCard } from './radio-ui'
import './radio-ui.css'
import { ValleyJournal } from './story-journal'
import './present.css'
import { FreeRoam } from './roam'
import { standBy, type Watch } from './rescue-show'
import './rescue.css'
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
import './menu-world.css'
import { changeGraphics, graphicsPanel, graphicsSummary, graphicsTitle, updateGraphicsSize } from './graphics-panel'
import { mountGraphicsPreview } from './graphics-preview'
import { expose } from './grade'
import { graphics as graphicsOf, preset as graphicsPreset } from './graphics'
import './tour.css'
import './time-trial.css'
import './roadworks.css'
import { prepareHay } from './hayfields'
import { Check, Timer, Undo2, Zap } from 'lucide'
import { bodyRail, boltStrip, carStrip, changePart, isSlot, kitStrip, layStrip, neonStrip, paintStrip, partRail, partStrip, pressPicture, rowDetail, slotNames, stats } from './garage'
import { brandBadge } from './brand-badge'
import { performance as buildSpec } from './performance'
import './garage.css'
import './events.css'
import './cup-selector.css'
import { illustrateSettings, settingAnswer, settingPicture, type SettingName } from './settings-art'
import { titleSeasonName, titleSeasonNow, titleSeasons } from './title-season'
import './settings-art.css'
import { isDescent } from './descent'
import { road624 } from './road-624'
import { drawDescent, prepareMaps, cancelMapPrep } from './descent-map'
import { StageClock, checkpoints, timeGap } from './descent-timing'
import { TerrainDraft } from './terrain-height'
import { NextRaces, nextCourse, type NextRace } from './next-race'
import { courseAir, courseMoment, courseReel, followFilms, modeFilm } from './course-films'
import { courseView } from './course-view'
import { followModes, modeWindow } from './mode-window'
import { carPicture, paintedBy } from './car-shots'
import { leaveShow, loadingShow, openShow, showSeen, titled, warmShow } from './loading-show'
import { tourStops, ValleyTour } from './tour'
import { MountainSnow, Users, Camera, Download, CarFront, Settings, Map as MapIcon, Flag, Trophy, Volume2, VolumeX, ChevronLeft, ChevronRight, ChevronsRight, ArrowLeft, Wrench, Gauge, Route, RotateCcw, Gamepad2, Home, Play, Pause, Medal, createElement, type IconNode } from 'lucide'
import { cars, hasBolt, makeTune, isTractor } from './cars'
import { loadStores } from './stores'
import { racingTracks as tracks } from './tracks'
import { logo, flag } from './wordmark'
import { sceneFor } from './window-sound'
import { applyDriverPlate, installTitlePlate } from './plates'
import { handicapOf, keepsRecords, nextHandicap, readHandicaps, withHandicap, writeHandicaps, type Handicap, type Handicaps } from './handicap'
import { handicapBadge, handicapNote, paintHandicap } from './handicap-view'
import { DriverDraft, driverById, driverKey, drivers, keepDriver, readDriver, type DriverCard } from './drivers'
import { driverPortrait } from './driver-art'
import { celebrateDriver, driverScreen, editDriverPlate, editPlateStyle, handleDriverEdit, mountDriverScreen, navigateDriver } from './driver-select'
import { Inputs, actionLabel, dpadName, type Nav } from './input'
import * as shoreline from './shore'
import { navigateBindings, showBindings } from './bindings'
import { Soundtrack } from './audio'
import { isDoor, mountWorld, worldView, type Door } from './menu-world'
import { captureFlow, dealIn, EASE_OUT, finishFlow, flows, isMenu, mountSlabs, moveSlab, flipFlow, playFlow, readValues, settleSlab, tweenValue, type FlowDir } from './flow'
import './flow.css'
import { RaceShow } from './show/race-show'
import { playImpactsThrough } from './impact-sound'
import { Race, localGridSize, descentTarget } from './race'
import { LapGhost } from './lap-ghost'
import { FinishReplay, Motion, type SceneState } from './replay'
import type { SkyLight } from './sky'
import { Photo, type PhotoHost } from './photo'
import { lightAgain, noteLit, readOn } from './lit-button'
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
import './handicap.css'
import './speedo.css'
import './way.css'
import './glass.css'
import { drawAtlas } from './atlas'
import { activationEvents, startMenuMusic } from './menu-music-start'
import { bindItemHints } from './hud-style'
import { archivedRecord, circuitRecords, circuitWon, clock, ghostKey, keepProfile, key, palette, liveryColors, readProfile, turnCamera, record, skies, stageRecords } from './profile'

// The first car on the screen already wears its modelled body, and stands on real ground.
await loadStores()
const ui = document.querySelector<HTMLElement>('#ui')!
const scene = document.querySelector<HTMLElement>('#scene')!
const telemetry = document.querySelector<HTMLElement>('#telemetry')!
const flash = document.querySelector<HTMLElement>('#flash')!
const audio = new Soundtrack()
// Whoever speaks in the story stands on the glass, over the field, the race and the map.
const sagaPlates = document.createElement('div')
sagaPlates.className='saga-plate'
document.body.append(sagaPlates)
const sagaPlate=new SagaPlate(()=>sagaPlates)
// Útvarp Sandur, FM 62,4, on the drives between missions and in Free Roam.
const valleyRadio=new ValleyRadio(()=>audio.radioDeck(),()=>({lit:neon.lit,events:driven(),stamps:journey.stamps(readStory().completed.length),seen:readSeen()}),hud=>new RadioCard(hud))
playImpactsThrough(audio)
// The painted world behind every menu screen (src/menu-world.ts), built once,
// between the 3D canvas and the HUD: #telemetry stays next to #ui, where the
// field HUDs' "#telemetry:has(...)+#ui" rules find it.
const world = mountWorld(telemetry,(name,value,delay)=>audio.cue(name,value,delay))
const input = new Inputs()
const raceHint:DriveHint = action=>action==='aimingBack'
  ? input.drivingHeld('itemBack')?'1':''
  : input.driveLabel(action)
const p = readProfile((()=>{ try {return localStorage.getItem(key)} catch {return null} })())
bindItemHints(p,persist)
paintedBy(id=>p.tunes[id]?.paint)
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
// The race this screen would start, built a little in every idle frame.
const ahead = new NextRaces()
ahead.watch(window)
let preloading = true, filmed:NextRace|undefined
let race: Race | undefined
let stage: Stage | undefined
let hud: Pick<Hud,'update'|'dispose'> | TrainingHud | undefined
let calls: RivalCalls | undefined
let cleanup: (()=>void) | undefined
let replay = new FinishReplay()
let playback = 0
let finishViewport = -1
let motion:Motion | undefined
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
// one shared lens or a split screen. On one screen up to four people sit
// down in the world instead.
let arenaPair:SplitControls|SeatsMany|undefined
let arenaSplit=false
const arenaTwo=()=>!link && playsTwo(party,'arena')
let localRace:SplitSession|undefined
let tape:RaceTape|undefined
/** What the grid of the race on tape was made of, for a page that must begin again. */
let parts:RaceParts|undefined
/** The tick at which this race went on after a lost picture. */
let carriedOn:number|undefined
/** The light of the race that is being driven. */
let raceSky:SkyLight='day'
function clearPair() {
  localControls?.dispose()
  localControls=undefined
  pair=undefined
}
let duel:{ghost:LapGhost,first?:number,wind?:Handicap}|undefined
let attempt:{clock:StageClock,ghost:LapGhost}|undefined
// Each car has independent standard and assisted session ghosts. Timings persist.
const shadows = new Map<string,{time:number,ghost:LapGhost}>()
let showGhost = true
let gapLabel:HTMLElement|null=null
let gapUpdated=-1
let previous: 'pause'|'home' = 'home'
type Screen = 'ladder'|'films'|'shelf'|'players'|'split'|'training-controls'|'story-setup'|'story-atlas'|'driver'|'playlist'|'cup'|'events'|'activity'|'language'|'field'|'field-pause'|'field-finish'|'lan'|'home'|'tour'|'map'|'trial'|'garage'|'settings'|'graphics'|'controls'|'credits'|'loading'|'recovery'|'race'|'pause'|'photo'|'finish'
let screen:Screen = 'home'
const raceUi = ()=>localRace?`<button class="pause-icon split-pause" data-split="${p.split}" aria-label="${tr('Pause','Hlé')}" data-act="pause">${icon(Pause)}</button>`:`${attempt?'<div class="pace" data-pace aria-live="polite"></div>':''}${
  ghostRun?'<div class="duel-target">'+tr('Ghost','Draugur')+' <span data-gap></span></div>':''}${race?.turn===2?'<div class="duel-target">P1 &nbsp; '+clock(duel?.first)+' <span data-gap></span></div>':''}<button class="pause-icon" aria-label="${tr('Pause','Hlé')}" data-act="pause">${icon(Pause)}</button>`
const levelName=(level:typeof p.level)=>tr(level,{rookie:'Byrjandi',club:'Vanur',pro:'Atvinnumaður'}[level])
const cupLevel=(series:Cup)=>series.champion?tr('Pro+','Atvinnumaður+'):levelName(series.level)
const checkpointName=(name:string)=>name==='Finish'?tr(name,'Endamark'):name==='Switchbacks'?tr(name,'Krókaleið'):name
const cameras = [tr('Chase','Elta'),tr('Wide chase','Víð sýn'),tr('Bumper','Stuðari'),tr('Driver’s seat','Undir stýri')]
// Two players share a camera of their own.
const cameraChoice=()=>localRace?p.pairCamera:p.camera
const icon = (name:IconNode) => createElement(name, {'aria-hidden':'true'}).outerHTML
const pad = (v:number)=>String(v).padStart(2,'0')
const current = ()=>p.tunes[car.id]
const cycle = <T>(array:readonly T[],value:T,d:number)=>array[(array.indexOf(value)+array.length+d)%array.length]
const raceLaps = (t:Track)=>passMode?1:cup?cupLaps:t.laps
const distance = (t:Track)=> decimal(t.length*raceLaps(t)/1000,2)+' km'
const volume = ()=>audio.settings(muted?0:p.master,p.music,p.sfx)
volume()
presentVoice.cue=(name,value)=>audio.cue(name,value)
presentVoice.thump=strong=>input.tap(strong,140)
presentVoice.moving=()=>menuMotion&&p.motion
audio.touched=event=>input.tap(event==='move'?.2:event==='success'?.7:.42,event==='move'?18:34)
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
  try { keepProfile(p) } catch { notify(tr('Storage unavailable. This session only.','Ekki tókst að vista. Þú getur haldið áfram að spila.')) }
}
function unlock() { audio.unlock() }
for(const type of activationEvents) window.addEventListener(type,unlock)
function control(name:string, label:string, symbol:IconNode, cls='') {
  return `<button data-act="${name}" class="action ${cls}">${icon(symbol)}<span>${label}</span><i>${icon(ChevronsRight)}</i></button>`
}
const back = `<button class="go-back" aria-label="${tr('Back','Til baka')}" data-act="back">${icon(ArrowLeft)}</button>`
const head = (title:string,note='',pic='')=>`<header class="inner-head">${back}${pic?'<span class="head-pic">'+pic+'</span>':''}<h1>${title}</h1>${note?'<b>'+note+'</b>':''}</header>`
// A settings picture that flies from its row into the page it opens.
const sharedSetting=(name:SettingName)=>settingPicture(name,p).replace('<svg ','<svg data-share="set-'+name+'" ')
const cover = '<div class="cover"></div>'
const footer = `<div class="hints"></div>`
function hint(label:string,text:string) {
  const key = document.createElement('kbd')
  if(['×','○','□','△'].includes(label))key.dataset.glyph='true'
  key.textContent = label
  return '<span>'+key.outerHTML+text+'</span>'
}
const drivingKeys=()=>shoreline.drivingKeys(input,{items:!!race?.items.competitive,manual:p.manual,crew:crew?.coop?action=>crew!.label(action):undefined})
function refreshHints() {
  if(lastInput===input.device) return
  const told = lastInput
  lastInput = input.device
  // The keys of the car beside the pause are those of whatever was touched last. render() asks too, before the next page stands.
  if(told && screen==='pause' && shore?.page?.id==='pause' && !localRace) pause(shore.focus)
  const profile = input.device==='Keyboard'?'keyboard':
    input.devices.some(d=>d.standard&&d.label===input.device)?'controller':'wheel'
  const shortcut=ui.querySelector<HTMLElement>('[data-atlas-shortcut]')
  if(shortcut) {
    const key=input.bindingLabel(profile,'camera',true).split(' / ')[0]
    shortcut.textContent=key
    shortcut.hidden=!key
  }
  const flip=ui.querySelector<HTMLElement>('[data-flip-shortcut]')
  if(flip) {
    flip.textContent=input.flipLabel(profile)
    flip.hidden=!flip.textContent
  }
  const driving = ui.querySelector('.driving')
  if(driving) {
    driving.innerHTML = drivingKeys().map(({key,word})=>hint(key,word)).join('')
  }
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
    screen==='players'?pair('left','right')+(party?.mode==='race'?' '+pair('up','down').replace(dpad,''):''):pair('up','down')
  target.innerHTML = hint(arrows,tr('Navigate','Fletta'))+
    (!onBoard&&['split','settings','graphics','map','trial','garage','cup','activity','playlist','driver','story-setup','story-atlas'].includes(screen)?hint(pair('left','right'),tr('Change','Breyta')):'')+
    hint(input.navLabel('confirm'),tr('Select','Velja'))+
    (screen==='home'?honkHint(profile):hint(input.navLabel('back'),tr('Back','Til baka')))
}
// On home, Back and the camera button honk the car (decision 5.3): the hint
// takes the Back slot and names the camera key, or Back where none is bound.
function honkHint(profile:'keyboard'|'controller'|'wheel') {
  const key=input.bindingLabel(profile,'camera',true).split(' / ')[0] || input.navLabel('back')
  return key?hint(key,tr('Honk','Flauta')).replace('<span>','<span class="honk-hint">'):''
}
function focus(name:string) {
  // Home names its controls by data-home: its row and its footer share data-act="garage".
  const el = (screen==='home'?ui.querySelector<HTMLElement>('[data-home="'+name+'"]'):null) ??
    ui.querySelector<HTMLElement>('[data-act="'+name+'"]') ?? ui.querySelector<HTMLElement>('button:enabled')
  el?.focus({preventScroll:true})
}
// The front end's motion (src/flow.ts). It runs under automation too: what
// ships is what is tested. ?motion=0 is the hatch for a check that is about
// something else (each use is listed in production/menu.md).
const motionQuery=new URLSearchParams(location.search)
const menuMotion=motionQuery.get('motion')!=='0'
let flowDir:FlowDir='fwd'
/** The shelf and the map are two sides of one screen. */
let turning=false
let slabDelay=0
// The drawn faces on a menu blink and look about while it is open.
let stopFaces:(()=>void)|undefined
/** Where a driver may still have his hands on the wheel: the driving keys and the stick choose nothing there. */
const boards:ReadonlySet<Screen>=new Set(['finish','field-finish'])
/** The new main menu, its seats and the driver page. The seat table itself is kept wherever the shoreline is. */
const front=shoreline.frontOn(location.search)
/** Who sits where, and with what: one table from the main menu to the last race of the evening. */
const seating=shoreline.shoreOn(location.search)?new shoreline.Seating(input,front,seatTold):undefined
// The new menus (src/shore) on land of their own beside #ui. Undefined where ?shore=0 asks for the old ones.
const shore:shoreline.Landfall|undefined = shoreline.shoreOn(location.search) ? shoreline.landfall(ui,scene,{
  hands:()=>input.hands(), act, back:()=>act('back'),
  seat:(hand,nav):number|undefined|false=>{
    if(!seating || sofaOpen())return (localRace?.controls ?? arenaPair ?? crew)?.seatOf(hand)
    const paused=screen==='pause'||screen==='field-pause'
    return seating.press(hand,nav,paused?{row:rowsOn.has(shore?.focus ?? ''),back:shore?.page?.id==='pause'||shore?.page?.id==='field-pause'}:{})
  },
  keys:row=>shoreline.menuKeys(input,row),
  cue:what=>{if(what==='refuse')audio.cue('toggle',0);else audio.ui(what==='in'?'confirm':what)},
  pour:(name,share,settled)=>{
    if(name!=='master' && name!=='music' && name!=='sfx')return
    p[name]=share;muted=false;volume()
    if(settled) persist()
  },
  told:shoreTold,
  // ?grid=0 leaves the painted yard behind Settings, for checks without a GPU.
  painting:{el:world.el,rest:on=>{if(menuMotion)world.rest(on)},shown:()=>!world.el.classList.contains('view-hidden')},
  grid:{p,quiet:()=>ahead.quiet() && motionQuery.get('grid')!=='0',winterTitle:()=>titleSeasonNow(p)==='winter',race:(next,two)=>{
    const tune=p.tunes[next.cars[0].id]
    applyDriverPlate(next.cars[0].id,driver.plate,driver.style)
    const grid=new Race(next.track,next.cars[0],tune,p.manual,p.level,0,p.assist,next.cars.slice(1),undefined,undefined,localGridSize,driver.id)
    // The player's own car to the left, so that the others stand in the open water beside it.
    grid.seedGrid(1)
    // The camera of a start stands aside for the lights. Here it is right behind the car, as in the race itself.
    const seen=(race:Race)=>Object.assign(race,{introCountdown:0})
    if(!two || grid.racers.length!==localGridSize)return {tune,race:seen(grid)}
    const theirs=p.tunes[next.cars[1].id]
    return {tune,race:seen(grid),second:{tune:theirs,race:seen(new SplitRace(grid,theirs).second),plate:next.second ?? ''}}
  }},
},!menuMotion) : undefined
let landing=false
/** These go on with the race that is paused. */
const rowsOn:ReadonlySet<string>=new Set(['resume','field-resume','story-road','story-swap','story-page-replay','story-skip-lap'])
/** Karmageddon's own seats in the arena are still open: people sit down and get up there. */
const sofaOpen=()=>arenaPair instanceof SeatsMany && arenaPair.open
/** How many people this is for. */
const places=():1|2|4=>arenaPair instanceof SeatsMany?4:localRace||arenaPair||crew?.coop||pair&&(race||screen==='loading')?2:1
/** Once a frame: who has come, who has gone, and whether somebody has nothing to drive with. */
function seatsNow() {
  if(!seating||sofaOpen())return
  seating.frame({capacity:places(),racing:!!(race||field)||screen==='loading',shown:false,
    paused:screen!=='race'&&screen!=='field'&&screen!=='loading'})
  input.spaceChooses=!!shore?.open&&seating.many&&seating.shared
}
/** Somebody has sat down or got up, or a controller has gone. */
function seatTold(turn:shoreline.Turn) {
  if(!seating)return
  const {type,seat}=turn
  if(type==='nudge') {audio.cue('toggle',0);input.shake(seating.pad(seat),120,.35);return}
  if(type==='took'||type==='join') {audio.ui('confirm');input.shake(seating.pad(seat),220,.6)}
  if(type==='lost'&&waitHere())return
  const road=screen==='pause'||screen==='field-pause'
  if(!road||!shore?.open)return
  // The hand that was waited for is here, so the drive goes on.
  if(type==='took'&&!seating.waiting.length&&shore.page?.waits)act(screen==='pause'?'resume':'field-resume')
  else if(shore.page?.id==='pause')pause(shore.focus)
  else if(shore.page?.id==='field-pause')pauseField(shore.focus)
}
const nobodysCar=():shoreline.Waiting|undefined=>seating?.waiting.length?{seats:seating.waiting,many:seating.many,keys:seating.canKeys}:undefined
/** The pages over a drive that stands still. Whatever is asked or changed there, a lost controller comes first. */
const overDrive:ReadonlySet<Screen>=new Set(['pause','training-controls','settings','graphics','controls','playlist','credits'])
/** A controller is gone while a page is open: that page gives way to the pause that waits, with the marker on Resume. False where no drive stands still. */
function waitHere() {
  if(!shore||!seating?.waiting.length)return false
  if(screen==='photo'){goBack();return true}
  const field=screen==='field-pause'
  if(!field&&(!race||!overDrive.has(screen)||screen!=='pause'&&screen!=='training-controls'&&previous!=='pause'))return false
  // Whatever is in hand comes to rest first, as when the menu shuts. The marker goes to Resume after that.
  shore.halt()
  departure=undefined
  if(shore.page?.id!=='pause'&&shore.page?.id!=='field-pause')flowDir='back'
  if(field)pauseField();else pause()
  return true
}
/** Nobody drives on for whoever has nothing to drive with, and no other page than the one that says so gives the car to the keyboard. */
function handsReady() {
  if(!seating||sofaOpen()||!seating.waiting.length)return true
  if(shore?.page?.waits) {if(seating.takeKeys())return true}
  else waitHere()
  audio.cue('toggle',0)
  return false
}
/** One of the new pages in the place of an old screen. Told again it changes where it stands: true only when it is new there. */
function ashore(next:Screen,page:shoreline.Page|shoreline.Room,active='') {
  const id='page' in page?'':page.id, fresh=!shore!.open || screen!==next || shore!.page?.id!==id, up=flowDir==='back'
  if(fresh) {
    if(shore!.open)audio.cue(up?'backward':'forward')
    landing=true
    render(next,'')
    landing=false
  }
  shore!.show(page,active,up)
  return fresh
}
/** A value on the open page has changed: the page says so, and the change is heard and answered as on the old one. Whoever has gone on to another row stays there. */
function shoreTold(name:string) {
  const on=shore!.focus ?? name
  if(screen==='pause')pause(on)
  else if(screen==='field-pause')pauseField(on)
  else settings(on)
  if(name==='camera')shore!.water.turn(performance.now())
  const answer=settingAnswer(name,{...p,camera:cameraChoice()})
  if(answer) {audio.cue(answer.cue,answer.value);world.answer(answer.answer)}
}
const seatsAt=(controls:{readonly devices:readonly string[],hint(player:number):string},colours?:readonly string[]):shoreline.Seat[]=>
  controls.devices.map((name,i)=>{const keys=controls.hint(i);return {name,keys:keys===name||seating?.waiting.includes(i)?'—':keys,colour:colours?.[i]}})
/** Two in one car: whose hand is on the menu is told, and the car's own keys are not, as before. */
const crewSeats=():shoreline.Seat[]|undefined=>crew?.coop?[{name:'P1',keys:''},{name:'P2',keys:''}]:undefined
function render(next:Screen,html:string,active='') {
  if(!landing)shore?.leave()
  leaveRoom=undefined
  cleanup?.()
  stopFaces?.()
  stopFaces=undefined
  settle(undefined)
  if(next==='tour' || next==='loading') cancelMapPrep()
  cleanup = undefined
  if(next!==screen) input.clear(next==='race'||next==='loading'||next==='field')
  if(next!==screen && (next==='finish'||next==='field-finish')) {
    waitingForRelease=input.handoffHeld
    padResultReady=performance.now()+(localRace?1000:700)
  }
  const ghost=menuMotion && !(landing && shore?.open) && flows(screen,next) && !document.hidden ? captureFlow(ui,screen) : (finishFlow(),undefined)
  const dir=flowDir, leaving=screen, over=turning
  flowDir='fwd'
  turning=false
  // Whoever still holds the gas after a finish moves nothing on the result page:
  // the arrows, the direction pad, Enter and the pad's own button choose there.
  if(boards.has(next)||boards.has(screen))input.flying=boards.has(next)
  screen = next
  document.body.dataset.screen = next
  // The title's picture is the sea of the new menus until the next grid stands, so it goes on moving there.
  const sea=landing && !race && !field
  if(sea)world.land()
  world.show(sea?'sharp':worldView(next,{mode:party?.mode,racing:!!race}),{back:dir==='back',still:!!race||!menuMotion||sea&&shore!.yard.covered})
  // The race is built next: nothing the menu scheduled may still be waiting
  // (decision 9, "The race after the menu"). Checks read the world's work here.
  if(next==='loading') {hush();document.body.dataset.worldWork=String(world.activeWork())}
  if(leaving==='loading' && (next==='race'||next==='field')) leaveShow(ui,menuMotion)
  ui.innerHTML = html
  mountSlabs(ui)
  if(ghost) {
    slabDelay=160
    audio.cue(dir==='fwd'?'forward':'backward')
    // After the caller has finished building the screen, before it paints.
    queueMicrotask(()=>{
      if(over)flipFlow(ui,ghost)
      else if(playFlow(ui,ghost,dir))audio.cue('land',.8,.34)
    })
  }
  gapLabel = next==='race'?ui.querySelector('[data-gap]'):null
  gapUpdated=-1
  lastInput = ''
  refreshHints()
  // Leave Pause in the Tab order without taking focus on launch or resume.
  if(next!=='race'||active) focus(active)
  if(menuMotion&&(isMenu(next)||next==='finish')) stopFaces=livePortraits(ui)
}
function leaveRace(closeRoom=true,matchCut=false) {
  show.stop()
  // While everything in it is still there: the last picture stays until the title's has come.
  if(stage)shore?.part(stage,!!(race||field))
  if(challenge)applyDriverPlate(car.id,driver.plate,driver.style)
  challenge=undefined
  opening++
  if(field instanceof Story) restoreProgress(p,readStory().completed.length)
  audio.storyLine(undefined)
  audio.storyHost(undefined)
  valleyRadio.stop()
  audio.clearSagaCues()
  sagaPlate.clear()
  missionBeats=undefined
  excursion=undefined
  mission=undefined
  // Whoever leaves for a quiet mission hears no song on the way there either.
  queueMicrotask(()=>audio.quiet(!!mission?.quiet))
  for(const cue of fieldCues)cue.stop(.08)
  fieldCues.clear()
  localRace?.dispose()
  localRace=undefined
  arenaPair?.dispose()
  arenaPair=undefined
  seatHud?.dispose()
  seatHud=undefined
  if(!matchCut) {
    crew?.dispose()
    crew=undefined
  }
  familyField=undefined
  coastGuard?.dispose()
  coastGuard=undefined
  field?.dispose()
  field=undefined
  closeCrash()
  kit?.dispose()
  kit=undefined
  if(closeRoom) { link?.close();link=undefined }
  ghostRun=undefined
  departure=undefined
  waitingForRelease=false
  telemetry.hidden=true
  attempt=undefined
  stage?.stop()
  hud?.dispose()
  calls?.dispose()
  telemetry.removeAttribute('data-transmitting')
  telemetry.removeAttribute('data-horn')
  telemetry.replaceChildren()
  // The next race is another one: whoever stayed at home comes along.
  if(race?.minds)castDone(race.crew)
  race = hud = calls = motion = undefined
  if(!matchCut)audio.mode('menu')
}
restoreProgress(p,readStory().completed.length)
const readyKey='sandur.driver-ready'
let driver=readDriver((()=>{try{return localStorage.getItem(driverKey)}catch{return null}})())
let handicaps=readHandicaps(()=>localStorage)
let guest:DriverCard|undefined
let pickedThisVisit=false
try {pickedThisVisit=sessionStorage.getItem(readyKey)==='1'} catch { /* session memory only */ }
let sessionSeed=window.crypto.getRandomValues(new Uint32Array(1))[0] || 624
applyDriverPlate(car.id,driver.plate,driver.style)
type Selection = {
  source:Screen, action:string, draft:DriverDraft, vehicle:typeof car, tourTrack?:Track, locked:boolean, handicaps:Handicaps
}
let selection:Selection|undefined

function openDriver(action='') {
  const saved=action==='cup-resume'?restoreCup():action==='split-resume'?restoreCup(true):undefined
  const alternate=drivers.find(d=>d.id!==driver.id && d.plate!==driver.plate)!
  const seat=action==='handoff'?guest??{id:alternate.id,plate:alternate.plate}:driver
  selection={source:screen,action,draft:new DriverDraft(seat),vehicle:saved?.player??car,
    handicaps,tourTrack:tour?.track,locked:action==='cup-resume'||action==='split-resume'||action==='handoff'}
  if(screen==='garage'||screen==='tour') stage?.stop()
  displayDriver(action?'driver-confirm':'pick-'+driver.id)
}
function displayDriver(active:string) {
  if(!selection)return
  const {draft,vehicle,action,locked}=selection
  const {id,plate,style}=draft.card
  const arriving=screen!=='driver'
  render('driver',driverScreen(id,plate,vehicle,!!action,locked,draft.options,action==='handoff',style,selection.handicaps),active)
  mountDriverScreen(ui,vehicle,plate=>{
    if(!selection?.draft.write(plate))return
    displayDriver('driver-confirm')
  },design=>{
    draft.card.style=design
    displayDriver('driver-style')
  },()=>selection?.handicaps??{},{lively:menuMotion,arriving,cue:(name,value,delay)=>audio.cue(name,value,delay)})
}
function closeDriver(accepted:boolean) {
  if(!selection)return
  const {source,action,draft:{card},vehicle,tourTrack}=selection
  if(accepted) saveHandicaps(selection.handicaps)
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
      keepDriver(driver)
      sessionStorage.setItem(readyKey,'1')
    } catch {notify(tr('Driver saved for this session only','Ökumaður valinn fyrir þessa lotu'))}
    void installTitlePlate(document.documentElement,driver.plate,driver.style)
    world.plate()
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
function saveHandicaps(next:Handicaps) {
  if(next===handicaps)return
  handicaps=next
  if(!writeHandicaps(()=>localStorage,next))notify(tr('Driver saved for this session only','Ökumaður valinn fyrir þessa lotu'))
}
// Fill or empty a star where the finger is. The screen stays as it is.
function showHandicap(name:string,step:Handicap,card:string) {
  paintHandicap(ui,name,step,ui.querySelector(card))
  audio.stars(step/10)
}
function pickDriver(name:string,delta:number) {
  if(!selection)return
  if(name==='driver-wind') {
    const {id}=selection.draft.card, step=nextHandicap(handicapOf(selection.handicaps,id),delta)
    selection.handicaps=withHandicap(selection.handicaps,id,step)
    showHandicap(name,step,'.driver-feature .stat-card')
    return
  }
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
    if(menuMotion)celebrateDriver(ui,next.id,(name,value,delay)=>audio.cue(name,value,delay))
  }
}
const vehicleIcon=()=>car.id==='toggi'?Truck:car.id==='motorbike'?Motorbike:isTractor(car)?Tractor:CarFront
const tuneLabel=()=>car.id==='toggi'?tr('Tune truck','Breyta bílnum'):car.id==='motorbike'?tr('Tune bike','Breyta hjólinu'):
  isTractor(car)?tr('Tune tractor','Breyta vélinni'):tr('Customize','Breyta bílnum')
// Focus resting on a home door (decision 5.1). The tick plays at once; after
// 150 ms the door's own sound and the car's gesture, so a held D-pad ticks
// once per row and nothing chatters; after 600 ms the door's voice (Lane D).
let settleTimer=0, voiceTimer=0
const focusedDoor=():Door|undefined=>{
  const el=document.activeElement as HTMLElement|null
  const id=screen==='home' && el?.closest('.home-menu') ? el.dataset.home : undefined
  return id && isDoor(id) ? id : undefined
}
function settle(door:Door|undefined) {
  window.clearTimeout(settleTimer)
  window.clearTimeout(voiceTimer)
  if(!door) return
  settleTimer=window.setTimeout(()=>{ if(focusedDoor()===door) world.gesture(door) },150)
  voiceTimer=window.setTimeout(()=>{
    if(focusedDoor()!==door || world.arriving) return
    const clip=menuVoice(door,performance.now())
    if(clip) audio.say(clip)
  },600)
}
// The honk (decision 5.3): Back, Esc, the camera button and a click on the car.
let lastHonk=-1e9
function honk() {
  const now=performance.now()
  if(now-lastHonk<250) return
  lastHonk=now
  world.honk()
  // Counted for scripts/check-menu-flow.mjs, which cannot hear it.
  document.body.dataset.honks=String(Number(document.body.dataset.honks ?? 0)+1)
}
let arrivalAnims:Animation[]=[]
const arrivalKey='sandur.arrived'
// The drive-in plays once per window session (a language reload keeps it
// played); ?arrival=1 forces it. Checks that act on home seed sandur.arrived.
let arrivalPending=motionQuery.has('arrival')?motionQuery.get('arrival')!=='0':
  menuMotion && (()=>{try{return sessionStorage.getItem(arrivalKey)!=='1'}catch{return true}})()
function arrive() {
  const h1=ui.querySelector<HTMLElement>('.launch h1')
  if(!h1) return
  const base=world.arrive()
  arrivalAnims=[
    h1.animate([{opacity:0,scale:'1.5',filter:'blur(10px)'},{opacity:1,scale:'.97',filter:'blur(0px)',offset:.62},{opacity:1,scale:'1',filter:'blur(0px)'}],
      {duration:480,delay:base-80,easing:EASE_OUT,fill:'backwards'}),
    ...dealIn(ui,{from:'left',base:base+40,step:42,distance:7,skip:new Set([h1])}),
  ]
  audio.cue('deal',1,(base+60)/1000)
  try { sessionStorage.setItem(arrivalKey,'1') } catch { /* plays again next visit */ }
}
// Any press during the drive-in lands it at once: the car on its mark, the
// menu dealt, the slab on the Cup, the cues not yet started dropped
// (decision 3.1). The caller decides whether the press does more.
function skipArrival() {
  if(!world.land()) return false
  for(const anim of arrivalAnims) anim.finish()
  arrivalAnims=[]
  slabDelay=0
  finishFlow()
  for(const slab of ui.querySelectorAll('.slab')) for(const anim of slab.getAnimations()) anim.finish()
  return true
}
function home(active?:string) {
  seating?.home(front)
  clearPair()
  party=undefined
  leaveRace()
  cup=undefined
  track = raceAt(p.track)
  passMode=false
  duel=undefined
  // Two players are chosen anew each time. What starts from here without asking is for one.
  seats=seatMemory.read(driver)
  swapped=false
  let saved
  try { saved=readCupSave(localStorage,false,p.level) } catch { saved=undefined }
  // The trophies live on the Cup card now (decision 3.3): the header keeps
  // the place name, the language and the sound.
  const menu=homeMenu({cupName,wins:tracks.filter(t=>circuitWon(p,t.id)).length,circuits:tracks.length,laps:cupLaps,
    saved:saved&&{round:saved.round,track:saved.track.name},stickers:Math.min(storyBook.length,readStory().completed.length),
    chapters:storyBook.length,assist:p.assist,chevron:icon(ChevronsRight)})
  if(arrivalPending) slabDelay=1460
  render('home',`
    <header class="mast"><div class="location">${flag()}Ingjaldssandur <span>Vestfirðir</span></div>
      <div class="badges">
      <button class="language" data-act="language" data-home="language" aria-label="${tr('Íslenska · Switch to Icelandic','English · Skipta yfir á ensku')}">${tr('Íslenska','English')}</button>
      <button data-act="mute" data-home="mute" aria-label="${muted?tr('Enable sound','Kveikja á hljóði'):tr('Mute sound','Slökkva á hljóði')}">${icon(muted?VolumeX:Volume2)}</button></div>
    </header>
    <button class="car-honk" data-act="honk" tabindex="-1" aria-label="${tr('Honk','Flauta')}"></button>
    <section class="launch">
      <h1>${logo}</h1>
      ${menu}
    </section>
    <footer>${footer}<div class="loadout"><button class="pilot" data-act="driver" data-home="driver" aria-label="${tr('Driver and number plate','Ökumaður og númeraplata')} · ${driverById(driver.id).name}">
      ${driverPortrait(driver.id)}<span>${driverById(driver.id).name}</span>${handicapBadge(handicapOf(handicaps,driver.id))}</button><button data-act="track-change" data-home="track" aria-label="${tr('Change track','Skipta um braut')} · ${track.name}">${icon(Route)} ${track.name}</button>
    <button data-act="garage" data-home="vehicle" aria-label="${tr('Change vehicle','Skipta um farartæki')}">${icon(vehicleIcon())} ${car.make} ${car.model}</button></div></footer>`,active??homeStart())
  cleanup=menuMotion?followFilms(ui,target=>target?.closest<HTMLElement>('.hero')?.querySelector<HTMLElement>('.film')):undefined
  if(arrivalPending) {arrivalPending=false;arrive()}
}
const modeName=(mode:PlayerMode)=>mode==='cup'?cupName:mode==='race'?tr('Quick race','Hraðkeppni'):
  mode==='map'?tr('Track map','Brautarkort'):mode==='arena'?arenaName():storyMode().replace('&','&amp;')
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
  render('players',`${mode==='story'?cover:''}${head(tr('How many players?','Hve margir spila?'),'<span data-share="label-'+mode+'">'+modeName(mode)+'</span>',menuPicture(mode,true))}${playerCount(mode,{1:savedCup(false),2:savedCup(true)},true,p.split)}
    <footer>${footer}</footer>`,active??playerAction(party.players))
  if(menuMotion)cleanup=followFilms(ui)
}
function beginMode(players:PlayerCount) {
  if(!party)return
  party.players=players
  if(players===1)seating?.up(1)
  switch(party.mode) {
    // The board opens on Start, or on Continue when this count has a saved cup.
    case 'cup':editingCup=false;cupMenu(restoreCup(players===2)?'cup-resume':'cup-start');break
    case 'map':passMode=false;trackMap();break
    case 'race':act(players===2?'split-quick':'race');break
    case 'story':enterStory();break
    case 'arena':activity='arena';chooseActivity();break
  }
}
// Back from a mode's settings returns to its player-count step.
function backTo(mode:PlayerMode) {
  if(party?.mode===mode)showPlayers(mode)
  else if(mode==='map')events('map')
  else home(mode)
}
// The dash of the car shows the song on the radio.
function openStage() {
  if(!stage) {
    stage=new Stage(scene,p)
    stage.playing=()=>audio.nowPlaying
    stage.heard=(cue,value)=>audio.cue(cue,value)
  }
  return stage
}
function openTour() {
  try {
    stage = openStage()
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
// In free roam on High the rainy sky is showers that come and go (valley-weather.ts).
function skyControl(light:typeof p.light,roam=false) {
  const wet=roam&&graphicsOf(p).shader==='high'?tr('Showers','Skúrir'):tr('Rain','Rigning')
  return adjust('light',tr('Sky','Birta'),light==='day'?tr('Daylight','Dagur'):light==='aurora'?tr('Night','Nótt'):light==='rain'?wet:tr('Sunset','Sólsetur'),'sky sky-'+light)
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
/** The frame round the running mission (src/mission-kit.ts). */
let kit:MissionKit|undefined
let link:LanRace|undefined
let lobby:ReturnType<typeof openLobby>|undefined
let cup:Cup|undefined
let rounds=takeRounds()
let editingCup=false
let customRounds:Track[]|undefined
let fromGarage:Screen='home'
// Which home control opened the garage or the track map, so Back lands on it.
let garageFrom:'garage'|'vehicle'='garage'
let mapFrom:'home'|'events'='events'
let homePress=''
let languageFrom:Screen='home'
let departure:string|undefined
let leaveRoom:{panel:HTMLElement,target:'field-exit'|'home'}|undefined
let waitingForRelease=false
let padResultReady=0
// The browser checks in scripts/ time and steer the race itself, so a scripted
// browser gets the shows only when it asks (scripts/check-shows.mjs does).
const drivenByScript=navigator.webdriver && sessionStorage.getItem('sandur.shows')!=='1'
// The arrival, the finish and the replay hold the picture while they run.
const show=new RaceShow({stage:()=>stage,audio,input,window,returned:()=>focus('replay'),still:()=>!p.motion || drivenByScript,
  photographer:(r,state,mount,more)=>photographer(r,localRace?.second,mount,{state,...more}),failed:e=>{show.stop();fail(e)}},document.body)
let paceUntil=0
let ghostRun:LapGhost|undefined
let opening=0
// The race load yields while shader programs link, so a blur or hide can
// arrive on the loading screen. grid() pauses as soon as the race appears.
let unfocusedWhileLoading=false
const neutral:Drive={steer:0,throttle:0,brake:0,handbrake:false,clutch:0,boost:false,shiftUp:false,shiftDown:false,reset:false}
const conditions=(light:typeof p.light,roam=false)=>'<div class="conditions">'+skyControl(light,roam)+
  adjust('season',tr('Season','Árstíð'),p.winter?tr('Winter','Vetur'):tr('Summer','Sumar'))+'</div>'

const driverTimes=new DriverTimes()
const cupFinishes=new CupFinishes()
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
function startCupButton(saved:Cup|undefined,two:boolean,brief=false) {
  const total=cupKm(rounds.reduce((sum,t)=>sum+t.length*cupLaps,0))
  const startLabel=saved?tr('New cup','Ný keppni'):tr('Start cup','Hefja keppni')
  const warning=saved?'<small>'+tr('First finish replaces your saved cup','Fyrri keppni glatast eftir 1. umferð')+'</small>':''
  return control('cup-start',startLabel+(brief?'':' · '+total)+warning,two?Users:Trophy,saved?'primary cup-new':'primary')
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
  render('split',`${head(tr('Split screen','Skiptur skjár'),inCup?cupRouteName(rounds):track.name)}${resume}
    ${splitSetup(driver,car,pair.card,pair.car,p.split,adjust('split-layout',tr('Split screen','Skiptur skjár'),splitName(p.split)),
      [handicapOf(handicaps,driver.id),handicapOf(handicaps,pair.card.id)])}
    <footer>${footer}${saved?'<span class="split-warning">'+tr('Finishing round 1 replaces this save.','Þessi vistun hverfur eftir fyrstu umferð.')+'</span>':''}</footer>`,active)
}

function pairAction(name:string,d:number) {
  if(!pair)return
  if(name==='split-driver1') {openDriver('split-return');return}
  if(name==='split-wind1'||name==='split-wind2') {
    const id=name==='split-wind1'?driver.id:pair.card.id, step=nextHandicap(handicapOf(handicaps,id),d)
    saveHandicaps(withHandicap(handicaps,id,step))
    showHandicap(name,step,'.split-seat[data-player="'+name.at(-1)+'"] .stat-card')
    return
  }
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
    cup=pair.source==='cup'?new Cup(car,rounds,p.level,false,pair.car,pair.card.id,driver.id):undefined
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
  return sameRounds(saved)?tr('Resume','Halda áfram'):tr('View saved cup','Sjá vistaða keppni')
}
function chooseCup(index:number,confirmed:boolean) {
  rounds=[...cupRoutes[index].tracks]
  cupMenu(confirmed?(restoreCup(twoIn('cup'))?'cup-resume':'cup-start'):cupAction(index))
}

// The way to the garage shows the very car that waits there.
const carTool=(cls='')=>`<button data-act="garage" class="action car-tool ${cls}">${carPicture(car,driver)}<span>${car.make} ${car.model}</span></button>`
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
      ${cupRounds(rounds,icon(ChevronLeft),icon(ChevronRight),p.light,p.winter)}
      ${saved?cupSummary(saved)+resume:''}
      ${two?partyNote():''}
      ${startCupButton(saved,two)}`
    // Keep the eight detailed SVGs and save flags mounted during browsing.
    const current=ui.querySelector<HTMLElement>('.cup-lineup')
    if(current && custom===!!ui.querySelector('[data-act=cup-custom]')) {
      ui.querySelectorAll('.cup-grid button').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)))
      cleanup?.()
      current.innerHTML=lineup
      savedCup()
      focus(target)
      cleanup=showLegs(ui,menuMotion)
      return
    }
    render('cup',`
      ${head('<span data-share="label-cup">'+cupName+'</span>','',menuPicture('cup',true))}
      <div class="cup-info"><b>${tr('3 circuits × 3 laps','3 brautir × 3 hringir')}</b>
        <span>${tr('Saves between rounds','Vistast milli umferða')}</span></div>
      <section class="cup-board">
        <div class="cup-choices">
          ${cupGrid(index,restoreCup)}
          <div class="cup-tools">
            ${control('cup-edit',tr('Map & setup','Kort og stillingar'),MapIcon)}
            ${custom?control('cup-custom',tr('Custom cup','Eigin bikar'),Route):''}
            ${carTool()}
          </div>
        </div>
        <div class="cup-lineup">${lineup}</div>
      </section>
      <footer>${footer}</footer>`,target)
    savedCup()
    const hints=()=>{lastInput='';refreshHints()}
    ui.querySelector('.cup-board')!.addEventListener('focusin',hints)
    hints()
    cleanup=showLegs(ui,menuMotion)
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
      ${carTool('secondary')}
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

// The result as a show (src/award-show.ts): the field stands in its places, the
// metal lands, and the next race waits as a picture of itself.
const winner=()=>({name:driverById(driver.id).name,dress:driver})
const raceCard=(action:string,label:string,t:Track,shot=courseMoment(t.id)??courseAir(t.id,p.light,p.winter))=>nextCard(action,label,t.name,shot,icon(ChevronsRight))
const bestMark=(assisted:boolean)=>'<b>'+icon(Medal)+(assisted?tr('Assisted best','Met með aðstoð'):tr('Personal best','Persónulegt met'))+'</b>'
function award(returning=false) {
  cleanup=runAwards(ui,{cue:(name,value,delay)=>audio.cue(name,value,delay),thump:strong=>input.tap(strong,120)},menuMotion&&p.motion&&!returning)
}
function cupResults(r:Race, series:Cup, returning=false) {
  const order=series.record(r)
  const mine=order.find(row=>row.player)!, finish=mine.finishes.at(-1)!
  storeCup()
  cupFinishes.record(series)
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
    'Skrensaðu með handbremsunni í beygjum. Slepptu henni til að fá aukaafl.'):''
  const winText=series.champion?tr('You beat the drift champion!','Þú vannst skriðmeistarann!'):
    tr('You won the '+cupName+'!','Þú vannst Vorblóms Bikarinn!')
  const headline=done?(win?tr('Cup winner','Bikarmeistari'):tr('Cup complete','Keppni lokið')):tr('Round ','Umferð ')+series.round+tr(' of 3',' af 3')
  render('finish',`<section class="overlay awards cup-results"${done?' data-final':''} aria-label="${cupName} · ${cupRouteName(series.route)} · ${track.name}${assistLabel(r)}">
    <div class="award-lead">
      <header class="award-title">${placeCup(done?mine.place:finish)}<h2>${headline}</h2>
        ${done?`<p class="award-line">${win?winText:nameOf(r.crew[order[0].seat])+tr(' takes the cup',' vinnur bikarinn')}</p>`:''}
      </header>
      ${awardLegs(series.route.map((t,i)=>({name:t.name,still:courseAir(t.id,p.light,p.winter)?.still,place:mine.finishes[i]})))}
      <div class="retries">${tr('Finish','Í mark')} ${finish}/${series.size} · ${cupLevel(series)} · ${cupTime(series)} · ${tr('Retries','Endurtekningar')} ${series.retries}</div>
      ${tip?`<div id="cup-drift-tip">${icon(Gauge)}${tip}</div>`:''}
      <nav class="menu">
        ${done?control('cup-again',replay,Trophy):raceCard('cup-next',tr('Next round','Næsta umferð'),series.route[series.round])}${rewatch()}
        ${harder?control('cup-harder',harder,Gauge):''}
        ${control('restart',tr('Retry round','Endurtaka umferð'),RotateCcw)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
      </nav>
    </div>
    ${cupStandings(order,series.level==='pro'?badge:'',handicapBadge(r.handicap),winner(),r.crew)}
  </section>`,done?(series.champion?'cup-harder':'cup-again'):'cup-next')
  award(returning)
  if(tip)ui.querySelector('[data-act=cup-harder]')?.setAttribute('aria-describedby','cup-drift-tip')
}

// More modes (decision 3.6): eight pictured rows on the soft world, the
// things a child drives first, then, under a thin rule, the modes a parent or
// an older cousin picks. Each picture flies to the heading of its screen.
function pictured(name:string,label:string,note:string) {
  return `<button data-act="${name}" class="action pictured">${menuPicture(name,true)}<span>${label}<small>${note}</small></span><i>${icon(ChevronsRight)}</i></button>`
}
function events(active='arena') {
  leaveRace()
  track=raceAt(p.track)
  render('events',`${head(tr('More modes','Fleiri leikir'),'',menuPicture('events',true))}
    <nav class="menu event-menu more-modes" data-slab aria-label="${tr('More modes','Fleiri leikir')}">
      ${pictured('arena',arenaMenuName(),tr('Battle against bots','Á móti tölvunni'))}
      ${pictured('drift','Drift',tr('Airstrip or beach','Flugbrautin eða fjaran'))}
      ${pictured('training',tr('Training Ground','Æfingasvæði'),tr('Try every control · Ástún','Prófaðu stýringarnar · Ástún'))}
      ${pictured('tour',tr('Valley tour','Útsýnisferð'),tr('Viewpoints and photos','Útsýnisstaðir og myndir'))}
      <hr class="more-rule" aria-hidden="true">
      ${pictured('map',tr('Track map','Brautarkort'),tr('Pick any circuit','Veldu braut'))}
      ${pictured('pass',tr('Pass &amp; play','Skiptast á'),tr('One lap each','Einn hringur hvor'))}
      ${pictured('trial',tr('Time trial 624','Tímataka 624'),tr('Down the hill','Niður brekkuna'))}
      ${pictured('lan',tr('Multiplayer','Fjölspilun'),tr('LAN · 2–12 drivers','Heimanet · 2–12 ökumenn'))}
    </nav>${modeWindow(active)}<footer>${footer}</footer>`,active)
  cleanup=followModes(ui,menuMotion)
}
function activityTrack() {
  return activity==='drift'?driftVenues[venue].track:activity==='roam'?road624:
    activity==='circuit'?tracks.find(t=>t.id===link?.trackId) ?? tracks[0]:arenaTrack
}
// Session ghosts live only in memory, and a language change reloads the page.
function confirmLanguage() {
  languageFrom=screen
  if(shore && screen==='settings') {ashore('language',shoreline.languagePage(),'back');return}
  // The shared heading without its own Back: Keep ghosts is the way back.
  render('language',`<header class="inner-head"><span class="head-pic">${sharedSetting('language')}</span><h1>${tr('Language','Tungumál')}</h1></header><section class="overlay abandon">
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
    ${head(activity==='arena'?arenaHeading():activities[activity],'',activity==='circuit'?'':menuPicture(activity,true))}
    <div class="map-space"><canvas aria-label="${tr('Map of Ingjaldssandur','Kort af Ingjaldssandi')}"></canvas></div>
    <section class="side-panel">
      ${activity==='drift'?adjust('venue',tr('Course','Braut'),driftVenues[venue].name):
        '<h2>'+(activity==='roam'?'Brekka':'Flugvöllur')+'</h2>'}
      ${activity==='arena'?adjust('arena-layout',tr('Mode','Leikur'),arenaLayoutName(arenaChoice)):''}
      ${activity==='arena'&&arenaChoice==='town'?adjust('arena-items',tr('Items','Hlutir'),arenaPickups?tr('On','Á'):tr('Bumps only','Bara árekstrar')):''}
      ${activity==='arena'&&arenaTwo()?`<p class="party-note">${icon(Users)}<span>${arenaSplit?tr('2 players','2 leikmenn'):oneScreenPlayers()}</span></p>`+adjust('arena-view',tr('View','Sýn'),arenaSplit?tr('Split screen','Skiptur skjár'):tr('One screen','Sami skjár')):''}
      ${courseView(activity==='circuit'?courseReel(target.id,p.light,p.winter):modeFilm(activity),activity==='arena'?arenaLayoutCopy(arenaChoice):activityCopy[activity],
        activity==='drift'?[[tr('Target','Markmið'),scoreText(driftVenues[venue].target)],[tr('Best','Met'),high?scoreText(high):'—']]:[])}
      ${conditions(activity==='roam'?p.roamLight:p.light,activity==='roam')}
      ${startActivityButton()}
      ${carTool('secondary')}
    </section><footer>${footer}</footer>`,active)
  const canvas=ui.querySelector('canvas')!
  cleanup=withFilm(activity==='circuit'?drawAtlas(canvas,tracks,target,()=>{}):
    drawEventAtlas(canvas,activity,venue,i=>{venue=i;chooseActivity('venue')},arenaChoice))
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
  },()=>events('lan'),driverById(driver.id),{head:head(tr('Multiplayer','Fjölspilun'),'',menuPicture('lan',true)),footer},
    handicapOf(handicaps,driver.id),step=>saveHandicaps(withHandicap(handicaps,driver.id,step)))
  lastInput='';refreshHints()
  cleanup=()=>{lobby?.dispose();lobby=undefined}
}

const seatMemory=new StorySeatMemory()
const eventsBook=new SagaBook()
const driven=()=>[...eventsBook.completed,...completedRungs()]
const fieldCues=new Set<import('./scene-sound').HeldCue>()
let missionBeats:MissionBeats|undefined
let excursion:Excursion|undefined
// The missions, each in a folder of its own (src/missions).
let mission:MissionCard|undefined
const missionBook=new MissionBook()
const album=new Album()
// A photograph that cannot be drawn is no photograph: the card keeps its own picture.
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.className==='album-print')e.target.remove()},true)
const journey=new ValleyJournal(atlasIds,undefined,id=>sagaCar.light(id))
const played=new Played(undefined,[missionBook.last&&'mission-'+missionBook.last,journey.card])
sagaCar.restore(trail().done)
let seats=seatMemory.read(driver)
let crew:StoryControls|undefined
let seatHud:StorySeatHud|undefined
let familyField:FamilyField|undefined
/** TF-LÓA and her crew, in every field where somebody drives (src/rescue-show.ts). */
let coastGuard:Watch|undefined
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
  runActivity(target,true,{travelling:true})
}
function setupStory(active='story-continue') {
  render('story-setup',cover+head(tr('Who’s driving?', 'Hver keyrir?'))+
    storySetup(seats,true,driver.style)+`<footer>${footer}</footer>`,active)
}
function enterStory() {
  seats=seatMemory.read(driver)
  seats.players=party?.mode==='story'?party.players:1
  swapped=false
  setupStory()
}
// The saga's lit trail: what is done, what comes next, and which lever waits.
function trail() {
  const {completed}=readStory()
  return sagaPath(completed,journey.stamps(completed.length),neon.lit,driven())
}
// The shelf and the map are two sides of one screen. What has been played ends
// on the side it was begun from, on the card or the pin of it.
let storyView:'shelf'|'map'='shelf'
let shelfAt:string|undefined
let shelfStage:ShelfStage|undefined
/** What they have just finished. Its photograph falls into place the next time the shelf is seen. */
let landed:string|undefined
/** The card he turned over from, and the pin he came to. */
let turned:{card:string,pin?:string}|undefined
const sideTitle=()=>storyView==='map'?tr('Valley map','Kort af Sandinum'):backTitle()
const sideIcon=()=>storyView==='map'?MapIcon:LayoutGrid
function shelfState():ShelfState {
  const lights=readChristmas(), {completed,checkpoints}=readStoryJournal()
  if(lights.completed)journey.finish('christmas',lights.best)
  tellBook(missionBook)
  tellShed(missionBook)
  tellAlbum(journey)
  return {completed,checkpoints,stamps:journey.stamps(completed.length),halfway:halfway(),stop:christmasStop(),
    book:missionBook,lit:neon.lit,path:trail(),album}
}
/** Every adventure in one place. at: the card they come from. door: one of the buttons of the top bar. */
function shelf(at?:string,door?:string) {
  leaveRace()
  storyView='shelf'
  const state=shelfState(), cards=shelfCards(state), {card,step,sign}=offered(cards,state.path)
  const there=(act?:string)=>cards.some(c=>c.act===act)?act:undefined
  const known=there(at), stepping=!!step&&!known&&!door
  const current=known??card??there(shelfAt)??there(journey.card)??there(journey.last==='year'?'mission-'+missionBook.last:'atlas-'+journey.last)??'story-'+bookPage(state.completed,undefined,undefined,neon.lit)
  shelfAt=current
  const flipped=turning
  render('shelf',cover+shelfPage({cards,current,stepping,step,sign,next:card,landed,doors:ladderEntry()+bioEntry(readSeen())}),door??(stepping?step.act:current))
  landed=undefined
  const stage=shelfStage=mountShelf(ui,menuMotion,!flipped)
  cleanup=()=>{
    shelfAt=stage.current
    stage.dispose()
    if(shelfStage===stage)shelfStage=undefined
  }
}
/** The card of what is being played, or was. A drive, a lever and a duel have none. */
const playedCard=()=>mission?'mission-'+mission.id:field instanceof ValleyDrive||field instanceof NeonScene||excursion||challenge?undefined:
  journey.last==='year'?'story-'+storyIndex:'atlas-'+journey.last
function sagaSide(card?:string) {
  if(storyView==='map')valley(card?.startsWith('story-')?'year':atlasIds.find(id=>card==='atlas-'+id))
  else shelf(card)
}
const inFocus=()=>ui.querySelector<SVGElement>('.sh-card[aria-current=true] .sh-face>svg,.sh-step[aria-current=true] .sh-switch>svg,.sa-pin[aria-current=true] .sa-seal>svg,.sa-lever[aria-current=true] svg')
function nameDrawing() {
  const picture=inFocus(), on=picture?.closest<HTMLElement>('button')?.dataset
  if(picture&&on)picture.dataset.share='adv-'+(on.card??on.marker??on.act)
}
/** The page of the book where the story goes on. */
function bookCard() {
  const {completed,active}=readStoryJournal()
  return 'story-'+bookPage(completed,active?.id,trail().next,neon.lit)
}
/** Who opens the book gets the page of today. Who drove to Brekka from the shelf gets the chapter he chose there. */
function openBook() {
  if(screen!=='story-atlas') {shelf(storyView==='shelf'?shelfAt:bookCard());return}
  nameDrawing()
  turning=true
  shelf(bookCard())
  nameDrawing()
}
function turnOver() {
  nameDrawing()
  turning=true
  if(screen==='shelf') {
    const step=ui.querySelector<HTMLElement>('.sh-step[aria-current=true]'), card=shelfStage?.current??''
    valley(step?undefined:card.startsWith('story-')?'year':atlasIds.find(id=>card==='atlas-'+id))
    turned={card:step?'':card,pin:(document.activeElement as HTMLElement|null)?.dataset.act}
  } else {
    const pin=leverChosen(ui)?ui.querySelector<HTMLElement>('.sa-lever')?.dataset.act:'atlas-'+selectedAtlasId(ui)
    shelf(turned&&turned.pin===pin?turned.card:pin==='atlas-year'?bookCard():pin)
  }
  nameDrawing()
}
// The map opens on the trail's next step, so one press always goes on.
function valley(active?:AtlasId,fresh?:NeonPlace) {
  leaveRace()
  storyView='map'
  turned=undefined
  const state=shelfState(), cards=shelfCards(state), count=state.completed.length
  const {path}=state,{next,lever}=path
  const pin=active??(next&&isMission(next)?missionPin(next):journey.last)
  const event=next&&!isMission(next)
  const pulls=!active&&(!!lever||!!event)
  render('story-atlas',storyAtlas(pulls?'lever':pin,state.stamps,count,path,fresh,tallyOf(cards),cards),pulls?(event?'saga-next':'lever-'+lever):'atlas-'+pin)
  const detach=mountStoryAtlas(ui,true)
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
  if(id==='year') openBook()
  else beforeStep(id,sagaOpening=>runActivity(id,resume,{sagaOpening}),resume)
}
const pullLever=(place:NeonPlace)=>runActivity('year',false,{lever:place})
// On along the trail, from a finish card or the map.
function continueSaga() {
  const {next}=trail()
  if(!next){sagaSide();return}
  if(!isMission(next)) {beforeStep(next,sagaOpening=>startEvent(next,sagaOpening));return}
  const page=storyIndexOf(next)
  if(page>=0)runChapter(page)
  else special(missionPin(next))
}
// Every finish card goes on to the trail's next job, or to the lever.
function offerOnward() {
  announceReady()
  const path=trail(),button=onward(path),menu=ui.querySelector('nav.menu')
  if(!button||!menu)return
  if(path.next&&!path.lever&&storyIndexOf(path.next)===storyIndex+1)menu.querySelector('[data-act="story-next"]')?.remove()
  menu.insertAdjacentHTML('afterbegin',button.html)
  focus(button.act)
}
function spokenLineEnded() {
  if(screen==='field' && familyField)lineEnded(familyField)
}
function runMission(id:string,resume=true,part=0) {
  const card=missionById(id)
  // It stands on the shelf alone, wherever it was begun.
  storyView='shelf'
  if(card)runActivity('year',resume,{mission:card,part})
  else shelf()
}
function retryEpisode() {
  // Whoever is in a later part begins that part again, also while its ending runs. From the last page it is the whole of it.
  if(mission) {
    const {later}=mission, now=familyField as MissionField|undefined, part=(screen==='field-pause'?now?.playing:undefined)??now?.reached??0
    runMission(mission.id,false,later&&part>=later?later:0)
    return
  }
  if(excursion) {playDrive(excursion);return}
  if(field instanceof ValleyDrive) {driveTo(journey.last);return}
  if(field instanceof NeonScene) {pullLever(field.place);return}
  if(journey.last==='year')runChapter(storyIndex,false)
  else special(journey.last,false)
}
function storyMenu() {
  if(screen==='garage')shelf(shelfAt,'garage')
  else if(field instanceof ValleyDrive&&(storyView==='map'||journey.last!=='year'))sagaSide('atlas-'+journey.last)
  else if(field instanceof ValleyDrive)shelf(shelfAt)
  else sagaSide(playedCard())
}
// The board and the chapter trail share this launcher. Keep the chosen car,
// the family's Cup and the ordinary time-trial records out of story duels.
let challenge:RivalRun|undefined
function showLadder(selected=nextRung(readLadder()),earned?:Rung) {
  leaveRace()
  render('ladder',cover+head(boardTitle())+ladderScreen(readLadder(),selected,earned)+`<footer>${footer}</footer>`,'rival-'+selected)
  mountLadder(ui)
}
const trailDuels=new WeakSet<RivalRun>()
function launchRival(n:Rung,alongTrail=false) {
  const run=new RivalRun(n)
  if(alongTrail)trailDuels.add(run)
  const reel=rivalReel(ladder[n].drivers[0]??'outline',false,!!readLadder()[n])
  runActivity('year',true,{run,film:{reel,after:()=>{
    raceRival(run)
    if(alongTrail)new SagaBeats().fire({mission:ladder[n].step,moment:'intro',step:0,say})
  }}})
}
function raceRival(run:RivalRun) {
  if(run.rung===5) {runActivity('year',true,{run});return}
  leaveRace()
  challenge=run
  crew=new StoryControls(input,seats.first,seats.players===2,seating)
  if(swapped && crew.coop)crew.swap()
  unfocusedWhileLoading=false
  render('loading',loadingShow({title:run.track.title,course:run.track.id,light:run.sky.light,winter:run.sky.winter,laps:run.track.laps,
    seats:[{driver:crew.driver,name:driverById(crew.driver).name,car:run.car,paint:run.car.paint,plate:seats.plate}],spoken:rivalName(run.rung)+' · '+run.track.title}))
  void openShow(ui,menuMotion).then(()=>{
    if(screen==='loading' && challenge===run)grid(false,0)
  })
}
function awardRival(run:RivalRun,won:boolean) {
  // Save at the line, before a skip, quit or interruption in the reply.
  const n=run.rung, rival=ladder[n].drivers[0]
  finishRung(n,won)
  audio.ui('success')
  const after=()=>{
    if(!trailDuels.has(run)) {showLadder(n,n);return}
    sagaSide()
    new SagaBeats().fire({mission:ladder[n].step,moment:'outro',step:0,say})
    announceReady()
  }
  if(!rival) {after();return}
  runActivity('year',true,{run,film:{reel:rivalReel(rival,true),after}})
}
// Bíó: the films this family has seen, from the shelf.
function filmHouse(active='') {
  leaveRace()
  const seen=readSeen()
  render('films',cover+head(bioTitle())+bioPage(seen)+`<footer>${footer}</footer>`,active||'film-'+(reels.find(r=>seen.includes(r.id))?.id??''))
}
// A reel on the screen and what follows it: its chapter, or the film house.
type Showing={reel:Reel,after():void,story?:boolean}
/** won: its mark on the trail, written as soon as its end is seen. after: the way on. */
type Excursion={id:SagaEvent|'prologue'|'follow',drive:SagaDrive,won?():void,after():void}
// For a check that is about the drive: its chapters open without their films.
const withFilms=motionQuery.get('films')!=='0'
const say=(cue:string,radio?:boolean,wait?:number)=>{
  if(storyVoiceClips[cue])audio.sagaCue(cue,radio,wait,plateWords[cue]?()=>sagaPlate.open(cue,radio):undefined)
}
const chapterId=(n:number)=>'s'+String(n+1).padStart(2,'0')
function showSaga(id:string,after:(played?:string)=>void) {
  const reel=withFilms&&reels.find(r=>r.id===id&&r.at==='standalone')
  if(reel)runActivity('year',true,{film:{reel,after:()=>after(id),story:true}})
  else after()
}
// The order belongs to the trail. A replay from elsewhere stays a short
// visit and never opens a later chapter out of sequence.
function beforeStep(id:SagaStep,play:(sagaOpening?:string)=>void,resume=true) {
  const n=chapterOf(id)
  if(!resume||n<0||trail().next!==id) {play();return}
  const open=chapterId(n)+'-open'
  const scene=id==='rung-7'||id==='rung-5'||id==='rung-3'?chapterId(n)+'-garage':
    id==='road-624'?'s10-pipur':undefined
  const begin=(played?:string)=>scene&&!readSeen().includes(scene)?showSaga(scene,()=>play()):play(played)
  if(!readSeen().includes(open))showSaga(open,begin)
  else begin()
}
let lastReady:NeonPlace|undefined
function announceReady() {
  const {lever}=trail()
  if(!lever||lever===lastReady)return
  lastReady=lever
  readyCall(lever,say)
}
function afterLight(place:NeonPlace,shown=false) {
  if(place==='bridge') {
    // They have driven the tenth page's own road to Sæból: its sticker, and the car's last lamp.
    finishPage(tenthPage)
    sagaCar.light(tenthPage)
    awardStory(readStory().completed.length)
  }
  const end=()=>{
    valley(undefined,place)
    new SagaBeats().fire({mission:place,moment:'lit',step:0,say})
    announceReady()
  }
  if(shown)end()
  else showSaga(place==='alfadalur'?'s07-hver-er-tha':chapterId(sagaChapters.findIndex(c=>c.place===place))+'-end',end)
}
function playDrive(ride:Excursion,sagaOpening?:string) {runActivity('year',true,{ride,sagaOpening})}
function startEvent(id:SagaEvent,sagaOpening?:string) {
  const drive=sagaDrives[id]
  if(drive==='duel') {
    const n=rungs.find(r=>ladder[r].step===id)
    if(n) {launchRival(n,true);return}
  }
  if(!drive||drive==='duel') {sagaSide();return}
  playDrive({id,drive,won:()=>eventsBook.finish(id),after(){
    eventsBook.finish(id)
    const done=()=>{sagaSide();announceReady()}
    if(id==='trap-a')showSaga('s07-plan-a',done)
    else if(id==='trap-b')showSaga('s07-hver-ertu',()=>{
      const cellar=()=>showSaga('s07-kjallarinn',()=>pullLever('alfadalur'))
      if(follow)playDrive({id:'follow',drive:follow,after:cellar})
      else cellar()
    })
    else if(id==='road-624') {
      if(bridgeReady(neon.lit))neon.light('bridge')
      afterLight('bridge')
    } else done()
  }},sagaOpening)
}
function runChapter(index:number,resume=true) {
  if(!storyBook[index]) return
  storyIndex=index
  journey.visit('year')
  const {id}=storyBook[index], reel=reelFor(id,'before')
  if(reel && withFilms && resume && trail().next===id && !readStoryJournal().checkpoints[id]) {
    // Only the older two-film reel ends on a card. Myrkrið hands the car
    // straight to the player, including when they skip to its final frame.
    const start=(sagaOpening?:string)=>runActivity('year',true,sagaOpening?{sagaOpening}:
      {curtain:restingCard(reel.films.at(-1)!.scene.shots.at(-1)!.card)})
    runActivity('year',true,{film:{reel,story:true,after:()=>{
      if(id==='sheep'&&prologue)playDrive({id:'prologue',drive:prologue,after:()=>showSaga('s01-myrkrid',start)})
      else start()
    }}})
  } else beforeStep(id,sagaOpening=>runActivity('year',resume,{sagaOpening}),resume&&!readStoryJournal().checkpoints[id])
}
type ActivityOptions={travelling?:boolean,film?:Showing,curtain?:string,run?:RivalRun,lever?:NeonPlace,ride?:Excursion,sagaOpening?:string,mission?:MissionCard,/** The part of the mission it begins with. */ part?:number}
function runActivity(episode?:AtlasId,resume=true,options:ActivityOptions={}) {
  const {travelling=false,film,curtain,run,lever,ride,sagaOpening,mission:card}=options
  unfocusedWhileLoading=false
  // Three cuts in one continuous play. Keep the same seat assignments,
  // pedals and race mix. Replace the set and draw before the next paint.
  const previous=field instanceof SceneField?field:undefined
  const sagaHandoff=sagaOpening==='s01-myrkrid'&&previous?.scene.id===sagaOpening?previous.handoff:undefined
  const matchCut=screen==='field' && (ride?.id==='prologue' && previous?.scene.id==='i-fyrra' ||
    film?.reel.id==='s01-myrkrid' && excursion?.id==='prologue' || !!sagaHandoff)
  leaveRace(false,matchCut)
  challenge=run
  excursion=ride
  mission=card
  const visit=card?{car:card.car,light:graphicsOf(p).shader==='high'?card.light:card.lightBelow??card.light,winter:card.winter,title:card.title()}:ride?{car:ride.drive.car,title:ride.drive.title(),...worldLight({light:ride.drive.light,winter:!!ride.drive.winter})}:lever?{...leverWorld(lever),title:neonSite(lever)}:travelling?{...adventure(episode!,storyIndex),car:'cx30',title:tr('Drive through the valley','Ekið um Sandinn')}:
    film?{car:film.reel.films[0].scene.handoff.vehicle,title:reelTitle(film.reel),...reelWorld(film.reel)}:
    run?{car:run.car.id,winter:false,light:'sunset' as const,title:fjaran.name}:
    episode?adventure(episode,storyIndex):undefined
  const flying=!travelling && !lever && (episode==='plane'||episode==='heli'||episode==='haywing')?episode:undefined
  const vehicle=visit?cars.find(c=>c.id===visit.car)!:car
  const winter=visit?.winter??p.winter
  applyDriverPlate(vehicle.id,episode?seats.plate:driver.plate,driver.style)
  const t=card?.track??ride?.drive.track??(run?run.track:episode?road624:activityTrack()), token=++opening
  const light=visit?.light??(link?'day':activity==='roam'?p.roamLight:p.light)
  const page=episode==='year'&&!travelling&&!film&&!run&&!lever&&!ride&&!card?storyBook[storyIndex].id:undefined
  if(!matchCut)render('loading',curtain??(film?restingCard():undefined)??loadingShow({title:visit?.title??(activity==='roam'?'Brekka':t.name),course:!visit&&activity==='circuit'?t.id:undefined,light,winter,
    // Nobody drives to a flight, nor to these: the card's machine would stand over the first picture of theirs, and roll into the river.
    seats:flying||card?.rolls===false||episode==='plough'||episode==='quad'||episode==='six'||episode==='sled'||
      // The page's racing motorbike would stand over Jói and Aron beside the sled they ride.
      page==='snowmobile'||episode==='fishing'&&!travelling?[]:[{driver:episode?seats.first:driver.id,car:vehicle,paint:episode?vehicle.paint:undefined,
      plate:episode?seats.plate:driver.plate,style:driver.style}],
    spoken:(visit?sagaTitle():activities[activity])+' · '+(visit?.title??t.name)}))
  if(!matchCut)void openShow(ui,menuMotion)
  const start=async()=>{
    if(screen!==(matchCut?'field':'loading')||token!==opening) return
    try {
      const selected=page?pageFilms(page,{enabled:withFilms,resume,checkpoint:!!readStoryJournal().checkpoints[page],
        next:trail().next,seen:readSeen()}):{}
      // Warm the second strip with the first, or when restarting the lap.
      // No decoder yields between the last gate and the blackout.
      const ahead=prologue && (film?.story && film.reel.id==='i-fyrra' || ride?.id==='prologue')
        ?reels.find(r=>r.id==='s01-myrkrid')?.films:undefined
      const queue=film?.reel.films??[selected.opening,selected.ending].flatMap(f=>f?[f]:[])
      // The last film cuts straight into the first chapter: its medal is drawn now.
      if(ahead&&!matchCut)await medalDrawing(housePicture(undefined,'year','sheep'))
      for(const {scene,bed,room} of matchCut?[]:[...queue,...ahead??[]]) {
        await audio.prepareScene(sceneCues(scene),bed,scene.total,room)
        if(screen!=='loading'||token!==opening)return
      }
      // Warm the debris world behind the town's loading card, including
      // when both player and mode are confirmed before its module arrives.
      if(!episode && activity==='arena' && arenaLayout(arenaChoice,!!link)==='town') {
        await startDebrisPhysics()
        if(screen!=='loading'||token!==opening)return
      }
      const job=await card?.load()
      if(episode==='roadworks')await rockPhysics()
      // The trip opens on the gravel of the bank: the loading page waits for it.
      if(episode==='fishing'&&!travelling)await openStage().dressed()
      if(episode&&!matchCut&&!film&&!travelling)await medalDrawing(housePicture(card,episode,page))
      if(screen!==(matchCut?'field':'loading')||token!==opening)return
      stage = openStage()
      course=undefined
      render('field',fieldControls())
      telemetry.hidden=false
      if(episode) {
        if(!crew) {
          crew=new StoryControls(input,seats.first,seats.players===2,seating)
          if(swapped && crew.coop)crew.swap()
        }
        sagaHorn=episode==='roadworks'?'tractor':hornVoice(vehicle.id,!!flying)
      }
      roadReset=false
      // The lamp under the helicopter is a real one: its light falls on the land.
      if(flying==='heli')lampField.wanted=true
      const brought=brings(episode,travelling)
      // All of a round share one lens, and each car lights its own way.
      lampField.everybody=!episode&&activity==='arena'
      const world=stage.field(t,light,!episode&&(activity==='arena'||activity==='circuit'),winter,brought)
      const motor=flying || (!episode && activity==='circuit') ? undefined : fieldMotor(audio,t,vehicle,p.tunes[vehicle.id],winter)
      const ctx:FieldContext&{brings:string|undefined}={
        root:world,hud:telemetry,track:t,light,winter,brings:brought,sagaHandoff,sagaOpening:selected.opening?.scene.id??sagaOpening,car:vehicle,lan:link,motion:p.motion,portrait:driver.id,
        tune:c=>run?makeTune(c):p.tunes[c.id],ground:drivingSurface(t),
        driverHero:()=>crew?.driver??seats.first,
        heroPedals:()=>crew?.heroPedals??{aron:0,joi:0},
        second:()=>crew?.second,
        weather:(shower,seconds)=>{
          if(seconds)stage!.turnWeather(shower,seconds)
          else stage!.beginWeather(shower)
          audio.weather(shower>.3,winter,shower>.3?'rain':'day')
        },
        expose:k=>expose(k),
        onTrail:!film&&!lever&&!run&&!travelling&&!card&&!!episode&&trail().next===(ride?.id??page??episode),
        prepareCue:(name,at)=>audio.prepareCue(name,at),
        sceneCue:(name,at)=>{
          const cue=audio.sceneCue(name,at)
          if(cue) {fieldCues.add(cue);void cue.done.then(()=>fieldCues.delete(cue))}
          return cue
        },
        film:(cues,bed,seconds,room)=>audio.playScene(cues,bed,seconds,room),
        itemHeld:()=>crew?.itemHeld??false,
        chime:(frequency,after)=>audio.chime(frequency,'bell',after),
        horn:voice=>audio.horn(voice),
        hint:(action,seat)=>crew?crew.label(action,seat):input.bindingLabel(input.device==='Keyboard'?'keyboard':input.devices.some(d=>d.standard&&d.label===input.device)?'controller':'wheel',action,true).split(' / ')[0] || actionLabel[action],
        prepareVehicle:model=>stage!.prepareVehicle(model),
        prepareCraft:root=>stage!.prepareCraft(root),
        dugUp:node=>stage!.dugUp(node),
        flightCue:name=>audio.flightCue(name),
        soundKit:(name,make)=>audio.soundKit(name,make),
        breath:seconds=>audio.breath(seconds),
        wasd:()=>crew?.wasd,
        say,
        trick:(kind,level,pan)=>audio.trick(kind,level,pan),
        submerge:on=>audio.submerge(on),
        roof:over=>audio.roof(over),
        townSound:(kind,level,pan)=>audio.town(kind,level,pan),
        impact:(kind,intensity,position,mix)=>{audio.playImpact(kind,intensity,position,mix)},
        itemCue:cue=>audio.itemCue(cue),
        grid:n=>stage!.fieldLights(n),draw:(...args)=>stage!.drawField(...args),lens:()=>stage!.view,
        engine:(dt,r)=>{audio.update(dt,r);if(screen==='field')input.feedback(r,p.motion)},motor:flying?audio.flightMotor(flying):motor,
        parkMotor:()=>audio.parkMotor(),
        works:()=>audio.worksKit(),rescueRotor:()=>audio.rescueRotor(),
        kitchen:()=>audio.kitchenKit(),
        stand:things=>stage!.stand(things),
        tread:(things,dt)=>stage!.tread(things,dt),
        press:(...foot)=>stage!.press(...foot),
        pedals:()=>crew?.pedals,seats:()=>crew?.hands,mist:()=>stage!.mist(t,light,winter),bare:earth=>stage!.bare(earth),clearBales:(x,z,r)=>stage!.clearBales(x,z,r),neonCue:(cue,place)=>audio.neonCue(cue,place),
        end:(summary,score,seats)=>{
          if(token!==opening)return
          // An excursion is a step on the trail and goes on to its next film by itself.
          if(ctx.kit&&!excursion&&screen==='field')ctx.kit.finish(summary,score)
          else finishField(summary,score,seats)
        }
      }
      if(episode && !film && !lever && !run && (!ride || ride.id!=='prologue')) {
        const mine=token
        kit=ctx.kit=new MissionKit(ctx,kitHouse({card,id:episode,page,travelling,ride:!!ride,winter,
          title:visit?.title??'',errand:ride?.drive.errand(),pair:seats.players===2,filmed:!!selected.opening||!!sagaHandoff||!!sagaOpening,stage,audio,album,
          won:score=>{if(token===mine)saveWin(score)},
          finished:(summary,score)=>{if(token===mine)finishField(summary,score)}}))
        ctx.draw=kit.draw
      }
      // Before openCrash, and so nearer to the stage: what a crash does to the car is done before the helicopter has her.
      coastGuard=standBy(ctx)
      // Whatever stands in the valley answers a car that runs into it.
      if(!flying&&!film&&!lever)openCrash(ctx,()=>audio.crashBus(),!travelling&&!episode&&activity==='roam')
      if(episode) {
        const confirm=()=>input.navLabel('confirm')
        if(card&&job) {
          missionBook.visit(card.id)
          circuitChanges(ctx,stage,audio,()=>opening===token&&mission===card)
          // Told before it begins, so that only that part is built. A damaged save that names one beyond the last begins at the beginning.
          const part=options.part||(resume?missionBook.part(card.id,card.parts):0), begun=job.begin(ctx,resume,confirm,part)
          if(part)begun.skipTo?.(part)
          else missionBook.reach(card.id,0)
          familyField=begun
        } else if(ride) {
          circuitChanges(ctx,stage,audio,()=>opening===token&&excursion===ride)
          familyField=ride.drive.build(ctx)
        } else if(travelling) {
          const arrive=(id:AtlasId)=>queueMicrotask(()=>{
            if(token!==opening || screen!=='field' || !(field instanceof ValleyDrive))return
            previousSite=id
            special(id)
          })
          porchBoard(ctx)
          familyField=new ValleyDrive(ctx,episode,previousSite,journey.stamps(readStory().completed.length),arrive)
          journey.visit(episode)
        } else if(film) {
          familyField=new SceneField(ctx,film.reel.films,film.reel.chapter,()=>queueMicrotask(()=>{if(token===opening)film.after()}),
            film.story?(id,t)=>sceneProgress(id,t,neon):undefined)
        } else if(lever) {
          const great=lever==='gudnabud'&&withFilms&&reels.some(r=>r.id==='s09-end')
          familyField=new NeonScene(ctx,lever,great?()=>queueMicrotask(()=>{
            if(token===opening)showSaga('s09-end',()=>afterLight(lever,true))
          }):undefined)
        } else if(run) {
          const end=(_text:string,score=0)=>queueMicrotask(()=>{
            if(token===opening && challenge===run)awardRival(run,score>=fjaran.target)
          })
          familyField=Object.assign(new Drift({...ctx,end},shellHud),{phase:'drive',advance(){},errand:tr('Drift through the gates','Driftið í gegnum hliðin')})
        } else {
          familyField=beginAdventure(episode,storyIndex,ctx,resume,confirm,selected)
          previousSite=episode
        }
        field=familyField
        const stood=film?undefined:playedCard()
        // From Home too: the shelf opens on it the next time, without a new start.
        if(stood){journey.played(stood);shelfAt=stood}
        if(stood)played.add(stood)
        kit?.begins(chapterPhase(familyField))
      } else {
        const two=activity==='arena' && arenaTwo()
        const sofa=two && !arenaSplit ? new SeatsMany(input,seating) : undefined
        if(two) arenaPair=sofa ?? new SplitControls(input,seating)
        field=activity==='arena'?new Arena(ctx,arenaLayout(arenaChoice,!!link),{pickups:arenaPickups,seats:two?2:1,sofa,
          view:arenaSplit?'split':'shared',layout:stage.fieldLayout(p.split),seatHint:(seat,action)=>arenaPair?.binding(seat,action) ?? '—',
          drawPair:(top,bottom,dt,driver,frame)=>stage!.drawFieldPair(top,bottom,dt,driver,frame)}):activity==='roam'?new FreeRoam(ctx):
          activity==='circuit'?new NetworkCircuit(ctx,raceHint):new Drift(ctx)
      }
      if(crew) seatHud=new StorySeatHud(telemetry,crew,p.motion)
      // A story Cup may already have changed course in its constructor.
      // In that case nextCircuit owns the first draw and the new motor.
      const changed=ride && ctx.motor!==motor
      if(!flying && !ride && !run && (field instanceof FreeRoam || familyField && (mission?(familyField as MissionField).recovers:field instanceof Story||recoversToRoad(familyField))))coastGuard.arm()
      else if(ride)coastGuard.quick()
      if(!changed) {
        stage.prepareField(ctx.root)
        kit?.prepare()
        audio.weather(ctx.light==='rain',ctx.winter,ctx.light,!episode&&activity==='arena')
      }
      if(flying) audio.prepareWorld(t)
      else if(field instanceof NetworkCircuit) {
        audio.prepareRace(field.view)
        audio.primeRace(field.view)
      } else {
        const rivals=field instanceof Arena ? field.game.field.filter(d=>d.slot!==(link?.slot??0)).map(d=>d.car) : []
        if(!changed)motor?.prepare(rivals)
      }
      lastTime=performance.now()
      audio.mode('race')
      // The window was left while this was loading: nothing begins behind another one.
      if(unfocusedWhileLoading) {
        unfocusedWhileLoading=false
        if(!link)pauseField()
        if(document.hidden)audio.mode('silent')
      }
      if(episode&&familyField&&!film&&!run&&!lever&&!card) {
        const id=ride?ride.id:episode==='year'?storyBook[storyIndex].id:episode
        if(id!=='prologue'&&id!=='follow')missionBeats=new MissionBeats(id,familyField,ctx,say)
      }
    } catch(e) { fail(e) }
  }
  if(matchCut)void start()
  else requestAnimationFrame(()=>requestAnimationFrame(start))
}
function fieldControls() {
  return `<button class="pause-icon" aria-label="${tr('Pause','Hlé')}" data-act="field-pause">${icon(Pause)}</button>`
}
function pauseField(active='field-resume') {
  if(!field || screen!=='field' && !shore?.open) return
  if(field instanceof Arena) field.hold()
  telemetry.hidden=true
  telemetry.removeAttribute('data-transmitting')
  telemetry.removeAttribute('data-horn')
  audio.mode('pause')
  const story=field instanceof Story?field.story:undefined
  story?.cancelPenCall()
  const replay=story?.replayId
  const again=field instanceof SceneField
    ? {id:'film-skip',name:tr('Skip the film','Sleppa myndinni'),icon:SkipForward} as const
    : challenge?{id:'restart',name:tr('Retry','Reyna aftur'),icon:RotateCcw} as const
    : familyField
    ? {id:'story-retry',name:field instanceof ValleyDrive || excursion?tr('Restart drive','Hefja akstur aftur'):field instanceof NeonScene?tr('Start over','Byrja aftur'):tr('Restart chapter','Byrja kafla aftur'),icon:replay?SkipBack:RotateCcw} as const
    : link?undefined:{id:'play-field',name:activity==='roam'?tr('Back to Brekka','Aftur á Brekku'):tr('Retry','Reyna aftur'),icon:RotateCcw} as const
  const road=!!familyField&&(mission?(familyField as MissionField).recovers:recoversToRoad(familyField))
  const leave=challenge?{id:'ladder',name:boardTitle(),icon:Flag} as const:familyField?{id:'story-menu',name:sideTitle(),icon:sideIcon()} as const
    :{id:'field-exit',name:link?tr('Leave room','Fara úr herbergi'):tr('Event menu','Velja leik'),icon:ArrowLeft} as const
  // What there is to do, in words for whoever reads: on the glass it is pictures and a voice.
  const errand=familyField&&!story?.game?pauseErrand(familyField,kit?.house):''
  if(shore) {
    const waiting=nobodysCar()
    if(waiting&&!shore.page?.waits)active='field-resume'
    const fresh=ashore('field-pause',shoreline.fieldPause({p,waiting,room:!!link,crew:!!crew?.coop&&!(field instanceof NeonScene)&&!(mission&&(familyField as MissionField).keepsSeats),
      split:field instanceof Arena&&!!arenaPair&&arenaSplit,skipLap:excursion?.id==='prologue',road:!!road,skipParty:!!kit?.party?.skippable,
      again,page:replay?{title:story?.game?.play.title}:undefined,leave,say:errand||story?.game?.play.title,
      seats:arenaPair?seatsAt(arenaPair,seatColours):crewSeats()}),active)
    // The page of the book that was open lies on the sea beside the menu.
    if(fresh && story?.game)pausedPage(ui,telemetry,story.game)
    return
  }
  const retry=again?control(again.id,again.name,again.icon):''
  render('field-pause',`<section class="overlay"><h2>${link?tr('Still racing','Keppnin heldur áfram'):tr('Paused','Hlé')}</h2>
    <nav class="menu">${control('field-resume',tr('Resume','Halda áfram'),Play)}
    ${crew?.coop&&!(field instanceof NeonScene)&&!(mission&&(familyField as MissionField).keepsSeats)?control('story-swap',tr('Swap roles','Skipta um hlutverk'),Users):''}
    ${excursion?.id==='prologue'?control('story-skip-lap',tr('Skip the lap','Sleppa hringnum'),SkipForward):''}
    ${road?control('story-road',tr('Back on the road','Aftur á veginn'),Route):''}
    ${kit?.party?.skippable?control('party-skip',tr('Skip to the end','Sleppa þessu'),SkipForward):''}
    ${replay?storyPageReplay(story?.game,replay):retry}
    ${control(leave.id,leave.name,leave.icon)}
    ${replay?retry:''}
    ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav>${arenaPair?'<div class="split-guide">'+'<div></div>'.repeat(arenaPair.devices.length)+'</div>':''}</section>`,'field-resume')
  if(errand) {
    const words=document.createElement('p')
    words.className='field-errand'
    words.textContent=errand
    ui.querySelector('.overlay h2')?.after(words)
  }
  if(story?.game)pausedPage(ui,telemetry,story.game)
  if(arenaPair) seatGuide(arenaPair,seatColours)
}
function confirmStoryReset(page:boolean) {
  if(shore) {
    ashore('field-pause',shoreline.storyResetPage(page),'field-resume')
    if(!page)pausedChapter(ui,storyIndex)
    else if(field instanceof Story && field.story.game)pausedPage(ui,telemetry,field.story.game)
    return
  }
  const action=page?control('story-confirm-page',tr('Start game over','Byrja leik aftur'),RotateCcw)
    :control('story-confirm-chapter',tr('Restart chapter','Byrja kafla aftur'),SkipBack)
  render('field-pause',`<section class="overlay story-confirm">
    <h2>${page?tr('Start over?','Byrja aftur?'):tr('Whole chapter?','Allur kaflinn?')}</h2>
    <nav class="menu">${control('field-resume',tr('Keep playing','Spila áfram'),Play)}${action}</nav></section>`,'field-resume')
  if(!page)pausedChapter(ui,storyIndex)
  else if(field instanceof Story && field.story.game)pausedPage(ui,telemetry,field.story.game)
}
// The save belongs to the moment it is won, not to the end of the celebration.
function saveWin(score?:number) {
  // A drive on the trail has its mark there, and nothing of the map.
  if(excursion) {excursion.won?.();return}
  missionBeats?.finish()
  if(mission)missionBook.finish(mission.id,score)
  else if(!(field instanceof Story))journey.finish(journey.last,score)
}
function finishField(summary:string,score?:number,seats?:readonly FieldSeatResult[]) {
  if(screen!=='field' && screen!=='field-pause') return
  landed=familyField?playedCard():undefined
  // The win was written when it was won. What found no room then may have it now.
  missionBook.retry()
  journey.retry()
  if(kit?.winning) {
    // The world lives on behind it.
    audio.storyHost(undefined)
    // A mission with no other beside it leads back to the trail of the story.
    const path=trail(), next=onward(path)
    render('field-finish',winCard({mission,toMap:storyView==='map',title:winTitle(mission,summary,familyField?.heading,field instanceof Story?storyBook[storyIndex].title:adventure(journey.last,storyIndex).title),
      book:missionBook,again:kit.party?.throws,next:next&&{act:next.act,step:path.next,lever:path.lever}}),'')
    if(!mission?.quiet)announceReady()
    focus(mission?.quiet?'home':kit.party?.thrownAgain?'party-again':ui.querySelector<HTMLElement>('.win-next')?.dataset.act??'story-menu')
    if(field instanceof Story)awardStory(readStory().completed.length)
    return
  }
  missionBeats?.finish()
  if(excursion) {
    const ride=excursion
    queueMicrotask(()=>{if(ride===excursion)ride.after()})
    return
  }
  if(field instanceof NeonScene) {
    // The lit sign is the prize. It glows on the map the family returns to.
    const scene=field
    queueMicrotask(()=>{if(field===scene)afterLight(scene.place)})
    return
  }
  telemetry.hidden=true
  audio.mode('finish')
  if(mission) {
    missionBook.finish(mission.id,score)
    render('field-finish',`<section class="overlay family-reward"><div class="family-cup">${missionPicture(mission)}${icon(Trophy)}</div>
      <h2>${mission.title()}</h2><p class="field-summary"></p><nav class="menu">
      ${control('story-menu',sideTitle(),sideIcon())}
      ${control('story-retry',tr('Play again','Spila aftur'),RotateCcw)}
      ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav></section>`,'story-menu')
    ui.querySelector('.field-summary')!.textContent=summary
    audio.ui('success')
    return
  }
  if(field instanceof Story) {
    const page=storyBook[storyIndex+1],next=!!page&&pageOpen(page.id,readStory().completed,neon.lit)
    render('field-finish',storyResult(storyIndex,next,sideTitle()),next?'story-next':'story-menu')
    offerOnward()
    awardStory(readStory().completed.length)
    return
  }
  if(familyField) {
    audio.storyHost(undefined)
    journey.finish(journey.last,score)
    if(field instanceof Christmas) {
      render('field-finish',christmasResult(field.drive.score,p.motion,sideTitle()),'story-menu')
    } else if(field instanceof Roadworks) {
      render('field-finish',roadworksResult(sideTitle()),'story-menu')
    } else {
      render('field-finish',`<section class="overlay family-reward"><div class="family-cup">${atlasPicture(journey.last)}${icon(Trophy)}</div>
        <h2>${winTitle(undefined,summary,familyField.heading,adventure(journey.last,storyIndex).title)}</h2>
        <p class="field-summary"></p><nav class="menu">
        ${control('story-menu',sideTitle(),sideIcon())}
        ${control('story-retry',tr('Play again','Spila aftur'),RotateCcw)}
        ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav></section>`,'story-menu')
      ui.querySelector('.field-summary')!.textContent=summary
    }
    offerOnward()
    audio.ui('success')
    return
  }
  if(activity!=='roam') awardFinish(activity)
  if(!link) {
    // Played here: the picture of the game, what it gave, and the same game again one press away.
    render('field-finish',playShow(seats?'':menuPicture(activity),activities[activity],score===undefined||seats?'':scoreText(score)+tr(' pts',' stig'),!!seats,
      nextCard('play-field',tr('Play again','Spila aftur'),activities[activity],modeFilm(activity==='circuit'?'arena':activity),icon(ChevronsRight))+
      control('field-exit',tr('Event menu','Velja leik'),ArrowLeft)+control('home',tr('Main menu','Aðalvalmynd'),Home)),'play-field')
    ui.querySelector('.field-summary')!.textContent=summary
    if(seats) seatResults(ui.querySelector('.arena-results')!,seats)
    ui.querySelector('.play-results')!.classList.toggle('arena-board',activity==='arena')
    award()
    return
  }
  render('field-finish',`<section class="overlay"><h2>${activities[activity]}</h2>
    ${seats?'<ol class="arena-results"></ol>':`<div class="time">${score!==undefined?scoreText(score)+tr(' pts',' stig'):''}</div>`}
    <p class="field-summary"${seats?' hidden':''}></p>${standingsMarkup(link)}<nav class="menu">
    ${link.host?control('lobby',tr('Back to room','Aftur í herbergið'),Users):`<p class="room-wait" data-act="room-wait" tabindex="0" role="status">${tr('Waiting for host','Bíð eftir gestgjafa')}</p>`}
    ${control('field-exit',tr('Leave room','Fara úr herbergi'),ArrowLeft)}
    ${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav></section>`,link.host?'lobby':'room-wait')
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
  if(shore?.open && link) {
    ashore('field-pause',shoreline.roomExitPage(link.host),'room-stay')
    leaveRoom={panel:ui,target}
    return
  }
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
  if(shore?.open) {
    flowDir='back'
    pauseField(leaveRoom.target)
    return
  }
  ui.replaceChildren(leaveRoom.panel)
  leaveRoom=undefined
  focus(screen==='field-pause'?'field-resume':link?.host?'lobby':'room-wait')
}

// A map and the film of its course beside it.
const withFilm=(end:()=>void)=>{
  const stop=menuMotion?followFilms(ui):undefined
  return ()=>{stop?.();end()}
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
      ${courseView(courseReel(track.id,p.light,p.winter),track.description,[[tr('Distance','Vegalengd'),distance(track)],[tr('Laps','Hringir'),passMode?1:track.laps],
        [tr('Difficulty','Þyngdarstig'),[tr('Easy','Létt'),tr('Medium','Miðlungs'),tr('Hard','Erfið')][track.difficulty-1]]],
        passMode?'':`<div class="record">${icon(circuitWon(p,track.id)?Trophy:Gauge)} ${!best&&earlier?tr('Old layout','Eldri braut'):p.assist?tr('Assisted best','Met með aðstoð'):tr('Personal best','Persónulegt met')} <strong>${clock(best?.time??earlier?.time)}</strong></div>`)}
      ${passMode?`<div class="duel-info">${icon(Users)}<div>${tr('Same vehicle and assists for both. Player 2 chases Player 1’s ghost. Fastest lap wins.','Sama farartæki og sama aðstoð. Seinni keppandi eltir draug þess fyrri. Besti tími vinnur.')}</div></div>`:`
      ${adjust('level',tr('Opponents','Mótherjar'),levelName(p.level))}`}
      ${assistControl()}
      ${conditions(p.light)}
      ${two?partyNote():''}
      ${control(begin,passMode?tr('Start player 1','Fyrri keppandi'):tr('Start race','Hefja keppni'),two?Users:Flag,'primary')}
      ${carTool('secondary')}
    </section>
    <footer>${footer}</footer>`,active)
  cleanup = withFilm(drawAtlas(ui.querySelector('canvas')!,tracks,track,t=>{
    track = t
    save()
    audio.ui('move')
    trackMap('race')
  }))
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
      ${courseView({...courseAir(track.id,p.trialLight)!,films:['mode-trial',...courseAir(track.id,p.trialLight)!.films]},track.description,
        [[tr('Distance','Vegalengd'),distance(track)],[tr('Drop','Lækkun'),'504 m'],[tr('Surface','Undirlag'),tr('Gravel','Möl')]],
        `<div class="record">${icon(Timer)} ${p.assist?tr('Assisted best','Met með aðstoð'):tr(car.model+' best','Met · '+car.model)} <strong>${clock(best ? best.splits[2]/1000 : undefined)}</strong></div>`)}
      ${adjust('goal',tr('Target','Markmið'),levelName(p.trialLevel)+' · '+target)}
      ${assistControl()}
      ${conditions(p.trialLight)}
      ${shadow?adjust('shadow',tr('Session ghost','Draugur'),showGhost?clock(shadow.time):tr('Off','Af')):''}
      ${control('race',tr('Start descent','Hefja tímatöku'),Flag,'primary')}
      ${carTool('secondary')}
    </section>
    <footer>${footer}</footer>`,active)
  cleanup = withFilm(drawDescent(ui.querySelector('canvas')!))
}
const restored = new Map<string,Tune>()

/** Lays out the choices of a row. */
function layShelf(name:string) {
  const info = ui.querySelector('.part-info')!
  const strip = ui.querySelector('.part-strip')!
  const t = current()
  info.innerHTML = rowDetail(car,t,name)
  const paint=name==='paint'||name==='accent'
  strip.classList.toggle('paint-strip',paint)
  if(isSlot(name)) {
    layStrip(strip,partStrip(car,t,name))
    strip.setAttribute('aria-label',slotNames[name])
  } else if(paint) {
    const colors=name==='accent'?liveryColors(car):[...new Set([car.paint,...palette])]
    layStrip(strip,paintStrip(name,colors,t[name]))
    strip.setAttribute('aria-label',name==='accent'?tr('Livery','Skreyting'):tr('Paint','Litur'))
  } else if(name==='car'||name==='kit'||name==='neon'||name==='bolt') {
    layStrip(strip,name==='car'?carStrip(cars,car,p.tunes):name==='kit'?kitStrip(car,t):name==='bolt'?boltStrip(t):neonStrip(t))
    strip.setAttribute('aria-label',name==='car'?tr('Vehicles','Farartæki'):name==='kit'?tr('Setup','Stilling'):name==='bolt'?tr('Lightning','Elding'):tr('Underglow','Undirlýsing'))
  } else {
    layStrip(strip,'')
    strip.removeAttribute('aria-label')
  }
}
function showPart(name:string,burst=false) {
  layShelf(name)
  const part=isSlot(name)||name==='paint'||name==='accent'||name==='kit'||name==='neon'||name==='bolt'?name:''
  stage?.inspectPart(part,burst ? .18 / buildSpec(current()).boost.drain : 0)
}

let garageToken=0, garageReady=false
// launched: the car was just sent off from home. The 3D garage is built one
// frame later, so the compositor already holds the leave when the main thread
// blocks on the scene (decision 2, "A leave into a hidden screen").
function garage(active='car',previewBoost=false,launched=false) {
  // A driver gate cancelled from a two-player start returns to the same button.
  if(active==='split-cup')active='cup-start'
  else if(active==='split-quick')active='race'
  // The workshop stands already: only what is in it changes.
  const standing = screen==='garage' && !!stage && !launched
  applyDriverPlate(car.id,driver.plate,driver.style)
  if(race) leaveRace()
  const t = current()
  const number = pad(cars.indexOf(car)+1)+' / '+pad(cars.length)
  const body = `
    ${head(tr('Garage','Hlaða'),number,menuPicture('garage',true))}
    <section class="side-panel garage-bench">
      <button class="selector" data-act="car" data-cycle="true" aria-label="${car.year} · ${car.make} ${car.model}">
        <i data-delta="-1">${icon(ChevronLeft)}</i>
        ${brandBadge(car)}<span><em>${car.make} <time>${car.year}</time></em>${car.model}</span>
        <i data-delta="1">${icon(ChevronRight)}</i>
      </button>
      ${stats(car,t)}
      <section class="garage-parts" aria-labelledby="garage-parts-heading">
        <h2 id="garage-parts-heading">${icon(Wrench)}${tuneLabel()}</h2>
        ${bodyRail(car,t)}${partRail(car,t)}
      </section>
      ${fromGarage==='shelf'?control('story-menu',tr('Back to story','Aftur í söguna'),ArrowLeft,'primary'):
        fromGarage==='cup'?(twoIn('cup')?partyNote():'')+startCupButton(restoreCup(twoIn('cup')),twoIn('cup'),true):
        fromGarage==='activity'?startActivityButton():
        (fromGarage==='map'&&twoIn('map')?partyNote():'')+control('race',passMode?tr('Start player 1','Fyrri keppandi'):isDescent(track)?tr('Start descent','Hefja tímatöku'):tr('Race ','Keppa · ')+track.name,fromGarage==='map'&&twoIn('map')?Users:Flag,'primary')}
      ${restored.has(car.id)?control('undo',tr('Undo restore','Hætta við'),Undo2,'secondary'):control('stock',tr('Restore build','Grunnstillingar'),RotateCcw,'secondary')}
    </section>
    <div class="part-info" aria-live="polite"></div><div class="part-strip" role="group"></div>`
  render('garage',body+`<div class="orbit"></div><footer>${footer}</footer>`,active)
  const token=++garageToken
    garageReady=false
  layShelf(active)
  // The strip is outside this listener. Focusing an illustrated choice with
  // the pointer must leave that same button alive until its click arrives.
  ui.querySelector('.garage-bench')!.addEventListener('focusin',e=>{
    const act=(e.target as HTMLElement).dataset.act ?? ''
    if(garageReady) showPart(act)
    else layShelf(act)
  })
  const build=()=>{
    if(screen!=='garage' || token!==garageToken) return
    try {
      stage = openStage()
      stage.showroom(car,t,true)
      garageReady=true
      showPart((document.activeElement as HTMLElement|null)?.dataset.act ?? active,previewBoost)
    } catch(e) { fail(e) }
  }
  if(launched) requestAnimationFrame(build)
  // The picture under the thumb answers first, the workshop a frame later. Whoever
  // flips on through the cars meets only the one that stays.
  else if(standing) requestAnimationFrame(()=>setTimeout(build))
  else build()
}
let valueDelta=1
// Every settings row, locked or not, names itself (decision 6.2): the book
// places its group gaps by data-row (src/settings-art.css).
const row=(name:string,html:string)=>html.replace(/^\s*<(\w+)/,(_,tag:string)=>'<'+tag+' data-row="'+name+'"')
function settings(active=shore?'master':'controls') {
  if(shore) {
    const assisted=!!race?.assisted
    const now:shoreline.RaceFacts|undefined=!race?undefined:race instanceof Training?{kind:'practice',course:trainingTrack.name,assisted}
      :race.turn?{kind:'turns',player:race.turn,assisted}:isDescent(track)?{kind:'trial',target:clock(descentTarget(race.difficulty)),assisted}
      :{kind:'race',level:cup?cupLevel(cup):levelName(race.difficulty),at:race.difficulty,assisted}
    ashore('settings',shoreline.settingsPage({p,split:!!localRace,camera:cameraChoice(),race:now}),active)
    return
  }
  const pc = (x:number)=>Math.round(x*100)+'%'
  const changed = screen==='settings'?active:undefined
  const before = changed?readValues(ui):undefined
  render('settings',`
    ${head(tr('Settings','Stillingar'),'',menuPicture('settings',true))}
    <section class="side-panel settings-book" data-slab>
    ${row('controls',control('controls',tr('Controls & calibration','Stýringar og kvörðun'),Gamepad2,'secondary'))}
    ${row('level',race instanceof Training?'<div class="locked">'+trainingTrack.name+' <b>Ástún</b></div>':race?.turn?'<div class="locked">'+tr('Pass &amp; play','Skiptast á')+' <b>'+tr('Player ','Keppandi ')+race.turn+'</b></div>':race && isDescent(track)?'<div class="locked">'+tr('Time trial','Tímataka')+' <b>'+clock(descentTarget(race.difficulty))+'</b></div>':race?'<div class="locked">'+tr('Opponents','Mótherjar')+' <b>'+(cup?cupLevel(cup):levelName(race.difficulty)).toUpperCase()+' · '+tr('In race','Í keppni')+'</b></div>':adjust('level',tr('Opponents','Mótherjar'),levelName(p.level)))}
    ${row('assist',assistControl())}
    ${localRace?row('gearbox',`<div class="locked">${tr('Transmission','Gírskipting')} <b>${tr('Automatic','Sjálfskipt')}</b></div>`):
      row('gearbox',adjust('gearbox',tr('Transmission','Gírskipting'),p.manual?tr('Manual','Beinskipt'):tr('Automatic','Sjálfskipt')))}
    ${row('camera',adjust('camera',tr('Camera','Myndavél'),cameras[cameraChoice()]))}
    ${/* t3/split-layout (shared hunk for the settings lanes): the two players' split
      screen, adjustable in a split race's pause menu too (.studio/t3/split/design.md section 6). */
      row('split-layout',adjust('split-layout',tr('Split screen','Skiptur skjár'),splitName(p.split)))}
    ${row('motion',adjust('motion',tr('Camera effects','Hreyfiáhrif'),p.motion?tr('On','Á'):tr('Off','Af')))}
    <button class="adjust" data-act="quality" data-row="quality"><span>${graphicsTitle()}</span>
      <strong>${graphicsSummary(p)}<i>${icon(ChevronRight)}</i></strong></button>
    ${race?'':row('title-season',adjust('title-season',tr('Season','Árstíð'),titleSeasonName(p.titleSeason)))}
    ${row('master',adjust('master',tr('Master volume','Hljóðstyrkur'),pc(p.master)))}
    ${row('music',adjust('music',tr('Music','Tónlist'),pc(p.music)))}
    ${row('sfx',adjust('sfx',tr('Effects','Hljóðbrellur'),pc(p.sfx)))}
    ${row('playlist',control('playlist',tr('My music','Tónlistin mín'),ListMusic,'secondary'))}
    ${race?'':row('language',adjust('language',tr('Language','Tungumál · Language'),tr('English','Íslenska')))}
    ${row('credits',control('credits',tr('Map credits','Heimildir'),MapIcon,'secondary'))}
    </section>
    <footer>${footer}</footer>`, active)
  // The changed row says which cue to play and how strongly the car answers.
  const answer=illustrateSettings(ui,{...p,camera:cameraChoice()},changed,valueDelta<0?-1:1)
  if(before && changed) {
    tweenValue(ui,before,changed,valueDelta)
    moveSlab(ui,document.activeElement,0)
    if(answer) {audio.cue(answer.cue,answer.value);world.answer(answer.answer)}
  }
}
function graphicsSettings(active='preset') {
  if(shore) {ashore('graphics',shoreline.graphicsPage(p,{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},stage?.graphicsLimits(),!!race),active);return}
  render('graphics',`${head(graphicsTitle(),'',sharedSetting('quality'))}
    ${graphicsPanel(p,adjust,stage?.graphicsLimits(),!!race)}<footer>${footer}</footer>`,active)
  mountGraphicsPreview(ui,graphicsPreset(p),valueDelta)
  cleanup=updateGraphicsSize(p,ui)
}
let musicView:ReturnType<typeof musicRoom>|undefined
function playlist() {
  if(shore) {ashore('playlist',new shoreline.MusicRoom(audio,()=>shore.again()));return}
  render('playlist',`${head(tr('My music','Tónlistin mín'),'',sharedSetting('playlist'))}
    <section id="music-room"></section><footer>${footer}</footer>`,'back')
  const room=musicView=musicRoom(ui,audio)
  cleanup=()=>{room.dispose();musicView=undefined}
}
function credits() {
  if(shore) {ashore('credits',shoreline.creditsPage());return}
  render('credits',`${head(tr('Map credits','Heimildir'),'',sharedSetting('credits'))}
    <article class="credits">
    <h2>Ingjaldssandur</h2>
    <p>${tr('Based on Icelandic survey data, local history and farm photography. The race routes include purpose-built links, widened surfaces and temporary race equipment.','Byggt á íslenskum landmælingum, staðháttum og ljósmyndum af bæjunum. Brautirnar eru breikkaðar og tengdar saman fyrir leikinn.')}</p>
    <h3>${tr('Terrain and map','Landslag og kort')}</h3>
    <p>ÍslandsDEM v1.0 and IS 50V © Náttúrufræðistofnun, CC BY 4.0. ${tr('Cropped, projected and resampled. Roads from Vegagerðin. Address points from HMS Staðfangaskrá.','Gögn skorin til, vörpuð og endurreiknuð. Vegagerðin lagði til vegagögn. Heimilisföng úr staðfangaskrá HMS.')}</p>
    <p>natt.is · creativecommons.org/licenses/by/4.0/</p>
    <h3>${tr('Buildings and approaches','Hús og heimreiðar')}</h3>
    <p>© OpenStreetMap contributors · ODbL 1.0<br>openstreetmap.org/copyright</p>
    <h3>${tr('Place names','Örnefni')}</h3>
    <p>${tr('Kjartan Ólafsson, Sögur og sagnir. Áin means “the river” in Icelandic. Sæból house numbering varies between sources. Vorblóm built the hall marked VONALAND. The old gravel airstrip is paved for racing in the game.','Kjartan Ólafsson, Sögur og sagnir. Heimildum ber ekki saman um númer bæja á Sæbóli. Vorblóm reisti samkomuhúsið sem merkt er VONALAND. Gamla malarflugbrautin er malbikuð fyrir keppni í leiknum.')}</p>
    </article>`, 'back')
}
function controls() {
  if(shore) {ashore('controls',new shoreline.ControlsRoom(input));return}
  render('controls','')
  // The shared shell (decision 6.6): the heading the row's picture flies to, and the hint line.
  cleanup = showBindings(ui,input,()=>settings('controls'),{head:head(tr('Controls & calibration','Stýringar og kvörðun'),'',sharedSetting('controls')),footer})
  // The editor draws the hint line after render() filled it: fill it again.
  lastInput='';refreshHints()
}
/** Leaves an ordinary race for the next page. Not one that has just been carried over: a card that keeps losing the picture gets the menu. */
function keepCurrentRace() {
  if(!race || !tape || !parts || (localRace ? localRace.over : race.player.finished!==null)) return false
  if(carriedOn!==undefined && tape.ticks<carriedOn+20*120) return false
  try { return keepRace(sessionStorage,parts,race,tape) } catch { return false }
}
/** The race of the last page, on the pause page where it was. */
function carryOn(kept:KeptRace) {
  const own=cars.find(c=>c.id===kept.car), other=kept.second && cars.find(c=>c.id===kept.second!.car)
  if(!own || kept.driver!==driver.id || kept.second && !other) return
  car=own
  track=raceAt(kept.track)
  if(kept.second && other) pair={source:kept.cup?'cup':'home',card:{id:kept.second.driver,plate:driverById(kept.second.driver).plate},car:other}
  if(kept.cup) {
    const saved=kept.cup.round>1?restoreCup(!!pair):new Cup(car,rounds,kept.level,kept.cup.champion,pair?.car,pair?.card.id,driver.id)
    if(saved?.round!==kept.cup.round || saved.track.id!==kept.track) {clearPair();return}
    cup=saved
  }
  start(0,kept)
}
// WebGL events don't bubble. Listen in capture on the host before Stage exists.
// A restored renderer has empty baked reflections. Reload to the 2D menu where
// a new Stage is built only when the player chooses another 3D scene, or the
// race that was lost goes on.
scene.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  if(screen==='recovery') return
  const goesOn=keepCurrentRace()
  leaveRace()
  audio.mode('silent')
  render('recovery',`<section class="overlay">
    <div class="overline" role="alert">${tr('Graphics interrupted','Myndin datt út')}</div>
    <p>${goesOn?tr('The race goes on when graphics return.','Keppnin heldur áfram þegar myndin kemur aftur.')
      :tr('The menu will open when graphics return.','Valmyndin opnast þegar myndin kemur aftur.')}</p>
    <nav class="menu">${goesOn?control('reload',tr('Resume','Halda áfram'),Play):control('reload',tr('Main menu','Aðalvalmynd'),Home)}</nav>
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
async function grid(restart:boolean,turn:0|1|2=0,kept?:KeptRace) {
  const token=opening,run=challenge
  show.stop()
  try {
    stage = openStage()
    const route=restart && race?race.track:cup?.raceTrack??track
    const mine=course?.track===(cup?track:route)
    if(mine && !run) course!.activate()
    // What the results have half made of the next course waits while this one is run again.
    if(mine || !restart) course=undefined
    const solo = !run && isDescent(track)
    // Carry one ruleset through a complete match, including every retry.
    const assisted = kept?.assisted ?? (restart && race ? race.assisted : p.assist)
    const seat=turn===2 && guest?guest:driver
    const changeSeat=race && race.turn!==turn
    applyDriverPlate(run?.car.id??car.id,run?seats.plate:seat.plate,seat.style)
    const practice = !run && track===trainingTrack
    const gridCars=cup?.rivals??(pair?splitRivals(car,pair.car,route,p.level,driver.id,pair.card.id):undefined)
    const manual=kept?.manual ?? (pair?false:p.manual), level=solo?p.trialLevel:cup?.level??kept?.level??p.level, champion=cup?.champion, wind=handicapOf(handicaps,seat.id)
    const line=(tune:Tune)=>Object.assign(new Race(route,car,tune,manual,level,turn,assisted,gridCars,undefined,champion,localGridSize,seat.id,wind),{before:cup?.before})
    race = run ? run.race(crew!.driver) : practice ? new Training(car,current(),p.manual) : line(current())
    if(kept) sessionSeed=kept.seed
    else if(!restart && turn!==2) sessionSeed=window.crypto.getRandomValues(new Uint32Array(1))[0] || 624
    if(!practice) {
      race.items.setSeed(sessionSeed)
      if(!solo && !turn) race.seedGrid(sessionSeed)
    }
    // An ordinary race goes on tape. Its replay is this grid once more, driven by the same buttons.
    tape=parts=undefined
    carriedOn=kept?.ticks
    if(!run && !practice && !solo && !turn && !drivenByScript) {
      const seed=sessionSeed, tune={...current()}, two=pair && {tune:{...p.tunes[pair.car.id]},driver:driverById(pair.card.id).id,wind:handicapOf(handicaps,pair.card.id)}
      tape=new RaceTape(race,():Twin=>{
        const first=line(tune)
        first.items.setSeed(seed)
        first.seedGrid(seed)
        if(!two) return {first,step:a=>first.step(1/120,a)}
        const both=new SplitRace(first,two.tune,two.driver,two.wind)
        return {first,second:both.second,step:(a,b)=>both.step(1/120,a,b!)}
      })
    }
    if(turn===1) duel={ghost:new LapGhost(race.track)}
    attempt = solo ? {clock:new StageClock(),ghost:new LapGhost(track)} : undefined
    const sky = raceSky = run?run.sky.light:solo?p.trialLight:kept?.sky ?? p.light
    if(tape) parts={track:track.id,car:car.id,driver:driver.id,second:pair && {car:pair.car.id,driver:driverById(pair.card.id).id},
      cup:cup && {round:cup.round,champion:cup.champion},level,assisted,manual,seed:sessionSeed,sky}
    // The race whose picture was lost is driven again by its own buttons, to where it was.
    const again=async(step:(a:Drive,b?:Drive)=>void)=>{
      if(!kept || !race) return true
      const there=await driveBack(kept,race,step,async()=>{await new Promise(requestAnimationFrame);return token===opening})
      if(!there && token===opening) home()
      return there
    }
    const reference = run?.rung===1?chalkGhost():solo && showGhost ? shadows.get(ghostKey(car,assisted))?.ghost : turn===2 ? duel?.ghost : undefined
    ghostRun=solo?reference:undefined
    paceUntil=0
    if(!restart && preloading && race.racers.length===localGridSize) {
      await stage.loadGrid({track:race.track,light:sky,cars:race.racers.map(r=>r.car),
        competitive:race.items.competitive,mine:seat.plate,second:pair?.card.plate,crew:race.crew},()=>token===opening)
      if(token!==opening) return
    }
    localRace?.dispose()
    hud?.dispose()
    calls?.dispose()
    if(pair) {
      localControls??=new SplitControls(input,seating)
      const tune=p.tunes[pair.car.id]
      localRace=new SplitSession(telemetry,localControls,race,tune,[driverById(driver.id),driverById(pair.card.id)],handicapOf(handicaps,pair.card.id),p.split)
      localRace.tape=tape
      if(!await again(localRace.tick)) return
      await stage.startSplit(race,localRace.second,current(),tune,pair.card.plate,sky,true)
      if(token!==opening) return
    } else {
      if(!await again(a=>{race!.step(1/120,a);tape!.record(a)})) return
      if(restart && !changeSeat) {
        stage.reference=reference
        stage.restart(race)
      } else {
        await stage.start(race,run?.tune??current(),reference,sky,true,run?.sky.winter,run?.fog)
        if(token!==opening) return
      }
      const hint:DriveHint=action=>crew?.coop && action!=='aimingBack' && action!=='itemBack'
        ?crew.label(action):raceHint(action)
      hud = race instanceof Training ? new TrainingHud(telemetry,race,p,input)
        : new Hud(telemetry,race,p,stage.view,hint,driverById(run?crew!.driver:seat.id))
      if(run)hud=rivalHud(telemetry,race,hud,crew!)
      calls=race.minds && race.difficulty!=='rookie'?new RivalCalls(telemetry):undefined
      motion = new Motion(race)
    }
    if(screen==='loading') {
      await showSeen()
      if(token!==opening) return
    }
    audio.weather(sky==='rain',run?.sky.winter??p.winter,sky)
    audio.prepareRace(race)
    audio.primeRace(race,localRace?.second)
    telemetry.hidden=false
    render('race',raceUi())
    localRace?.resume()
    if(!localRace && race.padHop) input.beginCircuit()
    replay = new FinishReplay()
    playback = 0
    step = 0
    lastTime = performance.now()
    audio.mode('race')
    // Fly into a new race. A retry and a turn against a ghost start at once.
    if(!restart && !run && !practice && !solo && !turn && !unfocusedWhileLoading && !kept) show.arrive(race,localRace?.second,sky)
    if(unfocusedWhileLoading || kept) {
      unfocusedWhileLoading=false
      pause()
      if(document.hidden) audio.mode('silent')
    }
  } catch(e) { if(token===opening) fail(e) }
}
function start(turn:0|1|2=passMode?race?.turn||1:0,kept?:KeptRace) {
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
  const at=turn===2 && guest?guest:driver, descent=isDescent(track)
  const seat=(card:DriverCard,machine:typeof car)=>({driver:card.id,name:driverById(card.id).name,car:machine,plate:card.plate,style:card.style})
  render('loading',loadingShow({title:track.name,course:track.id,light:descent?p.trialLight:p.light,winter:p.winter,again:restarting,
    laps:track===trainingTrack||descent?undefined:raceLaps(track),seats:[seat(at,car),...pair?[seat(pair.card,pair.car)]:[]],
    spoken:track.name+' · '+(descent?tr('Time trial','Tímataka'):distance(track))}))
  void openShow(ui,menuMotion).then(()=>{
    if(screen==='loading') grid(restarting,turn,kept)
  })
}
function pause(active='resume') {
  if(!race) return
  // The race is won already: nothing to pause, so the results come at once.
  if(show.finishing) return show.settle()
  show.stop()
  audio.mode('pause')
  telemetry.hidden = true
  if(shore) {
    // Whoever comes here because a controller is gone stands on Resume, wherever the marker was.
    const waiting=nobodysCar()
    if(waiting&&!shore.page?.waits)active='resume'
    const both={p,waiting,camera:cameraChoice(),split:!!localRace,crew:!!crew?.coop,seats:crewSeats()}
    ashore('pause',shoreline.racePause(challenge?{...both,run:'ladder',board:boardTitle()}:{...both,crew:false,
      run:race instanceof Training?'practice':race.turn?'turns':isDescent(track)?'trial':'race',track:track.name,clock:clock(race.time),assisted:race.assisted,
      seats:localRace?seatsAt(localRace.controls):undefined,guide:localRace?undefined:drivingKeys()}),active)
    return
  }
  if(challenge) {
    render('pause',`<section class="overlay"><h2>${tr('Paused','Hlé')}</h2><nav class="menu">
      ${control('resume',tr('Resume','Halda áfram'),Play)}
      ${crew?.coop?control('story-swap',tr('Swap roles','Skipta um hlutverk'),Users):''}
      ${control('restart',tr('Retry','Reyna aftur'),RotateCcw)}
      ${control('ladder',boardTitle(),Flag)}
      ${control('home',tr('Main menu','Aðalvalmynd'),Home)}
    </nav></section>`,active)
    return
  }
  render('pause',`<section class="overlay">
  <div class="overline">${track.name} &nbsp; / &nbsp; ${race instanceof Training?tr('Practice','Æfing'):clock(race.time)}${assistLabel(race)}</div><h2>${tr('Paused','Hlé')}</h2>
  <nav class="menu">
  ${control('resume',tr('Resume','Halda áfram'),Play)}
  ${race instanceof Training?control('training-controls',tr('Button guide','Skoða takkana'),Gamepad2):''}
  ${control('photo',tr('Photo mode','Myndataka'),Camera)}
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
function seatGuide(controls:{readonly devices:readonly string[],hint(player:number):string},colours?:readonly string[]) {
  ui.querySelectorAll('.split-guide div').forEach((row,i)=>{
    const label=document.createElement('b')
    if(colours?.[i]) label.style.color=colours[i]
    label.textContent='P'+(i+1)+' · '+controls.devices[i]
    row.append(label,controls.hint(i))
  })
}
// The same moment in another light. It is built anew behind the closed shutter.
async function relight(r:Race,second:Race|undefined,light:SkyLight) {
  const run=challenge
  if(!stage) return
  if(second && pair) await stage.startSplit(r,second,current(),p.tunes[pair.car.id],pair.card.plate,light,true)
  else await stage.start(r,run?.tune??current(),stage.reference,light,true,run?.sky.winter,run?.fog)
}
function photographer(r:Race,second:Race|undefined,mount:HTMLElement,moment:Partial<Omit<PhotoHost,'keys'>>&{relit?():void}={}) {
  // The names follow whatever is in hand, also when a pad is unplugged on the way.
  let on='', keys:ReturnType<PhotoHost['keys']>
  const named=()=>{
    if(on===input.device)return keys
    on=input.device
    const half=input.singleJoyCon
    return keys=on==='Keyboard'?{fly:'WASD',look:tr('Mouse','Mús'),place:'Q',car:'E',shoot:'␣'}:
      {fly:input.stickLabel('left'),look:input.stickLabel('right'),place:input.placeLabel(4),car:input.placeLabel(5),shoot:input.navLabel('confirm'),
        ...half&&{tool:input.placeLabel(3),change:input.placeLabel(2)}}
  }
  input.flying='camera'
  return new Photo(stage!,r,mount,{...moment,light:raceSky,failed:fail,relight:light=>relight(r,second,light).then(moment.relit),
    sound:cue=>cue==='shutter'?void audio.sceneCue('shutter',{gain:1}):audio.ui('move'),
    keys:named})
}
function photoMode() {
  if(!race || !stage) return
  audio.mode('photo')
  render('photo',`
    <header class="inner-head photo-head">${back}</header>`)
  photo = photographer(race,localRace?.second,ui)
  focus('save-photo')
  cleanup=()=>{
    input.flying=false
    photo?.dispose()
    photo=undefined
    if(localRace) stage?.repaint(true)
    else if(race) stage?.drawRace(race,0)
  }
}
function resume() {
  if(!race||!handsReady()) return
  crew?.resume()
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
// The race again, filmed like television. Offered while its podium stands.
const rewatch=()=>show.taped?control('replay',tr('Watch replay','Horfa aftur'),Clapperboard):''
// Over the line: the show of the finish, and the results over its podium.
function crossed(r:Race) {
  const plain=challenge || attempt || r.turn || r instanceof Training
  if(plain || !show.finish(r,localRace?.second,p.light,()=>results(r),tape)) results(r)
}
function results(r:Race,returning=false) {
  if(challenge) {
    const run=challenge, result=run.crossed(r)
    if(result==='next')raceRival(run)
    else awardRival(run,result==='gold')
    return
  }
  audio.mode('finish')
  driverTimes.record(r,localRace?.second)
  if(localRace && pair) {
    audio.ui('success')
    // Everyone playing on this profile shares one stamp collection.
    if(!returning) awardFinish(r.track.id,cup?.round===3,true)
    telemetry.hidden=true
    const rows=cup?.record(r)
    if(cup){storeCup();cupFinishes.record(cup)}
    const next=cup&&!cup.complete?'cup-next':cup?'split-again':'restart'
    const label=next==='cup-next'?tr('Next round','Næsta umferð'):cup?tr('New cup','Ný keppni'):tr('Race again','Keppa aftur')
    render('finish',`<section class="overlay awards split-results">
      ${splitResults(r,cup,rows,[driverById(driver.id),driverById(pair.card.id)],p.motion&&!returning,[r.handicap,localRace.second.handicap],[driver,pair.card])}
      <nav class="menu">${next==='split-again'?control(next,label,Flag):raceCard(next,label,cup&&next==='cup-next'?cup.route[cup.round]:track)}${rewatch()}
        ${cup?control('restart',tr('Retry round','Endurtaka umferð'),RotateCcw):control('map',tr('Track map','Brautarkort'),Route)}
        ${control('home',tr('Main menu','Aðalvalmynd'),Home)}
      </nav></section>`,next)
    award(returning)
    return
  }
  const time = r.player.finished!
  if(!returning) {
    audio.ui('success')
    awardFinish(r.track.id,cup?.round===3,true)
  }
  telemetry.hidden = true
  if(cup){cupResults(r,cup,returning);return}
  if(attempt) {
    const records = stageRecords(p,r.assisted)
    const slot = ghostKey(car,r.assisted)
    const best = records[car.id]
    const splits = attempt.clock.splits
    const target = descentTarget(r.difficulty)
    const margin = splits[2] - target * 1000
    const counts = keepsRecords(r)
    const pb = counts && attempt.clock.store(records,car.id,current().kit)
    if(counts && time < (shadows.get(slot)?.time ?? Infinity)) shadows.set(slot,{time,ghost:attempt.ghost})
    save()
    const rows = checkpoints.map(({name},i)=>{
      const gap = best ? splits[i]-best.splits[i] : undefined
      return `<div><span>${checkpointName(name)}</span><strong>${clock(splits[i]/1000)}</strong>${
        gap===undefined ? '' : '<b class="'+(gap>0?'behind':'ahead')+'">'+timeGap(gap)+'</b>'}</div>`
    }).join('')
    render('finish',`<section class="overlay awards trial-results" aria-label="${tr('Road 624','Vegur 624')} · ${levelName(r.difficulty)}${assistLabel(r)}">
      <div class="award-lead">
        <header class="award-title">${margin<=0?'<span class="award-cup award-sticker" aria-hidden="true">'+menuPicture('trial')+'</span>':''}<h2>${margin<=0?tr('Target met','Markmiði náð'):tr('Stage complete','Leið lokið')}</h2>
          <div class="time">${clock(time)}${pb?bestMark(r.assisted):''}${handicapBadge(r.handicap)}</div>
          <p class="award-line">${timeGap(margin)} · ${tr('Target','Markmið')} ${clock(target)}</p>
        </header>
        <div class="standings">
          <div class="trial-heading">${tr('Split','Millitími')}<strong>${tr('Time','Tími')}</strong>${best?'<b>'+tr('vs best','frá meti')+'</b>':''}</div>${rows}
        </div>${counts?'':handicapNote()}
        <nav class="menu">
          ${raceCard('restart',showGhost&&shadows.has(slot)?tr('Chase ghost','Elta draug'):tr('Retry','Reyna aftur'),track,modeFilm('trial'))}
          ${control('trial',tr('Time trial','Tímataka'),Timer)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
        </nav>
      </div></section>${p.motion?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,'restart')
    award(returning)
    return
  }
  if(duel && r.turn) {
    const first=r.turn===1
    if(first) {
      duel.first=time
      duel.wind=r.handicap
      waitingForRelease=input.handoffHeld
    }
    const difference=Math.round(time*1000)-Math.round(duel.first!*1000)
    const winner=difference<0?2:1
    const title=first?tr('Player 2','Seinni keppandi'):difference===0?tr('Draw','Jafntefli'):(tr('Player ','Keppandi ')+winner+tr(' wins',' vinnur'))
    const summary=first
      ?'<p>'+tr('Pass the controls. Pick a driver and beat the ghost.','Réttu næsta keppanda fjarstýringuna. Veldu ökumann og bættu tímann.')+'</p>'
      :'<p>'+(difference===0?tr('Tied to the millisecond.','Jafnt upp á millisekúndu.'):tr('Winning margin ','Munur ')+(Math.abs(difference)/1000).toFixed(3)+tr(' seconds',' sekúndur'))+'</p>'
    render('finish',`<section class="overlay awards duel-results" aria-label="${track.name} · ${tr('Pass &amp; play','Skiptast á')}${assistLabel(r)}">
      <div class="award-lead">
        <header class="award-title">${first?'':placeCup(1)}<h2>${title}</h2>${summary}</header>
        <div class="standings">
          <div class="${first||winner===1?'me':''}">${icon(Flag)} ${tr('Player 1','Keppandi 1')}${handicapBadge(duel.wind)} <strong>${clock(duel.first)}</strong></div>
          ${first?'':'<div class="'+(winner===2?'me':'')+'">'+icon(Flag)+' '+tr('Player 2','Keppandi 2')+handicapBadge(r.handicap)+' <strong>'+clock(time)+'</strong></div>'}
        </div>
        <nav class="menu">
          ${raceCard(first?'handoff':'rematch',first?tr('Start player 2','Seinni keppandi'):tr('Rematch','Keppa aftur'),track)}
          ${control('map',tr('Track map','Brautarkort'),MapIcon)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}
        </nav>
      </div></section>${p.motion?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,first?'handoff':'rematch')
    award(returning)
    return
  }
  const pb = keepsRecords(r) && record(p,r.track,car,r.position,time,r.assisted)
  save()
  render('finish',`<section class="overlay awards" aria-label="${track.name} · ${levelName(r.difficulty)}${assistLabel(r)}">
    <div class="award-lead">
      <header class="award-title">${placeCup(r.position)}<h2>${r.position===1?tr('Victory','Sigur'): placeName(r.position)}</h2>
        <div class="time">${clock(time)}${pb?bestMark(r.assisted):''}</div>
      </header>
      ${keepsRecords(r)?'':handicapNote()}
      <nav class="menu">${raceCard('next',tr('Next circuit','Næsta braut'),nextCourse(track))}${rewatch()}${control('restart',tr('Retry','Reyna aftur'),RotateCcw)}${control('map',tr('Track map','Brautarkort'),MapIcon)}${control('home',tr('Main menu','Aðalvalmynd'),Home)}</nav>
    </div>
    ${quickStandings(r.racers,handicapBadge(r.handicap),winner(),r.crew)}
  </section>${p.motion&&!show.active?'<div class="replay">'+tr('Finish replay','Endursýning')+'</div>':''}`,'next')
  award(returning)
}
// Preserve the first lap while a controller changes hands. A fresh press
// is required even if a boost or handbrake binding doubles as a menu key.
function confirmDeparture(destination:string) {
  departure=destination
  if(shore && screen==='pause') {ashore('pause',shoreline.departurePage(),'keep');return}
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
  const message=retry
    ? tr('This round starts over. Earlier scores stay the same.','Umferðin hefst aftur. Fyrri stig haldast.')
    : cupExitMessage(series)
  audio.mode('pause')
  telemetry.hidden=true
  if(shore) {
    ashore('pause',shoreline.cupDeparturePage(retry,message,[r.track.name,tr('Lap ','Hringur ')+r.lap+'/'+cupLaps,travelled,clock(r.time)]),'keep')
    return
  }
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
  if(challenge) {raceRival(challenge);return}
  if(cup) {cup.retry();storeCup()}
  start()
}
function goBack() {
  if(leaveRoom){stayInRoom();return}
  if(departure) {act('keep');return}
  if(screen==='finish' && race?.turn===1){confirmDeparture('home');return}
  audio.ui('back')
  flowDir='back'
  switch(screen) {
    case 'driver':closeDriver(false);break
    case 'players':if(party?.mode==='arena'||party?.mode==='map')events(party.mode);else home(party?.mode);break
    case 'story-setup':backTo('story');break
    case 'shelf':setupStory();break
    case 'story-atlas':turnOver();break
    // The doors of the top bar: back at the one that was opened.
    case 'ladder':case 'films':shelf(shelfAt,screen);break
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
    // Free Roam is a home door now; the other activities live in More modes.
    case 'activity':if(activity==='arena' && party?.mode==='arena')showPlayers('arena');else if(activity==='roam')home('roam');else events(activity);break
    case 'field-pause':act('field-resume');break
    case 'field-finish':act('field-exit');break
    case 'recovery': reloadMenu();break
    case 'loading': home();break
    case 'tour': events('tour');break
    case 'controls': settings('controls');break
    case 'graphics': settings('quality');break
    case 'playlist': settings('playlist');break
    case 'credits': settings('credits');break
    case 'training-controls':pause('training-controls');break
    case 'photo':
      // The race goes on in its own light.
      if(photo?.strange) photo.restore().then(()=>{if(screen==='photo')pause('photo')}).catch(fail)
      else pause('photo')
      break
    case 'pause':resume();break
    case 'settings':if(previous==='pause') pause('settings');else home('settings');break
    case 'map':if(passMode)events('pass');else if(mapFrom==='home')home('track');else backTo('map');break
    case 'trial':events('trial');break
    case 'garage':
      if(fromGarage==='shelf') shelf(shelfAt,'garage')
      else if(fromGarage==='cup') cupMenu('garage')
      else if(fromGarage==='activity') chooseActivity('garage')
      else if(fromGarage==='trial') timeTrial('garage')
      else if(fromGarage==='map') trackMap('garage')
      else home(garageFrom)
      break
    // A quick race returns to its door; Track map and Pass & play live in More modes.
    case 'finish': if(cup) home('cup');else if(isDescent(track)) timeTrial();else home(party?.mode==='race'?'race':'events');break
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
  if(screen==='home' && name==='honk') {honk();return}
  // A home door answers with its own stinger in place of the lever (decision
  // 5.2), and the car leaves on a drive door. The footer's vehicle button is no door.
  const door=screen==='home' && isDoor(name) && homePress!=='vehicle'
  if(door) world.launch(name as Door)
  if((screen==='home'||screen==='events') && choosesPlayers(name)) {
    if(name==='map')mapFrom='events'
    if(!door)audio.ui('confirm')
    showPlayers(name)
    return
  }
  const count=screen==='players'?playerCountOf(name):undefined
  if(count) {audio.ui('confirm');beginMode(count);return}
  name=partyAction(name,{screen,from:fromGarage,party,passMode})
  if(screen==='story-setup') {
    audio.ui('confirm')
    if(name==='story-continue') {
      seatMemory.confirm(seats)
      swapped=false
      shelf()
    } else {
      const before=seats.first
      if(changeStorySeats(seats,name,d))setupStory(name)
      if(menuMotion&&seats.first!==before)passWheel(ui,seats.first,(name,value,delay)=>audio.cue(name,value,delay))
    }
    return
  }
  const lever=placeOf(name)
  if(lever || name==='saga-next') {
    if(screen!=='shelf' && screen!=='story-atlas' && screen!=='field-finish')return
    audio.ui('confirm')
    if(!lever)continueSaga()
    else if(trail().lever===lever)pullLever(lever)
    return
  }
  if(name==='story-flip') {
    if(screen==='shelf'||screen==='story-atlas') {audio.ui('confirm');turnOver()}
    return
  }
  if(screen==='shelf' && name==='atlas-drive') {
    const to=ui.querySelector<HTMLElement>('.sh-card[aria-current=true]')?.dataset.drive, id=atlasIds.find(id=>id===to)
    if(id){audio.ui('confirm');driveTo(id)}
    return
  }
  if(screen==='story-atlas') {
    if(name==='atlas-drive' && leverChosen(ui))return
    if(name==='atlas-drive'){audio.ui('confirm');driveTo(selectedAtlasId(ui));return}
    const id=atlasIds.find(id=>name==='atlas-'+id)
    if(id){audio.ui('confirm');special(id)}
    return
  }
  if(screen==='shelf' && name.startsWith('atlas-')) {
    const id=atlasIds.find(id=>name==='atlas-'+id)
    if(id){audio.ui('confirm');special(id)}
    return
  }
  if((screen==='shelf'||screen==='home'||screen==='field-finish'&&mission) && name.startsWith('mission-')) {
    audio.ui('confirm')
    runMission(name.slice(8))
    return
  }
  if(screen==='shelf' && /^story-[0-9]+$/.test(name)) {
    audio.ui('confirm')
    runChapter(Number(name.slice(6)))
    return
  }
  if(screen==='ladder') {
    const n=rungs.find(i=>name==='rival-'+i)
    if(n){audio.ui('confirm');launchRival(n)}
    return
  }
  if(screen==='films' && name.startsWith('film-')) {
    const reel=reels.find(r=>name==='film-'+r.id)
    if(reel) {audio.ui('confirm');runActivity('year',true,{film:{reel,after:()=>filmHouse('film-'+reel.id)}})}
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
  valueDelta=d
  const valueRow=(screen==='settings'||shore?.open) && ['level','assist','gearbox','camera','split-layout','motion','title-season','master','music','sfx'].includes(name)
  if(!valueRow && !door) audio.ui('confirm')
  if(screen==='cup' && actionIndex(name)>=0){chooseCup(actionIndex(name),true);return}
  if(screen==='graphics') {
    valueDelta=d
    changeGraphics(p,name,d)
    persist()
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
      else events('pass')
      return
    case 'language':if(shadows.size) confirmLanguage();else switchLanguage();return
    case 'switch-language':switchLanguage();return
    case 'story':enterStory();return
    case 'ladder':audio.ui('confirm');showLadder(challenge?.rung);return
    case 'films':audio.ui('confirm');filmHouse();return
    case 'story-skip-lap':
      if(screen==='field-pause' && excursion?.id==='prologue') {
        act('field-resume')
        familyField?.advance()
      }
      return
    case 'party-again':
      // Up with them once more, as often as anybody likes. The save has been written long ago.
      if(screen==='field-finish' && kit?.party?.again()) {
        audio.ui('confirm')
        render('field',fieldControls())
        audio.mode('race')
      }
      return
    case 'party-skip':
      act('field-resume')
      kit?.party?.skip()
      return
    case 'film-skip':
      act('field-resume')
      if(field instanceof SceneField)field.skip()
      return
    case 'story-menu':storyMenu();return
    case 'story-retry':
      if(screen==='field-pause' && field instanceof Story && field.story.replayId)confirmStoryReset(false)
      else retryEpisode()
      return
    case 'story-confirm-chapter':
      if(screen==='field-pause' && field instanceof Story && field.story.replayId)retryEpisode()
      return
    case 'christmas-again':special('christmas',false);return
    case 'story-swap':
      if(crew?.coop) {
        if(field instanceof Story)field.story.baleReady=false
        crew.swap();swapped=!swapped;act(screen==='pause'?'resume':'field-resume')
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
    case 'split-wind1':case 'split-wind2':case 'split-driver1':case 'split-driver2':case 'split-car1':case 'split-car2':case 'split-go':case 'split-return':
      pairAction(name,d);return
    case 'split-resume': {
      const saved=restoreCup(true)
      if(!saved) {showPair();return}
      cup=saved
      cup.setFirstDriver(driver.id)
      rounds=[...cup.route]
      car=cup.player
      track=cup.track
      beginPair('cup',saved)
      start(0)
      return
    }
    case 'split-again':
      if(pair) {
        cup=new Cup(car,rounds,p.level,false,pair.car,pair.card.id,driver.id)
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
      cup.setFirstDriver(driver.id)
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
      cup=new Cup(car,rounds,p.level,false,undefined,undefined,driver.id)
      track=cup.track
      start()
      return
    case 'cup-next':if(cup?.next()){track=cup.track;start()}return
    case 'preset':rounds=defaultCup();cupMenu('preset');return
    case 'round-1':case 'round-2':case 'round-3':
      rounds=cycleCup(rounds,Number(name.slice(-1))-1,d);cupMenu(name);return
    case 'season':p.winter=!p.winter;break
    case 'events':events();return
    case 'lan':online();return
    // Karmageddon asks how many play first, as the circuits do.
    case 'arena':activity=name;showPlayers('arena');void fetchDebrisModule();return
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
      if(!handsReady())return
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
      familyField?.resumed?.()
      if(arenaPair) {
        const before:readonly string[]=arenaPair.devices
        arenaPair.resume()
        const after:readonly string[]=arenaPair.devices
        if(after.some((device,i)=>device!==before[i]))notify(after.map((device,i)=>'P'+(i+1)+' · '+device).join('    /    '))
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
    case 'bolt': if(hasBolt(car)) t.bolt=!t.bolt;break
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
    case 'gearbox': p.manual=!p.manual;if(race){race.setManual(p.manual);tape=undefined};break
    case 'camera': turnCamera(p,!!localRace,d);break
    case 'split-layout':
      // t3/split-layout: a change mid-race reaches the renderer and the HUD at once.
      p.split=cycle(splitChoices,p.split,d)
      stage?.setSplitLayout(p.split)
      localRace?.setLayout(p.split)
      if(field instanceof Arena && stage) field.setLayout(stage.fieldLayout(p.split))
      if(screen==='split') {save();showPair('split-layout');return}
      break
    case 'title-season': p.titleSeason=cycle(titleSeasons,p.titleSeason,d);break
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
    case 'replay':show.replay();return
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
    case 'resume':resume();return
    case 'home':home();return
    case 'pass':passMode=true;mapFrom='events';trackMap();return
    case 'handoff':openDriver('handoff');return
    case 'rematch':start(1);return
    case 'map':mapFrom='events';trackMap();return
    case 'track-change':mapFrom='home';trackMap();return
    // One press from the result to the next grid.
    case 'next':track=nextCourse(track);save();start();return
    case 'garage':
      if(screen==='home')garageFrom=homePress==='vehicle'?'vehicle':'garage'
      fromGarage=screen
      garage('car',false,door)
      return
    case 'settings': previous=screen==='pause'?'pause':'home';settings();return
    case 'controls':controls();return
    case 'playlist':playlist();return
    case 'credits':credits();return
    default:
      if(screen!=='garage' || !isSlot(name)) return
      changePart(car,t,name,d)
  }
  // A setting is kept by itself: in a room the car is the room's, and is not taken home with a change of the volume.
  if(valueRow)persist()
  else save()
  if(screen==='garage') {
    if(name!=='car') restored.delete(car.id)
    garage(name,name==='nitrous')
  }
  else if(screen==='cup') cupMenu(name)
  else if(screen==='activity') chooseActivity(name)
  else if(screen==='trial') timeTrial(name)
  else if(screen==='map') trackMap(name)
  else if(shore?.open) shoreTold(name)
  else settings(name)
}
function nav(a:Nav) {
  // The race being built keeps its place: a key there must not drop it.
  if(screen==='loading')return
  if(a==='flip') {act('story-flip');return}
  if(screen==='shelf' && a==='camera'){act('atlas-drive');return}
  if(screen==='shelf' && (a==='up'||a==='down'||a==='left'||a==='right')) {if(shelfStage?.nav(a))audio.ui('move');return}
  if(screen==='training-controls' && (a==='confirm'||a==='back') && input.pedalNavigation(a))return
  if(screen==='story-atlas' && a==='camera'){act('atlas-drive');return}
  if(screen==='story-atlas' && navigateStoryAtlas(ui,a)) {audio.ui('move');return}
  if(screen==='story-setup' && navigateStorySeats(ui,a)) {audio.ui('move');return}
  if(screen==='driver' && (handleDriverEdit(ui,a)||navigateDriver(ui,a)))return
  if(screen==='lan'){lobby?.nav(a);return}
  if(screen==='field') {
    if(a==='pause') pauseField()
    else if(familyField) {
      // Switch A can mean both throttle and Confirm. Starting to move on
      // a chapter approach must not also jump past its reveal.
      if(a==='confirm' && (field instanceof ValleyDrive||familyField.sagaBusy||familyField.skippable) && input.pedalNavigation(a))return
      if(a==='confirm' && !confirmed) {confirmed=true;if(!kit?.arriving)familyField.advance()}
    } else if(a==='restart'&&!link&&!arenaPair) runActivity()
    return
  }
  if(screen==='race') {
    if(a==='pause')pause()
    if(a==='restart'&&!localRace)act('restart')
    if(a==='camera') {
      turnCamera(p,!!localRace)
      if(race instanceof Training) race.cameraChanged()
      persist()
      if(!(race instanceof Training)) notify(cameras[cameraChoice()])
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
    else photo.nav(a)
    return
  }
  if(screen==='controls' && a!=='camera' && a!=='restart' && a!=='confirm'
    && navigateBindings(ui,a==='pause'?'back':a)) return
  // Home has nowhere to go back to: Back, Esc and the camera button honk.
  if(screen==='home' && (a==='back'||a==='pause'||a==='camera')) {honk();return}
  if(a==='back'||a==='pause'){goBack();return}
  if(screen==='finish' && a==='camera' && show.portrait()) return
  if(a==='camera'||a==='restart')return
  if(lightAgain(ui)) {audio.ui('move');return}
  if(screen==='credits' && (a==='up'||a==='down')) {readOn(ui.querySelector<HTMLElement>('.credits')!,a==='down');return}
  if(screen==='players' && a!=='confirm') {
    const from=document.activeElement as HTMLElement|null
    const action=from?.dataset.act??''
    focus(playerMove(action,a))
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
  // Home is one ring (decision 8.1, homeMove): Up and Down go round the
  // header, the cards, the rows and the driver; Left and Right walk the
  // header and the footer. On a card or a row the car winks on that side.
  if(screen==='home') {
    const from=el && ui.contains(el) ? el.dataset.home ?? '' : ''
    const to=homeMove(from,a)
    if(to===from) {
      if((a==='left'||a==='right') && el?.closest('.home-menu')) {world.wink(a==='left'?-1:1);audio.ui('move')}
      return
    }
    focus(to)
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
  const nodes = [...ui.querySelectorAll<HTMLElement>('button[data-act]:enabled,[data-act="room-wait"]')]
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
// A pointer press lands the arrival at once. A press on the car then honks;
// any other press only lands, so the click that follows does nothing more.
let swallowClick=false
ui.addEventListener('pointerdown',e=>{
  const onCar=!!(e.target as Element).closest('.car-honk')
  swallowClick=skipArrival() && !onCar
  // The car's button keeps focus where it was: it is outside the focus ring.
  if(onCar) {e.preventDefault();return}
  if(screen==='tour' && ui.classList.contains('clean')) ui.classList.remove('clean')
  // A click on empty space must not leave Back as the implicit confirm action.
  if(screen==='map' || screen==='trial' || screen==='garage') {
    // Nor does a press on a picture take the focus from the row it belongs to.
    if(!(e.target as Element).closest('button:not([data-fit]),input,select,label,a'))e.preventDefault()
    return
  }
  if(!(e.target as Element).closest('button,input,article,canvas,select,label,a,.side-panel')) e.preventDefault()
})
ui.addEventListener('click',e=>{
  if(swallowClick) {swallowClick=false;return}
  const target = e.target as HTMLElement
  if(skipArrival() && !target.closest('.car-honk'))return
  if(screen==='garage' && pressPicture(target,act,focus))return
  if(screen==='shelf' && pressShut(target,(name,value)=>audio.cue(name,value),menuMotion))return
  const button = target.closest<HTMLButtonElement>('button[data-act]')
  if(!button) return
  homePress=screen==='home'?button.dataset.home ?? '':''
  act(button.dataset.act!,Number(target.closest<HTMLElement>('[data-delta]')?.dataset.delta ?? 1))
})
ui.addEventListener('pointermove',e=>{
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.menu button, .garage-tile, .player-choice, .settings-book > button')
  if(target && target!==document.activeElement) {
    target.focus({preventScroll:true})
    audio.ui('move')
  }
})
restPointer(window,document.body)
const windowSound=(away:boolean)=>audio.mode(sceneFor({hidden:document.hidden,away,show:show.sound,screen,celebrating:!!kit?.winning,underway:!!(race||field)}))
window.addEventListener('blur',()=>{seating?.away();if(screen==='race')pause();else if(screen==='field')pauseField();else if(screen==='loading')unfocusedWhileLoading=true;else if(screen==='field-finish')windowSound(true)})
window.addEventListener('focus',()=>{if(screen==='field-finish')windowSound(false)})
document.addEventListener('visibilitychange',()=>{
  if(screen==='recovery') return
  if(document.hidden && screen==='race')pause()
  if(document.hidden && screen==='field')pauseField()
  if(document.hidden && screen==='loading')unfocusedWhileLoading=true
  windowSound(!document.hasFocus())
})
// Five enamel badges play an ascending pentatonic phrase across a jump.
const flightNotes = [523.25,587.33,659.25,783.99,880] as const

function frame(now:number) {
  const dt = Math.max(0,Math.min((now-lastTime)/1000,.125))
  lastTime = now
  if(screen==='home' || screen==='pause' || screen==='settings') menuRefresh.sample(dt)
  input.poll()
  seatsNow()
  if((seating?.waiting.length && !sofaOpen() || (localRace?localRace.controls.disconnected:arenaPair?arenaPair.disconnected:input.wasDisconnected || crew?.disconnected)) && (screen==='race'||screen==='field')) {
    if(screen==='field')pauseField();else pause()
    if(!shore?.page?.waits)notify(tr('Driving device disconnected','Stjórntæki aftengt'))
  } else if(screen==='loading' && (input.wasDisconnected||seating?.waiting.length)) unfocusedWhileLoading=true
  if(waitingForRelease && !input.handoffHeld) waitingForRelease=false
  const before = screen
  const originalDialog=departure, originalRoomPrompt=leaveRoom
  confirmed=false
  const dialogue=screen==='field' && familyField && (chapterPhase(familyField)!=='drive' || familyField.skippable)
  // On the land every hand is read for itself (Shore.frame); what the common queue holds is let go.
  const onLand=!!shore?.open
  for(const a of input.actions(dialogue?undefined:screen==='race'||screen==='field')) {
    if(onLand) continue
    if(a==='flip' && screen!=='shelf' && screen!=='story-atlas') continue
    if(show.rerunning) {show.steer(a);continue}
    if(waitingForRelease || show.busy) continue
    // A press during the arrival lands it. A direction then moves and the
    // camera button honks; a confirm or Back does nothing more (decision 3.1).
    if(skipArrival() && a!=='up' && a!=='down' && a!=='left' && a!=='right' && a!=='camera') continue
    if((screen==='finish'||screen==='field-finish') && !departure && (localRace||input.device!=='Keyboard') &&
       performance.now()<padResultReady && (a==='confirm'||a==='back'||a==='pause')) continue
    if(input.device!=='Keyboard') unlock()
    nav(a)
    if(before!==screen||originalDialog!==departure||originalRoomPrompt!==leaveRoom) break
  }
  if(onLand && input.device!=='Keyboard') unlock()
  shore?.frame(now)
  try { shore?.behind(stage,!!(race||field),now,dt) } catch(e) { fail(e) }
  if(screen==='home' && !world.arriving) shore?.warm()
  // The menu is shut and its sea on the way home: whoever drives sees the whole road before anything moves. A room does not wait.
  const held=!link && !!shore?.water.homing(now)
  refreshHints()
  audio.bumper=screen==='race' && cameraChoice()===2
  audio.inside=screen==='race' && cameraChoice()===3
  audio.sky(stage?.shower ?? 1,stage?.flash)
  if(screen==='garage' && garageReady) {
    const stick = input.devices.find(d=>d.standard && d.label===input.device)?.axes[2] ?? 0
    stage?.drawGarage(dt, Number(orbitKeys.has('KeyE'))-Number(orbitKeys.has('KeyQ')) || stick)
  }
  if(screen==='tour' && stage && tour && !document.hidden) {
    try {
      tour.draw(dt)
      audio.tour(tour.track,tour.eye.x,tour.eye.z,stage.view.matrixWorld.elements[2],tour.light)
    } catch(e) { fail(e) }
  }
  if(field && (screen==='field' && !held||(screen==='field-pause'&&link))) {
    try {
      // Two people in the arena: each seat reads its own keys or pad.
      const pairDrives=field instanceof Arena && arenaPair && screen==='field' ? arenaPair.read() : undefined
      const driving=!!familyField && chapterPhase(familyField)==='drive'
      // The item edge is consumed on read. A racing excursion must read its
      // two seats exactly once, just as a duel does on the circuit.
      const racing=driving&&excursion?.drive.racing?crew:undefined
      const merged=pairDrives?.[0]??(screen==='field'?racing?.raceDrive()??input.drive():neutral)
      const playing=field instanceof Story && !!field.story.game      // Kvitta answers the line that was showing, even when that press ends
      // the introduction and the drive starts in this same update.
      const answering=familyField?chapterPhase(familyField):undefined
      let controls:StoryInput=crew&&!racing?crew.frame(merged,driving||field instanceof Christmas,confirmed,playing).drive:merged
      if(roadReset && screen==='field') {
        controls={...controls,reset:true}
        roadReset=false
      }
      if(coastGuard)controls=coastGuard.hands(controls)
      if(field instanceof Arena && arenaPair) field.update(Math.min(.1,dt),controls,pairDrives?.[1] ?? neutral)
      else if(kit) {
        const own=kit.frame(Math.min(.1,dt),{...controls,confirm:confirmed})
        // A mission that has ended by itself stands still in its celebration.
        if(kit && !kit.still)field.update(own,kit.pedals(controls))
      } else field.update(Math.min(.1,dt),controls)
      audio.outdoors()
      if(screen==='field' && field instanceof Story)input.storyFeedback(field,controls,p.motion,crew)
      if(driving && familyField)stampOutro(familyField,journey)
      // Once the win is written there is no place to go on from: whoever leaves in the last picture has finished.
      if(mission&&kit&&!kit.saved) {
        const {reached}=familyField as MissionField
        if(reached!==undefined&&reached!==missionBook.part(mission.id))missionBook.reach(mission.id,reached)
      }
      // The flight down has the lens: nobody speaks and nothing of the mission runs on behind it.
      const arriving=!!kit?.arriving
      if(!arriving)missionBeats?.frame()
      // A film speaks for itself.
      if(arriving || familyField?.sagaBusy || excursion || mission || field instanceof SceneField || field instanceof Story && field.filming) {}
      else if(field instanceof Story)audio.storyLine(field.story.quietLeg?undefined:field.story,spokenLineEnded)
      else if(challenge || field instanceof ValleyDrive || field instanceof NeonScene)audio.storyHost(undefined)
      else if(familyField) {
        const host=familyField, phase=chapterPhase(host), index=hostIndex(host)
        if(phase==='intro')audio.storyHost(journey.last,index,()=>{
          if(screen==='field' && familyField===host)advanceHost(host,index)
        })
        // On the road to Hraun nobody calls, but a welcome that still speaks is heard out.
        else if(field instanceof Christmas && phase==='drive' && !field.drive.calling)audio.storyQuiet(journey.last)
        else if(phase)audio.storyActivity(journey.last,phase,index)
        else audio.storyHost(undefined)
      }
      if(familyField && controls.kvitta && !arriving) {
        const calling=audio.transmitting || (field instanceof Story && field.story.calling) || !!familyField.calling
        const voice=hornAnswer(chapterPhase(familyField),sagaHorn,calling)
        const heard=hornAnswer(answering,voice)
        audio.horn(heard)
        telemetry.dataset.horn=heard
      }
      if(familyField && telemetry.hasAttribute('data-transmitting')!==audio.transmitting)
        telemetry.toggleAttribute('data-transmitting',audio.transmitting)
      seatHud?.update(driving && !(field instanceof NeonScene) && !mission)
    }
    catch(e){ fail(e) }
  }
  // The celebration lives on behind its card.
  if(field && kit?.winning && screen==='field-finish' && !document.hidden) {
    try {
      const own=kit.frame(Math.min(.1,dt),neutral)
      if(!kit.still)field.update(own,neutral)
    } catch(e) {fail(e)}
  }
  // Such a line waits for the loading screen to go: nobody speaks into a mission before it is on the glass.
  audio.sagaFrame(dt,!kit?.host.busy&&screen!=='loading')
  sagaPlate.frame(dt,screen==='pause'||screen==='field-pause')
  // No voice and no card on the way to a visit or in Free Roam: engine, ground and wind (wave 4).
  valleyRadio.frame(dt,undefined,undefined,telemetry,screen!=='field')
  // The film over the course ends, and then the clock of the race begins.
  const runs=before==='race' && !titled() && !held
  if(screen==='race' && show.active) {
    try {
      // The first tick of the race comes with the next frame.
      show.frame(before==='race'?dt:0)
      if(!show.active) localRace?.resume()
    } catch(e) {show.stop();fail(e)}
  } else if(screen==='race' && race && stage && localRace) {
    try {
      if(localRace.frame(runs?dt:0,stage,audio))crossed(race)
    } catch(e) {fail(e)}
  } else if(screen==='race'&&race&&hud&&stage&&motion) {
    // The interval that opened the race belonged to the menu. A or Circle
    // selects Retry and would otherwise accelerate in the first lesson.
    // Time always runs as fast as the clock while somebody steers.
    if (runs) step += dt
    while(step>=1/120 && race.player.finished===null) {
      motion.beforeTick()
      const drive=challenge && crew?crew.raceDrive():race.padHop?input.circuitDrive():input.drive()
      race.step(1/120,drive)
      tape?.record(drive)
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
    calls?.update(race,p.motion)
    audio.update(dt,race)
    if(race.player.finished!==null) crossed(race)
  }
  if(screen==='photo' && race && photo) {
    try { photo.draw(dt,input.devices.find(d=>d.standard && d.label===input.device)) } catch(e) { fail(e) }
    audio.update(dt,race)
  }
  // Resizing the window or moving between monitors clears the drawing
  // buffer. Repaint the still once without starting the replay.
  if(screen==='finish' && show.active) {
    try { show.frame(dt) } catch(e) {show.stop();fail(e)}
  } else if(screen==='finish' && race && stage && replay.duration &&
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
  if((screen==='pause'||screen==='field-pause'||screen==='field-finish'||screen==='field'&&held||(screen==='finish'&&localRace&&!show.active)) && stage?.stale) {
    try { stage.repaint() } catch(e) { fail(e) }
  }
  // Stay out of the race, controller calibration and photo frame budgets.
  if(preloading && !document.hidden && !world.arriving && (NextRaces.idle(screen) || shore?.open && !race && !field)) {
    try {
      const soon=ahead.look({screen:shore?.open?'settings':screen,from:fromGarage,focus:screen==='home'||screen==='finish'?(document.activeElement as HTMLElement|null)?.dataset.act:undefined,
        crew:race?.minds&&race.crew,track,car,plate:driver.plate,driver:driver.id,p,rounds,cup,pair,passMode,saved:restoreCup}), next=shore?.open ? shore.grid.plan(soon) : soon
      if(soon!==filmed && ahead.quiet()) {filmed=soon;warmShow(next.track.id,next.light,p.winter)}
      if(course?.track!==next.track) course=new TerrainDraft(next.track)
      // Behind the open land the picture stands still: while nobody touches anything there is time for more.
      const budget = shore?.open && ahead.quiet() ? 8 : screen==='home' && !prepareMaps(1) ? 1 : 2
      if((stage?.prepareGarage(budget) ?? true) && prepareHay(budget) && course.prepare(budget)) {
        course.activate()
        if(stage) {if(stage.prepareRace(next,budget) && shore?.open) {const ground=stage;shore.grid.raise(ground,next,()=>shore.water.again(ground,now))}}
        else if(ahead.quiet()) {
          stage=new Stage(scene,p)
          scene.hidden=true
        }
      }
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
// The world's rig reads the plate from the document element.
void installTitlePlate(document.documentElement,driver.plate,driver.style)
// The slab follows focus; on home the car answers every move to a door.
ui.addEventListener('focusin',e=>{
  noteLit(e.target)
  moveSlab(ui,e.target as Element,slabDelay)
  slabDelay=0
  if(screen!=='home') return
  settle(focusedDoor())
})
window.addEventListener('resize',()=>{settleSlab(ui);if(shore?.open && screen==='graphics')graphicsSettings(shore.focus)})
// The packaged game may sound before a key (desktop/main.cjs autoplayPolicy),
// so the drive-in is heard there.
if(location.protocol==='sandur:' && !muted && p.master>0 && p.sfx>0) audio.unlock()
home()
// The last page lost its picture in the middle of a race.
try {
  const kept=takeRace(sessionStorage)
  if(kept) carryOn(kept)
} catch { /* The menu stands. */ }
// ?mission=<id> opens one at once, for whoever is building it.
if(missionById(motionQuery.get('mission')))runMission(motionQuery.get('mission')!,false,Number(motionQuery.get('part'))||0)
// The desktop app reloads to this menu after its renderer was lost.
window.sandur?.onRecovered?.(()=>notify(tr('The game restarted after a problem.','Leikurinn var endurræstur eftir villu.')))
// The packaged game opens the menu song without waiting for a key. A window
// that is still hidden stays silent and starts the song when it is shown.
void audio.library.ready.then(()=>{
  startMenuMusic(audio,{protocol:location.protocol,muted,master:p.master,music:p.music,screen,hidden:document.hidden})
})
// scripts/check-missions.mjs opens all there is, one after the other, through
// the same functions as the menus. Only a page that asked before it loaded has
// these doors.
let swept=false
try {swept=sessionStorage.getItem('sandur.sweep')==='1'} catch { /* No session, no sweep. */ }
if(swept)void import('./openings').then(({openings,partsOf,lastStop})=>{
  const open=({kind,name,light,winter,car:wheels}:import('./openings').Opening,two:boolean,resume:boolean)=>{
    seats.players=two?2:1
    p.light=light??'day'
    p.winter=!!winter
    const play=(what:Activity)=>{activity=what;runActivity()}
    const race=(t:Track|undefined)=>{
      track=t??track
      car=cars.find(c=>c.id===wheels)??car
      if(two)beginPair('home')
      start(0)
    }
    switch(kind) {
      case 'mission':runMission(name,resume);break
      case 'visit':special(name as AtlasId,resume);break
      case 'page':runChapter(storyBook.findIndex(c=>c.id===name),resume);break
      case 'valley':driveTo('fishing');break
      case 'lever':pullLever(name as NeonPlace);break
      case 'drive': {
        const drive=name==='prologue'?prologue:name==='follow'?follow:sagaDrives[name as SagaEvent]
        if(!drive||drive==='duel')throw new Error('No such drive: '+name)
        playDrive({id:name as Excursion['id'],drive,after:()=>home()})
        break
      }
      case 'rival':raceRival(new RivalRun(Number(name) as Rung));break
      case 'drift':venue=driftVenues.findIndex(v=>v.track.id===name);play('drift');break
      case 'arena':arenaChoice=name as ArenaLayout;arenaSplit=two;party={mode:'arena',players:two?2:1};play('arena');break
      case 'race':race(tracks.find(t=>t.id===name));break
      case 'trial':race(road624);break
      case 'training':race(trainingTrack);break
      case 'roam':play('roam');break
    }
  }
  Object.assign(globalThis,{sandurDoors:{list:openings(missionCards),waiting,open,parts:()=>partsOf(field),lastStop,
    // Out the way a player goes: Pause, then the main menu.
    leave() {if(screen==='race')pause();else if(screen==='field')pauseField();home()},
    get screen(){return screen},get stage(){return stage},get field(){return field}}})
})
requestAnimationFrame(frame)
