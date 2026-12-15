import { tr } from './i18n'
import { grandpaName } from './plates'
import type { Car } from './types'

const roster = [
  ['joi',grandpaName,'cx30','Grandpa at Brekka · 62','Afi á Brekku · 62 ára'],
  ['siggi','Siggi á Sæbóli','volvo','Coast road veteran','Vanur strandveginum'],
  ['betty','Bettý','rover','Sheep farmer at Sæból','Sauðfjárbóndi á Sæbóli'],
  ['gudni','Guðni','massey','Farmer at Sæból','Bóndi á Sæbóli'],
  ['mundi','Mundi','massey-rod','Farmer at Sæból','Bóndi á Sæbóli'],
  ['gummi','Gummi í Ástúni','massey-rally','Mechanic','Vélvirki'],
  ['aron','Aron Máni','cx30','Super racer · Age 4','Ofurkappi · 4 ára'],
  ['brodir','Mummi','legacy03','Mechanic','Vélvirki'],
  ['halli','Halli í Hrauni','corolla','Hraun local','Heimamaður í Hrauni'],
  ['sigurvins','Mummi Sigurvins','lancer','Guitarist','Gítarleikari'],
  ['halla','Halla Signý','cx3','Coast road racer','Kappi á strandveginum'],
  ['oskar','Kristján Óskar','massey-super','Two-metre athlete','Tveggja metra íþróttamaður'],
  ['kristjan','Kristján Guðmunds','motorbike','Motorcyclist','Mótorhjólamaður'],
  ['eyrun','Eyrún Mamma','cx30','Athlete · Age 38','Íþróttakona · 38 ára'],
  ['logi','Logi Bróðir','lancer','Athlete · Age 15 · 184 cm','Íþróttamaður · 15 ára · 184 cm']
] as const satisfies readonly (readonly [string,string,Car['id'],string,string])[]

export type DriverId = typeof roster[number][0]
export type Driver = {id:DriverId,name:string,car:Car['id'],plate:string,tag:string}
export const drivers:readonly Driver[] = roster.map(([id,name,car,en,is])=>({
  id,name,car,plate:name,get tag(){return tr(en,is)}
}))
