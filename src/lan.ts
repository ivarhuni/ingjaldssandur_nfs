import type { Car, Drive } from './types'
import type { Nav } from './input'
import { cars, isTractor } from './cars'
import { plateNames, validPlate, withPlate } from './plates'
import { racingTracks as tracks } from './tracks'
import rules from '../desktop/lan-rules.json'
import type { CircuitSnapshot } from './network-circuit-sim'
import { nextHandicap, validHandicap, type Handicap } from './handicap'
import { handicapBadge, handicapControl } from './handicap-view'
import { tr } from './i18n'
import { courseFingerprint } from './course-fingerprint'
import { arenaMenuName, arenaName, arenaStart } from './arena-name'
import { connectionMessage, driverName } from './network-circuit-text'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, ClipboardPaste, Copy, Flag, Users, Wifi, createElement, type IconNode } from 'lucide'
import './lan.css'
export { standingsMarkup } from './network-standings'

type Player = { slot:number, name:string, car:Car['id'], plate?:string, assisted?:boolean, handicap?:Handicap }
type Room = {
  type:'room'|'start', players:Player[], slot:number, round:number,
  mode:'arena'|'circuit', trackId:string, invite:string
}
type Update = {type:'input', slot:number, input:Drive, round:number}
  | {type:'state', state:unknown, round:number} | {type:'go', round:number}
  | {type:'left', slot:number, round:number}
type Event = Room | Update | {type:'closed', reason:string}

interface Bridge {
  addresses():Promise<string[]|{addresses:string[],prefix:string}>
  invite?(action:'copy'|'paste'):Promise<string|boolean>
  command(message:object):void
  listen(receiver:(packet:Event)=>void):()=>void
}
declare global { interface Window { sandurLan?:Bridge } }

export interface LanRace {
  results?:CircuitSnapshot
  readonly driver?:{id:string,name:string}
  readonly host:boolean
  readonly slot:number
  readonly players:Player[]
  readonly mode:Room['mode']
  readonly trackId:string
  readonly snapshot:unknown
  ready():boolean
  connected(slot:number):boolean
  input(slot:number):Drive|undefined
  send(drive:Drive):void
  publish(state:unknown):void
  rematch():void
  close():void
  onLobby?:()=>void
  onDisconnect?:(reason:string)=>void
}

// Exactly one link per window, retained across a rematch. Stale packets from
// a previous round cannot advance the next one, even if driver slots changed.
let room:Room|undefined
const addressKey='sandur.last-lan-address'
export function previousAddress(value:string|null) {
  const match=value?.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{4,5}))?$/)
  if(!match)return ''
  const [a,b,c,d]=match.slice(1,5).map(Number)
  const port=match[5]?Number(match[5]):50624
  if(Math.max(a,b,c,d)>255 || !d || d===255 || port<1024 || port>65535)return ''
  if(match.slice(1,5).some(o=>o!==String(Number(o))))return ''
  return (a===10 || a===192 && b===168 || a===172 && b>=16 && b<=31 ||
    a===169 && b===254 || a===127 && b===0 && c===0 && d===1)?value!.replace(/:50624$/,'')+' / ':''
}
export function expandInvite(prefix:string, input:string) {
  const value=input.trim()
  return prefix && !value.includes('.') && /^\d{1,3}(?::\d{4,5})?[ /-]+\d{6}$/.test(value)
    ? prefix+value : value
}
let lastHost=''
try {lastHost=previousAddress(sessionStorage.getItem(addressKey))} catch { /* Optional in private browsing. */ }
let lastName=''
let active:Match|undefined
let unlisten:(()=>void)|undefined
let lobby:((event:Room|{type:'closed',reason:string})=>void)|undefined
const post = (message:object)=>window.sandurLan?.command(message)

