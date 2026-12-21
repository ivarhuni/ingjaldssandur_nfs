import { crossFade, crossFadeIndex, reelLength, reelPosition, reelStrip, revealTime } from './item-reveal'
import { showsWeapon } from './item-behaviours'
import { itemShows } from './item-show'
import { reelKinds, type ItemEvent, type ItemKind, type LegacyKind } from './race-items'

export type Slot = ItemKind | 'cog' | 'rolling'

// One local coordinate system for the road badges, the reel and the small
// warning marks. No paint-server IDs, so two copies can appear side by side.
const icon=(art:string)=>`<svg viewBox="0 0 100 100" aria-hidden="true">${art}</svg>`
const question=`<circle cx="50" cy="49" r="28" fill="#102238" stroke="#ffe9a2" stroke-width="4"/>
  <path d="M39 40c1-13 24-14 24 0 0 10-13 9-13 16" fill="none" stroke="#fffdf0" stroke-width="9" stroke-linecap="round"/>
  <circle cx="50" cy="67" r="5" fill="#fffdf0"/>`

const gear=Array.from({length:10},(_,i)=>
  `<path transform="rotate(${i*36} 50 50)" d="M39 18 42 4H58L61 18" fill="#ffbd29" stroke="#ffed97" stroke-width="3" stroke-linejoin="round"/>`).join('')

