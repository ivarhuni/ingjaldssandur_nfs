import { ink, sledge, wheel } from '../story-atlas-marks'
import type { StoryId } from '../story-book'
import type { MissionCard } from '../missions/mission'

// The ten chapters of the book as big pictures, drawn like the pins of the
// map: 72 by 72, an outline of ink and flat bright colours. He reads them
// from the sofa, at the width of a thumb.

const pole=(x:number,y:number,foot:number)=>`<path fill="none" stroke-width="4" d="M${x} ${foot}V${y}"/><path fill="#fff" d="M${x} ${y}H${x+21}V${y+18}H${x}Z"/>
  <path fill="${ink}" stroke="none" d="M${x} ${y}h7v6h-7zM${x+14} ${y}h7v6h-7zM${x+7} ${y+6}h7v6h-7zM${x} ${y+12}h7v6h-7zM${x+14} ${y+12}h7v6h-7z"/>`
const star=(x:number,y:number,s:number)=>`<path transform="translate(${x} ${y}) scale(${s})" fill="#ffcb38" stroke-width="${(3/s).toFixed(1)}" d="M0-15 4-5 15-4 7 3 9 14 0 9-9 14-7 3-15-4-4-5Z"/>`
const bow=(x:number,y:number,fill='#e8323a')=>`<path fill="${fill}" d="M${x} ${y}Q${x-7} ${y-15} ${x-17} ${y-11}Q${x-21} ${y-1} ${x} ${y}Q${x+21} ${y-1} ${x+17} ${y-11}Q${x+7} ${y-15} ${x} ${y}Z"/>
  <circle cx="${x}" cy="${y-1}" r="4" fill="${fill}"/>`
const arch=(deck:string,rail:string)=>`<path fill="${rail}" d="M4 44Q36 2 68 44H60Q36 14 12 44Z"/><path fill="none" d="M20 33V46M28 25V46M36 22V46M44 25V46M52 33V46"/>
  <path fill="${deck}" d="M2 43H70V53H2Z"/>`

