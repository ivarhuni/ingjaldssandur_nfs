import { tr } from './i18n'
import { actionLabel, type DrivingAction, type Inputs } from './input'
import { trainingIcon } from './training-icons'
import { powerIcon } from './hud-item-art'

// Use the same enamel pictures that the driver sees beside the road.
const mark = (shape:string) => `<svg viewBox="0 0 100 100" aria-hidden="true">${shape}</svg>`
const shapes:Record<string,string>={
  '×':'M19 19 81 81M19 81 81 19',
  '○':'M50 10A40 40 0 1 0 50 90A40 40 0 1 0 50 10',
  '□':'M16 16H84V84H16Z',
  '△':'M50 9 95 85H5Z',
}

// The left rail has arrows in place of letters. Show where to put a
// thumb instead of making "Left" look like a steering instruction.
export function trainingLegend(el:HTMLElement, label:string, input:Inputs, action:DrivingAction, device=input.device) {
  el.textContent=label
  const source=input.devices.find(d=>d.label===device)
  const {profile}=input.driveBinding(action,device)
  if(source && profile==='keyboard' && label) {
    el.setAttribute('aria-label',tr('Keyboard ','Lyklaborð ')+label)
    el.insertAdjacentHTML('afterbegin',`<svg class="tc-keyboard" viewBox="0 0 28 18" aria-hidden="true">
      <rect x="1" y="1" width="26" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M4 5H25M4 9H25" stroke="currentColor" stroke-width="2" stroke-dasharray="2 2"/>
      <path d="M8 13H20" stroke="currentColor" stroke-width="2"/></svg>`.replace(/>\s+</g,'><'))
    return
  }
  if(!source || profile!=='controller') return
  const m=input.assignments('controller',source)[action]
  if(!m || m.axis || m.index>3) return
  const both=m.alternate!==undefined && label.includes(' / ')
  if(source.label.startsWith('Dual') && both && m.alternate!<4) {
    const symbols=['×','○','□','△']
    el.setAttribute('aria-label',label)
    el.innerHTML=[m.index,m.alternate!].map(i=>
      `<svg class="tc-shape" viewBox="0 0 100 100" aria-hidden="true"><path d="${shapes[symbols[i]]}" fill="none" stroke="currentColor" stroke-width="11" stroke-linejoin="round"/></svg>`
    ).join(' / ')
  } else if(source.label.startsWith('Dual') && Object.hasOwn(shapes,label)) {
    el.setAttribute('aria-label',input.bindingLabel('controller',action,false,source))
    el.innerHTML=`<svg class="tc-shape" viewBox="0 0 100 100" aria-hidden="true"><title>${label}</title><path d="${shapes[label]}" fill="none" stroke="currentColor" stroke-width="11" stroke-linejoin="round"/></svg>`
  } else if(source.joy || source.label.startsWith('Switch')) {
    const active=(i:number)=>i===m.index || both && i===m.alternate
    el.insertAdjacentHTML('afterbegin',`<svg class="tc-face" viewBox="0 0 40 40" aria-hidden="true">${[[20,32],[32,20],[8,20],[20,8]].map(([x,y],i)=>
      `<circle cx="${x}" cy="${y}" r="${active(i)?7:4}" fill="${active(i)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.7"/>`).join('')}</svg>`)
  }
}
const pictures:Record<DrivingAction,string> = {
  steer:trainingIcon('steer'), throttle:trainingIcon('throttle'), brake:trainingIcon('brake'),
  boost:trainingIcon('nitro'), handbrake:trainingIcon('drift'), item:powerIcon('cog'),
  itemBack:mark('<path fill="#ffd962" d="M10 75V43A39 39 0 0 1 88 43V57H99L78 90 55 57H68V43A19 19 0 0 0 30 43V75Z"/>'),
  itemNext:mark('<path fill="none" stroke="#ffd962" stroke-width="11" d="M15 40A37 37 0 0 1 80 27M85 60A37 37 0 0 1 20 73"/><path fill="#ffd962" d="M92 8V42H58ZM8 92V58H42Z"/>'),
  camera:trainingIcon('camera'), reset:trainingIcon('reset'), clutch:trainingIcon('gear'),
  shiftUp:mark('<path fill="#5de8ee" d="M12 52 50 9 88 52H65V90H35V52Z"/>'),
  shiftDown:mark('<path fill="#5de8ee" d="M12 48 50 91 88 48H65V10H35V48Z"/>'),
  pause:mark('<path fill="white" d="M20 18H42V82H20ZM58 18H80V82H58Z"/>'),
  restart:mark('<path fill="#d1dfed" d="M15 13H29V87H15ZM29 13H88V65H29Z"/><path fill="#0a2134" d="M29 13H49V30H29ZM49 30H69V47H49ZM69 13H88V30H69ZM29 47H49V65H29ZM69 47H88V65H69Z"/>'),
}