const marks:Record<LegacyKind|'cog',string>={
  cog: `${gear}<circle cx="50" cy="50" r="37" fill="#ffba22"/>
    <path fill="#ef800a" d="M13 51a37 37 0 0 0 74 0q-31 36-74 0"/>
    <path fill="#fff199" d="M15 39Q26 6 61 15L47 16 25 33Z"/>${question}`,

  // The turquoise seam and wound, open end are on the field rolls too.
  bale: `<g transform="rotate(-13 50 50)">
    <path d="M35 11H65C105 11 105 89 65 89H35Z" fill="#aecad8" stroke="#ffffed" stroke-width="5"/>
    <path d="M36 12H63Q91 11 93 47L51 56Z" fill="#f9fcff"/>
    <path d="M52 70 91 58Q84 86 65 87H38Z" fill="#6386a8"/>
    <path d="M62 12C91 14 91 87 62 88M42 12C76 13 76 86 42 88" stroke="#56879e" stroke-width="2.5" fill="none" opacity=".42"/>
    <path d="M52 12C84 13 84 87 52 88" stroke="#008999" stroke-width="9" fill="none"/>
    <path d="M52 12Q71 14 75 45" stroke="#29e1e4" stroke-width="9" fill="none"/>
    <path d="M39 21H79L85 29H46Z" fill="#fff" opacity=".74"/>
    <ellipse cx="35" cy="50" rx="29" ry="38" fill="#ac5412" stroke="#fff6d4" stroke-width="5"/>
    <ellipse cx="35" cy="50" rx="24" ry="33" fill="#f99116"/>
    <path d="M35 52C42 57 43 38 34 39 21 39 21 68 35 67 58 67 54 24 34 25 7 27 10 80 35 80 60 79 67 35 47 20"
      fill="none" stroke="#8b400d" stroke-width="8" stroke-linecap="round"/>
    <path d="M35 50C42 55 43 36 34 37 21 37 21 66 35 65 58 65 54 22 34 23 7 25 10 78 35 78 60 77 67 33 47 18"
      fill="none" stroke="#ffe269" stroke-width="6" stroke-linecap="round"/>
    <path d="M12 37Q20 8 43 16M25 30Q31 22 39 25" fill="none" stroke="#fffaac" stroke-linecap="round" stroke-width="4"/>
  </g>`,

  tyre: `<g transform="rotate(24 50 50)">
    <path d="M41 7H59C103 7 103 93 59 93H41Z" fill="#131d34" stroke="#ffb14d" stroke-width="5"/>
    <path d="M57 9Q80 9 88 36L65 51Z" fill="#516383"/>
    <path d="M53 11 67 8M60 19 78 15M64 29 85 24M68 42 90 36M67 56 92 49M65 69 89 63M60 81 84 76M52 91 75 87" fill="none" stroke="#071427" stroke-width="7"/>
    <path d="M56 15 72 11M64 34 86 28M67 60 91 53M61 83 81 79" fill="none" stroke="#8492a6" stroke-width="3"/>
    <path d="M66 46 92 39M53 89 76 84" fill="none" stroke="#ff8a22" stroke-width="7"/>
    <ellipse cx="40" cy="50" rx="30" ry="43" fill="#273650" stroke="#ffd398" stroke-width="4"/>
    <path d="M10 55Q31 20 63 22C86 70 31 128 10 55" fill="#0e1729"/>
    <ellipse cx="40" cy="50" rx="19.5" ry="29.5" stroke="#ff6020" stroke-width="7" fill="#030917"/>
    <path d="M21 52C19 30 37 9 50 25" stroke="#ffc047" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M34 29C14 62 39 90 52 60Q35 77 34 29" fill="#526280"/>
    <path d="M14 34Q21 12 38 10" fill="none" stroke="#b6d2e5" stroke-linecap="round" stroke-width="4"/>
  </g>`,

  oil: `<path d="M50 5C42 21 18 41 18 60a32 32 0 1 0 64 0C82 41 57 20 50 5Z" fill="#b574ff" stroke="#ffeaff" stroke-width="5" stroke-linejoin="round"/>
    <path d="M51 12C54 29 27 43 27 62C28 95 81 97 80 59Q78 45 51 12" fill="#6e37dd"/>
    <path d="M63 39Q76 66 43 70L29 67C44 100 92 79 63 39" fill="#231547"/>
    <path d="M35 77Q55 87 72 65Q59 90 35 77" fill="#43edfe"/>
    <path d="M32 54Q34 46 43 37" stroke="#fff3ff" stroke-width="8" stroke-linecap="round" fill="none"/>
    <circle cx="32" cy="65" r="4" fill="#fff"/>
    <path d="M12 28Q-3 50 10 50Q23 49 12 28M88 11Q69 32 85 32Q97 32 88 11" fill="#c988ff" stroke="#ffeaff" stroke-width="3"/>`,

  turbo: `<path fill="#ff4b1b" stroke="#ffc044" stroke-width="4" stroke-linejoin="round" d="M5 41H56L67 17 95 51 37 88 48 62H5L20 52Z"/>
    <path fill="#ff9d17" d="M50 37 66 26 87 49 62 57Z"/>
    <path d="M39 6H79L54 37H80L19 94 34 57H12Z" stroke="#fff5bf" stroke-width="5" fill="#ffcb16" stroke-linejoin="round"/>
    <path d="M40 8H66L33 47H19Z" fill="#fff58e"/>
    <path d="M45 54H22L35 33H57L48 41H74L25 86Z" fill="#ff9911"/>
    <path d="M43 10H58L29 40ZM40 57 63 44 34 75Z" fill="#fffce4"/>`,

  shield: `<path d="M50 5Q69 17 91 18Q93 72 50 95Q7 72 9 18Q30 17 50 5Z" stroke="#eafcff" stroke-width="5" fill="#47d9fb" stroke-linejoin="round"/>
    <path d="M50 8 50 92Q86 68 89 20Z" fill="#1689c1"/>
    <path d="M50 15Q65 24 80 25Q80 62 50 83Q20 63 20 25Q35 24 50 15" fill="#023968" stroke="#0b5279" stroke-width="3"/>
    <path d="M50 17 50 80Q24 61 22 27Q38 25 50 17" fill="#057ca4"/>
    <path d="M50 17Q66 26 78 27L74 42Q41 33 26 52L22 27Q40 22 50 17" fill="#21b8db"/>
    <path d="M9 19 50 7 35 15 16 25 14 44ZM85 45Q76 76 50 92Q81 76 85 45" fill="#fff"/>
    <path d="M33 48 46 61 68 35" fill="none" stroke="#0a2749" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M33 47 46 60 68 34" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,

  magnet: `<g transform="rotate(32 50 50)">
    <path d="M11 20H36V55a14 14 0 0 0 28 0V20H89V55a39 39 0 1 1-78 0Z" fill="#ec206b" stroke="#ffdeee" stroke-width="5" stroke-linejoin="round"/>
    <path d="M12 40H35V55Q35 71 50 71V91Q12 88 12 55Z" fill="#ff5899"/>
    <path d="M30 37H36V55Q36 78 66 68Q26 84 30 51ZM88 40V54Q86 88 54 92Q79 77 79 56V40Z" fill="#9b0f4d"/>
    <path d="M11 15H36V37H11ZM64 15H89V37H64Z" fill="#d9eeff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>
    <path d="M12 37 35 21V37ZM65 37 88 21V37Z" fill="#799ab4"/>
    <path d="M11 40H36M64 40H89" stroke="#631d47" stroke-width="5"/>
    <path d="M18 48V56Q19 71 30 77" stroke="#ffc5df" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M48 8 38 34H48L44 47 61 23H51L56 8Z" stroke="#fff8c3" stroke-width="2" fill="#ffe14a"/>
  </g>`,
  spring: `<g transform="rotate(15 50 50)" stroke-linecap="round" stroke-linejoin="round">
    <path d="M50 6 78 24 70 33 50 21 30 33 22 24Z" fill="#b5f83c" stroke="#f6ffbd" stroke-width="4"/>
    <path d="M49 9 26 24 33 25 50 16Z" fill="white"/>
    <path d="M77 32 23 41 77 53 23 62 77 74 23 83" stroke="#123a38" stroke-width="16" fill="none"/>
    <path d="M23 41 77 53M23 62 77 74" stroke="#269b65" stroke-width="11"/>
    <path d="M77 32 23 41M77 53 23 62M77 74 23 83" stroke="#ecffaf" stroke-width="12"/>
    <path d="M77 34 23 43M77 55 23 64M77 76 23 85" stroke="#8fdb1a" stroke-width="7"/>
    <path d="M52 34 27 38M52 55 27 59M52 76 27 80" stroke="#fff" stroke-width="4"/>
    <path d="M29 89H77" stroke="#dcffa6" stroke-width="9"/>
    <path d="M28 90H76" stroke="#5bba2a" stroke-width="4"/>
  </g>`,

  parcel: `<g transform="rotate(-9 50 50)" stroke-linejoin="round">
    <path d="M48 34C5 41 11-3 32 9Q43 15 50 30Q57 12 71 9C94 6 87 40 48 34Z" fill="#b4580b" stroke="#fff2a7" stroke-width="5"/>
    <path d="M48 31Q12 29 24 13Q29 8 48 31ZM53 31Q75 3 78 16Q82 28 53 31Z" fill="#872439" stroke="#ffbe1c" stroke-width="6"/>
    <path d="M15 42H85V88L15 91Z" fill="#f42c54" stroke="#ffe9ce" stroke-width="5"/>
    <path d="M17 87 84 55V86ZM17 46H83V58L17 54Z" fill="#b10840"/>
    <path d="M40 48H60V87L40 88Z" fill="#ffbd12"/>
    <path d="M41 55H47V88H41Z" fill="#fff097"/>
    <path d="M10 32H90V49H10Z" fill="#ff3450" stroke="#fff0ce" stroke-width="5"/>
    <path d="M13 35H37L32 41H13Z" fill="#ff9392"/>
    <path d="M39 31H61V50H39Z" fill="#ffbf05" stroke="#a73519" stroke-width="2"/>
    <path d="M41 33H48V48H41Z" fill="#fff6ab"/>
    <path d="M41 30Q50 12 59 30Z" fill="#ffbb14" stroke="#fff59f" stroke-width="4"/>
  </g>`,

  wool: `<path d="M19 31C13 16 32 8 39 14C44 2 63 4 66 16C84 11 90 27 85 35C100 39 97 58 88 61C95 75 78 87 69 82C61 98 42 96 35 84C19 90 9 76 14 64C0 57 4 36 19 31Z" fill="#fff5d6" stroke="#fff" stroke-width="5"/>
    <path d="M10 53Q17 65 28 58Q48 85 72 56Q87 63 92 46Q93 55 83 60Q91 76 68 76Q54 101 36 78Q13 86 18 62Z" fill="#bbd9ec"/>
    <path d="M26 44Q6 31 13 50Q22 63 32 50M74 44Q94 31 87 50Q78 63 68 50" fill="#253550"/>
    <path d="M27 45 16 43Q20 52 27 49ZM73 45 84 43Q80 52 73 49Z" fill="#f7998a"/>
    <path d="M26 44Q24 28 50 28Q76 28 74 44L69 61C63 83 37 83 31 61Z" fill="#102139"/>
    <path d="M29 42Q32 30 49 33V73Q34 72 29 42Z" fill="#354666"/>
    <path d="M27 37Q21 23 38 24Q50 10 61 24Q79 21 73 39Q64 47 58 40Q46 50 40 39Q32 44 27 37Z" fill="#fff"/>
    <path d="M39 50V54M61 50V54" stroke="white" stroke-width="6" stroke-linecap="round"/>
    <path d="M44 62Q50 60 56 62L50 68Z" fill="#ffb3ab"/>
    <path d="M71 68 76 78 86 82 76 86 71 96 67 86 57 82 67 78Z" fill="#ffcb24" stroke="#fff8c6" stroke-width="3"/>`,

  wave: `<path d="M5 74C29 71 15 19 57 11C76 7 91 19 94 36Q84 28 74 37C56 56 81 68 95 66Q76 96 48 87Q34 82 20 88Z" fill="#17dce9" stroke="#ebffff" stroke-width="5" stroke-linejoin="round"/>
    <path d="M9 75C37 72 29 27 62 24Q39 43 49 64Q59 81 90 70Q74 93 44 82Q30 76 21 85Z" fill="#147be0"/>
    <path d="M81 29C50 38 72 71 89 68Q44 80 55 43Q60 28 81 29Z" fill="#0349a3"/>
    <path d="M26 46Q36 8 66 12Q86 13 94 35Q79 26 78 41Q68 40 67 33Q57 36 55 28Q42 32 39 27Z" fill="#fff"/>
    <path d="M21 76Q38 72 38 54Q42 78 21 76M40 73Q55 82 72 78Q57 89 40 73" fill="#90faff"/>
    <path d="M10 80Q22 94 42 87T84 87Q66 97 45 94T10 80" fill="white"/>
    <circle cx="19" cy="38" r="6" fill="#b1ffff"/><circle cx="29" cy="20" r="4" fill="#fff"/>
  `,

  jet: `<g transform="rotate(39 50 50)" stroke-linejoin="round">
    <path d="M37 64Q35 79 50 98Q65 79 63 64Z" fill="#ff520e" stroke="#ffbb1a" stroke-width="4"/>
    <path d="M43 68Q43 78 50 88Q57 78 57 68Z" fill="#fff9a8"/>
    <path d="M42 29 9 52V64L43 54H57L91 64V52L58 29Z" fill="#ff6918" stroke="#fff1cb" stroke-width="5"/>
    <path d="M13 54 38 36 35 42 13 60ZM64 38 87 54V58L65 46Z" fill="#ffbe49"/>
    <path d="M50 2Q36 10 38 40L41 60 29 71V78L50 73 71 78V71L59 60 62 40Q64 10 50 2Z" fill="#afcbe4" stroke="white" stroke-width="5"/>
    <path d="M50 4Q37 13 40 40L45 60 33 72 50 68Z" fill="#fff"/>
    <path d="M50 4Q56 10 57 17Q50 14 43 17Q44 10 50 4ZM43 61H57V70H43Z" fill="#ff6b13"/>
    <path d="M43 32Q50 15 57 32L55 42Q50 38 45 42Z" fill="#092e55"/>
    <path d="M44 32Q50 23 56 32L53 35Q50 33 45 36Z" fill="#22ceed"/>
  </g>`,
}

// A registered weapon's show art on circuits, then today's marks. The
// Training deck keeps today's art for the kinds it shares with a weapon.
export function powerIcon(kind:Slot, legacyDeck=false):string {
  const slot=kind==='rolling' ? 'cog' : kind
  const show=showsWeapon(slot as ItemKind,legacyDeck) ? itemShows.get(slot)?.icon : undefined
  return icon(show ?? (marks as Partial<Record<string,string>>)[slot] ?? marks.cog)
}

// A prize at its level (Stig): one picture, two or three like a hand of cards.
// The count is the picture. No number is written anywhere.
export function prizeCard(kind:Slot, level=1, legacyDeck=false):string {
  const art=powerIcon(kind,legacyDeck)
  return level>1 ? `<span class="hud-cards" data-cards="${level}">${art.repeat(level)}</span>` : art
}

// The twelve icons a pickup's reel crosses, ending on the drawn prize. Event
// ids differ per seat and survive the LAN and split-screen remaps, while seat
// indices do not, so every view hashes the id with seat 0.
export function revealStrip(event:Pick<ItemEvent,'id'|'bucket'|'lateral'>|undefined,
  deck:readonly ItemKind[], result:ItemKind):ItemKind[] {
  return reelStrip(event?.id ?? 0,0,reelKinds(deck,event?.bucket,event?.lateral ?? 0),result)
}

// A strip of icons stacked down the window. The HUD moves it with --reel,
// in icons, from reelPosition. Motion off shows one icon at a time instead.
export function prizeReel(strip:readonly ItemKind[], legacyDeck=false):string {
  return `<span class="hud-reel" style="--reel:0">${strip.map(kind=>powerIcon(kind,legacyDeck)).join('')}</span>`
}

// The reel's state at a time from touching the cog: a strip position with
// Motion on, or the one icon of the four-step cross-fade with Motion off.
export function reelFrame(elapsed:number, motion:boolean) {
  if(motion) return {position:reelPosition(elapsed), shown:-1}
  const first=reelLength-1-crossFade.icons
  return {position:0, shown:elapsed>=revealTime ? reelLength-1 : first+crossFadeIndex(elapsed)}
}

// Drive one reel element. Write only when the value moves.
const reelShown=new WeakMap<HTMLElement,string>()
export function showReel(reel:HTMLElement|null|undefined, elapsed:number, motion:boolean) {
  if(!reel) return
  const {position,shown}=reelFrame(elapsed,motion)
  const value=motion ? position.toFixed(3) : 'icon '+shown
  if(reelShown.get(reel)===value) return
  reelShown.set(reel,value)
  reel.classList.toggle('is-fading',!motion)
  if(motion) {
    reel.style.setProperty('--reel',value)
    return
  }
  const icons=reel.children ?? []
  for(let i=0;i<icons.length;i++) icons[i].classList.toggle('is-shown',i===shown)
}

// Ten rays behind the stamped icon, in the lane colour.
export const stampRays=`<svg class="hud-rays" viewBox="0 0 100 100" aria-hidden="true">${Array.from({length:10},(_,i)=>
  `<path transform="rotate(${i*36} 50 50)" d="M46 18 50 0 54 18Z" fill="currentColor"/>`).join('')}</svg>`

export const lanes=icon(`<path d="M50 5Q69 16 91 17Q93 74 50 95Q7 74 9 17Q31 16 50 5Z" stroke="#9ff6ff" stroke-width="5" fill="#1cbeff"/>
  <path d="M50 8 50 92Q86 70 89 19Z" fill="#007bb5"/>${question}`) +
  powerIcon('cog') +
  icon(`<path d="M50 4 63 24 83 17 77 39 96 50 77 61 83 83 62 77 50 96 38 77 17 83 23 61 4 50 23 39 17 17 37 24Z"
    stroke="#ffb39d" stroke-width="5" fill="#ff4438" stroke-linejoin="round"/>${question}`)

export const impactIcon=icon(`<path d="M42 4 54 28 82 8 75 36 96 50 72 60 82 88 53 76 37 96 29 72 5 74 19 53 4 25 35 32Z"
  fill="#ffbd1e" stroke="#fff7d1" stroke-width="5" stroke-linejoin="round"/>
  <path d="M45 28H61L55 59H45ZM43 65H55V76H43Z" fill="#5b170c"/>`)

// A pressed-metal rally instrument. Its cut corners continue the race boards,
// with a cool ridge and glints inside the glass. The outer seam doubles as
// the automatic use clock. Both ends meet at the top, like the rev gauge.
const rim='M60 6H93Q98 6 102 10L110 18Q114 22 114 28V92Q114 98 110 102L102 110Q98 114 92 114H28Q22 114 18 110L10 102Q6 98 6 92V28Q6 22 10 18L18 10Q22 6 28 6Z'
// Hiti: three flames in a row, lit by data-heat on what holds them. They
// wear the drift sparks' colours (src/hud-heat.css).
export const heatFlames=`<span class="hud-flames" aria-hidden="true">${`<svg viewBox="0 0 28 36">
  <path d="M15 2C16 11 25 14 25 23.500A11 11 0 0 1 3 23.500C3 16 9 14 10 7C12.500 8 14 6 15 2Z" fill="currentColor" stroke="#041426" stroke-width="3" stroke-linejoin="round"/>
  <path d="M14.500 17C15 21 19 22 19 26.500A5 5 0 0 1 9 26.500C9 23 13 21.500 14.500 17Z" fill="#fffdf0"/>
</svg>`.repeat(3)}</span>`
export const prizeFrame=`<svg class="hud-prize-frame" viewBox="0 0 120 120" aria-hidden="true">
  <path d="${rim}" fill="#061326" stroke="#031123" stroke-width="10"/>
  <path d="${rim}" fill="#143254" stroke="currentColor" stroke-width="5"/>
  <path d="M11 32V28Q11 24 14 21L21 14Q24 11 28 11H92Q96 11 99 14L106 21Q109 24 109 28V57Q56 34 11 60Z" fill="#26527b"/>
  <path d="M11 68 24 58 31 61 44 48 56 62 70 51 85 62 98 47 109 54V92L92 109H28L11 92Z" fill="#0a233e"/>
  <path d="M11 78 27 71 55 88 77 68 89 72 109 58V92L92 109H28L11 92Z" fill="#041426"/>
  <path d="M10 26 26 10H61L53 15H29L16 28V39L10 43Z" fill="#aed7f4" opacity=".56"/>
  <path d="M5 42V27L8 20 21 7 27 5H75L68 8H28L22 10 10 22 8 28Z" fill="#fffde2"/>
  <path d="M105 17 113 25V38L109 29ZM112 76V95L96 112H41L48 108H92L108 92Z" fill="#031321" opacity=".5"/>
  <path d="M22 31 25 21 28 31 36 34 28 36 25 45 22 36 15 34ZM89 82 91 75 93 82 99 84 93 86 91 93 89 86 83 84Z" fill="#fffde2"/>
  <path class="hud-auto-track" d="${rim}" pathLength="100" stroke-width="6" fill="none"/>
  <path class="hud-auto-time" d="${rim}" pathLength="100" stroke-width="6" fill="none"/>
</svg>`

// A pocket behind the front window: the same outline, plain at half size.
export const pocketFrame=`<svg class="hud-pocket-frame" viewBox="0 0 120 120" aria-hidden="true">
  <path class="hud-pocket-glass" d="${rim}" fill="#0b2240" stroke="#031123" stroke-width="14"/>
  <path class="hud-pocket-shine" d="M11 34V28Q11 24 14 21L21 14Q24 11 28 11H92Q96 11 99 14L106 21Q109 24 109 28V50Q56 34 11 56Z" fill="#26527b"/>
  <path d="${rim}" fill="none" stroke="currentColor" stroke-width="8"/>
</svg>`

export const usedMark=icon(`<circle cx="50" cy="50" r="45" fill="#bfff58" stroke="#041426" stroke-width="8"/>
  <path d="M26 49 44 67 73 34" fill="none" stroke="#041426" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`)
