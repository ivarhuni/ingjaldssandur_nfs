import { tr } from '../i18n'
import { actionLabel, deviceName, keyboardAction, type Action, type Inputs, type Profile } from '../input'
import type { Live, Page, Rig, Room, Row } from './page'
import { onOff, question } from './pages'

const analog:readonly Action[] = ['steer','throttle','brake','clutch']
// Three kinds of key, each a group with some air around it: to drive, to use what one has, and the rest.
const driving:readonly Action[] = ['throttle','brake','clutch','handbrake','boost','shiftUp','shiftDown'], items:readonly Action[] = ['item','itemBack','itemNext']
const other:readonly Action[] = ['reset','camera','pause','restart'], navigation:readonly Action[] = ['confirm','back','up','down','left','right']
const profiles = ['keyboard','controller','wheel'] as const
const stickWay:Partial<Record<Action,string>> = {up:'↑', down:'↓', left:'←', right:'→'}
/** The buttons of a standard pad by their place, as src/shore/rig-view.ts draws them. */
const spots = ['south','east','west','north','LB','RB','LT','RT','view','menu','left','right','dpad','dpad','dpad','dpad'] as const
const profileName = (profile:Profile) => ({
  keyboard:tr('Keyboard','Lyklaborð'), controller:tr('Controller','Fjarstýring'), wheel:tr('Wheel & pedals','Stýri og pedalar'),
})[profile]
const deviceWord = (name:string) => name === 'Keyboard' ? profileName('keyboard') : name === 'Gamepad' ? profileName('controller') : name

/** Controls: which key does what, on a keyboard, a pad and a wheel, and how a pedal is measured. */
export class ControlsRoom implements Room {
  focus?:string
  private profile:Profile
  // Whoever clicks here has the mouse in hand and still wants to see the pad he was holding.
  private pad:Inputs['controller']
  private edit?:Action
  private asking = false
  private listening = false
  /** News that stands in the place of the help until something else happens. */
  private news = ''
  private told = ''

  constructor(private readonly input:Inputs) {
    this.profile = input.devices.some(d => d.standard) ? 'controller' : 'keyboard'
    this.pad = input.controller
    this.focus = 'io-tab'
    this.told = this.signature()
  }

  private name(action:Action) {
    return action === 'handbrake' ? tr('Drift / handbrake','Drift / handbremsa')
      : this.profile === 'keyboard' ? keyboardAction(action) : actionLabel[action]
  }
  private get solo() { return this.pad?.joy === 'left' || this.pad?.joy === 'right' }
  private bound(action:Action) {
    const {input, profile, pad} = this, text = input.bindingLabel(profile, action, false, pad)
    if (!this.edit && profile === 'controller' && this.solo && !text && stickWay[action]) return tr('Stick ','Pinni ') + stickWay[action]
    const device = profile === 'wheel' && input.config.wheel[action]?.device
    return device && !input.devices.some(d => d.key === device) ? text + tr(' · Offline',' · Ótengt') : text
  }
  private map(action:Action) { return this.profile === 'keyboard' ? undefined : this.input.assignments(this.profile, this.pad)[action] }
  /** False only while no pad that is connected can shake. */
  private get rumbles() { return this.input.rumbleSupport !== 'no' }

  page():Page {
    if (this.asking) return this.restore()
    if (this.edit) return this.binding(this.edit)
    const {input, profile} = this
    const key = (a:Action):Row => ({id:'io-' + a, kind:'action', name:this.name(a), value:this.bound(a) || tr('Assign +','Tengja +')})
    const tools:Row[] = [], mode = input.config.joyMode, modes = ['auto','left','right'] as const
    const word = {auto:tr('Auto','Sjálfvirkt'), left:tr('Left','Vinstri'), right:tr('Right','Hægri')}[mode]
    if (profile === 'controller') tools.push({id:'io-rumble', kind:'choice', name:tr('Vibration','Titringur'),
      value:this.rumbles ? onOff(input.config.rumble) : tr('Unavailable','Ekki í boði'), at:Number(input.config.rumble), of:2,
      locked:this.rumbles ? undefined : tr('This controller cannot vibrate in the game.','Þessi fjarstýring getur ekki titrað í leiknum.')})
    if (profile === 'controller' && (input.canSplitJoyCons || mode !== 'auto')) tools.push({id:'io-joycon', kind:'choice', name:'Joy-Con', value:word,
      at:modes.indexOf(mode), of:modes.length, spoken:tr('Change Joy-Con layout, currently ','Breyta Joy-Con stillingu, nú er valið ') + word})
    return {id:'controls', title:tr('Controls & calibration','Stýringar og kvörðun'), up:tr('Settings','Stillingar'), over:[this.devices()], groups:[
      {id:'who', rows:[{id:'io-tab', kind:'choice', name:tr('Controls','Stýringar'), value:profileName(profile), at:profiles.indexOf(profile), of:profiles.length}]},
      {id:'driving', rows:[...profile === 'keyboard' ? ['left','right'] as const : ['steer'] as const, ...driving].map(key)},
      {id:'items', rows:items.map(key)},
      {id:'other', rows:other.map(key)},
      {id:'menu', rows:profile === 'keyboard' ? [] : navigation.map(key)},
      {id:'tools', rows:[...tools, {id:'io-defaults', kind:'action', name:tr('Restore defaults','Endurstilla')}]},
    ], ...this.telling(this.help()), rig:this.rig()}
  }