const rim = `<svg class="tc-rim" viewBox="0 0 260 260" aria-hidden="true">
  <defs>
    <linearGradient id="tc-metal" x2=".22" y2="1">
      <stop stop-color="#f7ffff"/><stop offset=".5" stop-color="#82a7bd"/><stop offset="1" stop-color="#456583"/>
    </linearGradient>
  </defs>
  <g fill="none">
    <circle cx="130" cy="130" r="125" stroke="#83c0e3" stroke-width="5" stroke-dasharray="1 7.18"/>
    <path stroke="#5de8ee" stroke-width="6" d="M8 130H18M242 130H252M130 7V16"/>
    <g data-rim>
      <path fill="url(#tc-metal)" stroke="#071728" stroke-width="3" d="M23 106 130 115 237 106V138L165 154 144 231H116L95 154 23 138Z"/>
      <path fill="#253c51" d="M40 115 130 124 220 115V129L154 144 136 222H124L106 144 40 129Z"/>
      <circle cx="130" cy="130" r="98" stroke="#050e19" stroke-width="32"/>
      <circle cx="130" cy="130" r="98" stroke="url(#tc-metal)" stroke-width="26"/>
      <circle cx="130" cy="130" r="98" stroke="#172945" stroke-width="21"/>
      <circle cx="130" cy="130" r="91" stroke="#8eb6ce" stroke-width="1.5" stroke-dasharray="4 3"/>
      <path stroke="#10243c" stroke-width="28" stroke-linecap="round" d="M41 90Q21 132 42 173M219 90Q239 132 218 173"/>
      <path stroke="#527797" stroke-width="3" stroke-dasharray="4 4" d="M41 90Q21 132 42 173M219 90Q239 132 218 173"/>
      <path stroke="#ff5428" stroke-width="27" d="M122 32H138"/>
      <circle cx="130" cy="130" r="38" stroke="#486781" stroke-width="4" fill="#102038"/>
      ${Array.from({length:6},(_,i)=>`<circle cx="130" cy="99" r="2.3" transform="rotate(${i*60} 130 130)" fill="#b6cfda"/>`).join('')}
      <rect x="107" y="114" width="46" height="32" rx="6" stroke="#fff" stroke-width="2.5" fill="#1660a5"/>
      <text font-family="Barlow Condensed" font-weight="800" x="130" y="139" text-anchor="middle" font-size="26" fill="white">624</text>
    </g>
  </g>
</svg>`

