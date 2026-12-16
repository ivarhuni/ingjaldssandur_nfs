import { group, ink, line, oval, path, shape } from './driver-ink'

// Enamel illustrations for the cup shelf. Use local paths throughout so the
// same pin can appear in the grid and the selected cup at the same time.
const gold='#ffcb1d', red='#ff4632', white='#fffef5'
const glint=(x:number,y:number,r:number,colour=white)=>
  group(`translate(${x} ${y}) scale(${r/10})`,path(colour,'M0-12Q1-2 10 0Q1 2 0 12Q-1 2-10 0Q-1-2 0-12'))

function takeoff() {
  const farWing=shape(gold,'M54 47L24 25Q19 21 24 18L37 14Q42 13 47 16L72 34Z')+
    path('#ffef89','M31 18L38 16Q41 15 46 18L66 32Z')+
    path(red,'M26 25L46 18L52 22L32 29Z')
  const cabin=shape('#35daff','M36 51C35 30 57 18 72 32L70 44Z')+
    path('#187aba','M39 47L61 28L69 34L56 46Z')+
    line(ink,'M52 28Q58 31 60 43',3)+line(white,'M42 39Q45 33 49 32',3)
  const body=shape(gold,'M17 71L7 49Q6 46 10 45L16 43Q20 42 23 45L31 54Q52 37 74 30C91 25 104 47 89 60Q73 74 23 76Z',4)+
    path('#ff9210','M22 72Q71 65 84 42L92 51Q90 67 45 72Z')+
    path(red,'M22 66Q57 45 80 41L83 49Q64 53 22 66ZM10 48L17 45L21 48L12 52Z')+
    line('#fff6b0','M34 55Q55 39 72 34',3)+
    shape(gold,'M30 63L10 71Q4 75 12 78L29 73Q35 71 30 63Z',2.6)+
    path('#ef7c14','M11 76L30 67Q32 70 28 72L13 76Z')
  const wing=shape(gold,'M49 62Q52 56 67 53Q75 52 73 59L50 96Q48 100 40 100L23 98Q18 96 22 91Z',3.8)+
    path('#f7830b','M29 96L45 94L71 57L49 94Q47 99 38 98Z')+
    path(red,'M28 87L35 80L56 82L51 90Z')+
    path('#fff089','M40 77L54 61L65 57L47 77Z')+line(white,'M26 92L44 73',2.8)
  const prop=shape(red,'M74 30C94 21 108 52 89 61Q90 41 74 30Z',3)+
    line('#ffc4a0','M81 31Q86 30 90 35',2.8)+
    shape('#c1daef','M97 44C69 13 90-10 98 40C128 72 104 93 97 44Z',3)+
    path(white,'M94 36Q83 19 88 16ZM104 53Q113 63 109 69Z')+
    oval(ink,98,42,9,10)+oval('#ff9114',98,42,6,7)+oval('#fff8b7',97,39,3)+
    line('#a4f6ff','M96 10Q108 15 110 30M95 73Q86 69 85 62',3)
  return line('#a4f6ff','M6 86L16 83M57 98L65 94',3)+farWing+cabin+body+wing+prop
}

function fair() {
  const bunting=shape('#31dbdc','M6 8L24 13L11 31ZM114 8L96 13L109 31Z',3)+
    shape(gold,'M24 13L43 17L29 32ZM96 13L77 17L91 32Z',3)+
    line('#fff6ca','M5 7Q60 26 115 7',3)
  const leaves=shape('#6de44f','M52 90Q17 106 8 66Q30 66 52 90ZM68 90Q104 106 112 66Q90 66 68 90Z')+
    path('#139e60','M15 73L49 88Q25 98 15 73ZM105 73L71 88Q95 98 105 73Z')+
    line('#bafe5f','M15 72L28 84M105 72L92 84',2.5)
  const petals=Array.from({length:6},(_,i)=>group(`rotate(${60*i} 60 55)`,
    shape('#ff7fb7','M50 48C41 39 32 11 53 9Q60 4 67 9C88 11 79 39 70 48Z',3.3)+
    path('#fff8ee','M44 24Q45 11 54 11Q60 7 66 11Q78 12 76 28Q71 23 65 28Q58 20 52 30Z')+
    path('#f53e83','M49 33L57 38L59 27L63 39L72 32L68 46L52 46Z')+
    line('#ffbdd8','M48 21Q49 16 53 15',3))).join('')
  const sun=oval(ink,60,55,24)+oval('#ff9116',60,55,20.5)+oval('#ffda29',60,52,18.5,17)+
    path('#fff5a6','M43 48Q52 28 71 40Q56 38 43 48Z')+
    oval('#ff7041',47,58,3.5,2.4)+oval('#ff7041',73,58,3.5,2.4)+
    line(ink,'M50 54Q53 47 56 54M64 54Q67 47 70 54M56 60Q60 65 64 60',2.9)
  return bunting+leaves+group('translate(7.8 9.8) scale(.87)',petals+sun)
}

