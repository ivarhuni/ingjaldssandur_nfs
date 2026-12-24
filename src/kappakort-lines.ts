import type { Line, MuteId } from './cutscene'
import type { Rival } from './kappalisti'

// Neon's final script, section 8.1. Only the host speaks the relay tag.
// Keep the two readings together even when audio is unavailable.
const lines={
  'gummi-name': ['sigurvins',0.8,'Gummi í Ástúni!','Gummi í Ástúni!'],
  'gudni-mundi-name': ['sigurvins',0.8,'Guðni og Mundi!','Guðni og Mundi!'],
  'siggi-name': ['sigurvins',0.8,'Siggi á Sæbóli!','Siggi á Sæbóli!'],
  'halla-name': ['sigurvins',0.8,'Halla Signý!','Halla Signý!'],
  'kristjan-g-name': ['sigurvins',0.8,'Kristján Guðmunds!','Kristján Guðmunds!'],
  'halli-name': ['sigurvins',0.8,'Halli í Hrauni!','Halli í Hrauni!'],
  'logi-name': ['sigurvins',0.8,'Logi Bróðir!','Logi Bróðir!'],
  'eyrun-name': ['sigurvins',0.8,'Eyrún Mamma!','Eyrún Mamma!'],
  'gummi-boast': ['gummi',3,'Hér í Ástúni flýgur Masseyinn minn hæst!','Here at Ástún my Massey flies highest!'],
  'gummi-grace': ['gummi',3.4,'Flottur, Ástúnskappi! Ég mæti á Neonnóttina.','Nice one, Ástún ace! I will be at the Neon Night!'],
  'gudni-boast': ['gudni',3,'Masseyinn minn þekkir hverja beygju á Brekku!','My Massey knows every bend at Brekka!'],
  'gudni-grace': ['gudni',3.4,'Taktu beygjuna vítt, heykappi!','Take the bend wide, hay ace!'],
  'mundi-boast': ['mundi',3,'Hér undir græna þakinu rúllar enginn betur!','Under the green roof nobody rolls better!'],
  'mundi-grace': ['mundi',3.4,'Rúllukappi! Ég kem með pönnukökur næst.','Roll ace! I will bring pancakes next time!'],
  'siggi-boast': ['sigurvins',2.8,'Siggi flautar: Hér við sjóinn ræður Volvoinn!','Siggi honks: Down by the sea the Volvo is in charge!'],
  'siggi-grace': ['sigurvins',3.4,'Siggi veifar: Haltu sjó, strandkappi!','Siggi waves: Steady as she goes, shore ace!'],
  'halla-boast': ['sigurvins',2.8,'Halla brosir: Í fjörunni dansar bíllinn minn!','Halla smiles: On the sand my car dances!'],
  'halla-grace': ['sigurvins',3.4,'Halla klappar: Létt á stýrinu í sandi, skriðkappi!','Halla claps: Soft hands on sand, slide ace!'],
  'kristjan-g-boast': ['sigurvins',2.8,'Hann gefur inn: Hjólið flýgur yfir Þverá!','He revs: The bike flies over Þverá!'],
  'kristjan-g-grace': ['sigurvins',3.4,'Hann veifar: Horfðu langt fram, þokukappi!','He waves: Look far ahead, fog ace!'],
  'halli-boast': ['halli',3,'Corollan mín bítur í snjóinn í Hrauni!','My Corolla bites into the snow at Hraun!'],
  'halli-grace': ['halli',3.4,'Snjókappi! Við Gauja fylgjum ykkur.','Snow ace! Gauja and I are with you!'],
  'logi-boast': ['sigurvins',2.8,'Logi glottir: Lancerinn á bikarinn, litli bróðir!','Logi grins: The Lancer owns the Cup, little brother!'],
  'logi-grace': ['sigurvins',2.4,'Logi veifar: Ég kem með þér, litli bróðir!','Logi waves: I am coming with you, little brother!'],
  'eyrun-boast': ['sigurvins',2.8,'Mamma hlær: Minn rauði bíll er sneggri!','Mamma laughs: MY red car is quicker!'],
  'eyrun-grace': ['sigurvins',3.4,'Mamma veifar: Hraðakappi! Kakó á eftir.','Mamma waves: Speed ace! Cocoa afterwards!'],
} as const
type Key=keyof typeof lines
export const actorOf=(id:Rival)=>id==='kristjan'?'kristjanG':id
const keyOf=(id:Rival)=>id==='kristjan'?'kristjan-g':id
const relay=(id:Rival):MuteId|undefined=>{
  const actor=actorOf(id)
  switch(actor) {
    case 'siggi':case 'halla':case 'kristjanG':case 'logi':case 'eyrun':return actor
  }
}

export function rivalLines(id:Rival) {
  const silent=relay(id)
  const line=(key:Key,t:number):Line=>{
    const [who,hold,is,en]=lines[key]
    const own=(s:string)=>s.slice(s.indexOf(': ')+2)
    const shown=silent && !key.endsWith('-name')?{who:silent,is:own(is),en:own(en)}:undefined
    return {t,who,is,en,shown,hold,cue:'kappakort-'+key,via:who==='sigurvins'?'radio':'room'}
  }
  const stem=keyOf(id)
  const pair=id==='gudni'||id==='mundi'
  const name=line(pair?'gudni-mundi-name':`${stem}-name` as Key,1.2)
  const boast=line(`${stem}-boast`,id==='mundi'?5.4:silent?2.2:2)
  const grace=line(`${stem}-grace`,id==='mundi'?3.85:.38)
  return {name,boast,grace,silent}
}