// Draw the physical button positions from normalized slots, never from
// actions. A remapped control lights where the driver actually presses it.
function diagram(device:Inputs['devices'][number]) {
  const sony=device.label.startsWith('Dual')
  const solo=device.joy==='left'||device.joy==='right'
  const grip=device.joy==='pair'
  if(!sony && !device.joy && !device.label.startsWith('Switch')) return rim
  const body=device.label.startsWith('DualSense')?'#e3f3f8':'#374f69'
  const button=(i:number,x:number,y:number,label:string,r=13)=>
    `<g transform="translate(${x} ${y})" data-switch="${i}">
      <circle r="${r}" stroke="#88aabd" stroke-width="1.7"/>
      ${Object.hasOwn(shapes,label)?`<path transform="translate(-8 -8) scale(.16)" d="${shapes[label]}" fill="none" stroke="currentColor" stroke-width="13" stroke-linejoin="round"/>`
        :`<text y="6" fill="currentColor" font-size="18">${label}</text>`}
    </g>`
  const cluster=(x:number,y:number,names:string[],ids=[0,1,2,3])=>
    [[0,26],[26,0],[-26,0],[0,-26]].map(([dx,dy],j)=>button(ids[j],x+dx,y+dy,names[j])).join('')
  const stick=(x:number,y:number,n:number)=>`<g transform="translate(${x} ${y})">
    <circle r="30" fill="#0c1a29" stroke="#082031" stroke-width="3"/>
    <g data-stick="${n}" data-switch="${solo?8:10+n/2}">
      <circle r="21" stroke="#c4e5fc" stroke-width="3"/><circle r="16" stroke="currentColor" stroke-opacity=".5"/>
    </g>
  </g>`
  const rail=(index:number,x:number,y:number,label:string)=>
    `<g data-switch="${index}"><rect x="${x-32}" y="${y-14}" width="64" height="28" rx="9" stroke="#b1d1e8" stroke-width="2"/>
      <text x="${x}" y="${y+7}" fill="currentColor" font-size="20">${label}</text></g>`
  const pair=(nameA:string,nameB:string,i:number,y:number)=>rail(i,65,y,nameA)+rail(i+1,275,y,nameB)
  const up=['↓','→','←','↑']
  return `<svg class="tc-pad" viewBox="0 0 340 270" aria-hidden="true" text-anchor="middle" font-family="Barlow" font-weight="700">
    ${solo?`
      <rect x="8" y="73" width="324" height="134" rx="54" fill="${device.joy==='left'?'#14cde3':'#ff5539'}" stroke="#e3f9ff" stroke-width="3"/>
      <path d="M48 73H292" stroke="#12233a" stroke-width="17" stroke-linecap="round"/>
      ${rail(6,87,65,'SL')}${rail(7,253,65,'SR')}
      ${stick(73,142,0)}${button(9,148,112,device.joy==='left'?'−':'+')}
      ${cluster(255,140,device.joy==='left'?up:['A','X','B','Y'])}
      <text x="170" y="244" fill="#bfeaf9" font-size="20">${tr('SL and SR on top','SL og SR upp')}</text>`:`
      ${pair(sony?'L2':'ZL',sony?'R2':'ZR',6,20)}
      ${pair(sony?'L1':'L',sony?'R1':'R',4,53)}
      ${grip?`
        <path d="M53 69H287V242H53Z" fill="#314866" stroke="#729eb7" stroke-width="3"/>
        <path d="M110 66H58Q7 66 7 112V197Q7 246 58 246H110Z" fill="#20c4d8" stroke="#b7f5fa" stroke-width="3"/>
        <path d="M230 66H282Q333 66 333 112V197Q333 246 282 246H230Z" fill="#ef5138" stroke="#ffac83" stroke-width="3"/>`
      :`<path d="M78 65H262Q311 67 322 160Q350 301 290 254L246 206H94L50 254Q-10 301 18 160Q29 67 78 65Z"
        stroke="#bbdeee" stroke-width="3" fill="${body}"/>
        <path d="M38 190Q7 66 77 70H263Q333 66 302 190L253 178 237 210H103L87 178Z" fill="#16293e"/>`}
      ${sony?`<path d="M121 78H219L211 132H129Z" fill="#45617b" stroke="#49b9ff" stroke-width="3"/>
        ${button(8,105,90,'',7)}${button(9,235,90,'',7)}${stick(117,181,0)}
        ${cluster(64,133,up,[13,15,14,12])}${stick(223,181,2)}${cluster(276,133,['×','○','□','△'])}`
        :`${button(8,grip?93:134,86,'−',10)}${button(9,grip?247:206,86,'+',10)}
        ${stick(grip?56:68,119,0)}${cluster(grip?60:122,grip?198:177,up,[13,15,14,12])}
        ${stick(grip?282:218,grip?197:177,2)}${cluster(grip?282:268,121,['B','A','Y','X'])}`}
      `}</svg>`
}