  /** What is said while the page is open. Only news, and a game that cannot save, take the place of the keys at the foot. */
  private telling(help:string):Pick<Page,'status'|'news'> {
    return {status:(this.news || help) + ' ' + this.saved(), news:this.news || (this.input.persisted ? undefined : this.saved())}
  }

  /** What is drawn beside the list, and which of it each row is about. */
  private rig(only?:Action):Rig {
    const {input, profile, pad} = this, keys:Record<string, readonly string[]> = {}, sony = pad?.label.startsWith('Dual')
    for (const a of [...analog, 'left', 'right', ...driving, ...items, ...other, ...navigation] as const) {
      const m = profile === 'controller' ? input.assignments(profile, pad)[a] : undefined
      keys['io-' + a] = profile === 'keyboard' ? Object.keys(input.config.keyboard).filter(code => input.config.keyboard[code] === a)
        : m ? [m.axis ? m.index < 2 ? 'left' : 'right' : spots[m.index] ?? ''] : []
    }
    if (only) for (const id of ['bind','clear','done','dead','invert','stop']) keys['io-' + id] = keys['io-' + only]
    return {board:profile === 'controller' && this.solo ? 'none' : profile, keys, words:Object.fromEntries(spots.slice(0, 8).map((spot, i) =>
      [spot, sony && i < 4 ? ['×','○','□','△'][i] : input.placeLabel(i)]))}
  }

  private binding(action:Action):Page {
    const m = this.map(action), base = {title:this.name(action), up:tr('Controls','Stýringar'), over:[profileName(this.profile)], rig:this.rig(action)}
    if (this.listening) return {...base, id:'controls-listen', over:[...base.over, this.saved()], say:[this.input.hint], status:this.input.hint + ' ' + this.cancelling(), news:this.cancelling(), groups:[
      {id:'stop', rows:[{id:'io-stop', kind:'action', name:tr('Cancel','Hætta við')}]}]}
    const measured = m && analog.includes(action), bound = this.bound(action)
    const say = [m?.device ? deviceWord(deviceName(m.device.slice(4))) : '', bound || tr('Unassigned','Ótengt')].filter(Boolean).join(' ')
    return {...base, id:'controls-edit', say:[say], ...this.telling(this.help()), groups:[
      {id:'measure', rows:measured ? [
        {id:'io-dead', kind:'choice', name:tr('Dead zone','Dauðasvæði'), value:Math.round(m.dead * 100) + '%', at:Math.round(m.dead * 100), of:51},
        {id:'io-invert', kind:'choice', name:tr('Invert','Snúa við'), value:m.inverted ? tr('On','Já') : tr('Off','Nei'), at:Number(m.inverted), of:2}] : []},
      {id:'do', rows:[
        {id:'io-bind', kind:'action', name:measured ? tr('Recalibrate','Kvarða aftur') : tr('Assign','Tengja')},
        ...bound ? [{id:'io-clear', kind:'action', name:tr('Unbind','Fjarlægja')} satisfies Row] : [],
        {id:'io-done', kind:'action', name:tr('Done','Lokið')}]},
    ]}
  }

  private restore() {
    const name = profileName(this.profile)
    return question('controls-restore', tr('Restore defaults?','Endurstilla?'),
      [name, tr('This will replace all ' + name.toLowerCase() + ' assignments and calibration.', this.profile === 'keyboard'
        ? 'Allar takkastillingar fara aftur í upphafsstillingu.' : 'Allir takkar og ásar fara aftur í upphafsstillingu. Kvörðun glatast.')],
      {id:'io-cancel', kind:'action', name:tr('Keep settings','Halda stillingum')},
      {id:'io-restore', kind:'action', name:tr('Restore','Endurstilla')})
  }