// The host allows a sustained rate of 240 packets a second, pings
// included. Repeat held controls every 32 ms, pass steering and pedal changes
// at most every 8 ms so a noisy axis can't follow the frame rate, and
// send taps at once.
export function inputDue(pace:{next:number,pedals:string}, input:Drive, now:number) {
  const pedals=+input.boost + '/' + +input.handbrake + '/' + +(input.brake>.1) +
    '/' + +(input.throttle>.1) + '/' + Math.round(input.steer*32) + '/' + +!!input.itemHold
  const tap=input.item || input.itemNext || input.reset || input.shiftUp || input.shiftDown
  if(!tap && (now<pace.next-24 || (now<pace.next && pedals===pace.pedals))) return false
  pace.pedals=pedals
  pace.next=now+32
  return true
}

// Keep the first unconsumed press and its aim together, even if the guest
// releases rear aim or changes steering before the host renders a frame.
export function mergeTaps(drive:Drive, prior:Drive) {
  if(prior.item) {
    drive.item=true
    drive.itemBack=prior.itemBack===true
  }
  if(prior.itemNext)drive.itemNext=true
  drive.reset ||= prior.reset
  drive.shiftUp ||= prior.shiftUp
  drive.shiftDown ||= prior.shiftDown
}

function leave() {
  post({type:'leave'})
  unlisten?.()
  unlisten = undefined
  active = undefined
  room = undefined
}

// Only the local seat has a saved finish, even when a rival has the same car and plate.
export function withLanPlate<T>(link:Pick<LanRace,'players'|'slot'>,slot:number,car:Car['id'],build:()=>T):T {
  const label=link.players[slot]?.plate ?? plateNames[car]
  return withPlate(car,label,build,slot===link.slot?undefined:'classic')
}

export class Match implements LanRace {
  onLobby?:()=>void
  onDisconnect?:(reason:string)=>void
  readonly players:Player[]
  readonly slot:number
  readonly mode:Room['mode']
  readonly trackId:string
  readonly host:boolean
  readonly round:number
  private started = false
  private loaded = false
  private pace = {next:0, pedals:''}
  private gone = new Set<number>()
  private controls = new Map<number,{drive:Drive, at:number}>()
  snapshot:unknown
  driver?:LanRace['driver']
  constructor(info:Room) {
    this.slot = info.slot
    this.host = this.slot===0
    // Driver cards already migrated old presets. The same text can be intentional here.
    this.players = info.players.map(p=>({...p,name:driverName(p.name,p.slot),
      plate:validPlate(p.plate)?p.plate:undefined,handicap:validHandicap(p.handicap)?p.handicap:0}))
    this.trackId = info.trackId
    this.mode = info.mode
    this.round = info.round
  }
  receive(packet:Update) {
    if(packet.round!==this.round) return
    if(packet.type==='go') this.started = true
    if(packet.type==='state') this.snapshot = packet.state
    if(packet.type==='left') this.gone.add(packet.slot)
    if(packet.type==='input') {
      const d = {...packet.input}
      const now = performance.now()
      const prior = this.controls.get(packet.slot)
      const prev = prior && now-prior.at<=450 && prior.drive
      if(prev) mergeTaps(d,prev)
      this.controls.set(packet.slot,{drive:d,at:now})
    }
  }
  ready() {
    if(active!==this) return false
    if(!this.loaded) {
      this.loaded = true
      post({type:'ready',round:this.round})
    }
    return this.started
  }
  connected(slot:number) {
    return active===this && !!this.players[slot] && !this.gone.has(slot)
  }
  input(slot:number) {
    const sample=this.controls.get(slot)
    if(!this.connected(slot) || !sample || performance.now()-sample.at>450) return
    const d=sample.drive
    if(d.item || d.itemNext || d.reset || d.shiftDown || d.shiftUp) sample.drive={...d,item:false,itemBack:false,itemNext:false,reset:false,shiftUp:false,shiftDown:false}
    return d
  }
  send(input:Drive) {
    if(active!==this || this.host || !this.started || !inputDue(this.pace,input,performance.now())) return
    post({type:'input',round:this.round,input})
  }
  publish(state:unknown) {
    if(active===this && this.host && this.started) post({type:'state',round:this.round,state})
  }
  rematch() {
    if(active===this && this.host) post({type:'rematch',round:this.round})
  }
  close() {
    if(active===this) leave()
  }
}

