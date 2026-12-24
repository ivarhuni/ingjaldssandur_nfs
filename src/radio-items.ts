import { tr } from './i18n'

// Útvarp Sandur, FM 62,4: the 37 items of the valley's radio, all spoken by
// Mummi Sigurvins from his table in Samkomuhúsið (story-final.md section 8.2,
// final; it replaces the lines file where they differ). The Icelandic words
// are what he says on every recording; the English is the English caption.
// The cue ids name the MP3 files listed in src/story-voices/radio.json.
export type RadioKind='ident'|'ad'|'race'|'ghost'|'weather'
export interface RadioItem {
  readonly id:string
  readonly kind:RadioKind
  /** One-based, as in the cue id. */
  readonly n:number
  readonly is:string
  readonly en:string
  /** The longest the recording may be, in seconds (section 7.12). The
      scheduler goes by the recorded length. */
  readonly limit:number
  /** The caption in the current language. */
  readonly text:string
}
type Row=readonly [is:string,en:string,limit:number]
const make=(kind:RadioKind,rows:readonly Row[]):RadioItem[]=>rows.map(([is,en,limit],i)=>({
  id:`radio-${kind}-${i+1}`,kind,n:i+1,is,en,limit,get text() { return tr(en,is) },
}))

/** Three guitar notes first, then the name: at the start of a drive, at most once in four minutes. */
export const radioIdents=make('ident',[
  ['Útvarp Sandur! Sextíu og tvö komma fjögur!',
   'Radio Sandur! Sixty-two point four!',3.1],
  ['Þú hlustar á Útvarp Sandur, rödd dalsins!',
   'You are listening to Radio Sandur, the voice of the valley!',3],
  ['Útvarp Sandur í loftinu, alla leið til sjávar!',
   'Radio Sandur on the air, all the way to the sea!',3.4],
])
/** Farm adverts, one per lit place in chapter order: radioPlaces[n-1]. */
export const radioAds=make('ad',[
  ['Komdu við á Brekku undir græna þakinu! Adda Langamma hitar kakó og Kristján sýnir þér túnið. Það kostar ekkert, bara eitt hressilegt flaut!',
   'Drop by Brekka under the green roof! Adda Langamma warms the cocoa and Kristján shows you the field. It costs nothing, just one cheerful honk!',10.3],
  ['Guli skiptilykillinn snýst í Ástúni! Gummi lagar skrölt, pumpar í dekk og tekur nýbakaðar bollur úr ofninum. Enginn reikningur, bara bros í dyragættinni!',
   'The golden wrench is turning at Ástún! Gummi mends rattles, pumps tyres and takes fresh buns out of the oven. No bill, just a smile in the doorway!',11.3],
  ['Heyljósin glóa alla heimreiðina að Brekku! Una á Sæbóli á heita baunasúpu og upprúllaðar pönnukökur eftir sláttinn. Allt í boði hússins ef þú mætir svangur!',
   'The hay lights glow all the way up the lane to Brekka! Una from Sæból has hot pea soup and rolled pancakes after the mowing. All on the house if you turn up hungry!',11.6],
  ['Ísblá alda ljómar á Sæbóli! Hjá Bettý færðu fallegar skeljar í fjörunni, vind í hárið og heitt kakó inni. Opið allt árið, líka þegar snjóar!',
   'An ice-blue wave glows at Sæból! At Bettý\'s you get pretty shells on the strand, wind in your hair and hot cocoa indoors. Open all year, even when it snows!',10.4],
  ['Berjarauðir stafir lýsa á Samkomuhúsinu! Kubbvöllur á túninu, gítartónar á tröppunum og einn stafur sem á það til að blikka. Komdu í kaffi, allt er frítt!',
   'Berry-red letters shine on Samkomuhúsið! A kubb lawn on the grass, a guitar on the steps and one letter that likes to wink. Come in for coffee, it is all free!',11.4],
  ['Bláar örvar elta hver aðra út flugbrautina! Besta golan á öllum Vestfjörðum fyrir flugdreka, heyvængi og skýjamyndir. Nóg pláss á brautinni og engir miðar!',
   'Blue arrows chase each other down the runway! The best breeze in all the Westfjords for kites, haywings and cloud pictures. Plenty of room on the strip and no tickets!',11.5],
  ['Hlý lukt logar yfir kartöflukjallaranum í Álfadal! Nýjar kartöflur, nýlagaðir hankar og lítið ljós handa huldufólkinu. Flautaðu kurteislega við steininn!',
   'A warm lantern burns over the potato cellar at Álfadalur! New potatoes, freshly mended handles and a little light for the hidden folk. Sound your horn politely at the rock!',11.3],
  ['Fjólublátt snjókorn skín yfir Hrauni! Gauja leggur braut í nýfallinn snjó og Halli veifar við hliðið. Komdu með lopahúfu, rjóðar kinnar fylgja ókeypis!',
   'A violet snowflake shines over Hraun! Gauja lays a track in fresh snow and Halli waves at the gate. Bring a woolly hat, rosy cheeks come free!',11.2],
  ['Appelsínugult ljós sveiflast yfir Sandsheiði! Í Guðnabúð er skjól fyrir vindinum, heitt kakó á brúsa og glænýtt gítarlag. Hvíldu þig, skjólið kostar ekkert!',
   'An orange light sweeps over Sandsheiði! In Guðnabúð there is shelter from the wind, hot cocoa in a flask and a brand-new guitar tune. Rest a while, the shelter costs nothing!',11.6],
  ['Níu litir dansa á handriðinu yfir Ána! Hægðu á þér á brúnni, flautaðu einu sinni út í nóttina og hlustaðu á fjallið svara. Fallegasta sýningin í dalnum!',
   'Nine colours dance along the rails over Áin! Slow down on the bridge, sound your horn once into the night and listen to the mountain answer. The finest show in the valley!',11.3],
])
/** Kappafréttir: a race driven, never a race won (raceSteps[n-1]). */
export const radioRaces=make('race',[
  ['Kappafréttir! Framhjólin hjá Gumma lyftust í Ástúni, og rauði bíllinn frá Brekku fékk fyrsta hakið á Kappalistanum!',
   'Racing news! Gummi\'s front wheels lifted at Ástún, and the red car from Brekka has its first tick on the Racers\' List!',8.5],
  ['Fréttir af Brekku! Tveir rauðir Masseyar óku í kross, heyrúllur skoppuðu, og Brekkufélagarnir héldu í við báða bræðurna!',
   'News from Brekka! Two red Masseys crossed in an X, hay bales bounced, and the pair from Brekka kept up with both brothers!',8.9],
  ['Strandfréttir! Siggi rann á hlið um alla Sæbólsvík með aðra höndina út um gluggann, og tók svo ofan fyrir Aroni og afa!',
   'Shore news! Siggi slid sideways all round Sæbólsvík with one hand out of the window, and then tipped his cap to Aron and afi!',8.8],
  ['Sandurinn þyrlaðist kringum rekaviðinn í fjörunni! Skeljarnar glóðu og Halla Signý klappaði út um bílgluggann!',
   'Sand flew round the driftwood on the shore! The shells glowed and Halla Signý clapped out of her car window!',8.1],
  ['Stórfrétt frá Samkomuhúsinu! Logi lagði þvert í krítarkassann, en nú er Aron Máni kominn upp að hlið hans á listanum!',
   'Big news from Samkomuhúsið! Logi parked sideways in the chalk box, but now Aron Máni is up beside him on the list!',8.7],
  ['Eitt ljós skar þokuna við Háls og hjólið reis upp á afturhjólið. Og rauði bíllinn frá Brekku fylgdi því alla leið yfir Þverá!',
   'One light cut the fog at Háls and the bike rose on its back wheel. And the red car from Brekka followed it all the way across Þverá!',9.3],
  ['Halli teiknaði heilan hring í snjóinn í Hrauni og Brekkuliðið lét kuldann ekki á sig fá! Nú vantar bara eitt hak: það efsta!',
   'Halli drew a whole circle in the snow at Hraun and the team from Brekka did not mind the cold! Now only one tick is missing: the top one!',9.2],
  ['Allir bílar dalsins flautuðu á brúnni undir norðurljósunum! Aron og afi eru efst á listanum, við hliðina á hvíta krítarbílnum!',
   'Every car in the valley sounded its horn on the bridge under the northern lights! Aron and afi are at the top of the list, beside the white chalk car!',9.3],
])
/** Draugafréttir: chapters 2 to 7, each a little less sure it was the wind. */
export const radioGhosts=make('ghost',[
  ['Einhver heyrði bjöllu uppi á ásnum fyrir ofan Ástún í gærkvöldi. Bara norðangolan að leika sér. Ekkert annað þarna uppi!',
   'Somebody heard a bell up on the ridge above Ástún last night. Only the north breeze playing. Nothing else up there!',8.9],
  ['Lítil ljós dönsuðu milli heyrúllanna á Brekku og rófurnar hennar Unu hurfu. Hvasst í nótt, þótt vindurinn éti nú sjaldan rófur.',
   'Little lights danced between the bales at Brekka and Una\'s turnips vanished. A windy night, though the wind seldom eats turnips.',9.4],
  ['Eitthvað hvítt með ljós skokkaði eftir fjörunni við Sæból, og sængurverið hennar Bettýjar hvarf af snúrunni. Einkennileg gola!',
   'Something white with lights trotted along the shore at Sæból, and Bettý\'s duvet cover vanished off the line. A curious sort of breeze!',9.3],
  ['Eitthvað hvítt sveif fram hjá glugganum á Samkomuhúsinu og bikarinn er horfinn! Afskaplega sniðugur gustur ... er það ekki?',
   'Something white floated past the window of Samkomuhúsið and the Cup is gone! A terribly clever gust ... is it not?',9.1],
  ['Spor í snyrtilegum hring um alla flugbrautina! Heyrðu, ég er gítarleikari, ekki veðurfræðingur, en vindurinn æfir sko ekki hringi!',
   'Tracks in a neat ring all round the runway! Look, I am a guitarist, not a weatherman, but the wind does not practise laps!',9.6],
  ['Það starði beint á Loga við enda brautarinnar, bjallan hringdi og ljósin blikkuðu! Gleymum vindinum: einhver þarna úti vill keppa!',
   'It stared straight at Logi from the end of the runway, bell ringing and lights blinking! Forget the wind: somebody out there wants to race!',9.6],
])
/** Veður, which is also the next chapter's light. */
export const radioWeather=make('weather',[
  ['Tært vorveður og dögg í grasinu. Og græna þakið á Brekku sést alla leið neðan af vegi!',
   'Clear spring weather and dew on the grass. And the green roof at Brekka can be seen all the way from the road!',6.4],
  ['Sól á mölinni í dag. Gott veður til að kveikja á gulum skiptilykli í Ástúni.',
   'Sun on the gravel today. Fine weather for lighting a golden wrench at Ástún.',5.6],
  ['Þurr gola og glampandi sól. Heyþurrkur í dag, og tólf rúllur bíða eftir að glóa.',
   'A dry breeze and bright sun. Haymaking weather, and twelve bales are waiting to glow.',5.9],
  ['Blíða og lygnt við sjóinn. Ísblátt ljós bíður á gaflinum á Sæbóli.',
   'Mild and calm by the sea. An ice-blue light is waiting on the gable at Sæból.',4.9],
  ['Léttur blær í fánunum. Bikarveður! Og rauðir stafir vakna bráðum á Samkomuhúsinu.',
   'A light breeze in the flags. Cup weather! And red letters will soon wake on Samkomuhúsið.',6],
  ['Þykk morgunþoka yfir víkinni. Bláar örvar á flugbrautinni vísa ykkur veginn.',
   'Thick morning fog over the bay. Blue arrows on the runway will show you the way.',5.6],
  ['Kyrrt kvöld og þoka í lautum. Einhvers staðar í Álfadal bíður hlý lukt.',
   'A still evening and fog in the hollows. Somewhere in Álfadalur a warm lantern is waiting.',5.3],
  ['Nýfallinn snjór á báðum bökkum. Fjólublátt snjókorn bíður ykkar í Hrauni.',
   'Fresh snow on both banks. A violet snowflake is waiting for you at Hraun.',5.4],
  ['Það þykknar upp yfir Sandsheiði og spáð er skafrenningi í nótt. Gott að eiga skjól í Guðnabúð.',
   'Cloud is building over Sandsheiði and drifting snow is forecast tonight. Good to have a shelter at Guðnabúð.',7],
  ['Heiðskírt í kvöld og von á norðurljósum. Allir níu litirnir vakna á brúnni í nótt!',
   'Clear skies this evening and northern lights on the way. All nine colours wake on the bridge tonight!',6.1],
])

