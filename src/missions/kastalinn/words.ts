import type { Speaker } from '../../mission-host'

// Everything that is said on the way to the hut: at the start, at the end, and
// one line for somebody who waits. Neon wrote it.
export const words:Readonly<Record<string,Speaker>>={
  'kofi-1':{who:'kristjan',is:'Nú smíðum við lítinn kofa þarna uppi.',en:'Now we are going to build a small hut up there.',secs:3},
  'kofi-2':{who:'kristjan',is:'Eigum við að halda áfram?',en:'Shall we keep going?',secs:2.5},
  'kofi-3':{who:'arelia',is:'Nú eigið þið kofa. Hann stendur vel þarna.',en:'Now you own a hut. It stands well there.',secs:4},
}
