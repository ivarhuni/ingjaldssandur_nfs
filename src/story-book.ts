import { grandpaName } from './plates'
import { tr } from './i18n'
import type { SkyLight } from './sky'
import type { Car } from './types'

/** What the mode is called on Home and wherever one goes in: the name its owner gave it. */
export const storyMode = () => tr('Aron & Afi’s Adventures', 'Ævintýri Arons & Afa')
export const storyTitle = () => tr('Our Lap', 'Hringurinn okkar')

function person(name:string, is:string, en:string) {
  return {name, get role() { return tr(en,is) }}
}

// The book keeps portraits and family relationships for both silent heroes.
// Only the people they meet can speak in an introduction, job or ending.
export const storyCast = {
  aron: person('Aron Máni', 'Fjögurra ára ofurkappi frá Brekku', 'Four-year-old racing ace from Brekka'),
  joi: person(grandpaName, 'Jóhannes, afi Arons Mána, 62 ára', 'Jóhannes, Aron Máni’s grandpa, 62'),
  kristjan: person('Kristján', 'Pabbi Jóa og langafi Arons Mána', 'Jói’s dad and Aron Máni’s great-grandpa'),
  arelia: person('Adda Langamma', 'Mamma Jóa og langamma Arons Mána', 'Jói’s mum and Aron Máni’s great-grandma'),
  brodir: person('Mummi', 'Guðmundur, bróðir Jóa og vélvirki', 'Guðmundur, Jói’s brother and a mechanic'),
  sigurvins: person('Mummi Sigurvins', 'Vinur Jóa og gítarleikari', 'Jói’s friend and a guitarist'),
  betty: person('Bettý', 'Sú eina sem býr á Sandinum allt árið', 'The valley’s only year-round resident'),
  gudni: person('Guðni', 'Bóndi á Sæbóli og bróðir Munda og Unu', 'Sæból farmer and brother of Mundi and Una'),
  mundi: person('Mundi', 'Bóndi á Sæbóli og bróðir Guðna og Unu', 'Sæból farmer and brother of Guðni and Una'),
  una: person('Una', 'Systir Guðna og Munda á Sæbóli', 'Guðni and Mundi’s sister at Sæból'),
  halli: person('Halli í Hrauni', 'Bróðir Gauju í Hrauni', 'Gauja’s brother at Hraun'),
  gauja: person('Gauja', 'Systir Halla í Hrauni', 'Halli’s sister at Hraun'),
  gummi: person('Gummi í Ástúni', 'Vélvirki í Ástúni', 'Mechanic at Ástún'),
}

export type StoryId = 'sheep' | 'mow' | 'rake' | 'bale' | 'wrap' | 'rubbish' | 'feed' | 'bonfire' | 'snowmobile' | 'rally'
export type StoryPerson = keyof typeof storyCast
export type StorySpeaker = Exclude<StoryPerson,'aron'|'joi'>
/** cue: its recording, when it is not the one its place in the chapter names. */
export type StoryLine = {readonly speaker:StorySpeaker, readonly text:string, readonly cue?:string}
export type StoryStep = {readonly label:string, readonly line:StoryLine}
export interface StoryChapter {
  readonly id:StoryId
  readonly title:string
  /** The name on the strip, for a title of more than three words. */
  readonly strip?:string
  readonly car:Car['id']
  readonly light:SkyLight
  readonly winter:boolean
  readonly intro:readonly StoryLine[]
  readonly steps:readonly StoryStep[]
  readonly outro:readonly StoryLine[]
  /** The ending when the page is the next step of the story, where it differs. */
  readonly trailOutro?:readonly StoryLine[]
  readonly reward:string
}

// Keep both readings together. Getters also retranslate a chapter left open
// across a language change without disturbing its route or its save key.
function say(speaker:StorySpeaker, is:string, en:string, cue?:string):StoryLine {
  return {speaker, get text() { return tr(en,is) }, ...(cue?{cue}:{})}
}
function step(is:string, en:string, line:StoryLine):StoryStep {
  return {get label() { return tr(en,is) },line}
}

