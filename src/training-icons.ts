import { powerIcon } from './hud-item-art'
import type { TrainingLesson } from './training-course'

export const trainingRim:Record<TrainingLesson,string> = {
  throttle:'#62ffbf', steer:'#58f2ff', brake:'#ff633b', nitro:'#32dffa', drift:'#ff7354',
  pad:'#54ffff', turbo:'#ffca2a', bale:'#ffdd70', tyre:'#ff924c', oil:'#cd91ff',
  shield:'#47e9ff', magnet:'#ff77bc', gear:'#ffc34b', reset:'#ff9441', camera:'#e4f7ff',
}

// The same enamel signs hang above the road and next to the physical control.
// Each drawing also works as a stand-alone texture without fonts or CSS.
const sign = (art:string) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true">' +
  '<g stroke-linecap="round" stroke-linejoin="round">' + art + '</g></svg>'

const pedal = (gas:boolean) => sign(`
  <path d="M49 10H68L62 47H42Z" fill="#7b9bb9" stroke="#effbff" stroke-width="5"/>
  <path d="M11 45V15M2 25L11 15 20 25" fill="none" stroke="#fff5c2" stroke-width="6"
    transform="${gas?'translate(5 4)':'translate(0 55) scale(1 -1)'}"/>
  <g transform="${gas?'rotate(9 57 50)':'translate(0 15) scale(1 .8)'}">
    <rect x="${gas?34:12}" y="22" width="${gas?46:78}" height="69" rx="11" fill="${gas?'#10af81':'#d63711'}" stroke="#fff" stroke-width="6"/>
    <path d="${gas?'M41 57V35Q41 29 48 29H73Z':'M19 62V35Q19 29 26 29H83Z'}" fill="${gas?'#63f8bd':'#ff8a36'}"/>
    <path d="${gas?'M47 37V76M57 37V76M67 37V76':'M27 37V76M39 37V76M51 37V76M63 37V76M75 37V76'}" stroke="#fff" stroke-width="5"/>
  </g>`)

const steer = (direction: -1 | 1) => sign(`
  <circle cx="50" cy="58" r="34" fill="#25416a" stroke="#f8fbff" stroke-width="8"/>
  <path d="M18 54L50 59 82 54M50 59V91" stroke="#9fc5e4" stroke-width="10" fill="none"/>
  <circle cx="50" cy="59" r="13" fill="#00a3c8" stroke="#f8fbff" stroke-width="4"/>
  <path d="M12 31Q39 0 74 17L77 6 96 31 64 35 69 25Q42 12 12 31Z"
    fill="#52effc" stroke="#05233d" stroke-width="3" transform="${direction===1?'':'translate(100 0) scale(-1 1)'}"/>`)

const lessons = {
  throttle:pedal(true),
  brake:pedal(false),
  nitro:sign(`<g transform="rotate(18 50 50)">
    <path d="M40 23V7H60V23M33 8H67" fill="#99b9de" stroke="#e5f8ff" stroke-width="6"/>
    <rect x="24" y="20" width="52" height="72" rx="14" fill="#0479ce" stroke="#f2fdff" stroke-width="5"/>
    <path d="M32 55V35Q32 28 39 28H68L44 55Z" fill="#4ff0ff"/>
    <path d="M44 34H64L52 51H66L39 82 46 60H32Z" fill="#fffacc" stroke="#ffb62a" stroke-width="4"/>
  </g>`),
  drift:sign(`<path d="M17 93C61 77 3 70 37 48M54 92Q87 78 61 53" stroke="#50e6fd" stroke-width="8" fill="none"/>
    <g transform="rotate(-14 53 38)">
      <path d="M15 59V33L24 28 33 12H74L83 31 91 36V59Z" stroke="#ffecb3" stroke-width="5" fill="#f74720"/>
      <path d="M30 32L38 18H69L76 32Z" fill="#072442"/>
      <path d="M22 41H36M70 41H84" stroke="#ffefbf" stroke-width="7"/>
      <path d="M22 57H84" stroke="#f7fcff" stroke-width="6"/>
    </g>`),
  pad:sign(`<path d="M4 86L25 14H75L96 86Z" fill="#0479bc" stroke="#44f4ff" stroke-width="6"/>
    <path d="M31 39L50 28 69 39M24 66L50 50 76 66" stroke="#e7ffff" stroke-width="10" fill="none"/>`),
  gear:sign(`<path d="M23 22V81M50 21V81M77 21V81M23 51H77" fill="none" stroke="#e1f4ff" stroke-width="11"/>
    <circle cx="50" cy="24" r="17" fill="#ff9628" stroke="#fff5d1" stroke-width="5"/>
    <path d="M43 20L47 16" stroke="#fff" stroke-width="5"/>`),
  reset:sign(`<path d="M20 42A34 34 0 1 1 22 73" fill="none" stroke="#ffeec3" stroke-width="13"/>
    <path d="M6 19L46 47 6 59Z" fill="#ff931d" stroke="#fff5d7" stroke-width="5"/>`),
  camera:sign(`<path d="M8 30H27L34 17H66L73 30H92V82H8Z" fill="#b9daef" stroke="white" stroke-width="6"/>
    <path d="M10 43H90V71H10Z" fill="#426c92"/>
    <circle cx="50" cy="55" r="23" fill="#062248" stroke="white" stroke-width="6"/>
    <circle cx="45" cy="49" r="8" fill="#44ebff"/>
    <path d="M77 36H82" stroke="#ff551e" stroke-width="6"/>`),
}

const wheel = {left:steer(-1),right:steer(1)}
export function trainingIcon(lesson:TrainingLesson, direction:-1|1=1):string {
  if(lesson==='steer') return direction===-1 ? wheel.left : wheel.right
  switch (lesson) {
    case 'turbo': case 'bale': case 'tyre': case 'oil': case 'shield': case 'magnet':
      return powerIcon(lesson,true).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    default:return lessons[lesson]
  }
}
