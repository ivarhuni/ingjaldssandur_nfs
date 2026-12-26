import type { Speaker } from '../../mission-kit'

// Every line of this mission: the errand at home before the work, why it takes a boat, over the radio, and the greeting at the end.
export const lines:Readonly<Record<string,Speaker>>={
  'sub-xmas-start':{who:'arelia',is:'Farið með jólapakkana til Viðars og Ragnars Flóka.',en:'Take the presents to Viðar and Ragnar Flóki.',secs:3.6},
  'sub-xmas-ice':{who:'arelia',is:'Fjörðurinn er frosinn. Farið undir ísinn!',en:'The fjord is frozen. Go under the ice!',secs:3.2,radio:true},
  'sub-xmas-end':{who:'arelia',is:'Gleðileg jól, Viðar og Ragnar Flóki.',en:'Merry Christmas, Viðar and Ragnar Flóki.',secs:3},
}