function receive(packet:Event) {
  if(packet.type==='closed') {
    const previous=active
    leave()
    if(previous) previous.onDisconnect?.(connectionMessage(packet.reason))
    else lobby?.(packet)
  } else if(packet.type==='room' || packet.type==='start') {
    const previous=active
    room=packet
    // Rejoining this room needs just the six digits. The code isn't retained.
    if(packet.slot!==0) {
      const endpoint=packet.invite.trim().split(/[ /-]/)[0]
      lastHost=previousAddress(endpoint)
      if(lastHost) try {sessionStorage.setItem(addressKey,endpoint)} catch { /* Keep this tab's in-memory address. */ }
    }
    if(packet.type==='start') {
      active = new Match(packet)
      lobby?.(packet)
    } else {
      active=undefined
      if(previous) previous.onLobby?.()
      else lobby?.(packet)
    }
  } else active?.receive(packet as Update)
}

const icon=(name:IconNode)=>createElement(name,{'aria-hidden':'true'}).outerHTML
const action=(id:string,name:string,symbol:IconNode,disabled=false)=>
  '<button class="action primary" data-lan="'+id+'" '+(disabled?'disabled':'')+'>'+icon(symbol)+
  '<span>'+name+'</span><i>'+icon(ArrowRight)+'</i></button>'
const cycle=(id:string,title:string,value:string)=>
  '<button class="adjust" data-lan="'+id+'"><span>'+title+'</span><strong>'+
  '<i data-dir="-1">'+icon(ChevronLeft)+'</i>'+value+'<i data-dir="1">'+icon(ChevronRight)+'</i></strong></button>'