export const radioItems:readonly RadioItem[]=[...radioIdents,...radioAds,...radioRaces,...radioGhosts,...radioWeather]
const byId=new Map(radioItems.map(item=>[item.id,item]))
export const radioItem=(id:string)=>byId.get(id)

/** The ten signs of Ljósakortið in chapter order, with the ids of the
    neon-lights lane (src/neon-save.ts, neonPlaces). Advert n belongs to
    place n; the chapter that lights place n is chapter n. */
export const radioPlaces=['brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge'] as const
export type RadioPlace=typeof radioPlaces[number]
/** Each place's neon colour (src/neon-save.ts, neonHex), for the advert's badge. */
export const radioPlaceColour:Readonly<Record<RadioPlace,string>>={
  brekka:'#29ff94', astun:'#ffbd39', bales:'#ffe49c', saebol:'#5fefff', hall:'#ff1741',
  airstrip:'#5fc4ff', alfadalur:'#ffd54a', hraun:'#9d7cff', gudnabud:'#ffa31a', bridge:'#ff5fb4',
}
/** The saga step each racing news reports (src/saga-chapters.ts, sagaEvents):
    rungs 8 to 5, the Cup (rung 2, Logi, after its third race), rungs 4 and 3,
    and Road 624 (rung 1). */
export const raceSteps=['rung-8','rung-7','rung-6','rung-5','cup-3','rung-4','rung-3','road-624'] as const