export const storyBook:readonly StoryChapter[] = [
  {
    id:'sheep', car:'cx30', light:'day', winter:false,
    get title() { return tr('Where’s the finish?', 'Hvar er markið?') },
    intro:[
      say('arelia', 'Í ár keppum við aftur, Aron Máni. Hvar á markið að vera?', 'This year we race again, Aron Máni. Where shall the finish be?'),
      say('kristjan', 'Jói, sjáðu hvert hann bendir! Kindurnar vilja keppa líka.', 'Jói, look where he’s pointing! The sheep want to race too!'),
    ],
    steps:[
      step('Sæktu kindurnar þrjár', 'Round up all three sheep',
        say('arelia', 'Kolla þekkir þig, Aron Máni. Kallið þið á hana!', 'Kolla knows you, Aron Máni. Give her a call, you two!')),
      step('Heim í rétt með Kollu og hinar tvær!', 'Guide Kolla and the others to the pen!',
        say('kristjan', 'Hægt að réttinni, strákar. Við bíðum eftir þeirri síðustu.', 'Easy does it, boys. Let’s wait for the last one by the pen.')),
    ],
    outro:[
      say('kristjan', 'Allar þrjár í mark! Þið eruð nú meira liðið!', 'All three across the line! What a team you two make!'),
      say('arelia', 'Hér er akstursbókin þín. Eigum við að teikna Kollu á fyrstu síðu?', 'Here’s your driving log. Shall we draw Kolla on the first page?'),
    ],
    get reward() { return tr('Kolla the sheep', 'Kolla kind') },
  },
  {
    id:'mow', car:'massey', light:'day', winter:false,
    get title() { return tr('Haymaking at Brekka', 'Sláttur á Brekku') },
    intro:[
      say('arelia', 'Aron Máni, sjáðu hvað túnið er orðið loðið!', 'Aron Máni, look how tall the grass has grown!'),
      say('kristjan', 'Sjáið þið rauða Masseyinn? Nú sláum við túnið!', 'See the red Massey? Let’s mow the hayfield!'),
    ],
    steps:[
      step('Sláðu túnið!', 'Mow the hayfield!',
        say('kristjan', 'Hvar byrjum við, Aron? Einn skára í einu.', 'Where shall we start, Aron? One swathe at a time.')),
      step('Aftur að hlöðunni!', 'Back to the barn!',
        say('arelia', 'Leggið við hlöðuna. Mig langar að sjá skárana ykkar.', 'Park by the barn. I want to see your swathes.')),
    ],
    outro:[
      say('arelia', 'Jói, manstu hvað pabbi þinn sló alltaf skakkt?', 'Jói, remember how crooked your dad’s stripes used to be?'),
      say('kristjan', 'Já, en bíddu bara. Ég er fjarska góður að raka.', 'I know! Just you wait, though. I’m very good at raking.'),
    ],
    get reward() { return tr('Blade of grass', 'Grasstrá') },
  },
  {
    id:'rake', car:'massey', light:'day', winter:false,
    get title() { return tr('A road made of hay', 'Vegur úr heyi') },
    get strip() { return tr('The hay road', 'Vegur úr heyi') },
    intro:[
      say('kristjan', 'Þarna kemur Guðni frá Sæbóli. Við rökuðum alltaf saman.', 'Here comes Guðni from Sæból. We used to rake together.'),
      say('gudni', 'Sjáðu, Aron Máni. Við rökuðum heyinu í langa garða, svona.', 'Look, Aron Máni. We’d rake the hay into long rows like this.'),
    ],
    steps:[
      step('Rakaðu heyinu í þrjá garða', 'Rake the hay into three rows',
        say('gudni', 'Sjáðu, Aron, þið eruð að leggja veg úr heyi.', 'Look, Aron! You two are building a road out of hay!')),
      step('Heim að hlöðunni á Brekku!', 'Back to the barn at Brekka!',
        say('kristjan', 'Sjáið þið græna þakið á Brekku? Heim að hlöðunni!', 'See the green roof at Brekka? Back to the barn!')),
    ],
    outro:[
      say('gudni', 'Aron, ætlarðu að leyfa Munda bróður mínum að rúlla upp veginum?', 'Aron, will you let my brother Mundi roll up your road?'),
    ],
    // He gives the reason for the race that follows, and says it once.
    trailOutro:[
      say('gudni', 'Vegur úr heyi! Prófum hann áður en Mundi rúllar honum upp!', 'A road made of hay! Let’s race on it before Mundi rolls it up!', 's03-mid-2'),
    ],
    get reward() { return tr('Twist of hay', 'Heyvisk') },
  },
  {
    id:'bale', car:'massey-rod', light:'sunset', winter:false,
    get title() { return tr('Wheels for Kolla', 'Hjól handa Kollu') },
    intro:[
      say('mundi', 'Jæja, hvar er þessi vegur sem ég má ekki rúlla upp?', 'Now, where’s this road I’m not allowed to roll up?'),
    ],
    steps:[
      step('Rúllaðu upp görðunum þremur', 'Roll up the three rows of hay',
        say('mundi', 'Byrjið á fyrsta garðinum. Aron, sjáðu hvað kemur út!', 'Start with the first row. Aron, look what comes out!')),
      step('Að hlöðunni í pönnukökur!', 'To the barn for pancakes!',
        say('mundi', 'Una systir mín bíður við hlöðuna með pönnukökur.', 'My sister Una’s waiting by the barn with pancakes.')),
    ],
    outro:[
      say('mundi', 'Þrjú hjól handa Kollu, Aron! Eitt í viðbót og þá á hún bíl.', 'Three wheels for Kolla, Aron! One more and she’s got a car!'),
      say('una', 'Ætli hún éti ekki dekkin? Fáðu þér pönnuköku á meðan.', 'Won’t she eat the tyres? Here, have a pancake.'),
    ],
    get reward() { return tr('Rolled pancake', 'Upprúlluð pönnukaka') },
  },
  {
    id:'wrap', car:'massey-rally', light:'sunset', winter:false,
    get title() { return tr('Parcels for winter', 'Vetrarpakkar') },
    intro:[
      say('brodir', 'Gummi kom með varahlut úr Ástúni. Pökkunarvélin er klár!', 'Gummi brought a spare part from Ástún. The wrapper’s ready!'),
      say('una', 'Aron Máni, nú fá kindurnar jólapakka!', 'Aron Máni, the sheep are getting Christmas presents!'),
    ],
    steps:[
      step('Pakkaðu inn þremur heyrúllum', 'Wrap up three bales of hay',
        say('brodir', 'Teldu hringina með mér, Aron Máni. Einn …', 'Count the turns with me, Aron Máni. One…')),
      step('Með pakkana að hlöðunni!', 'Take the parcels to the barn!',
        say('una', 'Staflið við hlöðuna. Aron, hver er pakkinn hennar Kollu?', 'Stack them by the barn. Aron, which one is Kolla’s?')),
    ],
    outro:[
      say('una', 'Þú teiknaðir slaufu í bókina! Þá finnurðu pakkann í vetur.', 'You drew a bow in your book! Now you’ll find her present in winter.'),
    ],
    get reward() { return tr('A bow for Kolla', 'Slaufa handa Kollu') },
  },
  {
    id:'rubbish', car:'rover', light:'day', winter:false,
    get title() { return tr('The spare wheel', 'Varadekkið') },
    intro:[
      say('betty', 'Jói minn, ég tíndi rusl í Sæbólsvík. Má ég fá ykkur lánaða?', 'Jói, I picked up litter at Sæbólsvík. Can I borrow you two?'),
      say('betty', 'Þið megið taka bílinn minn. Aron, hvað sérðu aftan á honum?', 'Take my car. Aron, what can you see on the back?'),
    ],
    steps:[
      step('Sæktu pokana í Sæbólsvík', 'Pick up the bags at Sæbólsvík',
        say('betty', 'Fjórða hjólið hennar Kollu? Æ, Aron, þetta er varadekkið mitt!', 'Kolla’s fourth wheel? Oh, Aron, that’s my spare!')),
      step('Með pokana í flokkunargáminn!', 'Take the bags to the sorting skip!',
        say('betty', 'Losið pokana í gáminn. Aron, teldu þá með mér.', 'Empty the bags into the skip. Aron, count them with me.')),
    ],
    outro:[
      say('betty', 'Aron, ertu að benda á Sæból? Viltu hafa markið hjá mér?', 'Aron, are you pointing at Sæból? Want the finish line at my place?'),
      say('betty', 'Já, ég verð hér. Líka þegar snjóar.', 'Yes, I’ll be here. Even when it snows.'),
    ],
    get reward() { return tr('A pale shell', 'Ljós skel') },
  },
  {
    id:'feed', car:'massey', light:'day', winter:true,
    get title() { return tr('Kolla’s present', 'Pakkinn hennar Kollu') },
    intro:[
      say('una', 'Aron Máni, allt er á kafi í snjó. Hvar er pakkinn hennar Kollu?', 'Aron Máni, everything’s buried in snow. Where’s Kolla’s present?'),
      say('una', 'Flettu í bókinni. Manstu eftir slaufunni?', 'Have a look in your book. Remember the bow?'),
    ],
    steps:[
      step('Sæktu heyið hennar Kollu við hlöðuna', 'Pick up Kolla’s hay by the barn',
        say('mundi', 'Heyið hennar Kollu er við hlöðuna!', 'Kolla’s hay is by the barn!')),
      step('Fylltu allar þrjár jöturnar', 'Fill all three hay racks',
        say('una', 'Aron, sérðu svörtu kindina? Kolla er fyrst í matinn!', 'Aron, see the black sheep? Kolla’s first in line for dinner!')),
      // The page that ends the round. Una has said it all by now.
      step('Gefðu Kollu úr hendinni', 'Feed Kolla from your hand',
        say('una', 'Aron, sérðu svörtu kindina? Kolla er fyrst í matinn!', 'Aron, see the black sheep? Kolla’s first in line for dinner!')),
    ],
    outro:[
      say('mundi', 'Kolla sagði takk. Ég heyrði það.', 'Kolla said thank you. I heard her.'),
      say('una', 'Hvað heyrðir þú, Aron? Mér heyrðist hún segja me-e-eira!', 'What did you hear, Aron? I thought she said mo-o-ore!'),
    ],
    get reward() { return tr('A tuft of wool', 'Ullarlagður') },
  },
  {
    id:'bonfire', car:'legacy03', light:'aurora', winter:true,
    get title() { return tr('Cocoa under the stars', 'Kakó undir stjörnum') },
    get strip() { return tr('Cocoa and stars', 'Kakó undir stjörnum') },
    intro:[
      say('sigurvins', 'Jói, ég kom með gítarinn. Komið þið með viðinn á brennuna?', 'Jói, I brought my guitar. Can you bring the wood for the bonfire?'),
      say('arelia', 'Bara hreint timbur, Jói. Við fullorðna fólkið sjáum um eldinn.', 'Just clean wood, Jói. We grown-ups will look after the fire.'),
    ],
    steps:[
      step('Sæktu tvö búnt af hreinu timbri', 'Pick up two bundles of clean wood',
        say('arelia', 'Aron, sérðu bæði búntin við Samkomuhúsið?', 'Aron, can you spot both bundles by Samkomuhúsið?')),
      step('Með timbrið til fullorðna fólksins!', 'Take the wood to the grown-ups!',
        say('sigurvins', 'Takk fyrir, vinur. Veldu nú lag, Aron Máni!', 'Thanks, my friend. Pick a song, Aron Máni!')),
      step('Á útsýnisstaðinn í kakó!', 'To the lookout for cocoa!',
        say('arelia', 'Hér er gott að horfa, langt frá eldinum. Kakóið er tilbúið!', 'We can watch from here, well back from the fire. Cocoa’s ready!')),
    ],
    outro:[
      say('sigurvins', 'Lagið hennar Kollu? Það kann ég. Me-e-e!', 'Kolla’s song? I know that one! Baa-aa-aa!'),
    ],
    get reward() { return tr('A cocoa moustache', 'Kakóskegg') },
  },
  {
    id:'snowmobile', car:'motorbike', light:'day', winter:true,
    get title() { return tr('Tracks in the snow', 'För í snjónum') },
    get strip() { return tr('Snow tracks', 'För í snjónum') },
    intro:[
      say('halli', 'Gauja systir mín gerði braut hér í Hrauni. Vantar ykkur hjól?', 'My sister Gauja made a course here at Hraun. Need some wheels?'),
      say('gummi', 'Ég var að yfirfara sleðann. Hann kemst alveg af án þeirra!', 'I just checked the snowmobile. It does fine without wheels!'),
    ],
    steps:[
      step('Þræddu öll fimm snjóhliðin', 'Ride through all five snow gates',
        say('gauja', 'Hjálmana á! Sjáið þið öll fimm hliðin í snjónum?', 'Helmets on! Can you see all five gates in the snow?')),
      step('Aftur til Gauju í Hrauni!', 'Back to Gauja at Hraun!',
        say('gauja', 'Komið aftur til mín. Ég þarf að sýna ykkur svolítið.', 'Come back this way. I’ve got something to show you.')),
    ],
    outro:[
      say('gauja', 'Hér er fáni fyrir keppnina. Hver á að ræsa ykkur?', 'Here’s a flag for the race. Who’s going to start you off?'),
      say('gauja', 'Þú, Aron Máni? Þá getur Bettý veifað í markinu!', 'You, Aron Máni? Then Bettý can wave at the finish!'),
    ],
    get reward() { return tr('Gauja’s flag', 'Fáninn hennar Gauju') },
  },
  {
    id:'rally', car:'cx30', light:'sunset', winter:true,
    get title() { return tr('Everyone’s waiting', 'Þar sem allir bíða') },
    get strip() { return tr('Everyone’s waiting', 'Allir bíða') },
    intro:[
      say('betty', 'Ég er með fánann á Sæbóli. Eruð þið tilbúnir við brúna?', 'I’ve got the flag here at Sæból. Are you ready by the bridge?'),
      say('gauja', 'Munið þið hvað við ákváðum? Aron Máni, þú ræsir!', 'Remember what we agreed? Aron Máni, you start the race!'),
    ],
    steps:[
      step('Gegnum sjö hlið!', 'Race through seven gates!',
        say('gudni', 'Þarna er Áin! Þessi vegur er víst ekki úr heyi, Aron.', 'There’s Áin! No rolling up this road, Aron. It isn’t made of hay!')),
      step('Í mark hjá Bettý á Sæbóli!', 'To Bettý’s flag at Sæból!',
        say('betty', 'Sjáið þið fánann minn? Hér bíðum við öll eftir ykkur!', 'Can you see my flag? We’re all here waiting for you!')),
    ],
    outro:[
      say('arelia', 'Aron Máni, nú sé ég hvar markið er. Þar sem allir bíða!', 'Aron Máni, now I see where the finish is. Where everyone’s waiting!'),
      say('arelia', 'Sjáðu, Jói. Á síðustu síðunni teiknaði hann ykkur tvo.', 'Look, Jói. On the very last page he drew the two of you.'),
    ],
    get reward() { return tr('Grandpa and me', 'Við afi') },
  },
]

/** The page as the story plays it. From the map it keeps its own ending. */
export const onTrailPage=(chapter:StoryChapter):StoryChapter=>
  chapter.trailOutro?Object.create(chapter,{outro:{value:chapter.trailOutro,enumerable:true}}) as StoryChapter:chapter
