import { storyPortrait } from './story-portraits'

const face=(id:'joi'|'aron',share=false)=>`<b${share?` data-share="face-${id}"`:''}>${storyPortrait(id)}</b>`
const gamepad=(colour:string)=>`<path fill="${colour}" d="M9 17Q10 11 20 14H40Q48 11 50 18L56 39Q57 52 44 46L38 39H23L16 47Q4 53 5 39Z"/><path d="M14 26h12m-6-6v12"/><circle cx="39" cy="30" r="2.5" fill="#fff"/><circle cx="46" cy="23" r="2.5" fill="#fff"/>`
const star='<path fill="#ffcc37" d="M30 4l7 17 18 1-14 13 5 18-16-9-17 9 5-18L4 22l19-1Z"/>'
const artwork:Record<string,string>={
  cup:`<path stroke="#ffb723" stroke-width="5" d="M16 14H4Q5 34 23 34m21-20h12q0 20-19 20" fill="none"/>
    <path fill="#ff9c1a" d="M26 32h8v14l11 3v5H15v-5l11-3z"/>
    <path fill="#ffce36" d="M12 8h36q-1 29-18 30Q14 37 12 8z"/>
    <path fill="none" stroke="#fff7a9" d="M19 15q.5 10 5 13"/><path stroke="#fff" d="M10 7h40M48 3v9m-5-5h10"/>`,
  race:`<path d="M10 53L20 7" stroke-width="6"/><g class="wave"><path fill="white" d="M20 7h36l-6 28H14Z"/>
    <path stroke="none" fill="#0e283e" d="M21 8h11l-3 9H19Zm23 0h11l-2 9H41ZM29 17h12l-2 9H27ZM17 26h10l-2 8H15Zm22 0h12l-2 8H37Z"/></g><path stroke="#fc6735" d="M3 40h10M6 32h8"/>`,
  map:`<path fill="#ffe59e" d="M4 16l18-7 15 7 19-7v37l-19 7-15-8-18 8z"/>
    <path d="M22 10v34m15-27v35" stroke="#b08b49"/><path d="M8 36q10-18 25-1" stroke="#009795" stroke-width="5" fill="none"/>
    <g class="hop"><path fill="#ff582f" d="M42 40Q16 8 42 5Q68 8 42 40Z"/><circle cx="42" cy="17" r="5" fill="white"/></g>`,
  garage:`<path fill="#ed492a" d="M7 24l9-12 14-6 15 6 8 12v29H7z"/>
    <path d="M3 26L15 11 30 5l16 6 11 15" stroke="#fff" stroke-width="5" fill="none"/>
    <path d="M18 52V29h24v23M22 33l17 16m0-16L22 49" stroke="#fff" stroke-width="3" fill="#a52a21"/><path fill="#ffc43a" d="M25 14h10v8H25z"/>`,
  pass:`<g transform="translate(1 0) scale(.69)">${gamepad('#42daf0')}</g><g transform="translate(16 23) scale(.72)">${gamepad('#ffbc35')}</g>`,
  roam:`<path fill="#7fd36a" d="M2 42q12-11 25-7t31-5v26H2z"/>
    <path fill="none" stroke="#06192e" stroke-width="10" d="M10 58q5-13 19-15t17-12"/>
    <path fill="none" stroke="#c9d6df" stroke-width="5.5" d="M10 58q5-13 19-15t17-12"/>
    <path fill="none" stroke="#06192e" stroke-width="1.6" stroke-dasharray="3 3.5" d="M10 58q5-13 19-15t17-12"/>
    <g class="hop"><path fill="#ffcc37" d="M43 2l4 9 10 1-8 7 3 10-9-5-9 5 3-10-8-7 10-1z"/></g>`,
  drift:`<path fill="none" stroke="#c9d6df" stroke-width="4" d="M3 57q14-4 26-6m-25-3q11-3 20-4"/>
    <g class="wave"><circle cx="9" cy="35" r="6" fill="#eef4f7"/><circle cx="5" cy="27" r="4.5" fill="#eef4f7"/>
    <g transform="rotate(-12 34 38)"><path fill="#e8432a" d="M14 40l6-11h19l9 11h7v9H12v-9z"/><path fill="#9fe3f2" d="M23 31h14l6 8H19z"/>
    <circle cx="22" cy="49" r="5.5" fill="#13243a"/><circle cx="46" cy="49" r="5.5" fill="#13243a"/></g></g>`,
  arena:`<g class="hop"><path fill="#ffcc37" d="M45 3l3 8 8-3-4 8 7 4-8 2 2 8-7-5-4 7-2-8-8 1 5-6-6-6 8-1z"/></g>
    <path fill="#42daf0" d="M5 31h28l6 9v11H5z"/><path fill="#d8f7fb" d="M10 35h16v7H10z"/><path stroke="#fff" stroke-width="4" d="M36 47h6"/>
    <circle cx="13" cy="51" r="5.5" fill="#13243a"/><circle cx="32" cy="51" r="5.5" fill="#13243a"/>`,
  training:`<path fill="#13243a" d="M3 51h30v5H3z"/><path fill="#ff7a2e" d="M18 6l11 45H7z"/><path stroke="#fff" stroke-width="4.5" d="M13 25h10M10 38h16"/>
    <g class="hop"><path fill="#13243a" d="M35 51h22v4H35z"/><path fill="#ff7a2e" d="M46 24l8 27H38z"/><path stroke="#fff" stroke-width="3.5" d="M42 38h8"/></g>`,
  lan:`<rect x="3" y="25" width="24" height="18" rx="2" fill="#42daf0"/><path d="M11 50h8m-4-7v7"/>
    <rect x="33" y="25" width="24" height="18" rx="2" fill="#ffbc35"/><path d="M41 50h8m-4-7v7"/>
    <g class="hop"><path fill="none" stroke="#fff" stroke-width="4" d="M19 12q11-9 22 0m-16 6q5-4 10 0"/><circle cx="30" cy="22" r="2.6" fill="#fff" stroke-width="2"/></g>`,
  events:star+'<path d="M32 12 20 33h10l-4 13 15-23H30Z" fill="#f44c28" stroke-width="1.5"/>',
  tour:`<circle fill="#ffd247" cx="43" cy="15" r="11"/><path d="M2 48 23 9l12 22 7-8 16 25Z" fill="#5da6d1"/><path d="M14 25 23 9l9 17-10-4Z" fill="white"/><path stroke="#9dde70" d="M6 49h48"/>`,
  trial:`<path d="M30 6v9m-6-9h12m9 13 5-5" stroke-width="6" stroke="#fff"/>
    <circle cx="30" cy="33" r="21" fill="#71eafa"/><circle cx="30" cy="33" r="15" fill="#fdf6eb"/><path class="tick" d="M30 33l8-10" stroke="#ef4522" stroke-width="5"/>`,
  settings:`<g class="gear" fill="#a0d8ed"><path d="M24 3h12l2 8 5 3 8-2 6 10-7 6v5l7 6-6 10-8-2-5 3-2 7H24l-2-7-5-3-8 2-6-10 7-6v-5l-7-6 6-10 8 2 5-3Z"/><circle cx="30" cy="30" r="10" fill="#13243a"/><circle cx="30" cy="30" r="5" fill="#ffbc28"/></g>`,
}
// A shared picture flies between screens (src/flow.ts): the trophy to the Cup
// header, Jói and Aron to the "Who's driving?" portraits.
export function menuPicture(action:string,share=false) {
  const scene=action==='story'?face('joi',share)+face('aron',share):
    `<svg viewBox="0 0 60 60" stroke="#06192e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${artwork[action]}</svg>`
  return `<span aria-hidden="true" class="menu-picture"${share&&action!=='story'?` data-share="pic-${action}"`:''}>${scene}</span>`
}
