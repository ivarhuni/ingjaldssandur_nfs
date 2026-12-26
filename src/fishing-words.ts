import { tr } from './i18n'

// Everything the river trip says: three words on the glass, three lines from Halli.
export const tripName=()=>tr('Fishing','Veiðiferð')
export const doneLine=()=>tr('Fish for dinner!','Fiskur í matinn!')
/** Halli í Hrauni says them: what he asks of them, one for the salmon, one at the fire. */
export const lines={
  'fishing-start':{who:'halli',named:true,secs:3,is:'Okkur vantar fisk í matinn, Aron Máni!',en:'We need fish for dinner, Aron Máni!'},
  'fishing-salmon':{who:'halli',secs:3,is:'Þessi er of fallegur. Slepptu honum, Jói!',en:'Too fine to keep. Let him go, Jói!'},
  'fishing-pan':{who:'halli',secs:3,is:'Silungur á pönnu. Verði ykkur að góðu!',en:'Trout in the pan. Enjoy your meal!'},
} as const
