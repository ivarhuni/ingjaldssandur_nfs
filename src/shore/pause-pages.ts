import { tr } from '../i18n'
import type { Profile } from '../profile'
import { seatColours, type Group, type KeyWord, type Page, type Row, type Seat } from './page'
import { cameraRow, question, splitRow, volumeRow } from './pages'

const action = (id:string, name:string, more:Partial<Row> = {}):Row => ({id, kind:'action', name, ...more})
const some = (...rows:readonly (Row|false|undefined)[]) => rows.filter((r):r is Row => !!r)
const home = () => action('home', tr('Main menu','Aðalvalmynd'))
const swap = () => action('story-swap', tr('Swap roles','Skipta um hlutverk'))
const paused = () => tr('Paused','Hlé')

/** Somebody's controller is gone. keys: the keyboard has room for whoever waits. */
export type Waiting = {seats:readonly number[], many:boolean, keys:boolean}
/** What is said above a pause that nobody chose, and whose it is. */
function lost(go:string, waiting:Waiting|undefined, seats?:readonly Seat[]):Pick<Page, 'say'|'waits'> {
  if (!waiting?.seats.length) return {}
  // One has a plate of its own beside the words. There is no room for more plates there, so several are named in the line.
  const {seats:gone, many} = waiting, [first] = gone, one = gone.length === 1
  return {
    say:[tr('Controller lost','Fjarstýringin datt út') + (many && !one ? ' · ' + gone.map(i => 'P' + (i + 1)).join(' ') : ''), tr('Press a button on a controller.','Ýttu á takka á fjarstýringu.')],
    waits:{seats:waiting.seats, go, ...waiting.keys ? {enter:tr('Enter: drive on with the keyboard.','Enter: áfram á lyklaborði.')} : {}, ...many && one ? {tag:'P' + (first + 1), colour:seats?.[first]?.colour ?? seatColours[first]} : {}},
  }
}

export type RacePause = {
  p:Profile
  waiting?:Waiting
  camera:number
  /** Two people, each with a car: how their screen is cut is changed here. */
  split:boolean
  /** Two in one car, who may change places. */
  crew:boolean
  seats?:readonly Seat[]
  guide?:readonly KeyWord[]
} & ({run:'ladder', board:string} | {
  run:'race'|'practice'|'turns'|'trial'
  track:string
  clock:string
  assisted:boolean
})

/** The pause of every race. Sound, split screen and camera are here, because these are what one stops for. */
export function racePause(facts:RacePause):Page {
  const {p, camera, split, crew, seats, guide} = facts, gone = lost('resume', facts.waiting, seats)
  const resume:Group = {id:'go', rows:[action('resume', tr('Resume','Halda áfram'))]}
  const set:Group = {id:'set', rows:some(volumeRow(p, 'master'), split && splitRow(p), cameraRow(camera))}
  if (facts.run === 'ladder') return {id:'pause', title:paused(), groups:[resume, set,
    {id:'more', rows:some(crew && swap(), action('restart', tr('Retry','Reyna aftur')), action('ladder', facts.board))},
    {id:'leave', rows:[home()]}], seats, ...gone}
  const {run, track, clock, assisted} = facts
  return {id:'pause', title:paused(), over:[track, run === 'practice' ? tr('Practice','Æfing') : clock, ...assisted ? [tr('Assisted','Með aðstoð')] : []],
    groups:[resume, set, {id:'more', rows:some(
      run === 'practice' && action('training-controls', tr('Button guide','Skoða takkana')),
      action('photo', tr('Photo mode','Myndataka')),
      action('restart', run === 'turns' ? tr('Retry lap','Endurtaka hring') : tr('Restart','Byrja aftur')),
      run === 'trial' && action('trial', tr('Time trial','Tímataka')),
      {id:'settings', kind:'page', name:tr('Settings','Stillingar')})},
      {id:'leave', rows:[home()]}],
    seats, guide, ...gone}
}

