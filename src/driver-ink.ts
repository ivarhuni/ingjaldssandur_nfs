// Original cel artwork for the driver cards. All coordinates are in one
// 240-unit square. Hair, collars and props can extend over the shoulders.
export const ink='#101827', cream='#fff1cb', rim='#99e9f2', ice='#5dbed2'
export const path=(fill:string,d:string,stroke?:string,width=1)=>
  '<path fill="'+fill+'" d="'+d+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+width+'"':'')+'/>'
export const shape=(fill:string,d:string,w=3.4)=>path(fill,d,ink,w)
export const line=(stroke:string,d:string,width=2)=>path('none',d,stroke,width)
export const oval=(fill:string,x:number,y:number,rx:number,ry=rx)=>
  '<ellipse fill="'+fill+'" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'"/>'
export const group=(transform:string,body:string)=>'<g transform="'+transform+'">'+body+'</g>'
// A part that src/portrait-life.ts can move: a head that nods, eyes that
// blink and look about, a brow, a mouth, a cap, a pair of glasses. A part
// has no transform of its own, so a face nobody animates is drawn as before.
export type Part='head'|'eye'|'iris'|'joy'|'lens'|'brow'|'mouth'|'specs'|'squint'|'cap'|'visor'|'peek'|'tash'|'tail'|'bun'|'ring'
export const part=(name:Part,body:string)=>'<g class="pf-'+name+'"'+(name==='joy'?' opacity="0"':'')+'>'+body+'</g>'
// An eye closed with laughter lies hidden beside the open one.
export const joy=(stroke:string,wide=11,width=3.4)=>part('joy',line(stroke,'M'+-wide+' 3Q0 '+-wide+' '+wide+' 2',width))

type Skin={base:string,light:string,mid:string,deep:string,crease:string,blush:string}
export const peach:Skin={base:'#f3b584',light:'#ffdab0',mid:'#d57e58',deep:'#9c4c41',crease:'#783e35',blush:'#e6926a'}
export const ruddy:Skin={base:'#e9a675',light:'#ffd2a0',mid:'#c96a4b',deep:'#8d403a',crease:'#713331',blush:'#e37c5b'}
export const rose:Skin={base:'#efae90',light:'#ffe0bf',mid:'#d37c67',deep:'#9f4c4b',crease:'#853d3e',blush:'#e58972'}
export const copper:Skin={base:'#da9267',light:'#ffc994',mid:'#b7583d',deep:'#803e37',crease:'#74382a',blush:'#cf714d'}

export function neck(s:Skin,heavy=false) {
  return shape(s.mid,heavy?
    'M72 132L161 138L173 175L211 200L128 240L41 190L67 170Z':
    'M83 130L153 137L155 175L176 189L124 234L58 183L78 163Z')+
    path(s.deep,heavy?'M68 143L164 145L167 167L136 209L100 181Z':'M83 142L153 144L155 177L140 201L102 179Z')+
    path(s.base,'M79 163L97 184L128 219L82 189Z')
}

export function torso(s:Skin,coat:string,shadow:string,heavy=false) {
  const cut=heavy?'M-6 246L-5 210Q0 186 31 177L68 166L162 165L210 178Q237 187 245 208L246 246Z':
    'M-5 246L4 222Q9 202 35 194L79 172L160 172L210 195Q232 205 237 225L244 246Z'
  return shape(coat,cut,4)+
    path(shadow,heavy?'M163 169L209 180Q231 187 238 201L245 246H145L167 190Z':
      'M156 173L208 196Q231 205 235 225L242 245H135Z')+
    line(rim,heavy?'M209 180Q236 187 242 211L244 224':'M203 195Q229 204 234 225L238 238',4)+
    path(ink,'M45 194Q87 183 102 207L137 245H80L76 217ZM191 207L200 245H162Z')+
    neck(s,heavy)
}