  private devices() {
    const {input, profile} = this
    const here = input.devices.filter(d => profile === 'controller' ? d.standard : profile === 'wheel' ? !d.standard : true)
    return [...new Set(here.map(d => deviceWord(d.label)))].join('  ·  ') || (profile === 'keyboard' ? profileName('keyboard')
      : profile === 'wheel' ? tr('No wheel or pedals detected','Hvorki stýri né pedalar fundust') : tr('No standard controller detected','Engin fjarstýring fannst'))
  }
  private saved() { return this.input.persisted ? tr('Auto-save','Vistast sjálfkrafa') : tr('Session only','Vistast ekki') }
  private help() {
    if (this.profile === 'keyboard') return tr('Arrows or WASD navigate menus. Enter selects and Esc goes back.','Notaðu örvatakka eða WASD. Enter velur og Esc fer til baka.')
    if (this.profile === 'wheel') return tr('Assign each wheel, pedal or shifter separately. Start with all controls at rest.',
      'Stilltu stýrið, hvern pedala og gírstöngina fyrir sig. Slepptu öllu í byrjun.')
    if (this.solo) return tr('Hold the Joy-Con sideways with SL and SR on top. Auto pairs both halves.','Haltu Joy-Con lárétt með SL og SR upp. Veldu „Sjálfvirkt“ til að nota báða saman.')
    return this.input.canSplitJoyCons ? tr('Auto uses both Joy-Cons in the grip. Choose Left or Right to play sideways.',
      '„Sjálfvirkt“ notar báða Joy-Con saman. Veldu „Vinstri“ eða „Hægri“ til að spila með einum.')
      : tr('Press a button to connect. Use the left stick or D-pad to navigate.','Ýttu á takka til að tengjast. Notaðu vinstri pinna eða örvatakka í valmyndum.')
  }
  private cancelling() {
    const cancel = this.input.captureCancelLabel
    return !cancel || cancel === 'Esc' ? tr('Press Esc to cancel.','Ýttu á Esc til að hætta við.')
      : tr('Press Esc or ' + cancel + ' to cancel. This button is reserved during assignment.','Ýttu á Esc eða ' + cancel + ' til að hætta við. Ekki er hægt að tengja þann takka á meðan.')
  }

  act(id:string, d:1|-1) {
    if (!id.startsWith('io-')) return
    const {input, profile, pad} = this, name = id.slice(3)
    this.news = ''
    if (name === 'stop') { input.cancel();this.listening = false;this.focus = 'io-bind';return }
    if (this.listening) return
    if (this.asking) {
      if (name !== 'cancel' && name !== 'restore') return
      if (name === 'restore') input.reset(profile, pad)
      this.asking = false
      this.focus = 'io-defaults'
      return
    }
    if (this.edit) { this.change(this.edit, name, d);return }
    switch (name) {
      case 'tab': this.profile = profiles[(profiles.indexOf(profile) + d + profiles.length) % profiles.length];this.told = this.signature();return
      case 'joycon': input.cycleJoyCon(d);return
      case 'rumble':
        if (!this.rumbles) return
        input.toggleRumble()
        this.news = tr('Supported pads only. Requires camera effects and full motion.','Virkur með hreyfiáhrifum á studdum fjarstýringum ef ekki er dregið úr hreyfingu.')
        return
      case 'defaults': this.asking = true;this.focus = 'io-cancel';return
    }
    const action = [...driving, ...items, ...other, ...navigation, 'steer' as const].find(a => a === name)
    if (!action) return
    this.edit = action
    this.focus = 'io-bind'
    // Nothing is on it yet: the next key is the answer.
    if (!input.bindingLabel(profile, action, false, pad)) this.listen(action)
  }

  private change(action:Action, name:string, d:1|-1) {
    const {input, profile, pad} = this, m = this.map(action)
    if (name === 'bind') this.listen(action)
    else if (name === 'done' || name === 'clear') {
      if (name === 'clear') input.remove(profile, action, pad)
      this.edit = undefined
      this.focus = 'io-' + action
    } else if (m && (name === 'invert' || name === 'dead')) {
      if (name === 'invert') m.inverted = !m.inverted
      else m.dead = Math.min(.5, Math.max(0, Math.round(m.dead * 100 + d) / 100))
      input.save()
    }
  }
  private listen(action:Action) {
    this.input.begin(this.profile, action, this.pad)
    this.listening = !!this.input.capture
    this.focus = 'io-stop'
  }

  back() {
    const way = this.listening ? 'io-stop' : this.asking ? 'io-cancel' : this.edit ? 'io-done' : ''
    if (way) this.act(way, 1)
    return !!way
  }

  private signature() {
    const {input, pad} = this
    // While a key is awaited the question changes under it: move the pedal, now let it go.
    return [this.listening ? input.hint + input.captureCancelLabel : this.devices(), input.canSplitJoyCons, input.persisted,
      this.profile === 'controller' && [pad?.label, pad?.joy, input.rumbleSupport]].join('|')
  }
  frame() {
    const {input} = this
    if (!this.edit && !this.asking) this.pad = input.devices.find(d => d.standard && d.label === input.device)
      ?? input.devices.find(d => d.standard && d.key === this.pad?.key) ?? input.controller
    let changed = false
    if (this.listening && !input.capture) {
      this.listening = false
      this.news = input.hint
      this.focus = 'io-done'
      changed = true
    }
    const now = this.signature()
    if (now !== this.told) { this.told = now;changed = true }
    return changed
  }
  live():Live {
    // The pad this page is about, as it is now: the one it opened with shows for ever what was pressed then.
    const {steer, throttle, brake, clutch} = this.input.live(), pad = this.input.devices.find(d => d.key === this.pad?.key && d.slot === this.pad.slot)
    const down = this.profile === 'keyboard' ? this.input.keysDown() : (pad?.buttons ?? []).flatMap((v, i) => v > .5 && spots[i] ? [spots[i]] : [])
    return {source:deviceWord(this.input.device), steer, throttle, brake, clutch, down}
  }

  dispose() {
    this.input.cancel()
    this.input.clear()
  }
}
