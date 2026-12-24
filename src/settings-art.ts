import { isIcelandic } from './i18n'
import { preset } from './graphics'
import type { Profile } from './profile'
import { titleSeasonNow, type Season } from './title-season'
import type { SplitChoice } from './split-layout'
import { splitLayoutArt, splitTurn } from './split-layout-art'

// Inked miniatures for the settings rows. The button text and value remain
// the accessible name. No text, ids or external references in the artwork.
// Each picture shows its row's value, and acts the change out once when the
// value changes (decision 6.4): in 400 ms or less, ending on exactly the
// still picture of the new value.
const ink='#091729', paper='#fffaf2', ice='#60eeef', sea='#207fb5', gold='#ffd34d', red='#ff5039'
const dim='#426787', glove='#ffb347'
const gamepad = `
  <path fill="#638bb4" d="M16 25l5-13q5-6 16-2l2 11m11 0 2-11q12-4 16 2l5 14"/>
  <path fill="${paper}" d="M10 35Q14 9 31 14l6 3h14l6-3q17-5 21 21l5 21q1 12-10 8L57 49H31L15 64Q4 68 5 56Z"/>
  <path stroke="none" fill="#a7cade" d="M8 59q7-1 19-18h35q12 18 18 18-1 6-7 3L58 47H30L15 62q-6 2-7-3"/>
  <path fill="${ink}" d="M21 23h7v6h6v7h-6v6h-7v-6h-6v-7h6Z"/>
  <g class="keycap"><circle fill="${red}" cx="65" cy="26" r="5"/><circle fill="${gold}" cx="56" cy="36" r="5"/><circle fill="${ice}" cx="72" cy="38" r="4"/></g>
  <path stroke="${sea}" stroke-width="4" d="M41 26h6"/>
  <g class="stick"><circle fill="#496797" cx="40" cy="40" r="6"/><circle fill="#7fa3c4" stroke="none" cx="38.5" cy="38.5" r="2"/></g>`

const rivalCar = (paint:string)=>`
  <path fill="${ink}" d="M2 25v10q0 4 9 2v-9h29v9q9 2 9-2V25Z"/>
  <path fill="${paint}" d="M2 28V17l5-4 5-10q11-4 27 0l5 10 5 4v11q-25 6-47 0Z"/>
  <path fill="#2a5884" d="m10 13 4-8h22l4 8Z"/>
  <path stroke="none" fill="${ice}" d="M17 6h10l-8 6h-6Z"/>
  <path stroke="${paper}" stroke-width="4" d="m7 19 7 2m30-2-7 2"/>
  <path fill="${ink}" d="m16 25 2-3h15l2 3Z"/>`
// A starting grid seen from behind: the nearest rival first.
const grid=[{x:3,y:30,s:1,paint:red},{x:34,y:15,s:.82,paint:ice},{x:55,y:3,s:.64,paint:gold}]
const rivals={rookie:1,club:2,pro:3} as const
const rival=(i:number)=>`<g class="rival" data-rival="${i}" transform="translate(${grid[i].x} ${grid[i].y}) scale(${grid[i].s})">${rivalCar(grid[i].paint)}</g>`
const opponents=(level:Profile['level'])=>grid.slice(0,rivals[level]).map((_,i)=>rival(i)).reverse().join('')

const hands=()=>[[15,25,-28],[67,25,28]].map(([x,y,turn])=>`<g class="hand" transform="translate(${x} ${y}) rotate(${turn})">
    <rect fill="${glove}" x="-6" y="-8" width="12" height="16" rx="5"/>
    <path fill="${glove}" d="M${turn<0?'-6':'6'} 1q${turn<0?'-6 0-6':'6 0 6'} 6"/>
    <path fill="none" stroke-width="2" d="M-3-3h6M-3 1h6"/></g>`).join('')