// shell: the menu's shared heading and hint line (decision 6.6). With it the
// lobby stands on the world's soft view like every other menu page: no cover
// of its own, the shared heading and the hint line as the host's own children
// (they stay put while the lobby redraws), the rows dealt in and one slab
// under the focused row. Without it the lobby paints its own cover and heading.
export function openLobby(host:HTMLElement, car:Car, start:(link:LanRace)=>void, back:()=>void, portrait?:LanRace['driver'], shell?:{head:string,footer:string},
  step:Handicap=0, saveStep:(step:Handicap)=>void=()=>{}) {
  // A driver's plate stays with them even when they change car in the room.
  const plate=plateNames[car.id]
  const menu=document.createElement('section')
  menu.className='lan-menu'+(shell?' lan-shelled':'')
  host.append(menu)
  if(shell) {
    // The heading's Back is the lobby's own exit, which asks before leaving a room.
    const footer=shell.footer.trimStart().startsWith('<footer')?shell.footer:'<footer>'+shell.footer+'</footer>'
    host.insertAdjacentHTML('beforeend',shell.head.replace('data-act="back"','data-lan="exit"')+footer)
    host.querySelector<HTMLElement>(':scope > .inner-head [data-lan="exit"]')?.addEventListener('click',()=>handle('exit'))
    menu.addEventListener('focusin',event=>{
      // Fields and the invite's buttons sit inside a row: the slab steps aside for their own outline.
      const options=menu.querySelector<HTMLElement>('.lan-options')
      const slab=options?.querySelector<HTMLElement>(':scope > .slab')
      if(!slab || (event.target as Element).parentElement===options || !slab.dataset.on) return
      delete slab.dataset.on
      slab.animate({opacity:[1,0]},{duration:140,fill:'forwards'})
    })
  }
  let dealt=false
  const own='<div class="cover"><i class="grille"></i></div>'
  const bridge=window.sandurLan
  let addresses:string[]=[], index=0, prefix=''
  let busy=false, handedOff=false, disposed=false, confirming=false, error=''
  let name=lastName, invite=lastHost, joining=!!lastHost && room?.slot!==0, selected=car
  const focus=(id:string)=>menu.querySelector<HTMLElement>('[data-lan="'+id+'"]:not(:disabled)')?.focus()
  const items=()=>[...menu.querySelectorAll<HTMLElement>('button:enabled,input:enabled:not([readonly]),[data-lan="wait"]')]
  function invitation(copy:boolean) {
    const action=copy?'copy':'paste'
    const input=copy?'code':'invite'
    const button=copy?tr('Copy','Afrita'):tr('Paste','Líma')
    return '<div class="lan-invite"><label for="lan-'+input+'">'+tr('Room address and code','Vistfang og kóði')+'</label>'+
      (bridge?.invite?'<button type="button" data-lan="'+action+'" '+(busy?'disabled':'')+'>'+
        icon(copy?Copy:ClipboardPaste)+button+'</button>':'')+
      (copy?'<input id="lan-code" data-lan="code" readonly>':
        '<div class="lan-address"><span id="lan-prefix"></span><input id="lan-invite" data-lan="invite" '+
        'aria-describedby="lan-prefix" maxlength="64" autocomplete="off" spellcheck="false"></div>')+'</div>'
  }
  function showPrefix() {
    const line=menu.querySelector<HTMLElement>('#lan-prefix')
    if(!line)return
    const show=prefix && !invite.includes('.')
    line.textContent=show?prefix:''
    menu.querySelector<HTMLInputElement>('#lan-invite')!.placeholder=show?'23 / 607381':'192.168.1.6 / 607381'
  }
  async function transfer(action:'copy'|'paste') {
    if(!bridge?.invite || disposed || busy) return
    const copy=action==='copy'
    const button=menu.querySelector<HTMLButtonElement>('[data-lan="'+action+'"]')
    if(!button || (copy?room?.slot!==0:room || !joining)) return
    button.focus()
    const value=await bridge.invite(action).catch(()=>false)
    if(disposed || !menu.contains(button)) return
    const input=menu.querySelector<HTMLInputElement>(copy?'[data-lan=code]':'[data-lan=invite]')!
    if(!copy && typeof value==='string') {
      invite=input.value=value
      showPrefix()
      menu.querySelector('[role=status]')!.textContent=error=''
      focus('join')
    } else if(copy && value===true) {
      button.textContent=tr('Copied','Afritað')
    } else {
      input.focus()
      input.select()
      error=copy?tr('Copy the selected invitation.','Afritaðu valda boðið.'):
        tr('Paste the full room address and code here.','Límdu vistfangið og kóðann hér.')
      menu.querySelector('[role=status]')!.textContent=error
    }
  }
  function render(target?:string) {
    if(disposed) return
    const focused=(document.activeElement as HTMLElement)?.dataset.lan
    const r=room
    const driver=r?.players[r.slot]
    const track=tracks.find(t=>t.id===r?.trackId) ?? tracks[0]
    const mine=r?.slot===0
    if(confirming && r) {
      const title=mine?tr('Close room?','Loka herbergi?'):tr('Leave room?','Fara úr herbergi?')
      const effect=mine?tr('All drivers will disconnect.','Allir ökumenn aftengjast.'):
        tr('You will need an invitation to join again.','Þú þarft boð til að komast aftur inn.')
      menu.innerHTML=(shell?'':own)+
        '<section class="overlay room-exit" role="dialog" aria-labelledby="lan-question" aria-describedby="lan-effect">'+
        '<h2 id="lan-question">'+title+'</h2><p id="lan-effect">'+effect+'</p><nav class="menu">'+
        action('stay',tr('Stay in room','Vera áfram'),Users)+
        '<button class="action secondary" data-lan="confirm-leave">'+icon(ArrowLeft)+'<span>'+
        (mine?tr('Close room','Loka herbergi'):tr('Leave room','Fara úr herbergi'))+'</span></button></nav></section>'
      focus('stay')
      return
    }
    const vehicle=cars.find(c=>c.id===driver?.car) ?? selected
    const chooseCar=cycle('car',tr('Your car','Ökutæki'),(isTractor(vehicle)?'MF':vehicle.make)+' '+vehicle.model)
    const circuit=r?.mode==='circuit'
    const mode=circuit?tr('Circuit','Hringkeppni'):arenaName()
    const longMode=mode+' · '+(circuit?track.name:'Flugvöllur')
    let panel='',board=''
    if(!bridge) {
      panel='<h2>'+tr('Race on your network','Keppt á staðarneti')+'</h2><p>'+
        tr('Use the Mac or Windows app on the same network. Race with 2–12 drivers or play '+arenaName()+' with 2–8.',
          'Opnaðu leikinn í Mac- eða Windows-forritinu á sama neti. 2–12 ökumenn geta keppt í hringkeppni og 2–8 í '+arenaName()+'.')+'</p>'+
        action('back',tr('Back to menu','Til baka í valmynd'),ArrowLeft)
    } else if(!r) {
      panel='<p>'+tr('Circuit for 2–12 or '+arenaName()+' for 2–8. Connect to the same Wi-Fi or Ethernet network.',
        'Hringkeppni fyrir 2–12 eða '+arenaName()+' fyrir 2–8. Allir þurfa að vera á sama neti.')+'</p>'+
        '<label>'+tr('Driver name','Nafn ökumanns')+'<input data-lan="name" maxlength="16" placeholder="'+
        tr('Optional','Valfrjálst')+'" autocomplete="off" spellcheck="false"></label>'+
        chooseCar+
        (joining?
          invitation(false)+
          action('join',busy?tr('Connecting…','Tengist…'):tr('Join room','Taka þátt'),Wifi,busy):
          (addresses.length>1?cycle('address',tr('Host address','IP-tala tölvunnar'),addresses[index]):'')+
          (addresses[index]==='127.0.0.1'?'<p class="lan-note">'+tr('This address only works on this computer.',
            'Þessi IP-tala virkar aðeins á þessari tölvu.')+'</p>':'')+
          action('host',busy?tr('Opening…','Opna leik…'):tr('Host game','Stofna leik'),Flag,busy||!addresses.length))+
        '<button class="action secondary" data-lan="switch">'+icon(joining?ArrowLeft:Users)+'<span>'+
        (joining?tr('Host instead','Stofna leik'):tr('Join a game','Taka þátt í leik'))+'</span></button>'
    } else {
      const seats=rules.capacity[r.mode]
      const locked=r.players.length>rules.capacity.arena
      const event=tr('Event','Keppni')
      const modeValue=circuit?mode:arenaMenuName()
      const chooseMode=locked?'<div class="adjust lan-locked"><span>'+event+'</span><strong>'+modeValue+'</strong></div>':
        cycle('mode',event,modeValue)
      const choose=mine ? chooseMode+(circuit?cycle('track',tr('Track','Braut'),track.name):'') : ''
      const assist=driver?.assisted===false?tr('Off','Óvirk'):tr('On','Virk')
      const startLabel=r.players.length>1?(circuit?tr('Start '+mode,'Hefja hringkeppni'):arenaStart()):
        tr('Waiting for players','Beðið eftir ökumönnum')
      panel=(mine?invitation(true):'<h2>'+longMode+'</h2>')+
        choose+chooseCar+(circuit?cycle('assist',tr('Corner assist','Beygjuaðstoð'),assist)+
          handicapControl('lan-wind',driver?.handicap??0).replace('data-act="lan-wind"','data-lan="wind"'):'')+
        '<p>'+(circuit?tr('One lap in stock vehicles.','Einn hringur á óbreyttum bílum.'):
          tr('Battle on the airstrip. Bots fill spare spots.','Keppið á flugbrautinni. Tölvan fyllir laus sæti.'))+
          (mine && locked?tr(' '+arenaName()+' allows up to 8 drivers.',' Hámark 8 ökumenn í '+arenaName()+'.'):'')+'</p>'+
        (mine ? action('start',startLabel,Flag,r.players.length<2):
        '<p class="lan-ready room-wait" data-lan="wait" tabindex="0">'+
          tr('Joined. Waiting for the host to start.','Tenging tókst. Bíð eftir að gestgjafinn hefji keppni.')+'</p>')+
        '<button class="action secondary" data-lan="leave">'+icon(ArrowLeft)+'<span>'+
        (mine?tr('Close room','Loka herbergi'):tr('Leave room','Fara úr herbergi'))+'</span></button>'
      const drivers=tr('Drivers','Ökumenn')
      board='<section class="lan-grid" aria-label="'+drivers+'"><h2>'+icon(Users)+drivers+'<span>'+r.players.length+' / '+seats+'</span></h2>'+
        '<ol>'+Array.from({length:seats},(_,i)=>{
          const p=r.players[i]
          if(!p) return '<li class="lan-empty">'+tr('Open','Laust sæti')+'</li>'
          const model=cars.find(c=>c.id===p.car)!
          return '<li'+(i===r.slot?' class="lan-self"':'')+'><b data-driver="'+i+'"></b>'+
            (i===r.slot?'<small>· '+tr('You','Þú')+'</small>':'')+
            (i===0 && p.name!=='Host'?'<em>'+tr('Host','Gestgjafi')+'</em>':'')+(circuit?handicapBadge(p.handicap):'')+'<span>'+model.model+'</span></li>'
        }).join('')+'</ol></section>'
    }
    menu.innerHTML=(shell?'':own+'<header class="inner-head"><button data-lan="exit" class="go-back" aria-label="'+tr('Back','Til baka')+'">'+
      icon(ArrowLeft)+'</button><h1>'+tr('Multiplayer','Fjölspilun')+'</h1></header>')+'<div class="lan-layout"><div class="lan-options"'+(shell?' data-slab><i class="slab" aria-hidden="true"></i>':'>')+panel+
      '<p role="status"></p></div>'+board+'</div>'
    if(shell && !dealt) {
      // The rows deal in from the right once, as on every menu page (src/flow.ts).
      dealt=true
      const dx=5*innerWidth/100
      menu.querySelectorAll<HTMLElement>('.lan-options > :not(.slab), .lan-grid').forEach((row,i)=>row.animate(
        [{translate:dx+'px 0',opacity:0},{translate:'0 0',opacity:1}],
        {duration:430,delay:90+Math.min(i,12)*30,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'}))
    }
    menu.querySelector('[role="status"]')!.textContent=error
    for(const p of r?.players ?? []) {
      const name=menu.querySelector<HTMLElement>('[data-driver="'+p.slot+'"]')!
      name.title=name.textContent=driverName(p.name,p.slot)
    }
    for(const el of menu.querySelectorAll('input')) {
      el.value=el.readOnly?r?.invite??'':el.dataset.lan==='name'?name:invite
      if(el.readOnly) el.onclick=()=>el.select()
      if(el.dataset.lan==='invite' && invite===lastHost) el.setSelectionRange(invite.length,invite.length)
    }
    showPrefix()
    if(focused==='mode' && r && r.players.length>rules.capacity.arena) focus('track')
    else if(target || focused) focus(target||focused!)
    if(!menu.contains(document.activeElement)) focus(r?(mine?(r.players.length>1?'start':'mode'):'wait'):
      !bridge?'back':joining?'invite':addresses.length?'host':'switch')
  }
  function handle(id:string,d=1) {
    const r=room
    if(confirming) {
      confirming=false
      if(id==='confirm-leave') {
        leave()
        busy=false
        error=''
      }
      render()
      return
    }
    if(r && (id==='leave' || id==='exit' || id==='back')) {
      confirming=true
      render()
      return
    }
    if(id==='copy' || id==='paste') {
      void transfer(id)
    } else if(id==='exit' || id==='back') {
      if(busy) { leave();busy=false;error='';render();return }
      if(joining) { joining=false;error='';render('switch');return }
      back()
    } else if(id==='switch') {
      if(busy) leave()
      busy=false;joining=!joining;error='';render(joining?'invite':'host')
    } else if(id==='address') {
      index=(index+addresses.length+d)%addresses.length
      render('address')
    } else if(id==='car' && !busy) {
      const id=r?.players[r.slot].car ?? selected.id
      const current=cars.findIndex(c=>c.id===id)
      selected=cars[(current+cars.length+d)%cars.length]
      if(r) post({type:'driver',round:r.round,car:selected.id})
      else render('car')
    } else if(id==='assist' && r?.mode==='circuit') {
      post({type:'driver',round:r.round,assisted:r.players[r.slot].assisted===false})
    } else if(id==='wind' && r?.mode==='circuit') {
      step=nextHandicap(r.players[r.slot].handicap??0,d)
      saveStep(step)
      post({type:'driver',round:r.round,handicap:step})
    } else if((id==='host'||id==='join') && !busy && !r && bridge) {
      if(id==='join' && !invite.trim()) {
        error=tr('Enter the address and code shown on the host computer.',
          'Sláðu inn vistfangið og kóðann sem sjást á skjá gestgjafans.')
        render('invite')
        return
      }
      busy=true;error='';lastName=name
      unlisten ??= bridge.listen(receive)
      post({type:id, address:addresses[index], invite:expandInvite(prefix,invite), name, plate, car:selected.id, handicap:step,
        trackId:tracks[0].id, cars:cars.map(c=>c.id),tracks:tracks.map(t=>t.id), course:courseFingerprint()})
      render()
    } else if(r && r.slot===0) {
      if(id==='start' && r.players.length>1) post({type:'start'})
      if(id==='track' || (id==='mode' && r.players.length<=rules.capacity.arena)) {
        const i=tracks.findIndex(t=>t.id===r.trackId)
        const next=tracks[(i+tracks.length+d)%tracks.length]
        post({type:'configure',mode:id==='mode'?(r.mode==='arena'?'circuit':'arena'):r.mode,
          trackId:id==='track'?next.id:r.trackId})
      }
    }
  }
  function nav(a:Nav) {
    if(disposed) return
    const current=document.activeElement as HTMLElement
    const id=current?.dataset.lan ?? ''
    if(a==='back'||a==='pause') {handle('exit');return}
    if(a==='confirm') {
      if(id==='invite') handle('join')
      else if(id==='name') focus(joining?'invite':'host')
      else if(current && menu.contains(current)) current.click()
      return
    }
    if(a==='left'||a==='right') {
      if(['address','mode','track','car','assist','wind'].includes(id)) handle(id,a==='left'?-1:1)
      return
    }
    if(a!=='up' && a!=='down') return
    const nodes=items()
    nodes[(nodes.indexOf(current)+nodes.length+(a==='up'?-1:1))%nodes.length]?.focus()
  }
  // The game's keyboard listener sits on window. Keep editing keys in the
  // input, including the driving keys and the space in a pasted invitation.
  menu.addEventListener('keydown', event=>{
    if(!(event.target instanceof HTMLInputElement)) return
    event.stopPropagation()
    const a=({Enter:'confirm',Escape:'back',ArrowUp:'up',ArrowDown:'down'} as Record<string,Nav>)[event.key]
    if(a && !event.isComposing) { event.preventDefault();nav(a) }
  })
  menu.addEventListener('input',event=>{
    const el=event.target as HTMLInputElement
    if(el.dataset.lan==='name') name=el.value
    if(el.dataset.lan==='invite') {
      invite=el.value
      showPrefix()
    }
  })
  menu.addEventListener('click', event=>{
    const target=event.target as HTMLElement
    const item=target.closest<HTMLButtonElement>('button[data-lan]')
    if(item) handle(item.dataset.lan!,Number(target.closest<HTMLElement>('[data-dir]')?.dataset.dir ?? target.closest<HTMLElement>('[data-delta]')?.dataset.delta ?? 1))
  })
  lobby=packet=>{
    busy=false
    if(packet.type!=='room') confirming=false
    if(packet.type==='start' && active) {
      active.driver=portrait
      handedOff=true
      start(active)
      return
    }
    if(packet.type==='room' && packet.slot!==0) invite=lastHost
    error=packet.type==='closed'?connectionMessage(packet.reason):''
    render()
  }
  render()
  if(bridge) bridge.addresses().then(values=>{
    addresses=Array.isArray(values)?values:values.addresses
    prefix=Array.isArray(values)?'':values.prefix
    if(joining && !disposed) showPrefix()
    if(disposed || room || joining) return
    if(!addresses.length) error=tr('No local address available.','Engin IP-tala fannst á staðarnetinu.')
    render(document.activeElement?.matches('input')?undefined:'host')
  }).catch(()=>{error=tr('Could not read the network address.','Ekki tókst að lesa IP-tölu tölvunnar.');render()})
  return {nav,dispose() {
    if(disposed) return
    disposed=true
    lobby=undefined
    if(!handedOff) leave()
    menu.remove()
  }}
}
