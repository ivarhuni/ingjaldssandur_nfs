import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card:MissionCard={
  id:'kastalinn',group:'build',order:10,
  title:()=>tr('The hut on the tower','Kofinn á turninum'),
  line:()=>tr('Build a small hut on top of the old silo at Brekka.','Smíðaðu lítinn kofa ofan á gamla súrheysturninum á Brekku.'),
  site:'Brekka',car:'massey',light:'day',winter:false,
  picture:()=>'<path d="M0 62h72v10H0Z" fill="#7fae4a"/><path d="M26 41h20v25H26Z" fill="#d9d3c6" stroke="#1c2530" stroke-width="2.4"/><path d="M26 48h20M26 55h20" stroke="#a89f8e" stroke-width="2"/><path d="M18 37h36v4H18Z" fill="#c98f4e" stroke="#1c2530" stroke-width="2.2" stroke-linejoin="round"/><path d="M25 37V24h22v13Z" fill="#c9372b" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round"/><path d="M21 26 36 14l15 12" fill="none" stroke="#1c2530" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 26 36 14l15 12" fill="none" stroke="#e0b070" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 37v-8h6v8Z" fill="#5a2a1c" stroke="#f4f1ea" stroke-width="1.6"/><path d="M39 28h5v5h-5Z" fill="#ffd98a" stroke="#f4f1ea" stroke-width="1.6"/><path d="M36 14V4" stroke="#1c2530" stroke-width="2.2" stroke-linecap="round"/><path d="M36 4h12v7H36Z" fill="#2a63a8" stroke="#1c2530" stroke-width="1.4"/><path d="M40 4v7M36 7.500h12" stroke="#fff" stroke-width="2.600"/><path d="M40 4v7M36 7.500h12" stroke="#d51c29" stroke-width="1.200"/>',
  load:()=>import('./mission'),
}
