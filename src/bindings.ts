import './bindings.css'
import { deviceName, keyboardAction, actionLabel as label } from './input'
import { tr } from './i18n'
import { EASE_OUT } from './flow'
import { aronMitts } from './aron-art'
import { driverPortrait } from './driver-art'
import { gaze, perform } from './portrait-life'
import type { Action, Inputs, Profile } from './input'

const analog: Action[] = ['steer','throttle','brake','clutch']
const drive: Action[] = ['throttle','brake','clutch','handbrake','item','itemBack','itemNext','boost','shiftUp','shiftDown','reset','camera','pause','restart']
const navigation: Action[] = ['confirm','back','up','down','left','right']
const stickDirection: Partial<Record<Action,string>> = {up:'↑', down:'↓', left:'←', right:'→'}
// The hint line may come bare (the hints only) or in its footer.
const footed = (footer: string) => footer.trimStart().startsWith('<footer') ? footer : '<footer>' + footer + '</footer>'
const escape = (value: string) => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function navigateBindings(host: HTMLElement, direction: 'up'|'down'|'left'|'right'|'back'): boolean {
  const panel = host.querySelector<HTMLElement>('.io-panel')
  if (!panel) return false
  if (direction === 'back') {
    const exit = panel.querySelector<HTMLButtonElement>('[data-io=stop],[data-io=cancel],[data-io=done]')
    exit?.click()
    return !!exit
  }
  // DOM order runs down each column. Group by rendered position so the same
  // handler follows the grid as the tools and tabs wrap on narrower screens.
  const rows = new Map<number,HTMLButtonElement[]>()
  const buttons = [...panel.querySelectorAll<HTMLButtonElement>('button:enabled')]
  for (const button of buttons) {
    const y = button.offsetTop
    if (!rows.has(y)) rows.set(y,[])
    rows.get(y)!.push(button)
  }
  const grid = [...rows.entries()].sort(([a],[b]) => a - b).map(([,row]) => row)
  if (!grid.length) return false
  const current = buttons.find(b => b === document.activeElement) ?? buttons[0]
  const y = grid.findIndex(row => row.includes(current))
  const row = grid[y]
  const delta = direction === 'down' || direction === 'right' ? 1 : -1
  let target = current
  if (direction === 'left' || direction === 'right') {
    target = row[(row.indexOf(current) + row.length + delta) % row.length]
  } else {
    const next = grid[(y + grid.length + delta) % grid.length]
    if (next[0].closest('.io-tabs')) target = next.find(b => b.getAttribute('aria-pressed') === 'true') ?? next[0]
    else if (current.closest('.io-tabs')) target = next[0]
    else {
      const center = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2
      const distance = (el: HTMLElement) => Math.abs(center(current) - center(el))
      target = next.reduce((a,b) => distance(a) <= distance(b) ? a : b)
    }
  }
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'nearest',inline:'nearest'})
  return true
}

const telemetry = () => `
  <aside class="io-telemetry" aria-label="${tr('Current driving inputs','Inntak við akstur')}">
    <span class="io-boy" aria-hidden="true">${driverPortrait('aron')}</span>${aronMitts('io-mitts')}
    <div class="io-mark">${tr('Live input','Prófun')}<span data-source></span></div>
    <div class="io-gauge">
      <svg viewBox="0 0 240 214" aria-hidden="true">
        <path fill="none" stroke="#60869c" stroke-width="7" stroke-dasharray="1 6" d="M41 180A106 106 0 1 1 199 180"/>
        <path fill="none" stroke="#e5faff" stroke-width="2" d="M23 148a103 103 0 0 1 -6 -36M223 112a103 103 0 0 1 -6 36"/>
        <path fill="#ff4a26" d="M114 1h12l-6 12Z"/>
        <g data-wheel>
          <circle fill="none" stroke="#9cb5c5" stroke-width="15" cx="120" cy="110" r="82"/>
          <path fill="#5e788a" d="M38 99h164v13l-55 15-17 65h-20l-16-65-56-15Z"/>
          <circle fill="#132634" stroke="#9cb5c5" stroke-width="3" cx="120" cy="110" r="31"/>
          <path fill="#ff4a26" d="M114 19h12v17h-12Z"/>
          <path fill="#e5faff" d="M105 118l8-16h6l-8 16Zm9 0 8-16h6l-8 16Zm9 0 8-16h6l-8 16Z"/>
        </g>
      </svg>
      <strong data-value="steer">0%</strong>
    </div>
    ${['throttle','brake','clutch'].map(a => `<div class="io-channel">
      ${label[a as Action]}<span data-value="${a}">0%</span>
      <div><i data-meter="${a}"></i></div>
    </div>`).join('')}
  </aside>`