const wheel = (held:boolean)=>`
  <g class="wheel-grip">
    <circle fill="#204268" cx="41" cy="36" r="29"/>
    <circle fill="${ink}" cx="41" cy="36" r="21"/>
    <path fill="#d3f3ff" d="m18 29 23 3 23-3v8l-13 5-6 17h-8l-6-17-13-5Z"/>
    <path fill="none" stroke="#9fcfe4" stroke-width="4" d="M16 31a26 26 0 0 1 49-4M25 56q11 9 23 5"/>
    <path stroke="${gold}" stroke-width="6" d="M38 11h6"/>
    <circle fill="${red}" cx="41" cy="36" r="9"/>
    ${held?'<g class="hands">'+hands()+'</g>':''}
  </g>
  <path fill="${ice}" d="M58 66Q57 45 69 37l-6-5 18-6 1 20-6-5q-10 8-8 22Z"/>`

const gearAngle=(manual:boolean)=>manual?16:-16
function shifter(manual:boolean) {
  return `<path fill="#5e87a9" d="M17 55q27-12 54 0l4 7q-30 12-62 0Z"/>
    <path fill="#29436a" d="M22 56q22 7 44 0L55 41H33Z"/>
    <path fill="#89b6cd" d="M30 48q13 4 28 0l-5-6H35Z"/>
    <path fill="none" stroke="${manual?dim:gold}" stroke-width="4" d="M11 24v18"/>
    <path fill="none" stroke="${manual?gold:dim}" stroke-width="3.5" d="M70 24v18m9-18v18m-9-9h9"/>
    <g class="lever" style="transform-origin:44px 46px;rotate:${gearAngle(manual)}deg">
      <path fill="${paper}" d="M39 22h10v20q-5 4-10 0Z"/>
      <circle fill="${red}" cx="44" cy="21" r="16"/>
      <path fill="none" stroke="${paper}" stroke-width="3" d="M36 14v13m8-13v13m8-13v13M36 21h16"/>
    </g>`
}

// Chase, wide chase, bumper and the driver's seat: where the little camera stands.
const shots=[{x:20,y:25},{x:3,y:9},{x:73,y:38},{x:47,y:30}]
function camera(view:number) {
  const at=shots[view]??shots[0]
  return `<path fill="none" stroke="${dim}" stroke-width="3" d="M2 63h84"/>
    <path fill="#d0283a" d="M34 56v-9q0-5 5-6l7-1 7-8q2-2 6-2h11q4 0 6 3l5 7q6 1 6 6v10Z"/>
    <path fill="${ice}" stroke-width="2" d="M50 39l5-6h6v6Zm14 0v-6h6l5 6Z"/>
    <circle fill="${ink}" cx="45" cy="57" r="6"/><circle fill="${ink}" cx="75" cy="57" r="6"/>
    <circle fill="${paper}" stroke="none" cx="45" cy="57" r="2"/><circle fill="${paper}" stroke="none" cx="75" cy="57" r="2"/>
    <g class="cam" style="translate:${at.x}px ${at.y}px" stroke-width="2">
      <path fill="${ice}" stroke="none" opacity=".4" d="M13 5l14-7v14Z"/>
      <path fill="${gold}" d="M2 0v-3h5v3"/>
      <rect fill="#346b9d" x="0" y="0" width="14" height="10" rx="2"/>
      <circle fill="${paper}" cx="10" cy="5" r="3.6"/><circle fill="#26426c" stroke="none" cx="10" cy="5" r="1.8"/>
      <circle fill="${red}" stroke="none" cx="3.5" cy="3.5" r="1.4"/>
    </g>`
}

function rush(on:boolean) {
  return `<path class="rush-lines" fill="none" stroke="${on?ice:dim}" stroke-width="5" opacity="${on?1:.6}" d="M9 23h22M4 36h29M12 49h15"/>
  <path fill="${on?gold:'#8aa0b4'}" d="M48 6h30L56 29h18L27 67l11-26H21Z"/>
  <path fill="${on?'#ff8426':'#5f7891'}" stroke="none" d="m52 32 15 0-34 28 15-23H28l33-23Z"/>`
}