// The chin and cheek contour change together. Separate paths keep the large
// shapes readable when the same artwork is used at HUD size.
const jaws={
  lean:[
    'M68 78Q73 38 119 38Q162 38 174 75L171 97L176 115L171 139L155 163L142 174L119 176L102 165L79 143L61 105Z',
    'M69 81L89 72L83 100L91 117L86 137L111 160L128 170L144 170L158 157L142 173L119 174L104 164L80 141L64 103Z',
    'M168 72L172 77L168 98L174 116L170 136L157 153L163 131L163 112L155 93Z'
  ],
  square:[
    'M65 79Q70 39 121 39Q167 39 175 76L171 98L177 111L172 150Q170 159 155 171L121 176L84 158L72 133L62 103Z',
    'M70 72L96 69L84 95L92 121L86 135L99 154L123 170L148 170L121 174L85 157L73 131L64 101Z',
    'M163 70L173 76L169 99L175 112L170 149L159 161L164 144L161 127L166 113L158 94Z'
  ],
  round:[
    'M62 79Q67 39 120 38Q165 38 175 78L174 98Q185 125 166 153L149 169Q132 180 109 172L86 158Q66 142 62 106Z',
    'M68 72L91 67L82 98L89 119Q89 150 121 168L148 167Q131 177 111 171L86 156Q65 139 65 106Z',
    'M164 68L173 79L172 99Q182 125 165 151L151 163Q170 136 161 112L159 89Z'
  ],
  heart:[
    'M65 78Q72 42 117 41Q162 42 173 76L171 98L176 113Q176 135 159 153L144 168Q136 175 122 172L94 156L74 135L64 106Z',
    'M69 71L91 73L85 96L94 117L88 128Q96 153 124 166L143 166Q136 173 123 171L95 154L76 135L65 106Z',
    'M162 71L171 77L169 98L174 113Q173 139 151 158L160 141L162 125L156 114L160 101Z'
  ]
}
type Jaw=keyof typeof jaws
type Expression='grin'|'wry'|'quiet'|'smile'|'stern'|'woman'|'laugh'
type Look='bright'|'keen'|'gentle'|'wary'|'laugh'
type Nose='long'|'round'|'fine'|'square'
type Age=0|1|2|3
export interface Face {
  skin:Skin; jaw:Jaw; brow:string; iris:string; mood:Look; expression:Expression; nose:Nose; age:Age
  lashes?:boolean; freckles?:boolean
}

function eye(iris:string,near:boolean,mood:Look,lashes:boolean) {
  const open=mood==='bright'||mood==='gentle'
  const wink=mood==='laugh'
  const lens=open?'M-12 1Q-3 -9 11 -3Q8 6 -1 6Q-8 6 -12 1Z':'M-12 1Q-7 -5 11 -2Q8 5 -3 4Z'
  const lid=open?'M-14 0Q-2 -11 12 -3L8 -2Q-4 -6 -10 2Z':'M-14 0Q-11 -6 12 -3L10 -1Q-6 -3 -10 2Z'
  const sclera=path('#fff5de',lens)+part('iris',oval(ink,1,0,open?5.7:5.2,open?5.9:4.6)+
    oval(iris,1,.5,4.6,open?4.6:3.5)+oval(ink,1,-.6,2.9)+oval('#fff',2.7,-1.4,1.5))
  return group('translate('+(near?'108 105':'154 103')+') scale('+(near?1:-.82)+' 1)',
    wink?part('eye',line(ink,'M-10 2Q-2 -5 10 0',3.8)):
    part('eye',sclera+path(ink,lid)+line(ink,'M-9 3Q-4 6 0 5',1.1)+
    (lashes?path(ink,'M-7 -4L-17 -6L-13 -2L-17 -3L-10 2L-5 -2Z'):''))+joy(ink))
}