function shell() {
  const fan=shape('#ff8864','M32 72C6 64 0 37 19 33Q19 13 39 18C44 2 74 2 81 18Q101 13 101 33C120 37 114 64 88 72Z',4)+
    path('#ffc288','M11 49Q11 35 22 36Q21 17 41 21Q49 0 74 14Q51 9 43 26Q25 21 27 40Q16 37 11 49Z')+
    path('#f54d56','M14 50Q25 43 39 54L31 34Q44 36 51 49Q54 21 66 20L70 49Q81 27 92 29L84 54Q99 40 107 44L90 73L35 74Z')+
    path('#b4225c','M16 55Q29 55 44 66L25 43Q45 50 59 62Q78 46 98 43L84 59L106 53L86 74L34 73Z')+
    path('#bc2445','M39 20Q48 25 53 55Q44 32 39 20ZM81 20Q71 26 67 54Q76 32 81 20ZM20 35Q32 39 43 55ZM100 35Q88 39 77 55Z')+
    line('#ffe5ae','M48 19Q52 13 60 13M87 23Q94 23 95 30M22 49L29 54',3.6)
  const pearl=oval('#7a1d56',60,60,24)+oval('#bda7ff',60,59,21.5)+oval('#dcfbff',58,55,18)+
    path('#acf2ff','M44 55Q64 52 74 43Q83 54 71 65Q55 73 44 55Z')+
    path('#6aceff','M41 62Q58 78 80 52Q77 79 55 78Z')+
    oval(white,53,49,6)+oval(white,66,46,2.5)+oval(white,69,62,3)
  const lip=shape('#ff6951','M12 61C24 56 30 69 41 68Q50 66 60 72Q70 66 79 68C90 69 96 56 108 61Q104 81 83 87Q78 99 60 99Q42 99 37 87Q16 81 12 61Z',3.8)+
    path('#cc2353','M19 72Q31 82 46 80L41 73Q60 83 79 73L74 80Q87 83 102 72L81 86Q74 98 59 97Q46 97 38 85Z')+
    path('#ff9c72','M34 77L42 80L50 91ZM48 76L57 79L60 95ZM71 78L78 75L65 93Z')+
    line('#ffdfaa','M18 64Q29 71 39 71Q50 70 60 75Q70 70 80 71Q90 71 102 64',3.5)
  return fan+pearl+lip+glint(78,39,10)+glint(103,15,6,'#8cfff8')
}

function bridge() {
  const river=shape('#19dedb','M8 71Q14 62 32 70Q37 60 52 66Q64 72 77 66Q87 60 97 70L112 74Q109 89 95 89Q88 100 66 96Q52 106 33 94Q17 94 8 71Z')+
    path('#0787d8','M13 77Q27 87 42 82Q55 96 79 85Q92 88 107 78Q102 89 93 87Q85 98 65 93Q50 104 34 92Q19 91 13 77Z')+
    line(white,'M30 79Q39 76 49 80T70 80M44 91Q55 95 66 90M79 73L90 74',3.5)
  const arch=shape('#b02132','M11 49Q58 5 109 49L106 74L87 77C83 37 38 39 35 77L14 73Z',3.8)+
    path(red,'M13 50Q59 9 107 50L104 63L93 65C82 25 35 30 26 64L15 63Z')+
    path('#ff9d53','M23 58Q51 14 89 48Q49 24 23 58Z')+
    shape('#ffdea2','M8 61L32 64L30 78L9 76ZM112 61L88 64L90 78L111 76Z',3.2)+
    path('#c97f5d','M10 70L29 73L29 77L10 74ZM110 70L91 73L91 77L110 74Z')
  const rails='M12 48V31M34 36V20M60 30V13M86 36V20M108 48V31'
  const rail=line(ink,rails,9)+line('#ff733c',rails,4)+
    line(ink,'M8 32Q60-5 112 32',9)+line('#ffbe41','M8 32Q60-5 112 32',5)+
    line('#fff2aa','M12 28Q50 4 87 18',2.5)
  const deck='M8 49Q60 11 112 49'
  return river+arch+rail+line(ink,deck,12)+line(red,deck,7)+line('#ffe698','M8 47Q60 9 112 47',3)+
    line('#bffeff','M9 83Q19 77 30 84M76 85Q95 76 110 83',4)+glint(78,69,5)
}