export type FieldPause = {
  p:Profile
  waiting?:Waiting
  /** The room goes on without whoever has stopped. */
  room:boolean
  crew:boolean
  /** The arena for two with a screen that is cut in two. */
  split:boolean
  skipLap:boolean
  road:boolean
  skipParty:boolean
  /** What starts it again, or what else stands in that place. */
  again?:{id:'film-skip'|'restart'|'story-retry'|'play-field', name:string}
  /** A page of the book that was opened by itself: it alone starts again. */
  page?:{title?:string}
  leave:{id:'ladder'|'story-menu'|'field-exit', name:string}
  /** What there is to do, in words, or the name of the open page. */
  say?:string
  seats?:readonly Seat[]
}

/** The pause of everything that is not a race on a track. */
export function fieldPause(facts:FieldPause):Page {
  const again = facts.again && action(facts.again.id, facts.again.name), label = tr('Play this again','Spila leikinn aftur')
  return {id:'field-pause', title:facts.room ? tr('Still racing','Keppnin heldur áfram') : paused(), say:facts.say ? [facts.say] : undefined, groups:[
    {id:'go', rows:[action('field-resume', tr('Resume','Halda áfram'))]},
    {id:'help', rows:some(
      facts.crew && swap(),
      facts.skipLap && action('story-skip-lap', tr('Skip the lap','Sleppa hringnum')),
      facts.road && action('story-road', tr('Back on the road','Aftur á veginn')),
      facts.skipParty && action('party-skip', tr('Skip to the end','Sleppa þessu')))},
    {id:'set', rows:some(volumeRow(facts.p, 'master'), facts.split && splitRow(facts.p))},
    {id:'more', rows:some(
      facts.page ? action('story-page-replay', label, facts.page.title ? {spoken:label + ' · ' + facts.page.title} : {}) : again,
      action(facts.leave.id, facts.leave.name),
      facts.page && again)},
    {id:'leave', rows:[home()]},
  ], seats:facts.seats, ...lost('field-resume', facts.waiting, facts.seats)}
}

export const storyResetPage = (page:boolean, about?:string) => question('story-reset',
  page ? tr('Start over?','Byrja aftur?') : tr('Whole chapter?','Allur kaflinn?'), about ? [about] : [],
  action('field-resume', tr('Keep playing','Spila áfram')),
  page ? action('story-confirm-page', tr('Start game over','Byrja leik aftur')) : action('story-confirm-chapter', tr('Restart chapter','Byrja kafla aftur')))

export const roomExitPage = (host:boolean) => question('room-exit',
  host ? tr('Close room?','Loka herbergi?') : tr('Leave room?','Fara úr herbergi?'),
  [host ? tr('All drivers will disconnect.','Allir ökumenn aftengjast.') : tr('You will need an invitation to join again.','Þú þarft boð til að komast aftur inn.')],
  action('room-stay', tr('Stay in room','Vera áfram')),
  action('room-leave', host ? tr('Close room','Loka herbergi') : tr('Leave room','Fara úr herbergi')))

export const departurePage = () => question('departure', tr('Leave match?','Hætta í keppni?'),
  [tr('Player 1’s lap will be lost.','Tími fyrri keppanda glatast.')],
  action('keep', tr('Keep playing','Halda áfram')), action('abandon', tr('Leave match','Hætta í keppni')))

export const cupDeparturePage = (retry:boolean, message:string, over:readonly string[]) => question('departure',
  // How far one has come belongs to the question: it is read out with it, and has room for its last figure.
  retry ? tr('Restart round?','Byrja umferð aftur?') : tr('Leave round?','Hætta í umferð?'), [over.join(' · '), message],
  action('keep', tr('Keep playing','Halda áfram')),
  action('abandon', retry ? tr('Restart round','Byrja aftur') : tr('Main menu','Aðalvalmynd')))
