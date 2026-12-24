import type { Speaker } from '../../mission-host'

// What Gummi says: once before and once after. Whoever waits hears the first
// one again before a red plate, and the second one before a man who stands.
// The table for the voices is words.md in the lane's folder.

export const lines:Readonly<Record<string,Speaker>>={
  'vindkarl-1':{who:'gummi',is:'Vindkarlarnir sofa. Keyrið yfir rauðu plötuna!',en:'The wind men are asleep. Drive over the red plate!'},
  'vindkarl-2':{who:'gummi',is:'Keyrið bara beint á vindkarlinn!',en:'Just drive straight into the wind man!'},
  'vindkarl-3':{who:'gummi',is:'Sjáið þið! Þeir veifa ykkur allir.',en:'Look! They are all waving to you.'},
}
