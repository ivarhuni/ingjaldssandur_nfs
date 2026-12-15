import { driverPortrait } from './driver-art'
import { type BakeStep, type Stamp, type BakePlay } from './bakery-play'

const symbols:Record<BakeStep,string>={
  mix:'M3 16H29Q27 29 16 29T3 16ZM16 16L24 3Q30 2 27 7L20 16M5 10Q8 6 11 10M4 7L5 11L9 12',
  knead:'M3 22Q3 14 9 14C11 18 22 18 24 14Q30 15 29 22Q28 29 16 28Q2 29 3 22ZM16 3V13M11 8L16 13L21 8',
  shape:'M5 28Q1 28 2 21T12 14Q18 14 19 22Q20 28 16 28ZM16 10C6 4 15 0 18 5C22 0 30 6 18 12ZM18 16Q23 11 28 18Q34 28 22 28M8 18L7 21M13 18L12 21',
  rise:'M3 26C-2 10 34 10 29 26Q17 30 3 26ZM16 11V2M11 7L16 2L21 7M6 14V9M26 14V9',
  bake:'M3 28V12Q3 3 16 3T29 12V28ZM8 23V16Q8 10 16 10T24 16V23ZM12 21Q16 14 20 21',
  share:'M16 16C-3 4 11 0 16 7C21 0 35 4 16 16ZM3 19H7L12 22H18Q22 22 22 25L28 20Q32 19 29 23L22 29H12L7 26H3M15 25H22',
}
export const bakeIcon=(step:BakeStep)=>`<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><path d="${symbols[step]}"/></svg>`

const ribbon='M409 185Q484 278 565 174Q635 277 720 170Q812 270 875 174Q965 276 1031 185'
const bulbs=Array.from({length:4},(_,i)=>[0,.25,.5,.75].map(t=>{
  const x=410+155*(i+t), y=176+202*t*(1-t)
  return `<g transform="translate(${x} ${y})"><circle cy="10" r="36" fill="url(#bk-light)"/><path d="M0 -4V6" stroke="#523539" stroke-width="5"/><ellipse cy="10" rx="6" ry="8" fill="#f9472d"/><circle cy="7" r="3" fill="#fffaca"/></g>`
}).join('')).join('')
const grain=Array.from({length:40},(_,i)=>`<ellipse cx="${377+(i*107%690)}" cy="${530+(i*61%80)}" rx="${1+i%7}" ry="${1+i%3}" fill="#fff5cf" opacity=".79"/>`).join('')
const flower=`<g id="bk-flower"><path d="M0 4Q-25 0-23 20Q-4 22 0 4Q21 22 27 8Q21-6 0 4" fill="#527a4f"/>${[0,72,144,216,288].map(a=>`<ellipse cy="-10" rx="8" ry="13" transform="rotate(${a})" fill="#bf4136"/>`).join('')}<circle r="6" fill="#e5a62f"/></g>`
const colors:Record<string,string[]>={
  timber:['#c87a3d','#8a4029','#51252b'],metal:['#404551','#8e8274','#473c41'],
  counter:['#f1bb6f','#da8547','#923c2c'],board:['#ffd491','#eca95b','#dc8241'],
  flour:['#fff8d6','#ffe2a3','#d48b4b'],gold:['#ffc759','#d87329','#812b26'],
  teal:['#92e5d6','#2694a3','#123c5a'],oven:['#61262b','#bf4926','#ffb340'],
}
const gradients=Object.entries(colors).map(([id,stops])=>`<linearGradient id="bk-${id}" x2="0" y2="1">${stops.map((stop,i)=>`<stop offset="${i*.5}" stop-color="${stop}"/>`).join('')}</linearGradient>`).join('')

