import { tr } from './i18n'

// Every mode that a second local player can join asks for the player count
// before its own settings. One player always takes the first focus.
export type PlayerMode = 'cup'|'race'|'map'|'story'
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
// stacked views, or one car with a helper beside the driver.
function screenArt(count:PlayerCount,together:boolean) {
  const frame='<rect x="2" y="2" width="56" height="38" rx="4" fill="#071b2a" stroke="#c8e4f7" stroke-width="2"/>'
  if(count===1) return svg('0 0 60 42',frame+'<path d="M6 6H54V36H6Z" fill="#5de8ee"/><path d="M20 36L27 12H33L40 36" fill="#12324a"/><path d="M30 15v5m0 6v5" stroke="white" stroke-width="1.6"/>')
  if(together) return svg('0 0 60 42',frame+'<path d="M6 6H54V36H6Z" fill="#5de8ee"/><path d="M20 36L27 12H33L40 36" fill="#12324a"/><circle cx="14" cy="14" r="5" fill="#ffca47" stroke="#06162d" stroke-width="1.6"/><circle cx="46" cy="14" r="5" fill="white" stroke="#06162d" stroke-width="1.6"/>')
  return svg('0 0 60 42',frame+'<path d="M6 6H54V19.5H6Z" fill="#5de8ee"/><path d="M6 22.5H54V36H6Z" fill="#ffca47"/><path d="M22 19.5L27 8H33L38 19.5M22 36L27 25H33L38 36" fill="#12324a"/>')
}

function choice(count:PlayerCount,mode:PlayerMode,saved?:SavedCup) {
  const together=mode==='story'
  const label=count===1?tr('1 player','1 leikmaður'):tr('2 players','2 leikmenn')
  const note=count===1
    ?(together?tr('You drive and help','Þú keyrir og hjálpar'):tr('Full screen','Allur skjárinn'))
    :(together?tr('One drives, one helps','Annar keyrir, hinn hjálpar'):tr('Split screen','Skiptur skjár'))
  const id=playerAction(count)
  const devices=count===2?`<span class="player-devices" id="${id}-devices">${tr('Controllers, or share the keyboard','Fjarstýringar eða sama lyklaborðið')}</span>`:''
  const save=saved?`<span class="player-saved" id="${id}-saved">${tr('Saved cup','Vistuð keppni')} · ${saved.round}/3 · ${saved.track}</span>`:''
  const described=[devices&&id+'-devices',save&&id+'-saved'].filter(Boolean).join(' ')
  return `<button class="player-choice" data-act="${id}" data-players="${count}" aria-label="${label} · ${note}"${described?` aria-describedby="${described}"`:''}>
    <span class="player-pads">${controllerArt('#5de8ee')}${count===2?controllerArt('#ffca47'):''}</span>
    <strong>${label}</strong>
    <span class="player-view">${screenArt(count,together)}<small>${note}</small></span>
    ${devices}${save}
  </button>`
}

// Each card names the saved cup it would resume, so the default choice is an informed one.
export function playerCount(mode:PlayerMode,saved:Partial<Record<PlayerCount,SavedCup>>={},motion=true) {
  return `<section class="player-count${motion?' players-motion':''}" role="group" aria-label="${tr('How many players?','Hve margir spila?')}">${
    choice(1,mode,saved[1])}${choice(2,mode,saved[2])}</section>`
}

// Left and right pick a count. Up reaches Back and Down returns to the choices.
export function playerMove(from:string,a:'left'|'right'|'up'|'down') {
  const chosen=playerCountOf(from)
  if(a==='up')return 'back'
  if(a==='down')return chosen?from:playerAction(1)
  if(!chosen)return playerAction(1)
  return playerAction(a==='left'?1:2)
}