const sparkleAt=[[52,17],[22,22],[70,40],[33,39],[65,25],[16,35]]
const sparkles={low:1,medium:3,high:6} as const
const sparkle=([x,y]:number[])=>`<path class="sparkle" fill="${paper}" stroke-width="1.6" d="M${x} ${y-6}l1.7 4.3 4.3 1.7-4.3 1.7-1.7 4.3-1.7-4.3-4.3-1.7 4.3-1.7Z"/>`
const qualityTier=(p:Profile)=>p.quality==='performance'?'low':preset(p)
function monitor(p:Profile) {
  return `
  <path fill="#779bb5" d="M35 51h18l2 9 11 3v4H22v-4l11-3Z"/>
  <rect fill="${paper}" x="5" y="6" width="78" height="50" rx="6"/>
  <path fill="${ice}" d="M11 12h66v36H11Z"/>
  <path fill="#307baa" d="M11 44 33 19l16 16 6-5 22 13v5H11Z"/>
  <path fill="${paper}" stroke-width="2" d="M22 31 33 19l11 11-7-1-3 5-4-6Z"/>
  ${sparkleAt.slice(0,sparkles[qualityTier(p)]).map(sparkle).join('')}`
}
function speaker(level:number) {
  const waves=['M49 27q8 9 0 18','M59 18q16 18 0 36','M69 10q22 26 0 52']
  return `<path fill="${gold}" d="M7 24h14L41 8v56L21 48H7Z"/>
    <path fill="#fa8826" d="M7 24h14v24H7Z"/>
    <path stroke="${paper}" d="m27 26 9-7"/>
    <g class="sound-waves" fill="none" stroke-width="5">${waves.map((d,i)=>
      `<path class="wave${level>i/3?' lit':''}" stroke="${level>i/3?ice:dim}" d="${d}"/>`).join('')}</g>`
}
const notes=`
  <g class="notes"><path fill="${gold}" d="M65 6 24 15v30q-20 0-19 14 3 11 19 5 8-3 8-11V30l27-6v14q-20 0-19 14 3 11 19 5 9-3 9-11V8Z"/>
  <path stroke="${paper}" d="m30 19 29-6"/></g>
  <path fill="${ice}" d="m76 34 3 7 7 2-7 3-3 7-3-7-7-3 7-2Z"/>`
const horn=`
  <g class="sound-waves" fill="none" stroke="${gold}" stroke-width="5"><path d="m12 12 7 6M5 34h9M11 55l8-6"/></g>
  <path fill="${gold}" d="M25 12q12 18 35 18v10q-21 1-35 18Z"/>
  <path fill="#f7882d" d="M22 10q-7 25 0 50h7q-6-25 0-50Z"/>
  <path fill="${paper}" d="M49 28h11v14H49Z"/>
  <g class="bulb"><circle fill="${red}" cx="69" cy="35" r="15"/>
  <path fill="none" stroke="${paper}" d="M60 32q1-5 8-6"/></g>`
