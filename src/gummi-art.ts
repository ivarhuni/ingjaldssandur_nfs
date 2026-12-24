import { cream, group, ink, line, oval, part, path, rim, shape } from './driver-ink'

// Gummi í Ástúni's card. A thin man with a long neck and a long chin, and
// glasses for everything: the thick round ones that slide down his nose and
// make his eyes big, a yellow pair pushed up on the cap, and a red pair in
// the breast pocket with the spanner. He is looking for his glasses.
export const gummiInk={frame:'#17233b',frameLight:'#4d6590',lens:'#d6f5ff',spare:'#ffc531',spareDeep:'#c9820c',pocket:'#ff5a4a',pocketDeep:'#a52232'}
const {frame,frameLight,spare,spareDeep,pocket,pocketDeep}=gummiInk
const skin='#f0b185', mid='#cf7a56', light='#ffd7ab', deep='#96463c', ginger='#a95a34', gingerDeep='#74382a'

function body() {
  return shape('#466aa9','M46 250Q45 222 66 213L100 199H142L176 210Q199 220 201 250Z',4.2)+
    path('#1b3560','M150 203L176 211Q197 220 199 248H156Z')+
    // A long neck with an Adam's apple.
    shape(mid,'M97 160L146 162L149 200L124 226L95 200Z',3.4)+
    path(deep,'M98 164L146 168Q144 184 122 188Q104 184 98 172Z')+
    path(skin,'M97 186L108 204L123 219L97 199Z')+path('#e39a70','M119 193L126 191L129 203L122 206Z')+
    shape('#223446','M88 204L123 226L156 205L160 226L144 250H102L86 232Z',3)+
    shape('#5480c4','M96 190Q83 196 78 206L70 222L86 221L81 232L112 250L118 238L102 214Z',3.4)+
    shape('#3c65a4','M148 191Q161 198 166 208L173 224L158 222L163 234L137 250L131 236L144 216Z',3.4)+
    path('#a6d6f0','M95 194Q86 199 82 207L77 217L86 211L95 201Z')+
    line('#f8b15b','M52 230L72 221M174 219L192 226',3.6)+
    line(rim,'M179 214Q196 222 198.5 240',3)
}

// The third pair looks out of the pocket, one lens and one arm in the air.
function breastPocket() {
  return path('#ccdfe6','M66 238L64 226L58 221L59 212L63 218L67 217L69 210L72 220L69 226L73 238Z',ink,1.6)+
    group('translate(80 0) rotate(10 10 226)',
      line(ink,'M17 219L29 206',6.4)+line(pocket,'M17 219L29 206',3.2)+
      oval(ink,10,225,11.6)+oval(pocket,10,225,10)+oval(pocketDeep,10,225,7.4)+oval('#bfeaf7',10,225,6.6)+path('#fff','M5.5 224L10 219.5L12 220.5L7 226.5Z'))+
    shape('#1b2f52','M56 232L104 229L107 252H57Z',2.4)+line('#6f95cf','M59 236L102 233',1.8)
}

function capAndSpare() {
  const cap=shape('#e84c28','M61 88L58 60Q60 33 91 26Q98 17 121 17L131 19Q166 23 175 62L139 70L82 90Z',4.4)+
    path('#9f2940','M63 82L62 56Q72 34 94 30L127 24Q95 37 95 64L79 74L80 87Z')+
    path('#fb8341','M106 50Q112 29 134 25L149 29L139 34L127 31Z')+
    shape('#b42c2f','M112 19Q117 11 127 17L131 20Z',2.1)+line('#8b323b','M130 23Q109 34 104 61',1.5)+
    shape('#712637','M88 76Q121 50 166 50L190 53L209 69Q189 83 152 70L120 76Z',3.8)+
    path('#f25526','M100 70Q128 53 174 53L189 56L204 69Q165 57 100 70Z')+
    path('#ffb365','M112 67Q146 51 183 57L172 58L147 60Z')
  // The yellow pair, up on the cap where nobody finds it.
  const ring=(x:number,y:number,r:number)=>oval(ink,x,y,r+2.4,r*1.02+2.4)+oval(spare,x,y,r,r*1.02)+oval(ink,x,y,r-3.7,r*1.02-3.7)+oval('#8fd3ea',x,y,r-5,r*1.02-5)+
    path('#e9fbff',`M${x-7} ${y+1}L${x+2} ${y-7}L${x+5.5} ${y-5}L${x-4} ${y+5}Z`)+line(spareDeep,`M${x-r+3.4} ${y+7}Q${x} ${y+r+1} ${x+r-3.4} ${y+7}`,1.8)
  const band=line(ink,'M95 45Q74 49 62 63',7.6)+line(spare,'M95 45Q74 49 62 63',3.6)
  return cap+band+line(ink,'M122 40L133 38',8)+line(spare,'M122 40L133 38',4)+ring(108,44,15.5)+ring(149,40,15.5)+line(rim,'M168 40Q174 48 177 56',2.8)
}