function posts() {
  const bend=shape('#e9b177','M23 79Q53 52 108 55L112 65Q81 69 69 100Q49 100 23 79Z',4)+
    path('#ad5b3e','M28 80Q58 56 107 57Q53 64 44 91ZM54 95Q70 69 108 64Q77 73 68 98Z')+
    path('#fff2ae','M42 85Q61 64 96 61Q65 69 49 90Z')+
    line('#9f573b','M59 84L62 82M47 95L49 95M73 72L76 71',2.5)
  const arrows=group('rotate(-8 77 35)',
    shape('#bdd5e5','M73 48H81V63H73Z',3)+
    shape(gold,'M52 16H102Q108 16 108 22V47Q108 53 102 53H52Q46 53 46 47V22Q46 16 52 16Z',4)+
    path('#ff8207','M48 45L106 28V48Q106 51 102 51H52Q48 51 48 45Z')+
    path(ink,'M55 22H68L79 34L68 47H55L66 34ZM77 22H90L101 34L90 47H77L88 34Z')+
    line('#fffabf','M51 28V21H76',2.7))
  const post=group('rotate(-11 30 54)',
    shape('#ffb40a','M19 13L32 9L43 12L43 91L32 96L19 93Z',4)+
    path('#ffde30','M21 15L32 11V92L21 91Z')+
    path('#eb7413','M36 13L41 14V90L35 92Z')+
    path(ink,'M20 20L32 17L43 20V47L32 45L20 49Z')+
    path('#92deff','M24 26L32 24L38 26V40L32 38L24 41Z')+
    path(white,'M24 26L32 24V35L24 41Z')+
    line('#fff7a1','M24 52V78M24 16L29 14',3.5))
  return bend+arrows+post+
    shape('#69df47','M13 91L8 78Q16 79 20 85L18 70Q27 74 31 90L43 82L41 94L52 94Q47 103 30 100Q18 100 13 91Z',3)+
    path('#209867','M15 90L25 94L24 84L32 96L39 90L38 97L44 96Q29 104 15 90Z')+
    glint(17,26,9)
}

function ruins() {
  const stones=shape('#96adbf','M13 83L16 43L37 24L70 30L72 48L81 51L86 43L102 46L109 85L58 92Z',4)+
    path('#54628b','M56 35L69 36L72 52L94 55L103 51L107 83L55 90Z')+
    path('#c6d6ce','M19 49L41 48L32 58L18 62ZM48 65L63 62L61 76L48 76ZM82 54L97 50L98 61L83 63ZM73 69L86 68L86 79L69 81Z')+
    line('#333e5c','M16 62L33 59M23 62L24 76M16 74L35 73M57 49L59 60L48 64M60 60L70 61L72 53M52 76L69 73L69 61M71 67L89 65L91 54M80 66L81 80M89 65L104 62M96 64L98 80',3)+
    shape(ink,'M31 84L32 51L49 48L51 85Z')+
    path('#344463','M34 53L47 50L47 57L39 59L37 80H33Z')+
    shape('#d8dfd2','M24 43L54 39L58 50L25 54Z',3)+
    path('#fffddd','M26 45L53 41L54 44L27 49Z')
  const turf=shape('#75db36','M8 48Q8 36 17 34Q18 24 30 23L26 16Q36 16 40 21Q42 12 52 10L50 20Q61 16 66 26Q82 26 76 43Q67 48 65 39Q61 48 55 41Q46 45 40 39Q35 49 29 43Q25 52 18 46Q10 54 8 48Z')+
    path('#269557','M10 46Q18 39 24 41Q28 35 32 38Q36 29 44 35Q47 31 55 35Q63 28 72 37L75 32Q79 46 69 42L66 35Q61 47 55 39L50 40L39 37Q33 46 28 40Q24 50 18 44Z')+
    path('#dfff5b','M16 37Q22 24 34 26L31 21L42 26L47 18L45 25Q55 20 62 28Q37 24 29 34L28 30Z')+
    shape('#9de93d','M80 51Q79 41 89 41L88 33L96 38L105 32L102 41Q112 44 108 51Q104 54 100 50Q94 56 88 51Q83 56 80 51Z',3)
  const bank=shape('#41c863','M7 89Q10 77 19 78L17 69L27 79Q36 76 43 87Q53 80 69 84L66 73L77 81Q83 71 91 77L101 68L100 78Q113 77 114 87Q105 96 86 95Q67 106 37 97Q17 99 7 89Z')+
    path('#167d61','M11 89Q26 93 34 89Q50 97 60 92Q70 99 81 87Q94 91 110 85Q106 94 85 93Q67 104 36 95Q21 97 11 89Z')+
    path('#b8f64d','M12 86L19 81L23 85L21 77L27 83L32 81L40 88L25 86ZM53 87L70 87L69 79L77 85L88 78L82 85L94 82L79 89L65 89Z')+
    oval('#ffbb1a',84,82,5)+oval(white,82,80,2.5)+oval('#fff7a6',96,86,3)
  return stones+turf+bank
}

