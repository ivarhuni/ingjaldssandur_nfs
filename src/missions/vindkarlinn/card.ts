import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card:MissionCard={
  id:'vindkarlinn',group:'surprise',order:10,parts:3,
  title:()=>tr('The wind man','Vindkarlinn'),
  line:()=>tr('We drive into the wind man.','Við keyrum á vindkarlinn.'),
  site:'Samkomuhúsið',car:'cx30',light:'day',winter:false,
  picture:()=>'<path d="M2 60q14-9 30-5t38-4v15H2Z" fill="#8fae6a"/><path d="M4 56 18 34l9 12 7-8 12 18Z" fill="#8792a3"/><g stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M30 63q-3-11 1-19t0-19q8-6 16 0-3 9 1 18t-2 20l-6 0-3-11-3 11Z" fill="#ff4c25"/><path d="M31 31Q18 33 13 20" fill="none" stroke="#1c2530" stroke-width="9"/><path d="M31 31Q18 33 13 20" fill="none" stroke="#5de8ee" stroke-width="5"/><path d="M47 31Q60 29 60 14" fill="none" stroke="#1c2530" stroke-width="9"/><path d="M47 31Q60 29 60 14" fill="none" stroke="#5de8ee" stroke-width="5"/><path d="M31 9q0-3 8-3t8 3l1 13q-9 6-18 0Z" fill="#ffc61a"/><path d="m32 8-5-6m9 4-2-6m7 6 2-6m3 8 6-5" fill="none" stroke="#5de8ee" stroke-width="3.4"/><circle cx="35.6" cy="13" r="3" fill="#fff"/><circle cx="42.6" cy="13" r="3" fill="#fff"/><path d="M34 19q5 5 10 0" fill="#7a1420"/></g><circle cx="36" cy="13.4" r="1.2" fill="#1c2530"/><circle cx="42.2" cy="13.4" r="1.2" fill="#1c2530"/>',
  load:()=>import('./mission'),
}
