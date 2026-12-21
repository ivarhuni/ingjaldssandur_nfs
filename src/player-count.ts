import { tr } from './i18n'
import type { SplitChoice } from './split-layout'
import { splitScreen } from './split-layout-art'

// Every mode that a second local player can join asks for the player count
// before its own settings. One player always takes the first focus. The
// arena asks too, from More modes rather than the home list.
export type PlayerMode = 'cup'|'race'|'map'|'story'|'arena'
export type PlayerCount = 1|2
export const playerModes:readonly PlayerMode[] = ['cup','race','map','story']
export const choosesPlayers = (name:string):name is PlayerMode=>(playerModes as readonly string[]).includes(name)
export const playerAction = (count:PlayerCount)=>'players-'+count

export function playerCountOf(action:string):PlayerCount|undefined {
  return action==='players-1'?1:action==='players-2'?2:undefined
}

export type Party = {readonly mode:PlayerMode,readonly players:PlayerCount}
export const playsTwo = (party:Party|undefined,mode:PlayerMode)=>party?.mode===mode && party.players===2

// The count belongs to the mode, so it follows the mode into Hlaða. A start
// pressed in the garage resolves against the screen the garage was opened from.
export type PartyContext = {screen:string, from:string, party:Party|undefined, passMode:boolean}
export function partyAction(name:string,{screen,from,party,passMode}:PartyContext) {
  if(passMode)return name
  const here=screen==='garage'?from:screen
  if(here==='cup' && playsTwo(party,'cup')) {
    if(name==='cup-start')return 'split-cup'
    if(name==='cup-resume')return 'split-resume'
  }
  if(here==='map' && playsTwo(party,'map') && name==='race')return 'split-quick'
  return name
}

export type SavedCup = {round:number,track:string}

const svg=(view:string,art:string)=>`<svg aria-hidden="true" focusable="false" viewBox="${view}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
export function controllerArt(colour:string) {
  return svg('0 0 62 42',`
    <path fill="${colour}" stroke="#06162d" stroke-width="3" d="M4 19Q7 0 19 3L24 5H38L43 3Q55 0 58 19L60 32Q59 46 46 36L39 29H23L16 36Q3 46 2 32Z"/>
    <path fill="none" stroke="white" stroke-width="3" d="M9 16Q11 5 19 8M42 8Q50 4 53 14"/>
    <path fill="#0a243f" d="M14 11H19V16H24V21H19V26H14V21H9V16H14Z"/>
    <circle fill="#142342" cx="43" cy="21" r="3.8"/><circle fill="#c93028" cx="50" cy="15" r="3.8"/>`)
}

// The picture tells a non-reader how the screen will look: one view, two
// stacked views, one car with a helper beside the driver, or one view with
// both cars in it.
type Screen = 'split'|'together'|'shared'
// The circuits' second seat is yellow; in the arena yellow is the tape's, so
// seat two is the round's lime there (arena-seats.ts seatColours[1]).
const secondColour=(mode:PlayerMode)=>mode==='arena'?'#9dff4a':'#ffca47'
function screenArt(count:PlayerCount,screen:Screen,layout:SplitChoice='side') {
  const frame='<rect x="2" y="2" width="56" height="38" rx="4" fill="#071b2a" stroke="#c8e4f7" stroke-width="2"/>'
  if(count===1) return svg('0 0 60 42',frame+'<path d="M6 6H54V36H6Z" fill="#5de8ee"/><path d="M20 36L27 12H33L40 36" fill="#12324a"/><path d="M30 15v5m0 6v5" stroke="white" stroke-width="1.6"/>')
  if(screen==='shared') return svg('0 0 60 42',frame+'<path d="M6 6H54V36H6Z" fill="#5de8ee"/><rect x="13" y="20" width="13" height="8" rx="2" fill="#12324a" stroke="white" stroke-width="1.4"/><rect x="34" y="14" width="13" height="8" rx="2" fill="'+secondColour('arena')+'" stroke="#06162d" stroke-width="1.4"/>')
  if(screen==='together') return svg('0 0 60 42',frame+'<path d="M6 6H54V36H6Z" fill="#5de8ee"/><path d="M20 36L27 12H33L40 36" fill="#12324a"/><circle cx="14" cy="14" r="5" fill="#ffca47" stroke="#06162d" stroke-width="1.6"/><circle cx="46" cy="14" r="5" fill="white" stroke="#06162d" stroke-width="1.6"/>')
// The split screen as the chosen layout draws it (src/split-layout-art.ts).
  return svg('0 0 60 42',frame+splitScreen(layout,6,6,48,30))
}

function choice(count:PlayerCount,mode:PlayerMode,saved?:SavedCup,layout:SplitChoice='side') {
  const together=mode==='story'
  const screen:Screen=together?'together':mode==='arena'?'shared':'split'
  const label=count===1?tr('1 player','1 leikmaður'):tr('2 players','2 leikmenn')
  const note=count===1
    ?(together?tr('You drive and help','Þú keyrir og hjálpar'):tr('Full screen','Allur skjárinn'))
    :(together?tr('One drives, one helps','Annar keyrir, hinn hjálpar'):screen==='shared'?tr('One screen','Sami skjár'):tr('Split screen','Skiptur skjár'))
  const id=playerAction(count)
  const devices=count===2?`<span class="player-devices" id="${id}-devices">${tr('Controllers, or share the keyboard','Fjarstýringar eða sama lyklaborðið')}</span>`:''
  const save=saved?`<span class="player-saved" id="${id}-saved">${tr('Saved cup','Vistuð keppni')} · ${saved.round}/3 · ${saved.track}</span>`:''
  const described=[devices&&id+'-devices',save&&id+'-saved'].filter(Boolean).join(' ')
  return `<button class="player-choice" data-act="${id}" data-players="${count}" aria-label="${label} · ${note}"${described?` aria-describedby="${described}"`:''}>
    <span class="player-pads">${controllerArt('#5de8ee')}${count===2?controllerArt(secondColour(mode)):''}</span>
    <strong>${label}</strong>
    <span class="player-view">${screenArt(count,screen,layout)}<small>${note}</small></span>
    ${devices}${save}
  </button>`
}

// Each card names the saved cup it would resume, so the default choice is an informed one.
export function playerCount(mode:PlayerMode,saved:Partial<Record<PlayerCount,SavedCup>>={},motion=true,layout:SplitChoice='side') {
  return `<section class="player-count${motion?' players-motion':''}" data-mode="${mode}" role="group" aria-label="${tr('How many players?','Hve margir spila?')}">${
    choice(1,mode,saved[1],layout)}${choice(2,mode,saved[2],layout)}</section>`
}

// Left and right pick a count. Up reaches Back and Down returns to the choices.
export function playerMove(from:string,a:'left'|'right'|'up'|'down') {
  const chosen=playerCountOf(from)
  if(a==='up')return 'back'
  if(a==='down')return chosen?from:playerAction(1)
  if(!chosen)return playerAction(1)
  return playerAction(a==='left'?1:2)
}
