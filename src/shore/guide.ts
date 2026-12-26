import { tr } from '../i18n'
import { actionLabel, dpadName, type Action, type Inputs, type Profile } from '../input'
import { turns, type KeyWord, type Row } from './page'

/** What is in the driver's hands. */
export const inHand = (input:Pick<Inputs,'device'|'devices'>):Profile => input.device === 'Keyboard' ? 'keyboard'
  : input.devices.some(d => d.standard && d.label === input.device) ? 'controller' : 'wheel'

/** What moves, changes and chooses in a menu, on whatever was used last. */
export function menuKeys(input:Inputs, row:Row|undefined):KeyWord[] {
  const pad = dpadName() + ' '
  const pair = (a:'left'|'up', b:'right'|'down') => {
    const first = input.navLabel(a), second = input.navLabel(b)
    return first + ' ' + (first.startsWith(pad) ? second.replace(pad, '') : second)
  }
  return [{key:pair('up','down'), word:tr('Navigate','Fletta')},
    {key:input.navLabel('confirm'), word:row?.also?.word ?? tr('Select','Velja')},
    {key:input.navLabel('back'), word:tr('Back','Til baka')},
    // Last, because it comes and goes with the row: nothing stands behind it that would have to move.
    {key:pair('left','right'), word:tr('Change','Breyta'), idle:!turns(row) || !!row?.locked}]
}

type Drive = {
  /** The race has things to throw. */
  items:boolean
  manual:boolean
  /** Two in one car: the driver's own key for the pedals. */
  crew?:(action:'throttle'|'brake'|'boost') => string
}

/** The keys of the car, one for each thing it can do. What has no key is left out. */
export function drivingKeys(input:Inputs, {items, manual, crew}:Drive) {
  const profile = inHand(input)
  const actions:Action[] = ['throttle','brake','boost', ...items ? ['item'] as const : [], 'handbrake','camera','reset','restart',
    ...manual ? ['shiftDown','shiftUp','clutch'] as const : []]
  return actions.flatMap(action => {
    const label = crew && (action === 'throttle' || action === 'brake' || action === 'boost') ? crew(action)
      : input.bindingLabel(profile, action, true) || (input.singleJoyCon ? '' : input.bindingLabel('keyboard', action, true))
    return label ? [{key:label.split(' / ')[0], word:actionLabel[action]}] : []
  })
}
