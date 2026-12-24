import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card:MissionCard={
  id:'jolakafbatur',group:'winter',order:1,
  title:()=>tr('The Christmas submarine','Jólakafbáturinn'),
  line:()=>tr('Take the Christmas presents under the ice.','Farið með jólapakkana undir ísinn.'),
  site:'Brekka',car:'motorbike',rolls:false,light:'aurora',winter:true,
  picture:()=>'<path d="M0 0h72v22H0Z" fill="#1b2a5c"/><path d="M4 12q16-12 30-3t34-5" fill="none" stroke="#6ff0b4" stroke-width="3.4" stroke-linecap="round"/><path d="M0 21q18-5 36 0t36 0v7q-18 6-36 1T0 28Z" fill="#f2fbff"/><path d="M0 27q18 7 36 2t36-1v44H0Z" fill="#0e5f7c"/><path d="M59 47l10-8v22l-10-8Z" fill="#c8171f" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="36" cy="51" rx="25" ry="15" fill="#ffb511" stroke="#1c2530" stroke-width="2.4"/><path d="M12 55q24 12 48 0q-4 11-24 11T12 55Z" fill="#c8171f"/><circle cx="25" cy="42" r="12" fill="#c9f2ff" stroke="#1c2530" stroke-width="2.4"/><circle cx="21" cy="44" r="4" fill="#f2b98f"/><circle cx="30" cy="43" r="4.6" fill="#f2b98f"/><path d="M17 41l5-8 4 7Z M25 39l6-8 4 8Z" fill="#c8171f"/><circle cx="50" cy="47" r="3.4" fill="#fff3b0" stroke="#1c2530" stroke-width="2"/><path d="M41 23h13v12H41Z" fill="#2f9e5b" stroke="#1c2530" stroke-width="2.2"/><path d="M47.500 23v12M41 29h13M47.500 23l-5-5M47.500 23l5-5" stroke="#ffd65a" stroke-width="2.400" stroke-linecap="round"/>',
  load:()=>import('./mission'),
}
