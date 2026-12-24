import { driverPortrait } from './driver-art'
import { cream, face, group, ink, line, oval, part, path, peach, rim, rose, ruddy, shape, torso } from './driver-ink'
import type { StoryPerson } from './story-book'

// Four original story cameos share the driver's 240-unit canvas. Keep
// Kristján's drawing separate from both of the racing roster's namesakes.
function kristjan() {
  const flannel=torso(ruddy,'#bf513e','#702735',true)+
    line('#f3ab55','M24 200L224 215M18 222L233 237M58 181L51 241M89 181L81 240M179 185L174 240M204 192L200 240',4)+
    shape('#326769','M40 179L78 166L101 188L124 232L150 179L181 168L216 193L198 244H41Z')+
    path('#173147','M47 188L93 210L103 241H56ZM199 191L147 219L139 242H192Z')+
    line(rim,'M68 178L85 190M177 170L204 188',3)
  const cap=shape('#728395','M56 105Q40 68 72 40Q96 12 147 31L171 49L177 91L160 65L90 76L80 96L78 120Z')+
    path('#e1ded0','M57 94L58 77L68 87L68 68L78 79L74 98L66 94L73 103Z')+
    shape('#216053','M48 85Q41 42 72 23Q122-3 165 29L185 66L94 73Z',4)+
    path('#408475','M68 66Q94 29 135 24Q94 10 62 44L55 75Z')+
    line('#8db99f','M87 68Q96 31 126 19',3)+
    shape('#17404b','M73 76Q122 54 181 58L214 72Q193 86 160 80L128 74L85 83Z')+
    line('#81baa0','M112 69Q172 58 199 71',3)+
    path(cream,'M122 51L136 27L155 51H146L136 39L130 51Z')
  const moustache=shape('#afb8bf','M133 131Q115 122 96 147L119 142L132 137L151 144L159 143Q151 127 133 131Z',2.5)+
    path('#fff6e7','M104 142Q116 130 130 132L113 137L115 134ZM136 133Q148 129 155 141Z')
  return flannel+group('rotate(-3 120 115)',part('head',
    face({skin:ruddy,jaw:'square',brow:'#69687a',iris:'#7eaba0',mood:'gentle',expression:'smile',nose:'round',age:3})+
    part('cap',cap)+part('tash',moustache)))
}

function arelia() {
  const shawl=torso(rose,'#53426d','#302649')+
    shape('#908ebd','M58 154L92 166L131 201L166 160L195 184L163 214L131 231L97 221L30 184Z')+
    path('#56568b','M49 172L126 212L168 182L184 181L163 208L128 226L87 205Z')+
    line(cream,'M58 190L82 187L92 206L118 201L133 217L149 198L165 199L175 184',4)+
    oval(ink,130,212,11)+oval('#efbd68',130,211,8)+oval('#145666',130,211,5)
  const hair=shape('#dce4e9','M55 113Q21 105 39 81Q21 54 53 42Q54 20 86 24Q110-2 137 21Q171 12 182 43Q209 50 190 82L177 99Q162 87 158 60Q134 78 104 71L82 88L77 110Q64 97 55 113Z',4)+
    path('#96a6bc','M44 107L39 86L49 89Q50 61 92 55L84 65Q121 41 149 50L130 56L151 56L94 70L90 67L80 83L75 99L62 96ZM164 58Q185 67 184 46L193 66L183 80L178 73L178 89Z')+
    path('#fff9e9','M44 73Q35 52 63 46Q61 30 88 30Q112 7 137 28Q161 14 179 44Q160 31 146 38Q124 25 110 39Q90 34 74 48Q55 50 44 73Z')+
    line('#8188a1','M54 73Q63 57 81 57M99 49Q111 34 132 42M146 35Q161 32 170 44',2.5)
  const glasses=line('#1b4253','M71 104L89 103Q109 98 126 103C126 130 87 123 89 103M126 107L140 106Q152 99 173 102C172 124 140 125 140 106',4)+
    line(rim,'M93 105L101 103M148 106L154 104',2.6)+oval(ink,68,132,6)+oval('#ffd574',68,132,4)
  return shawl+group('rotate(4 122 100)',part('head',
    face({skin:rose,jaw:'round',brow:'#5d6574',iris:'#457982',mood:'gentle',expression:'woman',nose:'fine',age:3,lashes:true})+
    hair+part('specs',glasses)))
}