function eyes({skin:s,iris,brow,mood,lashes=false}:Face) {
  const browLine=mood==='keen'?
    'M89 93L96 87L121 94L122 99L110 97L96 93ZM144 94L164 85L169 89L161 90L145 99Z':
    mood==='wary'?'M90 89Q99 80 121 89L119 93Q105 88 98 89L90 91ZM144 94L164 89L169 93L160 93L144 99Z':
    mood==='gentle'?'M90 92Q106 79 121 89L117 93Q106 87 90 95ZM144 89Q154 80 168 89L166 91Q155 87 145 94Z':
    'M89 91L100 85L120 89L123 95L102 91L91 94ZM143 91L158 85L167 88L167 91L158 90L144 96Z'
  return path(s.mid,'M88 92L110 90L126 96L126 108L117 105L106 99L92 106ZM139 94L163 88L166 100L151 99L142 107Z')+
    path(s.deep,'M95 96L107 95L121 100L105 99L95 102ZM145 100L159 94L165 98L153 98Z')+
    part('brow',shape(brow,browLine,1.1))+eye(iris,true,mood,lashes)+eye(iris,false,mood,lashes)
}
function nose(s:Skin,form:Nose) {
  if(form==='fine')return path(s.mid,'M137 99L139 112L146 122L142 127L133 130L124 125L131 118Z')+
    line(s.crease,'M140 115L145 122L140 125M123 125L128 126',1.8)+path(s.light,'M132 116L137 115L141 121L131 123Z')
  if(form==='round')return path(s.mid,'M136 94L141 112Q153 117 147 127L136 132Q118 132 120 123L127 117Z')+
    path(s.blush,'M132 106L140 115Q155 123 141 126Q125 131 123 123Z')+
    path(s.light,'M135 114Q145 116 144 120L135 122L130 118Z')+
    line(s.crease,'M142 114Q154 121 144 127L139 128M123 127Q126 123 131 128',2.2)
  const long=form==='long'
  return path(s.mid,long?'M136 96L151 126L146 131L132 134L122 128L128 118Z':'M135 96L142 113L149 123L139 131L123 127L129 114Z')+
    path(s.light,long?'M130 103L134 102L144 124L133 126Z':'M130 103L134 101L141 120L130 122Z')+
    path(s.deep,long?'M124 126L132 129L149 125L146 132L134 134Z':'M123 124L133 127L147 123L138 131Z')+
    line(s.crease,long?'M140 109L151 126L146 131M122 129L126 127L131 129':'M140 111L148 123L142 127M123 126L127 125L131 127',2)
}
const smile=(s:Skin,e:Expression)=>part('mouth',lips(s,e))
function lips(s:Skin,e:Expression) {
  if(e==='grin'||e==='laugh')return group(e==='grin'?'rotate(-5 129 144)':'translate(-2 -1)',
    path(s.mid,'M114 148Q130 160 146 151L135 158L123 157Z')+
    shape('#642b33',e==='grin'?'M107 138Q124 143 151 138Q129 163 107 138Z':
      'M106 136Q129 142 153 136Q148 154 133 156Q112 154 106 136Z',2.2)+
    path('#fff6d9','M111 140Q131 144 148 139L143 144Q127 149 116 144Z')+
    (e==='laugh'?path('#f47d68','M121 151Q132 147 142 152Q132 159 121 151'):'')+
    line(s.crease,'M104 141Q103 137 108 135',1.8))
  if(e==='woman')return path('#b54b4e','M110 137Q123 137 130 135L135 136L140 134L151 135Q136 155 110 137Z')+
    line('#642c36','M109 136Q128 144 151 135',2.1)+line('#ffc09b','M130 144L139 143',1.7)
  return line(s.mid,'M125 150Q132 153 140 149',3.5)+
    line(ink,e==='stern'?'M112 144L125 141L145 140L150 142':
      e==='wry'?'M108 139Q122 147 146 138L150 139':
      e==='quiet'?'M114 143Q124 140 147 141':'M109 138Q127 151 151 136',2.7)+
    (e==='wry'||e==='smile'?line(s.crease,'M105 142L108 136L111 136',1.9):'')
}
export function face(spec:Face) {
  const {jaw,skin:s,age,expression,freckles}=spec
  const [base,shade,far]=jaws[jaw]
  return shape(s.base,base,4.5)+path(s.mid,shade)+path(s.mid,far)+
    path(rim,jaw==='round'?'M172 103Q178 114 173 126L173 115Z':
      jaw==='square'?'M170 104L174 112L170 131L171 113Z':'M170 103L174 114L171 128L171 114Z')+
    path(s.light,'M89 72Q122 55 157 75L160 80Q137 85 123 82L99 80ZM95 115L109 112L102 121L94 123Z')+
    path(s.blush,'M93 115L117 112L113 122L95 127ZM149 113L166 110L164 120L154 123Z')+
    path(s.light,'M123 157L146 154L138 164L127 164Z')+
    shape(s.base,'M78 112Q66 93 57 105Q51 114 63 129Q74 142 81 132',3.2)+
    path(s.mid,'M74 115Q65 104 61 110Q60 120 68 122L70 116L73 128L78 126Z')+
    line(s.crease,'M61 114Q62 106 71 114M72 119L74 125',1.8)+
    (age?line(s.crease,'M96 110L89 113M101 112Q109 117 117 111M149 111Q156 114 162 109M114 125Q106 129 104 135M150 124L155 133',1.6):'')+
    (age>1?line(s.deep,'M96 115L92 119M108 119L114 117M163 112L167 114M129 96L126 90M121 80Q134 76 145 79M116 75Q132 72 149 74M99 140L102 146M154 137L153 145',1.8):'')+
    (age>2?line(s.crease,'M99 118L96 122M105 122L101 123M118 70Q135 66 145 69M105 151L110 155M149 150L144 154',1.45):'')+
    (freckles?path(s.deep,'M97 118h2v2h-2ZM104 115h2v2h-2ZM110 120h2v2h-2ZM115 116h2v2h-2ZM156 118h2v2h-2ZM160 114h2v2h-2Z'):'')+
    eyes(spec)+nose(s,spec.nose)+smile(s,expression)
}
