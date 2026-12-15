import { isIcelandic } from './i18n'
import type { Profile } from './profile'

// Inked miniatures for the settings rows. The button text and value remain
// the accessible name. No text, ids or external references in the artwork.
const ink='#091729', paper='#fffaf2', ice='#60eeef', sea='#207fb5', gold='#ffd34d', red='#ff5039'
const gamepad = `
  <path fill="#638bb4" d="M16 25l5-13q5-6 16-2l2 11m11 0 2-11q12-4 16 2l5 14"/>
  <path fill="${paper}" d="M10 35Q14 9 31 14l6 3h14l6-3q17-5 21 21l5 21q1 12-10 8L57 49H31L15 64Q4 68 5 56Z"/>
  <path stroke="none" fill="#a7cade" d="M8 59q7-1 19-18h35q12 18 18 18-1 6-7 3L58 47H30L15 62q-6 2-7-3"/>
  <path fill="${ink}" d="M21 23h7v6h6v7h-6v6h-7v-6h-6v-7h6Z"/>
  <g class="keycap"><circle fill="${red}" cx="65" cy="26" r="5"/><circle fill="${gold}" cx="56" cy="36" r="5"/><circle fill="${ice}" cx="72" cy="38" r="4"/></g>
  <path stroke="${sea}" stroke-width="4" d="M41 26h6"/>
  <circle fill="#496797" cx="40" cy="40" r="6"/>`

const rivalCar = (paint:string)=>`
  <path fill="${ink}" d="M2 25v10q0 4 9 2v-9h29v9q9 2 9-2V25Z"/>
  <path fill="${paint}" d="M2 28V17l5-4 5-10q11-4 27 0l5 10 5 4v11q-25 6-47 0Z"/>
  <path fill="#2a5884" d="m10 13 4-8h22l4 8Z"/>
  <path stroke="none" fill="${ice}" d="M17 6h10l-8 6h-6Z"/>
  <path stroke="${paper}" stroke-width="4" d="m7 19 7 2m30-2-7 2"/>
  <path fill="${ink}" d="m16 25 2-3h15l2 3Z"/>`
const opponents=`<g transform="translate(32 7)">${rivalCar(ice)}</g>
  <g class="front-car"><g transform="translate(4 24)">${rivalCar(red)}</g></g>`

const wheel = `
  <g class="wheel-grip">
    <circle fill="#204268" cx="41" cy="36" r="29"/>
    <circle fill="${ink}" cx="41" cy="36" r="21"/>
    <path fill="#d3f3ff" d="m18 29 23 3 23-3v8l-13 5-6 17h-8l-6-17-13-5Z"/>
    <path fill="none" stroke="#9fcfe4" stroke-width="4" d="M16 31a26 26 0 0 1 49-4M25 56q11 9 23 5"/>
    <path stroke="${gold}" stroke-width="6" d="M38 11h6"/>
    <circle fill="${red}" cx="41" cy="36" r="9"/>
  </g>
  <path fill="${ice}" d="M58 66Q57 45 69 37l-6-5 18-6 1 20-6-5q-10 8-8 22Z"/>`

function shifter(manual:boolean) {
  return `<path fill="#5e87a9" d="M17 55q27-12 54 0l4 7q-30 12-62 0Z"/>
    <path fill="#29436a" d="M22 56q22 7 44 0L55 41H33Z"/>
    <path fill="#89b6cd" d="M30 48q13 4 28 0l-5-6H35Z"/>
    <g transform="rotate(${manual?16:-16} 44 46)">
      <path fill="${paper}" d="M39 22h10v20q-5 4-10 0Z"/>
      <circle fill="${red}" cx="44" cy="21" r="16"/>
      <path fill="none" stroke="${paper}" stroke-width="3" d="M36 14v13m8-13v13m8-13v13M36 21h16"/>
    </g>`
}
function camera(view:number) {
  const radius=[14,10,18][view]??14
  return `<path fill="${gold}" d="M15 27V14h13v12m6-5 4-12h20l5 12"/>
    <rect fill="#346b9d" x="7" y="20" width="74" height="43" rx="8"/>
    <path fill="${ice}" d="M7 33V23q0-6 7-6h59q8 0 8 8v8Z"/>
    <circle fill="${red}" cx="20" cy="26" r="4"/>
    <circle fill="${paper}" cx="48" cy="41" r="22"/>
    <circle fill="#26426c" cx="48" cy="41" r="${radius}"/>
    <circle class="glint" fill="${ice}" stroke="none" cx="45" cy="37" r="4"/>`
}
const rush=`
  <path fill="none" stroke="${ice}" stroke-width="5" d="M9 23h22M4 36h29M12 49h15"/>
  <path fill="${gold}" d="M48 6h30L56 29h18L27 67l11-26H21Z"/>
  <path fill="#ff8426" stroke="none" d="m52 32 15 0-34 28 15-23H28l33-23Z"/>`
