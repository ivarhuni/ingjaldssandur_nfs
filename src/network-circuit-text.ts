import { isIcelandic, tr } from './i18n'

// Wire messages stay independent of the language selected on each computer.
const reasons = new Map<string,string>([
  ['Choose this computer’s Wi-Fi or Ethernet address.', 'Veldu IP-tölu þráðlausa netsins eða nettengisins á þessari tölvu.'],
  ['Check the room code with the host.', 'Athugaðu kóðann hjá gestgjafanum.'],
  ['All drivers need the same game version.', 'Allir ökumenn þurfa að vera með sömu útgáfu af leiknum.'],
  ['Round running. Join once everyone is back in the lobby.', 'Keppnin er hafin. Prófaðu aftur þegar allir eru komnir í biðsalinn.'],
  ['This room has eight drivers already.', 'Það er fullt. Átta ökumenn eru þegar skráðir.'],
  ['This room has twelve drivers already.', 'Það er fullt. Tólf ökumenn eru þegar skráðir.'],
  ['Could not host here. Check your local network permissions.', 'Ekki tókst að stofna leik. Athugaðu hvort leikurinn hafi aðgang að staðarnetinu.'],
  ['Could not load the event in time. Please host a new room.', 'Ekki tókst að hlaða keppninni í tæka tíð. Stofnaðu nýjan leik.'],
  ['Could not share race data. Please host a new room.', 'Ekki tókst að senda keppnisgögn. Stofnaðu nýjan leik.'],
  ['Loading took too long. Rejoin in the next round.', 'Hleðslan tók of langan tíma. Prófaðu aftur í næstu keppni.'],
  ['Enter the host’s address and six-digit room code.', 'Sláðu inn IP-tölu gestgjafans og sex stafa kóða.'],
  ['Room closed.', 'Leiknum var lokað.'],
  ['The host closed the room.', 'Gestgjafinn lokaði herberginu.'],
  ['This room is using another game version.', 'Gestgjafinn er með aðra útgáfu af leiknum.'],
  ['Lost connection to the host.', 'Tengingin við gestgjafann rofnaði.'],
  ['Could not reach the host. Check the address and network.', 'Ekki náðist samband við gestgjafann. Athugaðu IP-töluna og nettenginguna.'],
  ['No response. Check the network and address.', 'Ekkert svar. Athugaðu nettenginguna og IP-töluna.'],
  ['Choose a vehicle and track first.', 'Veldu fyrst ökutæki og braut.'],
])

export function connectionMessage(reason:string) {
  return tr(reason,reasons.get(reason) ?? 'Tengingin rofnaði. Reyndu aftur.')
}

// The host assigns the two fallback names when a name was left blank.
export function driverName(name:string,slot:number) {
  if(!isIcelandic()) return name
  if(slot===0 && name==='Host') return 'Gestgjafi'
  return slot>0 && name==='Driver '+(slot+1) ? 'Ökumaður '+(slot+1) : name
}

export function placing(position:number) {
  return tr('P'+position,position+'. sæti')
}

export function gapText(name:string,position:number,distance:number,ahead:boolean,finished:boolean) {
  const place=placing(position)
  const gap=finished?tr('Finished','Í mark'):distance+' m '+(ahead?tr('ahead','á undan'):tr('behind','á eftir'))
  return place+' · '+name+' · '+gap
}