const drawings:Record<StoryId,string>={
  sheep:`${pole(47,7,64)}
    <path fill="#f0c9a0" d="M12 35Q2 31 3 41Q9 45 15 42ZM38 35Q47 31 46 41Q41 45 35 42Z"/>
    <path fill="#352a2c" d="M13 32H37L34 56Q25 68 16 56Z"/>
    <path fill="#fffceb" d="M11 36Q4 30 11 25Q9 15 18 16Q23 7 31 14Q41 13 39 24Q46 30 39 36Q34 41 30 36Q25 42 20 36Q15 41 11 36Z"/>
    <circle cx="20" cy="45" r="3" fill="#fff" stroke="none"/><circle cx="30" cy="45" r="3" fill="#fff" stroke="none"/><path fill="none" stroke="#ffb9a6" stroke-width="2.6" d="M22 56Q25 59 28 56"/>`,
  mow:`<path fill="#d9302a" d="M9 6H38V13H9Z"/><path fill="#a8f1fe" d="M13 13H34V34H13Z"/><path fill="none" d="M48 27V14"/>
    <path fill="#e2352b" d="M8 32H34V27H58Q64 28 64 35V45H8Z"/><path fill="#fff" d="M58 32H64V40H58Z"/>
    ${wheel(20,46,14)}${wheel(56,50,9)}
    <path fill="#8fd14a" d="M1 71V49L7 58 10 43 17 58 22 48 28 59 34 45 39 58 46 47 50 59 57 49 61 58 67 45 71 57V71Z"/>
    <path fill="#4b9a35" stroke="none" d="M3 70V62L9 66 15 60 22 66 30 60 37 66 45 60 53 66 61 60 69 66V70Z"/>`,
  rake:`<path fill="#77b548" d="M20 6H52L70 67H2Z"/>
    <path fill="#ffd75e" d="M26 6H33L27 67H9ZM39 6H46L63 67H45Z"/><path fill="none" stroke="#d99a26" stroke-width="2.4" d="M27 14L22 21M29 25L21 32M45 14L50 21M43 25L51 32"/>
    <path fill="none" stroke-width="9" d="M36 29V45M14 45H58"/><path fill="none" stroke="#ef4530" stroke-width="4" d="M36 29V45M14 45H58"/>
    ${[17,55].map(x=>`<circle cx="${x}" cy="47" r="13" fill="#ef4530"/><circle cx="${x}" cy="47" r="7" fill="#fff1bb"/><path fill="none" d="M${x-13} 47H${x+13}M${x} 34V60M${x-9} 38L${x+9} 56M${x+9} 38L${x-9} 56" stroke-width="2.4"/>`).join('')}`,
  bale:`<path fill="#79b04a" d="M2 58H70V68H2Z"/><path fill="#d99a26" d="M26 12H37Q50 17 50 37T37 62H26Z"/><circle cx="26" cy="37" r="24" fill="#ffd04a"/>
    <path fill="none" stroke="#b8741c" d="M26 37Q26 31 32 33T32 45T17 43T18 24T40 27T40 51"/>
    ${wheel(55,49,15)}`,
  wrap:`<path fill="#dbeaf6" d="M14 23H58Q68 25 68 44T58 65H14Q4 63 4 44T14 23Z"/><path fill="#fff" stroke="none" d="M14 26H56Q62 27 64 37H7Q9 27 14 26Z"/>
    <path fill="none" stroke="#86aac8" stroke-width="2.4" d="M18 24Q11 44 18 64M54 24Q61 44 54 64M5 45H67"/>
    <path fill="#e8323a" d="M30 23H42V65H30Z"/>${bow(36,22)}`,
  rubbish:`<path fill="#f2d28c" d="M1 57Q18 47 36 54T71 52V70H1Z"/>${wheel(28,33,24)}<path fill="none" stroke="#5f7688" stroke-width="2.4" stroke-dasharray="4 6" d="M28 14A19 19 0 1 1 27.900 14"/>
    <path fill="#e2bd72" stroke="none" d="M6 60Q28 50 48 60V68H6Z"/>
    <path fill="#ff9d8a" d="M56 66L42 53Q40 43 48 43Q50 37 56 38Q62 37 64 43Q72 43 70 53Z"/><path fill="none" stroke-width="2.4" d="M56 64V41M55 63L48 46M57 63L64 46"/>`,
  feed:`<path fill="#1f9d9a" d="M12 27H60V62H12Z"/><path fill="#37c9c0" d="M8 20H64V32H8Z"/><path fill="#ffcb38" d="M30 20H42V62H30Z"/>${bow(36,20,'#ffcb38')}
    <path fill="#fff" d="M1 71V53Q9 44 18 51Q26 41 37 50Q46 42 54 50Q64 44 71 54V71Z"/><path fill="none" stroke="#9cc6de" stroke-width="2.6" d="M12 60Q18 56 24 60M44 60Q51 56 58 60"/>`,
  bonfire:`${star(56,16,.92)}<path fill="none" stroke-width="10" d="M6 63L40 53M8 53L40 64"/><path fill="none" stroke="#a5673a" stroke-width="5" d="M6 63L40 53M8 53L40 64"/>
    <path fill="#ff5a26" d="M23 57Q3 52 7 34Q12 30 12 21Q19 23 20 29Q25 18 21 6Q38 14 35 29Q38 28 39 24Q46 42 34 53Q29 58 23 57Z"/><path fill="#ffd23e" stroke="none" d="M23 54Q13 50 17 40Q22 38 23 29Q32 38 30 46Q29 53 23 54Z"/>
    <path fill="none" stroke-width="4" d="M64 48Q71 48 70 55T63 60"/><path fill="#fff6de" d="M44 43H65V60Q64 67 55 67T44 60Z"/><ellipse cx="54.500" cy="43" rx="10.500" ry="4" fill="#7b4022"/>`,
  snowmobile:`<path fill="none" stroke="#ffcb38" stroke-width="4" d="M9 58V10M63 58V10"/><path fill="#ffcb38" d="M9 10H25V21H9ZM63 10H47V21H63Z"/>
    <path fill="#f4fbff" d="M1 54Q18 49 36 52T71 50V71H1Z"/><g transform="translate(11 12) scale(.7)">${sledge('#dff0fa')}</g>`,
  rally:`<path fill="#3aa7d8" d="M1 57Q10 52 19 57T37 57T55 57T71 57V70H1Z"/><path fill="none" stroke="#c9f3ff" stroke-width="2.6" d="M8 64Q14 60 20 64M40 65Q46 61 52 65"/>
    ${pole(36,2,30)}${arch('#e9d3a2','#ff6b3d')}`,
}
const frame=(art:string,width=3)=>`<svg aria-hidden="true" viewBox="0 0 72 72" stroke="${ink}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
export const chapterPicture=(id:StoryId)=>frame(drawings[id])
const shackle='M27 40V31Q27 22 36 22T45 31V40'
/** Dark until the ninth sign is lit: the bridge, and a padlock over it. */
export const darkBridge=()=>frame(`<g opacity=".7">${arch('#58708a','#58708a')}</g>
  <path fill="none" stroke-width="11" d="${shackle}"/><path fill="none" stroke="#c9d3de" stroke-width="6" d="${shackle}"/>
  <path fill="#c9d3de" d="M21 37H51V59H21Z"/><path fill="none" stroke-width="5" d="M36 46V51"/>`)
export const missionPicture=(card:Pick<MissionCard,'picture'>)=>frame(card.picture?.()??'<circle cx="36" cy="36" r="24" fill="#ffcb38"/>',2.4)