const monitor=`
  <path fill="#779bb5" d="M35 51h18l2 9 11 3v4H22v-4l11-3Z"/>
  <rect fill="${paper}" x="5" y="6" width="78" height="50" rx="6"/>
  <path fill="${ice}" d="M11 12h66v36H11Z"/>
  <circle fill="${gold}" stroke-width="2" cx="61" cy="23" r="8"/>
  <path fill="#307baa" d="M11 44 33 19l16 16 6-5 22 13v5H11Z"/>
  <path fill="${paper}" stroke-width="2" d="M22 31 33 19l11 11-7-1-3 5-4-6Z"/>`
function speaker(level:number) {
  const waves=['M49 27q8 9 0 18','M59 18q16 18 0 36','M69 10q22 26 0 52']
  return `<path fill="${gold}" d="M7 24h14L41 8v56L21 48H7Z"/>
    <path fill="#fa8826" d="M7 24h14v24H7Z"/>
    <path stroke="${paper}" d="m27 26 9-7"/>
    <g class="sound-waves" fill="none" stroke-width="5">${waves.map((d,i)=>
      `<path stroke="${level>i/3?ice:'#426787'}" d="${d}"/>`).join('')}</g>`
}
const notes=`
  <path fill="${gold}" d="M65 6 24 15v30q-20 0-19 14 3 11 19 5 8-3 8-11V30l27-6v14q-20 0-19 14 3 11 19 5 9-3 9-11V8Z"/>
  <path stroke="${paper}" d="m30 19 29-6"/>
  <path fill="${ice}" d="m76 34 3 7 7 2-7 3-3 7-3-7-7-3 7-2Z"/>`
const horn=`
  <g class="sound-waves" fill="none" stroke="${gold}" stroke-width="5"><path d="m12 12 7 6M5 34h9M11 55l8-6"/></g>
  <path fill="${gold}" d="M25 12q12 18 35 18v10q-21 1-35 18Z"/>
  <path fill="#f7882d" d="M22 10q-7 25 0 50h7q-6-25 0-50Z"/>
  <path fill="${paper}" d="M49 28h11v14H49Z"/>
  <circle fill="${red}" cx="69" cy="35" r="15"/>
  <path fill="none" stroke="${paper}" d="M60 32q1-5 8-6"/>`
function language(icelandic:boolean) {
  const is=`<path fill="#1950a0" d="M1 1h51v34H1Z"/><path stroke="${paper}" stroke-width="10" stroke-linecap="butt" d="M18 2v32M2 18h49"/><path stroke="#f1283a" stroke-width="5" stroke-linecap="butt" d="M18 2v32M2 18h49"/>`
  const en=`<path fill="#243b8d" d="M1 1h51v34H1Z"/><path stroke="${paper}" stroke-width="6" stroke-linecap="butt" d="M3 3 50 33M3 33 50 3"/><path stroke="#f1283a" stroke-width="2" d="M3 3 50 33M3 33 50 3"/><path stroke="${paper}" stroke-width="11" stroke-linecap="butt" d="M26 2v32M2 18h49"/><path stroke="#f1283a" stroke-width="6" stroke-linecap="butt" d="M26 2v32M2 18h49"/>`
  return `<g transform="translate(5 8) rotate(-6 27 18)">${icelandic?en:is}</g>
    <g transform="translate(28 27) rotate(6 27 18)">${icelandic?is:en}</g>`
}
const record=`
  <path fill="#f29b35" d="M6 51V15q0-5 6-5h20l8 7h28q7 0 7 8v26Z"/>
  <g class="disc"><circle fill="#233e67" cx="52" cy="31" r="26"/>
    <path stroke="${ice}" fill="none" d="M34 30q1-12 14-16M70 31q0 11-12 16"/>
    <circle fill="${red}" cx="52" cy="31" r="10"/><circle fill="${paper}" cx="52" cy="31" r="3"/></g>
  <path fill="${gold}" d="m10 37 61-3q7 0 5 6l-6 21q0 3-6 3H13q-6 0-6-5l-2-17q0-5 5-5Z"/>
  <path stroke="${paper}" stroke-width="4" d="M15 43h22"/>`