function language(icelandic:boolean) {
  const is=`<path fill="#1950a0" d="M1 1h51v34H1Z"/><path stroke="${paper}" stroke-width="10" stroke-linecap="butt" d="M18 2v32M2 18h49"/><path stroke="#f1283a" stroke-width="5" stroke-linecap="butt" d="M18 2v32M2 18h49"/>`
  const en=`<path fill="#243b8d" d="M1 1h51v34H1Z"/><path stroke="${paper}" stroke-width="6" stroke-linecap="butt" d="M3 3 50 33M3 33 50 3"/><path stroke="#f1283a" stroke-width="2" d="M3 3 50 33M3 33 50 3"/><path stroke="${paper}" stroke-width="11" stroke-linecap="butt" d="M26 2v32M2 18h49"/><path stroke="#f1283a" stroke-width="6" stroke-linecap="butt" d="M26 2v32M2 18h49"/>`
  return `<g transform="translate(5 8) rotate(-6 27 18)">${icelandic?en:is}</g>
    <g transform="translate(28 27) rotate(6 27 18)"><g class="flag-front">${icelandic?is:en}</g></g>`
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

// Brekka by season for the title scene's row: white walls, a green hipped
// roof and no chimney, with blossom, sun, leaves or snow. Auto adds a little
// calendar, because the date chooses.
const ground={spring:'#8fd46a',summer:'#5cc24a',autumn:'#d6a443',winter:'#eef6fb'} as const
function brekka(season:Season, auto:boolean) {
  const flora={
    spring:`<path fill="#7a5134" d="M73 56V40"/><circle fill="#9be07a" cx="73" cy="34" r="10"/>
      ${[[67,30],[77,28],[72,38],[79,36],[66,38]].map(([x,y])=>`<circle class="bloom" fill="#ffb6d9" stroke-width="2" cx="${x}" cy="${y}" r="3"/>`).join('')}`,
    summer:`<g class="sun"><g class="rays" stroke="${gold}" stroke-width="3">${[0,45,90,135,180,225,270,315].map(a=>
      `<path d="M${(14+Math.cos(a*Math.PI/180)*11).toFixed(1)} ${(15+Math.sin(a*Math.PI/180)*11).toFixed(1)}l${(Math.cos(a*Math.PI/180)*5).toFixed(1)} ${(Math.sin(a*Math.PI/180)*5).toFixed(1)}"/>`).join('')}</g>
      <circle fill="${gold}" cx="14" cy="15" r="7"/></g>`,
    autumn:`<path fill="#7a5134" d="M73 56V40"/><circle fill="#e07b2b" cx="73" cy="34" r="10"/>
      ${[[64,46],[80,44],[70,52],[84,30]].map(([x,y],i)=>`<path class="leaf" fill="${i%2?'#ff5a2c':'#ffb02e'}" stroke-width="2" d="M${x} ${y-4}q5 4 0 8q-5-4 0-8Z"/>`).join('')}`,
    winter:`${[[12,12],[26,6],[70,10],[80,24],[8,30],[64,30],[46,8],[84,42]].map(([x,y])=>
      `<circle class="flake" fill="white" stroke-width="1.5" cx="${x}" cy="${y}" r="2.6"/>`).join('')}`,
  }[season]
  return `<path class="ground" fill="${ground[season]}" d="M2 54q42-6 84 0v14H2Z"/>
    ${flora}
    <path fill="${paper}" d="M21 36h38v21H21Z"/>
    <path fill="#3c9a4c" d="M16 37l10-14h28l10 14Z"/>
    <path fill="none" stroke="#2c6f39" stroke-width="2" d="M26 23l-4 14m32-14 4 14"/>
    <path fill="${sea}" stroke-width="2" d="M36 45h8v12h-8Z"/>
    <path fill="#bde3f2" stroke-width="2" d="M25 41h7v6h-7Zm23 0h7v6h-7Z"/>
    ${auto?`<g class="auto-badge" stroke-width="2"><rect fill="${paper}" x="66" y="50" width="18" height="17" rx="2"/>
      <path fill="${red}" d="M66 52q0-2 2-2h14q2 0 2 2v4H66Z"/>
      <path stroke="${ink}" d="M70 48v4m10-4v4"/><circle fill="${ink}" stroke="none" cx="75" cy="61" r="2.4"/></g>`:''}`
}

const pictures = {
  controls:gamepad, level:(p:Profile)=>opponents(p.level), assist:(p:Profile)=>wheel(p.assist),
  gearbox:(p:Profile)=>shifter(p.manual), camera:(p:Profile)=>camera(p.camera),
  'split-layout':(p:Profile)=>splitLayoutArt(p.split ?? 'side'), motion:(p:Profile)=>rush(p.motion), quality:monitor,
  'title-season':(p:Profile)=>brekka(titleSeasonNow(p),p.titleSeason==='auto'),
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
    <g class="art" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${typeof picture==='string'?picture:picture(p)}${silent?cross:''}</g>
  </svg>`
}

export function settingIndicator(name:SettingName,p:Profile) {
  switch(name) {
    case 'master': case 'music': case 'sfx':
      return `<b class="setting-meter" aria-hidden="true" style="--volume:${Math.round(p[name]*100)}%"></b>`
    case 'assist': case 'motion':
      return `<b class="setting-switch" aria-hidden="true" data-on="${p[name]}"></b>`
    case 'level': {
      const count=rivals[p.level]
      return `<b class="setting-rank" aria-hidden="true" data-count="${count}"><u></u><u></u><u></u></b>`
    }
    default: return ''
  }
}

// What a changed row sounds like and how strongly the car answers it (main.ts
// plays the cue and passes the answer to the world). Volume rows tick at their
// new level, so the effects row previews itself; switches click up for on and
// down for off; stepped rows tick higher the further along their list.
export type SettingAnswer = {cue:'tick'|'toggle', value:number, answer:number}
export function settingAnswer(name:string,p:Profile):SettingAnswer|undefined {
  switch(name) {
    case 'master': case 'music': case 'sfx': return {cue:'tick',value:p[name],answer:.3}
    case 'assist': case 'motion': return {cue:'toggle',value:p[name]?1:0,answer:.6}
    case 'gearbox': return {cue:'toggle',value:p.manual?1:0,answer:.6}
    case 'level': return {cue:'tick',value:(rivals[p.level]-1)/2,answer:.45}
    case 'camera': return {cue:'tick',value:p.camera/3,answer:.45}
    case 'split-layout': return {cue:'tick',value:['side','stack','dynamic'].indexOf(p.split)/2,answer:.45}
    case 'title-season': return {cue:'tick',value:['auto','spring','summer','autumn','winter'].indexOf(p.titleSeason)/4,answer:.6}
  }
}

// --- each picture performs its change ----------------------------------------
// Web Animations on transform, translate, rotate, scale and opacity, from the
// old value's pose into the new still. Each animation is named perform-<row>,
// so checks can find, hold and step them. A part that leaves (a rival car,
// the gloves, the horn's spark) is a temporary copy that fades and is removed.
// The easings are the menu's tokens (src/flow.ts): OUT arrives, IN leaves, POP lands.
const OUT='cubic-bezier(.16,1,.3,1)', IN='cubic-bezier(.5,0,.75,0)', POP='cubic-bezier(.3,1.45,.55,1)'
type Play = (el:Element|null|undefined, frames:Keyframe[], timing:KeyframeAnimationOptions)=>void
type Perform = (art:SVGGElement, play:Play, was:string, now:string, delta:1|-1)=>void
const temporary = (parent:Element, markup:string, before?:Element|null)=>{
  const g = document.createElementNS('http://www.w3.org/2000/svg','g')
  g.setAttribute('class','leaving')
  g.innerHTML = markup
  parent.insertBefore(g, before===undefined ? parent.firstChild : before)
  return g
}
// Where the split picture seats each car (src/split-layout-art.ts draws them):
// x, y and scale in the screen's own units, seat one first.
export const splitSeats = (choice:SplitChoice)=>[...splitLayoutArt(choice).matchAll(/class="seat-car"[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)"/g)]
  .map(m=>({x:Number(m[1]),y:Number(m[2]),s:Number(m[3])}))
const performs:Partial<Record<SettingName,Perform>> = {
  level(art,play,was,now) {
    const from=rivals[was as Profile['level']] ?? 1, to=rivals[now as Profile['level']] ?? 1
    for (let i=0;i<to;i++) {
      const car=art.querySelector('[data-rival="'+i+'"]')
      if (i>=from) play(car,[{translate:'38px -4px',opacity:0},{translate:'0 0',opacity:1}],{duration:320,delay:(i-from)*50,easing:OUT})
      else play(car,[{translate:'0 0'},{translate:'0 -4px',offset:.4},{translate:'0 0'}],{duration:260,easing:'ease-out'})
    }
    for (let i=to;i<from;i++)
      play(temporary(art,rival(i)),[{translate:'0 0',opacity:1},{translate:'40px -6px',opacity:0}],{duration:300,delay:(from-1-i)*40,easing:IN,fill:'forwards'})
  },
  assist(art,play,was,now) {
    const grip=art.querySelector('.wheel-grip')
    play(grip,[{rotate:now==='true'?'-14deg':'10deg'},{rotate:'0deg'}],{duration:380,easing:POP})
    if (now==='true') {
      art.querySelectorAll('.hand').forEach((hand,i)=>play(hand,[{translate:(i?14:-14)+'px 18px',opacity:0},{translate:'0 0',opacity:1}],{duration:320,delay:i*40,easing:OUT}))
    } else if (was==='true') {
      const gone=temporary(art,hands(),null)
      grip?.append(gone)
      gone.querySelectorAll('.hand').forEach((hand,i)=>play(hand,[{translate:'0 0',opacity:1},{translate:(i?16:-16)+'px 20px',opacity:0}],{duration:300,delay:i*30,easing:IN,fill:'forwards'}))
    }
  },
  gearbox(art,play,was,now) {
    play(art.querySelector('.lever'),[{rotate:gearAngle(was==='true')+'deg'},{rotate:gearAngle(now==='true')+'deg'}],{duration:360,easing:POP})
  },
  camera(art,play,was,now) {
    const a=shots[Number(was)]??shots[0], b=shots[Number(now)]??shots[0]
    play(art.querySelector('.cam'),[{translate:a.x+'px '+a.y+'px'},{translate:b.x+'px '+b.y+'px'}],{duration:380,easing:POP})
  },
  'split-layout'(art,play,was,now) {
    const a=was as SplitChoice, b=now as SplitChoice
    if (!Object.hasOwn(splitTurn,a) || !Object.hasOwn(splitTurn,b)) return
    // The halves and the seam turn to the new layout, and each car drives
    // from its old seat to its new one. Landing on together and apart, the
    // spark where the screen opens pops last; leaving it, the spark fades.
    play(art.querySelector('.split-turn'),[{rotate:splitTurn[a]+'deg'},{rotate:splitTurn[b]+'deg'}],{duration:380,easing:POP})
    const from=splitSeats(a), to=splitSeats(b)
    art.querySelectorAll('.seat-car').forEach((car,i)=>{
      const o=from[i], n=to[i]
      if (!o || !n) return
      // Scale about the screen's centre, then move: the first frame is the old seat exactly.
      const k=o.s/n.s
      play(car,[{translate:(o.x-k*n.x)+'px '+(o.y-k*n.y)+'px',scale:String(k)},{translate:'0px 0px',scale:'1'}],{duration:360,delay:i*30,easing:OUT})
    })
    if (b==='dynamic') play(art.querySelector('.split-spark'),[{scale:0,opacity:0},{scale:0,opacity:0,offset:.45},{scale:1.5,opacity:1,offset:.78},{scale:1,opacity:1}],{duration:380,easing:'ease-out'})
    else if (a==='dynamic') {
      const screen=art.querySelector('svg[data-layout]'), spark=/<path class="split-spark"[^>]*\/>/.exec(splitLayoutArt('dynamic'))?.[0]
      if (screen && spark) play(temporary(screen,spark,null),[{scale:1,opacity:1},{scale:0,opacity:0}],{duration:220,easing:IN,fill:'forwards'})
    }
  },
  motion(art,play,was,now) {
    if (now==='true') play(art,[{translate:'0 0'},{translate:'-3px 1px'},{translate:'3px -1px'},{translate:'-2px 1px'},{translate:'2px 0'},{translate:'0 0'}],{duration:300,easing:'linear'})
    else play(art.querySelector('.rush-lines'),[{opacity:1},{opacity:.6}],{duration:300,easing:'ease-out'})
  },
  quality(art,play) {
    art.querySelectorAll('.sparkle').forEach((s,i)=>play(s,[{scale:0,opacity:0},{scale:1.4,opacity:1,offset:.6},{scale:1,opacity:1}],{duration:300,delay:i*15,easing:'ease-out'}))
  },
  master(art,play,was,now) {
    const lit=[...art.querySelectorAll('.wave.lit')]
    lit.forEach((wave,i)=>play(wave,[{scale:.5,opacity:.3},{scale:1.12,opacity:1,offset:.65},{scale:1,opacity:1}],{duration:260,delay:i*55,easing:'ease-out'}))
    if (!lit.length || Number(now)<Number(was)) play(art.querySelector('.sound-waves'),[{scale:1.08},{scale:1}],{duration:220,easing:OUT})
  },
  music(art,play) {
    play(art.querySelector('.notes'),[{translate:'0 0',rotate:'0deg'},{translate:'0 -9px',rotate:'-6deg',offset:.45},{translate:'0 0',rotate:'0deg'}],{duration:320,easing:'ease-out'})
  },
  sfx(art,play) {
    play(art.querySelector('.bulb'),[{scale:.78},{scale:1.08,offset:.5},{scale:1}],{duration:280,easing:'ease-out'})
    const spark=temporary(art,`<path fill="${gold}" stroke="${ink}" stroke-width="2" d="M12 22l3 8 8-2-5 6 6 6-8-1-1 8-4-7-7 4 2-8-7-4 8-2Z"/>`,null)
    play(spark,[{scale:.2,opacity:1},{scale:1.5,opacity:1,offset:.5},{scale:1.9,opacity:0}],{duration:320,easing:'ease-out',fill:'forwards'})
  },
  'title-season'(art,play,was,now) {
    play(art.querySelector('.ground'),[{opacity:.35},{opacity:1}],{duration:260,easing:'ease-out'})
    play(art.querySelector('.auto-badge'),[{scale:0},{scale:1.25,offset:.6},{scale:1}],{duration:300,easing:'ease-out'})
    art.querySelectorAll('.bloom').forEach((b,i)=>play(b,[{scale:0},{scale:1.5,offset:.6},{scale:1}],{duration:260,delay:i*30,easing:'ease-out'}))
    play(art.querySelector('.sun'),[{translate:'0 12px',opacity:0},{translate:'0 0',opacity:1}],{duration:320,easing:OUT})
    play(art.querySelector('.rays'),[{rotate:'-60deg',scale:.4},{rotate:'0deg',scale:1}],{duration:380,easing:POP})
    art.querySelectorAll('.leaf').forEach((l,i)=>play(l,[{translate:'-4px -18px',rotate:'-70deg',opacity:0},{translate:'0 0',rotate:'0deg',opacity:1}],{duration:300,delay:i*25,easing:'ease-out'}))
    art.querySelectorAll('.flake').forEach((f,i)=>play(f,[{translate:'0 -16px',opacity:0},{translate:'0 0',opacity:1}],{duration:280,delay:(i%4)*30,easing:'ease-out'}))
    void was
  },
}

// The value each row shows. A row performs when it is the changed row, and
// Graphics also performs when its preset changed on its own page.
const stateOf:Partial<Record<SettingName,(p:Profile)=>string>> = {
  level:p=>p.level, assist:p=>String(p.assist), gearbox:p=>String(p.manual), camera:p=>String(p.camera),
  'split-layout':p=>p.split, motion:p=>String(p.motion), quality:qualityTier,
  'title-season':p=>p.titleSeason+':'+titleSeasonNow(p), master:p=>String(p.master), music:p=>String(p.music), sfx:p=>String(p.sfx),
}
const shown=new Map<SettingName,string>()

function perform(name:SettingName,svg:SVGSVGElement,was:string,now:string,delta:1|-1) {
  const act=performs[name], art=svg.querySelector<SVGGElement>(':scope > .art')
  if (!act || !art || typeof art.animate!=='function') return
  const play:Play=(el,frames,timing)=>{
    if (!el) return
    const anim=el.animate(frames,{fill:'backwards',...timing})
    anim.id='perform-'+name
    if (el.matches('.leaving')) void anim.finished.then(()=>el.remove(),()=>{})
    else if (el.closest('.leaving')) void anim.finished.then(()=>el.closest('.leaving')?.remove(),()=>{})
  }
  act(art,play,was.split(':')[0],now.split(':')[0],delta)
}

export function illustrateSettings(ui:HTMLElement,p:Profile,changed?:string,delta:1|-1=1):SettingAnswer|undefined {
  for(const row of ui.querySelectorAll('.settings-book > .locked'))
    row.insertAdjacentHTML('afterbegin',padlock)
  for(const row of ui.querySelectorAll<HTMLElement>('.settings-book > button')) {
    const name=row.dataset.act as SettingName
    if(!Object.hasOwn(pictures,name))continue
    if(name===changed)row.classList.add('setting-changed')
    row.querySelector(':scope > svg')?.remove()
    row.insertAdjacentHTML('afterbegin',settingPicture(name,p))
    const svg=row.querySelector<SVGSVGElement>(':scope > svg')!
    svg.setAttribute('data-share','set-'+name)
    row.querySelector('span')?.insertAdjacentHTML('beforeend',settingIndicator(name,p))
    const now=stateOf[name]?.(p)
    if(now===undefined)continue
    const was=shown.get(name)
    shown.set(name,now)
    if(was!==undefined && was!==now && (name===changed || name==='quality')) perform(name,svg,was,now,delta)
  }
  return changed?settingAnswer(changed,p):undefined
}
