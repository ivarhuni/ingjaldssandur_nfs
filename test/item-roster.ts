import { itemBehaviours, type ItemBehaviour } from '../src/item-behaviours'
import { itemShows, type ItemShow } from '../src/item-show'

// The weapon roster a test sees, whatever slices the roster files hold.
// Seam tests register their own stubs under real kind names; tests of
// today's circuit deck run on an empty roster until I12 retires it. A
// slice then never edits a shared test file to make room for itself.
export function onRoster<T>(weapons:readonly ItemBehaviour[], shows:readonly ItemShow[], run:()=>T):T {
  return itemBehaviours.withWeapons(weapons,()=>itemShows.withShows(shows,run))
}
// Today's circuit deck: no weapon and no show registered.
export const onTodaysDeck=<T>(run:()=>T):T=>onRoster([],[],run)