// Ólafur Kr. Ólafsson's 2011 "Ball að Ástúni" photos inspired the long
// window, red lights, green pendant and souvenir board. The specific
// building is unconfirmed. This room and baking event are imagined.
// https://www.flickr.com/photos/olafur/6009793355/in/album-72157627344305752
// https://www.flickr.com/photos/olafur/6010344830/in/album-72157627344305752
export function barn() {
  return `<svg class="bk-room" aria-hidden="true" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice" stroke-linejoin="round" stroke-linecap="round">
    <defs>${gradients}${flower}
      <radialGradient id="bk-light"><stop stop-color="#ffae33" stop-opacity=".97"/><stop offset="1" stop-color="#ff6534" stop-opacity="0"/></radialGradient>
      <radialGradient id="bk-lamp"><stop stop-color="#fff9af"/><stop offset="1" stop-color="#ffcf45" stop-opacity="0"/></radialGradient>
      <pattern id="bk-tin" width="27" height="450" patternUnits="userSpaceOnUse">
        <rect width="27" height="450" fill="url(#bk-metal)"/><path d="M0 0V450" stroke="#302734" stroke-width="9" opacity=".38"/>
        <path d="M6 0V450" stroke="#f1b770" stroke-width="4" opacity=".36"/>
      </pattern>
      <pattern id="bk-boards" width="425" height="56" patternUnits="userSpaceOnUse">
        <rect width="425" height="56" fill="#8a4632"/>
        <path d="M0 5H425M10 37Q90 37 142 26T287 28L425 35M86 48Q113 48 134 44T243 38" stroke="#f8b15b" stroke-width="3" fill="none" opacity=".35"/>
        <path d="M0 0H425M280 28Q300 45 316 32Q304 23 280 28" stroke="#52262a" stroke-width="5" fill="none"/>
      </pattern>
      <pattern id="bk-cloth" width="104" height="114" patternUnits="userSpaceOnUse">
        <rect width="104" height="114" fill="#ffdb94"/><use href="#bk-flower" x="30" y="30"/><use href="#bk-flower" x="78" y="86"/>
      </pattern>
      <g id="bk-handle"><path d="M0 0V9M-12 59V21Q0 2 12 21V59Z" stroke="#482532" stroke-width="7" fill="#b47c46"/><ellipse cy="43" rx="6" ry="12" fill="#68393a"/></g>
    </defs>
    <path fill="url(#bk-tin)" fill-rule="evenodd" d="M0 0H1440V490H0ZM405 153H1035V363H405Z"/>
    <path d="M0 0H236V425H0ZM1155 0H1440V425H1155Z" fill="url(#bk-boards)"/>
    <path d="M0 106H1440M0 403H1440M236 0V440M1155 0V440M-18 9L236 221M1418 0L1155 221" stroke="#331e29" stroke-width="45" opacity=".75"/>
    <path d="M0 99H1440M0 395H1440M236 0V440M1155 0V440M-18 3L236 215M1418 -6L1155 215" stroke="url(#bk-timber)" stroke-width="34"/>
    <path d="M1 89H1439M1 384H1439M226 0V430M1145 0V440" stroke="#f9b870" opacity=".45" stroke-width="3"/>
    <rect x="390" y="141" width="660" height="235" rx="4" fill="#ffd878" fill-opacity=".15" stroke="#341c26" stroke-width="19"/>
    <path d="M403 155H1037V359H403ZM508 155V359M614 155V359M720 155V359M826 155V359M932 155V359M403 241H1037" stroke="#66392c" stroke-width="12" fill="none"/>
    <path d="M409 160H1031M513 160V354M619 160V354M725 160V354M831 160V354M937 160V354M409 246H1031" stroke="#e7b368" stroke-width="4" fill="none"/>
    <path d="M420 170H459L422 226ZM523 251H581L523 330ZM632 248H653L632 291ZM847 164H891L847 218Z" fill="#fff" opacity=".18"/>
    <path d="M371 357H1069V384H371Z" stroke="#42202a" stroke-width="6" fill="url(#bk-timber)"/>
    <path d="${ribbon}" stroke="#39232c" stroke-width="4" fill="none"/>${bulbs}
    <g transform="translate(286 127)">
      <path d="M0 -132V-5" stroke="#332128" stroke-width="7"/><circle cy="70" r="150" fill="url(#bk-lamp)" opacity=".8"/>
      <rect x="-27" width="54" height="85" rx="7" fill="#1b7961" stroke="#39212a" stroke-width="6"/>
      <path d="M-23 15H23M-23 27H23M-23 39H23M-23 51H23M-23 63H23" stroke="#79b351" stroke-width="5"/>
      <ellipse cy="80" rx="25" ry="7" fill="#fff7ae"/><circle cy="52" r="59" fill="url(#bk-lamp)"/>
    </g>
    <circle cx="92" cy="213" r="66" fill="none" stroke="#47252a" stroke-width="38"/>
    <circle cx="92" cy="213" r="66" fill="none" stroke="#b5803d" stroke-width="31"/>
    <circle cx="92" cy="213" r="66" fill="none" stroke="#fad07b" stroke-width="24" stroke-dasharray="4 14"/>
    <path d="M84 138Q32 84 45 149Q51 169 90 147Q150 182 145 123Q129 101 91 142L64 184L93 171L112 191L111 160Z" fill="#d7402e" stroke="#643036" stroke-width="5"/>
    <g stroke="#49232b" stroke-width="6">
      <path d="M1061 197H1141V213H1061Z" fill="#bd773f"/><use href="#bk-handle" x="1080" y="207"/><use href="#bk-handle" x="1123" y="207"/>
      <g transform="translate(1211 176) rotate(-7)"><rect width="149" height="66" rx="4" fill="#23313a"/><text x="74" y="51" text-anchor="middle" fill="#fff5d2" stroke="none" font-family="monospace" font-size="56" font-weight="bold">624</text></g>
      <g transform="translate(1208 255) rotate(8)">
        <rect width="127" height="92" fill="#fff4c8"/><path d="M10 11H117V75H10Z" fill="#89d7ec" stroke="none"/>
        <path d="M10 52L37 28L82 56L117 32V75H10Z" fill="#57755b" stroke="none"/>
        <path d="M31 67V52L49 50L63 36H84L98 49L106 54V67Z" stroke-width="3" fill="#bd2432"/>
        <circle cx="49" cy="66" r="6"/><circle cx="91" cy="66" r="6"/><circle cx="65" cy="6" r="4"/>
      </g>
    </g>
    <path d="M0 412H1440V800H0Z" fill="url(#bk-counter)"/>
    <path d="M0 429H1440M0 517H1440M0 631H1440" stroke="#82352c" opacity=".6" stroke-width="5"/>
    <path d="M0 434H1440M0 522H1440M0 636H1440" stroke="#ffd989" opacity=".8" stroke-width="3"/>
    <path d="M55 412H310L209 800H-95ZM1147 412H1349L1490 800H1184Z" fill="url(#bk-cloth)"/>
    <path d="M65 420L-29 760M290 418L199 770M1159 412L1190 767M1336 414L1458 790" stroke="#aa4635" stroke-width="5" fill="none"/>
    <ellipse cx="720" cy="589" rx="421" ry="65" fill="#7c362c" opacity=".47"/>
    <path d="M422 453Q384 453 371 477L310 591Q290 640 344 644H1094Q1149 641 1131 591L1069 477Q1056 453 1018 453Z" fill="#a15130" stroke="#632932" stroke-width="7"/>
    <path d="M422 437Q384 437 371 461L310 583Q293 621 348 623H1092Q1146 622 1131 583L1069 461Q1056 437 1018 437Z" fill="url(#bk-board)" stroke="#6c3226" stroke-width="6"/>
    <path d="M409 457H1034M343 588H1098M388 513Q524 502 621 510T958 510M428 554Q421 571 456 567T499 547" stroke="#b5542c" stroke-width="3" fill="none" opacity=".42"/>
    ${grain}
    ${ingredients()}
    <g class="bk-activity"></g>
  </svg>`
}