export function showTrainingControls(host:HTMLElement, input:Inputs, manual:boolean, device=input.lastDriveDevice) {
  const row=(a:DrivingAction)=>{
    const label=a==='boost'?tr('Nitrous','Nitró'):a==='handbrake'?tr('Drift / handbrake','Drift / handbremsa'):actionLabel[a]
    return `<div class="tc-row">${pictures[a]}<span>${label}</span><kbd data-training-binding="${a}"></kbd></div>`
  }
  const pedal=(a:'throttle'|'brake')=>`<div class="tc-pedal">${pictures[a]}<span><i data-travel="${a}"></i></span><b data-percent="${a}"></b></div>`
  host.innerHTML=`<section class="training-controls" aria-labelledby="tc-title">
    <div class="tc-head">
      <h1 id="tc-title">${tr('Driving controls','Stýringar')}</h1>
      <button class="action" data-act="back"><kbd></kbd>${tr('Back','Til baka')}</button>
    </div>
    <div class="tc-sheet">
      <div class="tc-instrument">
        <strong data-training-device role="status"></strong>
        <div class="tc-model"></div>
        <div aria-hidden="true">${pedal('throttle')}${pedal('brake')}</div>
      </div>
      <div class="tc-list">
        <h2>${tr('Driving','Akstur')}</h2>
        ${row('throttle')}${row('steer')}${row('brake')}${row('boost')}${row('handbrake')}${row('item')}${row('itemBack')}
      </div>
      <div class="tc-list tc-tools">
        <h2>${tr('On the track','Á brautinni')}</h2>
        ${row('camera')}${row('reset')}${row('pause')}${row('restart')}
        <h2>${tr('Manual gears','Beinskipt')}<small>${manual?'':tr('Automatic on','Sjálfskipting virk')}</small></h2>
        ${row('shiftUp')}${row('shiftDown')}${row('clutch')}
      </div>
    </div>
    <div class="tc-note"><b>${tr('Try steering and pressing the pedals here.','Prófaðu að beygja, gefa inn og bremsa hér.')}</b>
      <span>${tr('Settings → Controls & calibration','Stillingar → Stýringar og kvörðun')}</span>
    </div>
  </section>`
  const screen=host.querySelector<HTMLElement>('.training-controls')!
  const source=screen.querySelector<HTMLElement>('[data-training-device]')!
  const button=screen.querySelector<HTMLButtonElement>('button')!
  const back=button.querySelector('kbd')!
  const model=screen.querySelector<HTMLElement>('.tc-model')!
  let wheel:SVGGElement|null=null, switches:SVGGElement[]=[], sticks:SVGGElement[]=[]
  const meters=(['throttle','brake'] as const).map(a=>({
    a,bar:screen.querySelector<HTMLElement>(`[data-travel=${a}]`)!,
    amount:screen.querySelector<HTMLElement>(`[data-percent=${a}]`)!,
  }))
  const rows=[...screen.querySelectorAll<HTMLElement>('[data-training-binding]')].map(key=>({
    key,action:key.dataset.trainingBinding as DrivingAction,
  }))
  let frame=0, previous='', layout=''
  // A mouse click can open this guide while the player is using a wheel.
  // A fresh driving input always takes priority over the initial selection.
  if(input.device!=='Keyboard') device=input.device
  previous=input.device
  function update() {
    if(input.device!==previous || (device!==input.device && input.driveProfile==='keyboard' &&
      rows.some(({action})=>input.drivingHeld(action)))) device=input.device
    previous=input.device
    const unit=input.devices.find(d=>d.label===device)
    if(!unit) device='Keyboard'
    const signature=device+'|'+input.device+'|'+input.devices.map(d=>d.key).join('|')
    if(layout!==signature) {
      layout=signature
      source.textContent=!unit?tr('Keyboard','Lyklaborð'):!unit.standard?tr('Wheel & pedals','Stýri og pedalar')
        :unit.label==='Gamepad'?tr('Controller','Fjarstýring'):unit.label
      model.innerHTML=unit?.standard?diagram(unit):rim
      wheel=model.querySelector('[data-rim]')
      switches=[...model.querySelectorAll<SVGGElement>('[data-switch]')]
      sticks=[...model.querySelectorAll<SVGGElement>('[data-stick]')]
      source.title=device
      back.textContent=input.pedalNavigation('back') ? input.driveLabel('pause') : input.navLabel('back')
      for(const {key,action} of rows) {
        const {label}=input.driveBinding(action,device,true)
        key.removeAttribute('aria-label')
        trainingLegend(key,label,input,action,device)
        if(!label)key.textContent=action==='restart'?tr('Pause menu','Í hléi'):tr('Unassigned','Ótengt')
        key.classList.toggle('tc-unbound',!label)
      }
    }
    const live=input.live()
    if(unit) {
      for(const el of switches) el.classList.toggle('pressed',unit.buttons[Number(el.dataset.switch)]>.35)
      for(const el of sticks) {
        const index=Number(el.dataset.stick)
        el.setAttribute('transform',`translate(${(unit.axes[index]??0)*9} ${(unit.axes[index+1]??0)*9})`)
      }
    }
    wheel?.setAttribute('transform',`rotate(${live.steer*135} 130 130)`)
    for(const {a,bar,amount} of meters) {
      const value=Math.round(live[a]*100)+'%'
      if(amount.textContent!==value) {amount.textContent=value;bar.style.width=value}
    }
    for(const {key,action} of rows) {
      const active=action==='steer'?Math.abs(live.steer)>.05:action==='throttle'||action==='brake'||action==='clutch'
        ? live[action]>.05 : input.drivingHeld(action)
      key.parentElement!.classList.toggle('is-held',active)
    }
    frame=requestAnimationFrame(update)
  }
  button.focus({preventScroll:true})
  update()
  return ()=>{cancelAnimationFrame(frame);screen.remove()}
}