// shell: the menu's shared heading and hint line (decision 6.6). With it the
// editor stands on the world like every other settings page: the shared
// heading (the row's picture flies into it) and the hint line are the host's
// own children, the backdrop is the world's bench view under a scrim, the
// rows deal in and one slab follows focus. Without it the editor keeps its
// own heading and backdrop.
export function showBindings(el: HTMLElement, inputs: Inputs, onClose: () => void, shell?: {head: string, footer: string}): () => void {
  const profiles: Record<Profile,string> = {
    keyboard:tr('Keyboard','Lyklaborð'), controller:tr('Controller','Fjarstýring'), wheel:tr('Wheel & pedals','Stýri og pedalar'),
  }
  const displayDevice = (name: string) => name === 'Keyboard' ? profiles.keyboard :
    name === 'Gamepad' ? profiles.controller : name
  let profile: Profile = inputs.devices.some(d => d.standard) ? 'controller' : 'keyboard'
  // A pointer click changes the menu device to Keyboard before the editor
  // receives it. Keep the pad whose assignments the player is looking at.
  let pad=inputs.controller
  let edit: Action | undefined
  let prompt = false, frame = 0, listening = false, lastDevices = '', focus = '', dealt = false
  el.innerHTML = `<section class="io-screen${shell?' io-shelled':''}" aria-label="${tr('Control settings','Stillingar stýringa')}">
    <div class="io-shell">
      <div class="io-heading">${shell?'':'<h1>'+tr('Controls','Stýringar')+'</h1>'}<div data-devices></div></div>
      <div class="io-layout"><div class="io-panel"></div>${telemetry()}</div>
      <div class="io-bottom"><span role="status" aria-live="polite"></span><span data-save></span></div>
    </div></section>${shell?shell.head+footed(shell.footer):''}`
  const screen = el.querySelector<HTMLElement>('.io-screen')!
  const panel = screen.querySelector<HTMLElement>('.io-panel')!
  const info = screen.querySelector<HTMLElement>('[role=status]')!
  const devices = screen.querySelector<HTMLElement>('[data-devices]')!
  const source = screen.querySelector<HTMLElement>('[data-source]')!
  const save = screen.querySelector<HTMLElement>('[data-save]')!
  const wheel = screen.querySelector<SVGGElement>('[data-wheel]')!
  // Aron tries it with you: he leans as the wheel turns, hops at the throttle and ducks at the brake.
  const boy = screen.querySelector<HTMLElement>('.io-boy')!, face = boy.querySelector('svg')!
  let leaning = 0, ducking = 0, onGas = false
  const meters = (['steer','throttle','brake','clutch'] as const).map(action => ({
    action,
    value:screen.querySelector<HTMLElement>('[data-value=' + action + ']')!,
    bar:screen.querySelector<HTMLElement>('[data-meter=' + action + ']'),
  }))

  function render(target = '') {
    listening = !!inputs.capture
    const solo=pad?.joy==='left' || pad?.joy==='right'
    const title = (a: Action) => a === 'handbrake' ? tr('Drift / handbrake','Drift / handbremsa')
      : profile === 'keyboard' ? keyboardAction(a) : label[a]
    const current = (a: Action) => {
      const text = inputs.bindingLabel(profile,a,false,pad)
      if (!edit && profile === 'controller' && solo && !text && stickDirection[a])
        return tr('Stick ', 'Pinni ') + stickDirection[a]
      const device = profile === 'wheel' && inputs.config.wheel[a]?.device
      const offline = device && !inputs.devices.some(d => d.key === device)
      return escape(offline ? text + tr(' · Offline',' · Ótengt') : text)
    }
    const button = (id: string, text: string, attr = '') =>
      `<button type="button" data-io="${id}" ${attr}>${text}</button>`
    const actions: Action[] = profile === 'keyboard' ? ['left','right',...drive] : ['steer',...drive,...navigation]
    if (prompt) {
      panel.innerHTML = `<div class="io-editor">
        <div class="io-mark">${profiles[profile]}</div>
        <h2>${tr('Restore defaults?', 'Endurstilla?')}</h2>
        <p>${tr('This will replace all ' + profiles[profile].toLowerCase() + ' assignments and calibration.',
          profile === 'keyboard' ? 'Allar takkastillingar fara aftur í upphafsstillingu.'
            : 'Allir takkar og ásar fara aftur í upphafsstillingu. Kvörðun glatast.')}</p>
        <div class="io-tools">${button('cancel',tr('Keep settings','Halda stillingum'))}${button('restore',tr('Restore','Endurstilla'))}</div>
      </div>`
    } else if (edit) {
      const m = profile !== 'keyboard' ? inputs.assignments(profile,pad)[edit] : undefined
      const device = m?.device ? displayDevice(deviceName(m.device.slice(4))) : ''
      const adjustable = m && analog.includes(edit)
      panel.innerHTML = `<div class="io-editor">
        <div class="io-mark">${profiles[profile]}</div><h2>${title(edit)}</h2>
        ${listening ? `<p data-hint role="status">${escape(inputs.hint)}</p><div class="io-tools">${button('stop',tr('Cancel','Hætta við'))}</div>` :
        `<p>${escape(device)} ${current(edit) || tr('Unassigned','Ótengt')}</p>
        ${adjustable ? `<div class="io-adjust">
          <span>${tr('Dead zone','Dauðasvæði')}</span>${button('less','−','aria-label="' + tr('Decrease dead zone','Minnka dauðasvæði') + '"')}
          <strong>${Math.round(m.dead * 100)}%</strong>${button('more','+','aria-label="' + tr('Increase dead zone','Stækka dauðasvæði') + '"')}
          ${button('invert',tr('Invert','Snúa við') + ' &nbsp; ' + (m.inverted ? tr('On','Já') : tr('Off','Nei')),'aria-pressed="' + m.inverted + '"')}
        </div>` : ''}
        <div class="io-tools">
          ${button('bind',adjustable ? tr('Recalibrate','Kvarða aftur') : tr('Assign','Tengja'))}
          ${current(edit) ? button('clear',tr('Unbind','Fjarlægja')) : ''}${button('done',tr('Done','Lokið'))}
        </div>`}
      </div>`
      if (!listening && !target) target = 'bind'
    } else {
      const selectable = profile === 'controller' && (inputs.canSplitJoyCons || inputs.config.joyMode !== 'auto')
      const mode = {auto:tr('Auto','Sjálfvirkt'),left:tr('Left','Vinstri'),right:tr('Right','Hægri')}[inputs.config.joyMode]
      panel.innerHTML = `<div class="io-tabs">${Object.entries(profiles).map(([key,name]) =>
        button(key,name,'aria-pressed="' + (profile === key) + '"')).join('')}</div>
        <div class="io-grid" style="--rows:${Math.ceil((actions.length + Number(profile==='controller')) / 2)}">
          ${actions.map(a => button(a,`<span>${title(a)}</span><b>${current(a) || tr('Assign +','Tengja +')}</b>`)).join('')}
          ${profile === 'controller' ? button('rumble',
            `<span>${tr('Vibration','Titringur')}</span><b>${!rumbles() ? tr('Unavailable','Ekki í boði')
              : inputs.config.rumble ? tr('On','Á') : tr('Off','Af')}</b>`,
            rumbles() ? 'aria-pressed="' + inputs.config.rumble + '"' : 'aria-disabled="true"') : ''}
        </div>
        <div class="io-tools">${button('close','‹ &nbsp; ' + tr('Back','Til baka'))}
          ${selectable ? button('joycon','Joy-Con · ' + mode,'aria-label="' + tr('Change Joy-Con layout, currently ', 'Breyta Joy-Con stillingu, nú er valið ') + mode + '"') : ''}
          ${button('defaults',tr('Restore defaults','Endurstilla'))}</div>`
      if (!target) target = profile
    }
    info.textContent = listening ? cancelHint() : profile === 'keyboard'
      ? tr('Arrows or WASD navigate menus. Enter selects and Esc goes back.',
        'Notaðu örvatakka eða WASD. Enter velur og Esc fer til baka.')
      : profile === 'controller'
      ? solo ? tr('Hold the Joy-Con sideways with SL and SR on top. Auto pairs both halves.',
          'Haltu Joy-Con lárétt með SL og SR upp. Veldu „Sjálfvirkt“ til að nota báða saman.')
        : inputs.canSplitJoyCons ? tr('Auto uses both Joy-Cons in the grip. Choose Left or Right to play sideways.',
          '„Sjálfvirkt“ notar báða Joy-Con saman. Veldu „Vinstri“ eða „Hægri“ til að spila með einum.')
        : tr('Press a button to connect. Use the left stick or D-pad to navigate.',
          'Ýttu á takka til að tengjast. Notaðu vinstri pinna eða örvatakka í valmyndum.')
      : tr('Assign each wheel, pedal or shifter separately. Start with all controls at rest.',
        'Stilltu stýrið, hvern pedala og gírstöngina fyrir sig. Slepptu öllu í byrjun.')
    if (shell) {
      // One slab glides under the focused binding (src/flow.ts listens for focus on #ui).
      const grid = panel.querySelector<HTMLElement>('.io-grid')
      if (grid) {
        grid.dataset.slab = ''
        grid.insertAdjacentHTML('afterbegin','<i class="slab" aria-hidden="true"></i>')
        if (!dealt) deal([...panel.querySelectorAll<HTMLElement>('.io-tabs > button, .io-grid > button, .io-panel > .io-tools > button')])
      }
    }
    const buttons = Array.from(panel.querySelectorAll('button'))
    const selected = buttons.find(b => b.dataset.io === target) ?? buttons[0]
    selected.focus({ preventScroll:true })
    selected.scrollIntoView({block:'nearest',inline:'nearest'})
  }

  // The rows deal in from the right once, as on every settings page.
  function deal(rows: HTMLElement[]) {
    dealt = true
    const dx = 5*innerWidth/100
    rows.forEach((row,i)=>row.animate([{translate:dx+'px 0',opacity:0},{translate:'0 0',opacity:1}],
      {duration:430,delay:90+Math.min(i,12)*30,easing:EASE_OUT,fill:'backwards'}))
  }

  // False only while every connected controller lacks a vibration output.
  function rumbles() { return inputs.rumbleSupport !== 'no' }

  function click(e: MouseEvent) {
    const id = (e.target as Element).closest('button')?.dataset.io
    if (!id) return
    if (id in profiles) { profile = id as Profile; render(); return }
    if (id === 'joycon') { inputs.cycleJoyCon(); render('joycon'); return }
    if (id === 'rumble') {
      // Connected controllers that cannot vibrate here keep the preference.
      if (!rumbles()) {
        info.textContent = tr('This controller cannot vibrate in the game.', 'Þessi fjarstýring getur ekki titrað í leiknum.')
        return
      }
      inputs.toggleRumble()
      render('rumble')
      info.textContent = tr('Supported pads only. Requires camera effects and full motion.',
        'Virkur með hreyfiáhrifum á studdum fjarstýringum ef ekki er dregið úr hreyfingu.')
      return
    }
    if (id === 'close') { onClose(); return }
    if (id === 'defaults') { prompt = true; render(); return }
    if (id === 'cancel' || id === 'restore') {
      if (id === 'restore') inputs.reset(profile,pad)
      prompt = false
      render('defaults')
      return
    }
    if (id === 'stop') { inputs.cancel(); render('bind'); return }
    if (edit) {
      if (id === 'done' || id === 'clear') {
        if (id === 'clear') inputs.remove(profile,edit,pad)
        edit = undefined
        render(focus)
        return
      }
      if (id === 'bind') { inputs.begin(profile,edit,pad); render(); return }
      const m = profile !== 'keyboard' && inputs.assignments(profile,pad)[edit]
      if (m) {
        if (id === 'invert') m.inverted = !m.inverted
        else m.dead = Math.min(.5,Math.max(0,Math.round(m.dead * 100 + (id === 'more' ? 1 : -1)) / 100))
        inputs.save()
        render(id)
      }
      return
    }
    focus = id
    edit = id as Action
    if (!inputs.bindingLabel(profile,edit,false,pad)) inputs.begin(profile,edit,pad)
    render()
  }

  function cancelHint() {
    const cancel = inputs.captureCancelLabel
    return !cancel || cancel === 'Esc'
      ? tr('Press Esc to cancel.', 'Ýttu á Esc til að hætta við.')
      : tr('Press Esc or ' + cancel + ' to cancel. This button is reserved during assignment.',
        'Ýttu á Esc eða ' + cancel + ' til að hætta við. Ekki er hægt að tengja þann takka á meðan.')
  }

  function update() {
    const connected = inputs.devices.filter(d => profile === 'controller' ? d.standard : profile === 'wheel' ? !d.standard : true)
    const names = [...new Set(connected.map(d => displayDevice(d.label)))].join('  ·  ')
    if (!edit && !prompt) pad=inputs.devices.find(d=>d.standard && d.label===inputs.device)
      ?? inputs.devices.find(d=>d.standard && d.key===pad?.key) ?? inputs.controller
    const signature = profile + names + inputs.canSplitJoyCons + (profile === 'controller' ? pad?.label ?? '' : '')
    if (lastDevices !== signature) {
      lastDevices = signature
      devices.textContent = names || (profile === 'keyboard' ? profiles.keyboard :
        profile === 'wheel' ? tr('No wheel or pedals detected', 'Hvorki stýri né pedalar fundust')
          : tr('No standard controller detected', 'Engin fjarstýring fannst'))
      devices.title = devices.textContent
      if (!listening && !prompt && profile !== 'keyboard')
        render((document.activeElement as HTMLElement)?.dataset.io)
    }
    if (listening && !inputs.capture) {
      render('done')
      info.textContent = inputs.hint
    } else if (listening) {
      const cancel = cancelHint()
      if (info.textContent !== cancel) info.textContent = cancel
      const message = panel.querySelector<HTMLElement>('[data-hint]')!
      if (message.textContent !== inputs.hint) message.textContent = inputs.hint
    }
    const device = displayDevice(inputs.device)
    if (source.textContent !== device) source.textContent = device
    const saved = inputs.persisted ? tr('Auto-save', 'Vistast sjálfkrafa') : tr('Session only', 'Vistast ekki')
    if (save.textContent !== saved) save.textContent = saved
    const live = inputs.live()
    wheel.setAttribute('transform', 'rotate(' + live.steer * 145 + ' 120 110)')
    for (const { action, value, bar } of meters) {
      const amount = Math.round(live[action] * 100) + '%'
      if (value.textContent !== amount) value.textContent = amount
      if (bar) bar.style.transform = 'scaleX(' + live[action] + ')'
    }
    if (Math.abs(live.steer - leaning) > .004) {
      leaning = live.steer
      boy.style.setProperty('--lean', leaning.toFixed(3))
      gaze(face, leaning, 0)
    }
    if (Math.abs(live.brake - ducking) > .004) {
      ducking = live.brake
      boy.style.setProperty('--duck', ducking.toFixed(3))
    }
    const gas = live.throttle > .6 && live.brake < .3
    if (gas && !onGas) perform(face,'aron')
    onGas = gas
    frame = requestAnimationFrame(update)
  }

  panel.addEventListener('click',click)
  render()
  update()
  return () => {
    cancelAnimationFrame(frame)
    panel.removeEventListener('click',click)
    inputs.cancel()
    inputs.clear()
    screen.remove()
  }
}