function ingredients() {
  return `<g stroke="#552833" stroke-width="7">
    <ellipse cx="242" cy="484" rx="110" ry="21" fill="#793527" opacity=".45" stroke="none"/>
    <g transform="translate(175 278) rotate(-5 76 100)">
      <path d="M6 177L14 46L3 8L37 14L51 0L68 10L123 3L133 38L153 174Q155 203 127 205H24Q-4 203 6 177Z" fill="url(#bk-flour)"/>
      <path d="M9 42L135 38M14 62L134 58M11 169L146 168" stroke="#c85f3a" stroke-width="9"/>
      <ellipse cx="76" cy="115" rx="42" ry="45" fill="#327678" stroke="none"/>
      <path d="M77 149V90M77 137Q53 137 55 119Q71 122 77 137M77 119Q54 117 55 100Q73 105 77 119M77 129Q96 128 98 111Q82 113 77 129M77 112Q98 108 95 93Q80 95 77 112M77 102Q62 91 77 78Q88 92 77 102" fill="#ffd687" stroke="#ffd687" stroke-width="4"/>
    </g>
    <g transform="translate(104 397) rotate(9)">
      <path d="M0 25Q-92 21-55 92Q-40 114 0 101" fill="none" stroke-width="25"/>
      <path d="M0 25Q-92 21-55 92Q-40 114 0 101" fill="none" stroke="#87caba" stroke-width="12"/>
      <path d="M-10 5H125L97 43Q153 167 95 168H-3Q-52 167-3 43Z" fill="url(#bk-teal)"/>
      <path d="M-8 83Q46 108 104 81M-8 114Q47 139 104 112" stroke="#fff9cd" stroke-width="10" fill="none"/>
    </g>
    <g transform="translate(1226 377) rotate(6)">
      <path d="M7 30H98Q116 41 113 106Q110 132 83 133H19Q-12 129-10 105Q-18 31 7 30Z" fill="#b72d4a"/>
      <path d="M12 34V57L26 49L47 61L64 44L100 61V37" fill="#fff6d7"/>
      <rect x="-2" y="8" width="112" height="25" rx="8" fill="#fbc65b"/>
      <circle cx="51" cy="89" r="29" fill="#fff1bc" stroke="none"/>
      <path d="M51 106Q17 78 39 74Q49 72 51 81Q66 65 72 83Q75 93 51 106" fill="#b33845" stroke="none"/>
    </g>
    <g transform="translate(1186 566) rotate(-18)">
      <path d="M-97 2Q-101-17-75-10L226-11Q252-17 249 3Q249 15 226 9L-73 13Q-100 21-97 2" fill="#a75230"/>
      <rect x="-30" y="-26" width="210" height="57" rx="15" fill="url(#bk-board)"/>
      <path d="M-15 -10H158" stroke="#ffe098" stroke-width="8"/>
    </g>
  </g>`
}