function head() {
  const ear=shape(skin,'M80 112Q68 92 60 104Q54 114 66 130Q76 142 83 132',3.3)+path(mid,'M77 115Q68 103 64 109Q63 119 71 122L73 116L76 128L80 126Z')
  // Hollow cheeks and a long chin.
  const face=shape(skin,'M76 78Q82 50 124 50Q163 50 170 80L168 100L172 114L166 138L157 158L147 178Q141 187 129 187.5Q113 188 106 180L90 158L79 136L72 108Z',4.4)+
    path(mid,'M77 82L92 76L87 100L92 118L90 136L101 156L113 178Q118 184 129 185.5Q113 186 107 179L92 157L81 136L74.5 108Z')+
    path(mid,'M164 78L168 82L166 100L170 114L164 137L155 157L145 177Q143 180 140 182Q148 166 152 150L160 128L159 108Z')+
    path('#e39366','M97 140Q104 148 107 160L102 154ZM158 138Q152 146 151 158L155 150Z')+
    path(light,'M118 172Q128 169 139 172Q132 179 122 178Z')
  const beard=path(ginger,'M89 150L100 160L112 163L121 159.5L131 160.5L142 158L150 160L158 150L149 176Q142 188.5 129 189Q114 189 106 181Z')+
    path(gingerDeep,'M95 160L112 178L128 183.5L142 179L150 167L146 180Q141 188 129 188.5Q114 188.5 107 181Z')+
    path('#d58a55','M121 163Q130 161 139 163L136 169Q129 167 123 169Z')+
    line('#7f3f2b','M101 163L104 168M109 167L111 172M118 172L119 177M129 174V179M139 172L138 177M147 165L145 170',1.5)+
    path('#8e4a2d','M103 146Q112 137 125 136.5L133 138.5L140 136Q151 137 158 144Q149 142 141 143L132 142L122 143.5Q112 143.5 103 146Z')
  const smile=shape('#642b33','M108 147.5Q128 152 152 145.5Q146 160 131 160Q115 159 108 147.5Z',2.2)+path('#fff6d9','M111.5 149Q129 152.5 149 147.5Q146.5 152 142 153.5Q128 156 116.5 153Z')
  // Red wisps stand out from under the cap.
  const hair=shape('#a4552f','M77 112L68 92L62 95L64 78L74 70L96 78L92 96L88 88L85 106L81 98Z',2.6)+path('#f0a052','M68 80L78 74L78 90L73 84L73 94L68 86Z')
  const nose=path(mid,'M134 100L141 119Q151 125 145 133L134 137Q119 137 120 128.5L127 122Z')+path(light,'M133 121Q143 121 143 126L133 129L127 125Z')+line(deep,'M142 121Q151 126 144 132.5L139 134M122 132Q125 129 130 133',1.9)
  return hair+ear+face+beard+part('mouth',smile)+nose
}

// Thick glass makes the eyes behind it big. The pair has slid down his nose and sits askew.
function glasses() {
  const eye=(x:number,y:number,k:number)=>group('translate('+x+' '+y+') scale('+k+' 1)',
    part('eye',oval('#fff8ea',0,0,12.5,11.5)+part('iris',oval(ink,1.5,.5,8.2)+oval('#3f98a4',1.5,.5,6.8)+oval('#8fdfe0',1.5,3.6,4.4,2.6)+oval('#0b1524',1.5,0,3.7)+oval('#fff',-1.2,-3,2.3))+
    path(skin,'M-15 -3Q-12 -14 0 -14Q12 -14 15 -4Q8 -9 0 -9Q-8 -9 -15 -3Z')+line('#6b3527','M-14 -2.5Q-8 -9 0 -9Q8 -9 14 -3.5',2.4)+line(mid,'M-9 11.5Q0 14.5 9 11',1.5)))
  const ring=(x:number,y:number)=>part('lens',oval('#ffe9cf',x,y,20))+eye(x,y,1)+
    // The rim: dark, thick, with the sky in its upper edge.
    `<circle cx="${x}" cy="${y}" r="20.5" fill="none" stroke="${ink}" stroke-width="8.4"/>`+
    `<circle cx="${x}" cy="${y}" r="20.5" fill="none" stroke="${frame}" stroke-width="5"/>`+
    line(frameLight,`M${x-18.5} ${y-9}Q${x-10} ${y-21.5} ${x+5} ${y-20}`,2)+
    path('#ffffff',`M${x-14} ${y+5}L${x+1} ${y-15}L${x+7} ${y-13.5}L${x-9} ${y+10}Z`).replace('<path','<path opacity=".5"')+
    path('#ffffff',`M${x+1} ${y+14}L${x+13} ${y-7}L${x+15} ${y-4}L${x+5} ${y+14}Z`).replace('<path','<path opacity=".4"')
  // Without the thick glass his own eyes are two small dots that see nothing at all.
  const peer=(x:number,y:number)=>oval(ink,x,y,3.1,3.5)+oval('#fff',x-1,y-1.2,1.1)+line(mid,'M'+(x-8)+' '+(y+6)+'Q'+x+' '+(y+9)+' '+(x+8)+' '+(y+5.5),1.8)+line('#6b3527','M'+(x-8)+' '+(y-4)+'Q'+x+' '+(y-7)+' '+(x+8)+' '+(y-3.5),2)
  const brows=part('squint',peer(104,111)+peer(153,108))+part('brow',path('#8a4327','M80 86Q92 73.5 113 80L114 86Q97 81.5 84 90ZM141 78Q157 70 171 80L170 85Q157 77.5 143 84Z',ink,1.3))
  return brows+group('rotate(-4 128 112)',part('specs',line(ink,'M84 108L71 104',8)+line(frame,'M84 108L71 104',4.6)+
    line(ink,'M124 112Q130 106 136 111',8.4)+line(frame,'M124 112Q130 106 136 111',5)+ring(104,115)+ring(154,112)))
}

export const gummi=()=>body()+breastPocket()+group('translate(2 0) rotate(4 122 120)',part('head',head()+part('cap',capAndSpare())+glasses()))