function lights() {
  const sky=shape('#4d54d8','M7 22C41 47 47 4 72 10L74 31Q87 41 112 12L102 57Q86 81 60 68L49 51Q36 77 13 68Z',3.8)+
    path('#09bede','M9 28Q25 47 42 32L52 22L53 37L64 14L71 12L72 35Q93 41 109 19L102 54Q88 75 67 64L49 46Q34 72 14 62Z')+
    path('#43ffbe','M11 40L21 51L25 35L33 48L45 29L46 43Q55 36 60 23L61 53Q73 67 84 48L91 37L89 53L103 32L100 56Q81 75 63 59L50 44Q29 69 14 57Z')+
    line('#caffe7','M14 55Q29 65 46 46M66 60Q82 72 100 53',3.5)
  const lantern=group('rotate(9 56 66)',
    line(ink,'M45 40C31 12 78 12 67 40',10)+line('#91eafa','M45 40C31 12 78 12 67 40',4)+
    shape('#ffad16','M31 48L81 48L76 89H37Z',4)+
    path('#ffe042','M35 52H75L70 76L41 82Z')+
    path('#fffaae','M36 54H58L39 69Z')+
    line('#a75020','M42 52L46 86M71 52L67 86',3)+
    shape('#1683a9','M27 50Q28 44 40 40L44 34H68L72 40Q84 43 85 50Z')+
    path('#43dfde','M35 47L48 40L49 36H60L58 41L75 47Z')+
    line(white,'M42 44L54 40',2.6)+
    shape('#186eb0','M37 85H76L83 92L80 98H32L29 92Z')+
    path('#3be8eb','M38 87H74L79 92H33Z')+
    line(white,'M37 90H51',2.6)+
    glint(56,68,15))
  return sky+lantern+glint(23,15,8,'#fff9ae')+glint(92,24,6)+glint(93,79,11,'#9dfff0')+glint(17,82,5)
}

function peaks() {
  const sun=oval(ink,35,47,28)+oval('#ff9324',35,47,24.5)+oval('#ffda26',35,43,21)+
    line('#fff7b3','M17 41Q22 26 38 27',4)
  const pennant=line(ink,'M66 35V8',7)+line(white,'M66 35V8',3)+
    shape('#ff3834','M68 8Q81 4 92 10Q96 13 104 10L99 18L103 26Q95 29 88 25Q80 19 68 24Z',3)+
    path('#bd1548','M70 18Q81 14 91 21Q97 24 99 21L101 25Q96 27 88 22Q81 18 70 22Z')+
    line('#ffbc7a','M72 10Q79 8 85 10',2.8)
  const mountain=shape('#1e72c4','M5 83L30 46L40 54L63 29Q66 25 70 31L86 57L95 50L115 86L89 94L63 101L30 95Z',4)+
    path('#31cbe2','M8 82L31 49L41 58L65 30L53 67L61 62L36 94Z')+
    path('#364690','M66 32L85 59L97 84L91 79L94 90L64 99L72 82L59 87L71 66L62 71Z')+
    path('#168ac3','M9 82L31 51L27 72L43 62L29 82L36 79L31 91Z')+
    path('#72f2fa','M38 76L59 45L48 73L54 71L31 91ZM80 78L95 54L90 74L98 69L85 87Z')+
    path('#89c6ff','M65 30L70 34L84 57L74 53L75 66L66 59L63 71L56 61L44 72L46 57Z')+
    path(white,'M34 67L64 31Q66 28 69 32L80 51L72 47L72 56L63 50L59 62L55 55ZM14 73L31 49L39 57L34 63L30 59L27 68L24 65ZM82 67L95 53L106 73L96 65L94 70L91 62Z')+
    path('#aaf6ff','M68 94L78 79L76 89L91 80L87 89L104 82L98 89ZM21 85L27 80L25 86L36 83L31 90Z')+
    path(white,'M37 94L55 79L52 86L68 78L58 89L70 85L63 99Z')
  return sun+pennant+mountain+glint(16,22,6)+glint(104,40,5,'#99f5ff')
}

const pins:Record<string,string>={
  takeoff:takeoff(), fair:fair(), shell:shell(), bridge:bridge(),
  posts:posts(), ruins:ruins(), lights:lights(), peaks:peaks(),
}

export function cupArt(id:string):string {
  const art=Object.hasOwn(pins,id)?pins[id]:pins.takeoff
  return `<svg viewBox="0 0 120 108" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
}