const designs=[
  'M0-26L8-9L29-7L14 5L18 22L0 12L-20 22L-15 4L-29-8L-9-10Z',
  'M0 23Q-44-6-22-20Q-9-27 0-10Q11-28 24-19Q43-4 0 23',
  'M0 24Q-23 28-13 9Q-38 15-28-6Q-22-15-11-8Q-18-32 1-26Q15-26 11-9Q30-22 30-1Q30 13 13 9Q24 23 0 24',
]
const heart=`<path d="${designs[1]}" fill="#ff5139" stroke="#fff7cb" stroke-width="4"/>`
export const stampIcon=(stamp:Stamp)=>`<svg aria-hidden="true" viewBox="-34 -34 68 68"><path d="${designs[stamp+1]}" fill="currentColor"/></svg>`
function roll(stamp:Stamp, baked:boolean, opacity=1) {
  return `<g opacity="${opacity}">
    <ellipse cy="7" rx="95" ry="18" fill="#5b2332" opacity=".26"/>
    <path d="M-93-25C-93-93-43-127 15-118C88-110 114-38 80-9C51 17-94 18-93-25Z" fill="url(#bk-${baked?'gold':'flour'})" stroke="#672d2c" stroke-width="7"/>
    <path d="M-70-67Q-55-96-30-96M47-91L54-86" stroke="#fff3b6" stroke-width="8" fill="none"/>
    <path d="${designs[stamp+1]}" transform="translate(0 -69)" stroke="${baked?'#8e3822':'#cc7841'}" stroke-width="5" fill="${baked?'#ffdd77':'#fff4d2'}"/>
    <path d="M-39-44L-43-35M-59-39L-65-36M-27-26L-30-22M18-24L25-28M62-46L64-42M48-28L52-33" stroke="#ffefa6" stroke-width="5"/>
    </g>`
}

function rolls(stamps:Stamp[],baked:boolean,scale:number) {
  return stamps.map((design,i)=>`<g transform="translate(${493+i*227} 546) scale(${scale})"><g class="bk-pop">${roll(design,baked)}</g></g>`).join('')
}