function una() {
  const wool=torso(peach,'#eed6ad','#b87c65')+
    line('#2e6864','M22 216L72 239L90 213L123 236L153 216L181 235L208 211L228 219',7)+
    shape('#db5939','M63 154L169 149L189 176L149 211Q96 209 53 182Z')+
    path('#932735','M66 166Q118 194 181 169L159 192L126 199L78 182Z')
  const bob=shape('#843e31','M32 177Q57 156 41 121Q21 63 65 32Q110-5 161 25Q197 47 193 110Q189 158 208 165Q174 188 140 166L85 177Q54 187 32 177Z',5)+
    path('#4c2136','M43 172Q69 145 50 105L74 77L167 58L185 157L197 164L165 175L150 151L78 139L80 170Z')
  const fringe=shape('#a8543b','M47 101Q30 65 68 34Q117 0 156 28Q186 41 184 85L172 75L168 81L142 54Q121 76 99 78L104 71L82 87L69 122L65 103Z')+
    path('#e59759','M47 73Q67 20 120 26L106 31L144 25L132 36Q74 40 47 73ZM59 85Q80 52 124 48L96 65L105 55ZM146 36Q175 41 178 67L164 48Z')+
    line('#ffcc86','M70 44Q87 32 100 32',3)
  const earring=oval(ink,67,141,9,13)+oval('#ffc664',67,141,6.5,10.5)+oval('#683543',67,141,3,6)
  return wool+group('rotate(-5 118 108)',part('head',bob+
    face({skin:peach,jaw:'heart',brow:'#713328',iris:'#487974',mood:'bright',expression:'laugh',nose:'round',age:2,lashes:true,freckles:true})+
    fringe+part('ring',earring)))
}

function gauja() {
  const jacket=torso(rose,'#ef3261','#921b55')+
    shape('#2e3970','M41 185L62 149L107 179L122 202L155 168L180 153L199 190L165 201L136 242L88 243Z')+
    path('#66e7f2','M53 177L63 163L116 208L126 224L170 177L179 168L186 181L169 185L134 240H115L97 210Z')+
    line(cream,'M27 208L72 225L64 242M216 203L186 221L195 239',7)
  const pony=shape('#f7c044','M77 64Q19 47 22 120Q21 174 3 176Q50 210 57 144Q48 99 80 104Z',4)+
    path('#ba6926','M12 177Q39 170 35 112Q34 96 55 78L64 98Q43 113 49 144Q48 191 12 177Z')+
    line('#fff0a3','M30 132Q23 89 48 75',4)
  const fringe=shape('#f8c654','M56 104Q25 76 64 35Q116-9 163 29Q193 38 181 95L161 65L149 69L121 62Q106 84 82 86L77 110L69 97Z')+
    path('#ffe9a4','M57 80Q40 41 106 24Q154 10 171 46L140 43L90 62L81 81L72 77L65 92ZM134 49L119 68L137 60L157 76Z')
  const goggles=shape('#cc1e50','M43 76L57 49L91 30L159 22L188 36L186 64L165 72L144 59L131 70L93 81L71 65Z',4)+
    shape('#135787','M80 47L122 33L170 32L182 39L179 60L167 65L143 51L131 62L98 73Z',3)+
    path('#47ccd9','M93 46L117 37L107 63ZM113 63L122 37L145 35L137 53ZM159 35L173 37L162 55L153 49Z')+
    line('#f0fcfa','M91 47L123 37L162 35',3)
  return jacket+group('rotate(4 120 111)',part('head',part('tail',pony)+
    face({skin:rose,jaw:'lean',brow:'#996037',iris:'#5397bc',mood:'bright',expression:'grin',nose:'fine',age:1,lashes:true,freckles:true})+
    fringe+part('specs',goggles)))
}

const cameos={kristjan,arelia,una,gauja}
export function storyPortrait(person:StoryPerson) {
  if(!Object.hasOwn(cameos,person))return driverPortrait(person)
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">'+
    cameos[person as keyof typeof cameos]()+'</svg>'
}
