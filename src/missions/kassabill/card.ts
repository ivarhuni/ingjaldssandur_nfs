import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card:MissionCard={
  id:'kassabill',group:'race',order:10,parts:7,
  title:()=>tr('Soap-box race','Kassabílarallið'),
  line:()=>tr('Build a car from odds and ends and race the farm children down the whole mountain.','Smíðið kassabíl úr alls konar dóti og akið í kapp við krakkana niður fjallið.'),
  site:'Sandsheiði',car:'massey',light:'day',winter:false,
  picture:()=>'<path d="M2 62 40 14l8 7 22 36v11H2Z" fill="#8fae6a"/><path d="m32 24 8-10 8 7 5 9-9-3-6 4Z" fill="#fff"/><g transform="rotate(24 36 46)"><path d="M15 38h36l-4 13H20Z" fill="#fff3d9" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round"/><path d="M36 38V20M22 26q14-17 28 0Z" fill="#d51c29" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round"/><circle cx="23" cy="54" r="6" fill="#ffb51c" stroke="#1c2530" stroke-width="2.4"/><circle cx="46" cy="54" r="6" fill="#ffb51c" stroke="#1c2530" stroke-width="2.4"/></g>',
  load:()=>import('./mission'),
}