function mixing(p:number) {
  return `<ellipse cx="720" cy="579" rx="202" ry="27" fill="#6a302a" opacity=".34"/>
    <path d="M485 391C490 287 946 282 956 391" fill="#174c62" stroke="#382032" stroke-width="13"/>
    <ellipse cx="720" cy="393" rx="233" ry="65" fill="#196678" stroke="#98e5d3" stroke-width="13"/>
    <ellipse cx="720" cy="${405-p*4}" rx="215" ry="53" fill="url(#bk-flour)"/>
    <g class="bk-stir"><path d="M581 392Q632 358 808 388Q885 403 801 416Q725 429 682 410Q660 396 713 394" stroke="#d49053" stroke-width="10" fill="none"/>
      <ellipse cx="601" cy="375" rx="19" ry="9" fill="#fffad9"/><ellipse cx="827" cy="408" rx="12" ry="6" fill="#fff1c1"/></g>
    <g transform="rotate(${p%2===0?11:-13} 720 400)"><g class="bk-spoon">
      <path d="M702 416C663 399 674 343 715 350L781 177Q797 151 818 175Q824 182 815 203L746 363Q771 391 741 418" fill="url(#bk-board)" stroke="#5c2c2a" stroke-width="8"/>
      <path d="M706 412Q690 383 712 375Q739 370 736 401" fill="#ad592d"/>
    </g></g>
    <path d="M480 396C483 661 947 617 961 396Q895 489 480 396" fill="url(#bk-teal)" stroke="#342035" stroke-width="9"/>
    <path d="M490 417C602 486 876 480 947 414" fill="none" stroke="#fff4d0" stroke-width="11"/>
    <path d="M535 469L564 500L607 486L653 523L695 499L734 526L783 501L823 514L862 482L893 484" fill="none" stroke="#ffecaf" stroke-width="12"/>
    <path d="M572 530Q708 594 845 535" fill="none" stroke="#79d5c5" stroke-width="8"/>`
}

function kneading(p:number) {
  return `<ellipse cx="720" cy="561" rx="252" ry="42" fill="#73342b" opacity=".29"/>
    <g transform="translate(720 554) scale(${.82+p*.055} ${1.1-p*.07})">
      <g class="bk-press">
        <path d="M-212-42C-214-124-156-158-71-141C-4-136 43-190 132-165C210-150 251-24 147-2C85 17-211 36-212-42Z" fill="url(#bk-flour)" stroke="#733731" stroke-width="9"/>
        <path d="M-176-47Q-132-139-18-99C22-94 75-57 106-76C156-104 73-151 29-136" stroke="#da935b" stroke-width="16" fill="none"/>
        <path d="M-181-84Q-153-128-107-124M90-145Q134-148 159-111" stroke="#fffbda" stroke-width="12" fill="none"/>
        <path d="M-67-60Q-50-81-34-60M34-60Q50-81 67-60M-14-43Q1-25 16-43" stroke="#593330" stroke-width="8" fill="none"/>
        <ellipse cx="-85" cy="-36" rx="18" ry="9" fill="#f7a16e"/><ellipse cx="85" cy="-36" rx="18" ry="9" fill="#f7a16e"/>
      </g>
    </g>
    <g class="bk-pat" fill="#74dfdc" stroke="#103e58" stroke-width="8">
      <path d="M523 239L513 209C492 142 579 125 599 186L619 258Q627 294 607 309L535 330Q516 321 494 289L465 245C455 219 487 201 502 225L518 247Z"/>
      <path d="M565 261C486 223 540 183 552 217C562 175 615 196 565 261Z" fill="#fff1b5" stroke-width="5"/>
      <path d="M510 312L616 289L627 324L520 352Z" fill="#ffe3a7"/>
      <path d="M822 227L908 227L895 253H933L861 333L790 253H827Z" fill="#fff0b3"/>
    </g>`
}


function stampHint(design:Stamp,x:number) {
  return `<g transform="translate(${x} 315)">
    <g class="bk-pat">
      <path d="M-39 67Q-51 21-7 16L-6-30Q-4-44 10-42L24-37Q33-33 24-17L6 18Q46 19 42 68Z" fill="url(#bk-board)" stroke="#58262c" stroke-width="7"/>
      <ellipse cy="55" rx="47" ry="27" fill="#603133" stroke="#ffc975" stroke-width="5"/>
      <path d="${designs[design+1]}" transform="translate(0 55) scale(.84 .69)" fill="#fff2b3"/>
    </g>
    <path d="M-88 38L-112 54L-88 69M88 38L112 54L88 69" stroke="#12324b" stroke-width="16" fill="none"/>
    <path d="M-88 38L-112 54L-88 69M88 38L112 54L88 69" stroke="#fff2b3" stroke-width="7" fill="none"/>
    </g>`
}