const map=`
  <path fill="#b3dd77" d="m6 17 26-8 24 11 25-8v46l-25 7-24-10-26 7Z"/>
  <path fill="${ice}" stroke="none" d="m8 22 11-2 8 15 19 4 6 11 27-8v9l-31 8-8-13-20-4Z"/>
  <path fill="none" d="M32 9v46m24-35v45"/>
  <path stroke="${paper}" stroke-width="4" stroke-dasharray="4 7" fill="none" d="M14 51q12-24 44-9"/>
  <g class="map-pin"><path fill="${red}" d="M58 44Q28 7 58 5q30 2 0 39Z"/>
  <circle fill="${paper}" cx="58" cy="20" r="6"/></g>`

const pictures = {
  controls:gamepad, level:opponents, assist:wheel, gearbox:(p:Profile)=>shifter(p.manual),
  camera:(p:Profile)=>camera(p.camera), motion:rush, quality:monitor,
  master:(p:Profile)=>speaker(p.master), music:notes, sfx:horn,
  language:()=>language(isIcelandic()), playlist:record, credits:map,
}
export type SettingName = keyof typeof pictures
const cross=`<path fill="none" stroke="${ink}" stroke-width="10" d="M56 43l20 20m0-20L56 63"/>
  <path fill="none" stroke="${red}" stroke-width="6" d="M56 43l20 20m0-20L56 63"/>`
const padlock=`<svg class="setting-lock" viewBox="0 0 88 72" aria-hidden="true" focusable="false">
  <path stroke="#abc6d8" stroke-width="7" fill="none" d="M31 33V23a13 13 0 0 1 26 0v10"/>
  <rect x="22" y="28" width="44" height="35" rx="6" fill="#89a5ba"/>
  <circle cx="44" cy="42" r="6" fill="${ink}"/>
  <path stroke="${ink}" stroke-width="6" d="M44 42v12"/>
</svg>`

export function settingPicture(name:SettingName,p:Profile) {
  const picture=pictures[name]
  const silent=(name==='master'||name==='music'||name==='sfx')&&p[name]===0
  return `<svg class="setting-illustration" viewBox="0 0 88 72" aria-hidden="true" focusable="false">
    <g stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${typeof picture==='string'?picture:picture(p)}${silent?cross:''}</g>
  </svg>`
}

export function settingIndicator(name:SettingName,p:Profile) {
  switch(name) {
    case 'master': case 'music': case 'sfx':
      return `<b class="setting-meter" aria-hidden="true" style="--volume:${Math.round(p[name]*100)}%"></b>`
    case 'assist': case 'motion':
      return `<b class="setting-switch" aria-hidden="true" data-on="${p[name]}"></b>`
    case 'level': {
      const count={rookie:1,club:2,pro:3}[p.level]
      return `<b class="setting-rank" aria-hidden="true" data-count="${count}"><u></u><u></u><u></u></b>`
    }
    default: return ''
  }
}

export function illustrateSettings(ui:HTMLElement,p:Profile,changed?:string) {
  for(const row of ui.querySelectorAll('.settings-book > .locked'))
    row.insertAdjacentHTML('afterbegin',padlock)
  for(const row of ui.querySelectorAll<HTMLElement>('.settings-book > button')) {
    const name=row.dataset.act as SettingName
    if(!Object.hasOwn(pictures,name))continue
    if(name===changed)row.classList.add('setting-changed')
    row.querySelector(':scope > svg')?.remove()
    row.insertAdjacentHTML('afterbegin',settingPicture(name,p))
    row.querySelector('span')?.insertAdjacentHTML('beforeend',settingIndicator(name,p))
  }
}