function rising(stamps:Stamp[],p:number) {
  const bubbles=Array.from({length:9},(_,i)=>{
    const x=433+(i*131)%584,y=284+(i*51)%120,r=9+(i*11)%19
    return `<g transform="translate(${x} ${y})"><g class="bk-bubble" style="animation-delay:-${i*.32}s">
      <circle r="${r}" fill="#fff5c9" fill-opacity=".29" stroke="#fff3ba" stroke-width="4"/>
      <circle cx="${-r*.36}" cy="${-r*.36}" r="${r*.2}" fill="#fff"/>
      </g></g>`
  }).join('')
  return `<path d="M350 550Q340 590 392 587H1054Q1100 592 1092 546L1055 452H390Z" fill="#226875" stroke="#24324b" stroke-width="8"/>
    <path d="M360 532Q355 563 391 566H1057Q1091 566 1082 530L1047 456H398Z" fill="#fff1c8"/>
    ${bubbles}${rolls(stamps,false,.7+p*.14)}`
}

function baking(stamps:Stamp[],p:number) {
  return `<g stroke="#2e202b" stroke-width="10">
    <path d="M343 578V371C345 136 1089 132 1097 371V578Z" fill="#ae4c30"/>
    <path d="M369 533V379C366 169 1069 166 1071 379V533Z" fill="#603238"/>
    <path d="M398 530V395C394 210 1042 210 1042 395V530Z" fill="url(#bk-oven)"/>
    <path d="M428 317L385 273M548 273L522 219M720 247V197M891 272L917 219M1010 318L1053 270" stroke-width="15" opacity=".7"/>
    <path d="M339 523H1101V577H339Z" fill="#352c3a"/>
    <path d="M345 550H1094" stroke="#97512d" stroke-width="6"/>
    <path d="M458 392Q425 374 466 333M532 401Q501 369 544 324M974 400Q940 372 981 336M898 406Q875 368 914 326" stroke="#ffbe62" stroke-width="7" fill="none" class="bk-steam"/>
    <circle cx="720" cy="235" r="64" fill="#3d3341"/><circle cx="720" cy="235" r="51" fill="#fff0c1" stroke-width="4"/>
    <path d="M720 193V200M678 235H685M755 235H762M720 270V277" stroke-width="5"/>
    <path d="M720 235V199" transform="rotate(${p*90+25} 720 235)" stroke="#d64627" stroke-width="8"/>
    <circle cx="720" cy="235" r="7"/>
    </g>
    <g transform="translate(48 -6) scale(.935)">
      ${rolls(stamps,false,1.05)}
      <g opacity="${(p+1)*.25}">${rolls(stamps,true,1.05)}</g>
    </g>`
}

function sharing(stamps:Stamp[],p:number) {
  return ['joi','aron','gummi'].map((id,i)=>{
    const x=483+i*237
    const face=driverPortrait(id).replace('<svg ', '<svg x="-103" y="-333" width="206" height="206" ')
    return `<g transform="translate(${x} 546)">
      <circle cy="-225" r="107" fill="${p>i?'#ffcc61':'#70ddd6'}" stroke="#ffefb5" stroke-width="7"/>
      ${face}
      <ellipse cy="-6" rx="115" ry="52" fill="#286c7a" stroke="#492335" stroke-width="7"/>
      <ellipse cy="-19" rx="114" ry="51" fill="#fff1cd" stroke="#492335" stroke-width="6"/>
      <ellipse cy="-19" rx="98" ry="41" fill="none" stroke="#3fa69e" stroke-width="5"/>
      ${p>i?`<g transform="translate(0 -24) scale(.98)"><g class="${p===i+1?'bk-give':''}">${roll(stamps[i],true)}</g></g>
        <g transform="translate(76 -302)"><g class="bk-pop">${heart}</g></g>`:
        p===i?`<g transform="translate(0 -55) scale(.85)"><g class="bk-pat">${roll(stamps[i],true)}</g></g>`:''}
    </g>`
  }).join('')
}

export function activity(play:BakePlay) {
  const {step,progress:p,stamps}=play.page
  switch(step) {
    case 'mix': return mixing(p)
    case 'knead': return kneading(p)
    case 'shape': return rolls(stamps,false,.87)+
      [0,1,2].slice(p).map(i=>`<g transform="translate(${493+i*227} 546) scale(.87)">${roll(play.stamp,false,i===p ? .95 : .38)}</g>`).join('')+
      stampHint(play.stamp,493+p*227)
    case 'rise': return rising(stamps,p)
    case 'bake': return baking(stamps,p)
    case 'share': return sharing(stamps,p)
  }
}
