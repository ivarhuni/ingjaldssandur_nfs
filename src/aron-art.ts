import { cream, group, ink, line, oval, path, rim, shape } from './driver-ink'

// Aron Máni's card: the boy of the story, turned a little toward Jói afi.
// A lean face with a jaw corner and a short flat chin, straight brows over lidded blue
// eyes, a closed smile that climbs on his left, and afi's wave in wheat blond
// with one lock that will not stay put. He wears the blue Brekka jacket with
// its knitted yoke. Colours follow the 3D head in story-aron-head.ts.
export const aronInk={
  skin:'#f7c49e', skinMid:'#dd9774', skinLight:'#ffe0c4', blush:'#f3b18e', crease:'#a95f48', lip:'#b8605a',
  hair:'#e0b656', hairShade:'#a87a34', hairLight:'#fff0c2', hairTip:'#f8e2a0', hairDeep:'#7d5a26', brow:'#a07030',
  iris:'#3d8fd6', irisRim:'#154a86', irisLight:'#9fdcff',
}
const {skin,skinMid,skinLight,blush,crease,lip,hair,hairShade,hairLight,hairTip,hairDeep,brow,iris,irisRim,irisLight}=aronInk
const blue='#0754ae', deepBlue='#053a80', sky='#23cbf2', gold='#ffd543', navy='#192239'

function jacket() {
  // The knitted band runs over both shoulders with a row of diamonds.
  const diamond=(x:number,y:number,tilt:number)=>group('translate('+x+' '+y+') rotate('+tilt+')',path(gold,'M0 -7L6.4 0L0 7L-6.4 0Z'))
  return shape(blue,'M14 248Q16 216 44 206L88 190H156L198 203Q225 213 228 248Z',4.2)+
    path(deepBlue,'M160 194L199 206Q221 215 224 246H176Q182 218 160 194Z')+
    path(sky,'M23 225Q31 213 47 208L86 195Q98 216 124 220Q150 215 161 195L197 207Q213 213 220 226L214 238Q206 228 192 223L166 214Q150 232 125 235Q96 232 82 214L51 224Q34 229 28 239Z')+
    path('#16a3d0','M166 214L161 195L197 207Q213 213 220 226L214 238Q206 228 192 223Z')+
    line(navy,'M27 240Q34 229 51 224L82 214Q96 232 125 235Q150 232 166 214L192 223Q206 228 215 239',2.6)+
    diamond(41,220,-24)+diamond(62,212,-18)+diamond(81,205,-14)+diamond(169,206,16)+diamond(188,213,19)+diamond(207,224,36)+
    line(rim,'M203 205Q222 213 225 240',3.6)
}

function neckAndCollar() {
  return path('#0a1426','M86 172Q126 190 168 168L170 190Q126 210 88 192Z')+
    shape(skinMid,'M98 160H158L162 188Q146 206 124 210Q104 204 96 188Z',3.2)+
    path('#c97f5e','M100 164L150 168Q128 190 102 184Z')+
    path(skin,'M146 174L158 168L160 187Q150 198 134 204Q146 190 146 174Z')+
    path('#0d3a76','M103 198Q124 212 148 197L126 226Z')+
    shape(navy,'M88 170Q82 178 84 192L121 224L126 214Q106 200 98 178Z',3.4)+
    shape(navy,'M167 164Q175 174 172 188L129 224L124 214Q150 200 158 174Z',3.4)+
    path('#38486c','M89 178L92 190L114 209Q98 194 93 176ZM166 172L168 186L140 210Q160 192 163 172Z')+
    line(gold,'M125 222V248',2.4)+line(navy,'M125 236V248',3)+oval(ink,125,230,5)+oval(gold,125,230,3.8)+oval(navy,125,230,1.7)
}

// An almond under a real lid: the lid covers the top of the iris, so no white
// shows above it. He looks at the viewer.
function eye(x:number,y:number,k:number) {
  return group('translate('+x+' '+y+') scale('+k+' 1)',
    line(skinMid,'M-9.6 -7.4Q-5 -12.6 1.4 -12.6Q8 -12 11.4 -6',1.6)+
    path('#fbfaf6','M-9.2 1.6Q-6.8 -7 .6 -7.2Q7.4 -6.8 9.6 .6Q6.8 6.2 0 6.6Q-6.8 6.2 -9.2 1.6Z')+
    path('#cfd9ea','M-9 -.6Q-5 -7 .6 -7.2Q7.4 -6.8 9.6 -.4Q4 -4.6 0 -4.6Q-5 -4.4 -9 -.6Z')+
    oval(irisRim,1.2,-.6,6.6)+oval(iris,1.2,-.6,5.5)+oval(irisLight,1.2,2.5,3.6,2.1)+oval('#08121f',1.2,-.7,3)+
    oval('#ffffff',-1,-3.1,1.9)+oval('#ffffff',3.6,1.8,.8)+
    path('#4a2c22','M-11.6 2.4Q-8.5 -9 .8 -9.4Q9.6 -9 12.2 .6L10 .6Q7.6 -6.4 .8 -6.6Q-6.4 -6.4 -9.6 2Z')+
    line(crease,'M-6.6 6.9Q0 9 7.2 5.4',1.2))
}

function head() {
  const ear=shape(skin,'M171 112Q183 101 191 110Q195 123 187 139Q181 147 171 144',3.4)+
    path(skinMid,'M176 116Q184 110 186 117Q187 127 181 135Q177 139 174 137Q180 127 176 116Z')
  // Lean below the eyes: the cheek runs down to a corner at the height of the
  // mouth, and the jaw from there to a short flat chin, as on the 3D head.
  const face=shape(skin,'M66 78Q70 38 121 36Q172 38 177 82L176.6 122L171.4 146L167.6 161Q166.4 165.6 162.6 168.4L140 185.6Q136 188.6 130 188.6L108 188.6Q102.6 188.6 99 185L80.6 167.6Q77.6 164.6 76.4 160.6L71 143L67.4 127Q66 119 68 112.6Q64 102 64.6 91Z',4.4)+
    // Shade on the far cheek, under the wave and along the jaw, then the lit planes.
    path(skinMid,'M67 93L72 88Q71 103 73.6 114Q71 124 75 140L81.6 159L103 179Q108 183 116 186.4L108 186.4Q103.4 186.4 100.4 183.4L82.2 166Q79.6 163.4 78.4 159.8L73 142.4L69.6 127Q68 119 70 112.6Q66.4 102 67 93Z')+
    path(skinMid,'M174.6 126L169.4 145.4L165.6 160Q164.6 164.2 161 166.8L138.8 183.6Q135 186.4 130 186.4L121 186.4Q136 180.6 147 169.6Q157 160 160.6 148Q165 134 174.6 126Z')+
    path('#eaad87','M68 88Q86 74 120 72Q154 72 174 90L173 99Q157 83 124 80.6Q94 81 71.6 97Z')+
    path(skinLight,'M96 91Q120 83 148 91Q128 94 105 98Z')+
    path(skinLight,'M106 180.6Q114 177.4 124 180.6Q117 185 108 184.6Z')+
    // Wind on the cheekbones: a faint band, not a patch.
    path(blush,'M141 148.6Q154 142.6 168 143.6Q156 149.4 142.4 151.6ZM75.4 147.6L84 145L86.6 148.2L76.6 150.6Z')
  const brows=path(brow,'M119 107.4Q128 102 139 101.6Q149 101.4 156 108Q146 104.6 138 105.4Q129 106 120.6 110.6Q117.6 110 119 107.4ZM100 107.6Q94 103 87 102.6Q79 102.4 74.6 108.4Q81 105.6 87.4 106.2Q93 106.8 98.6 110.8Q101.4 110 100 107.6Z',hairDeep,.5)
  const nose=path(skinMid,'M105 144L101.4 150.6Q99 154.6 102.4 157L107.4 158L105.4 152.6Z')+
    path(skinLight,'M105.6 142.6L109.4 143L111.8 151Q108.4 153.8 104.6 152.4Z')+
    line(crease,'M102 156.4Q105 158.8 108 157.8M112.2 158.4Q116.6 158 116.4 153.8',1.8)
  const mouth=line(lip,'M94 167.4Q108 175.8 128 165.4',3.2)+line(crease,'M128.6 163Q130.8 164.8 130 167.4',1.5)+
    path(skinMid,'M104 177Q111 179.6 117.6 176.4Q111 181 104 177Z')
  // Afi's wave, close to his head: parted on his right, and three uneven locks
  // that start at the part and sweep across to his left, each over the next.
  const wave=shape(hair,'M66 110Q56 92 58.6 72Q61 52 79 43L83 38Q95 18 124 13Q152 7 171 19Q180 25 182 35Q193 44 191.6 64Q194.6 88 187 108L181 118Q175.6 108 175.8 96Q175 84 166 77.6Q150 71 131 73.6Q110 67.6 89 71.6L82 75Q73 84 70.6 99Z',4.4)+
    path(hairShade,'M67 104Q59.6 88 61.6 72L67 60Q66 77 71.4 89ZM88 70Q110 65.6 131 71.4Q150 68.8 167 75.4Q177.6 83 178 96L180.6 112L185 106Q191.6 88 189.4 70Q181 80 168 71Q140 56 112 60Q98 62 88 70Z')+
    // The shadow each lock throws on the one under it.
    path(hairShade,'M86 62Q112 30 150 27Q168 26 182 36Q168 32 150 35Q118 40 92 66ZM118 62Q146 44 170 50Q184 54 191 66Q180 60 168 59Q146 56 130 66Z')+
    path(hairLight,'M100 36Q112 21 136 17Q122 25 110 37ZM118 49Q138 38 160 39Q144 44 128 55ZM160 57Q172 56 181 64Q171 62 163 62Z')+
    path(hairTip,'M128 14.6Q152 9.6 169 20.6Q176 25 179 32Q164 22 148 20Q138 18.6 128 14.6ZM164 42Q180 42 187.6 55Q178 48 164 42Z')+
    line(hairDeep,'M85 64Q112 29 150 26.4Q168 26 181 35M117 63Q146 43 170 49Q184 53 190.6 65',1.6)+
    line(hairDeep,'M81 45Q81.6 58 86 70',2.4)+
    path(hairLight,'M64.6 74Q66 60 75 53L70 68Z')+
    line(rim,'M184.6 38Q192.6 48 191.4 66',2.8)+
    // Óþekki lokkurinn springs out of the wave onto his forehead.
    path(hair,'M102.6 57Q102.6 78 121 88.6Q125 89.6 124 86Q116.4 77 120.6 57Z')+
    path(hairTip,'M108.4 75Q112 82.4 121 87Q123.4 87.4 122.4 85.4Q116.8 79 116.6 72Z')+
    line(ink,'M104 70Q107 81 121 88.6Q125 89.6 124 86Q117.6 78.6 118.4 70',2.2)
  return ear+face+eye(89,128,.9)+eye(137,128,1)+brows+nose+mouth+wave
}

export const aron=()=>jacket()+neckAndCollar()+group('translate(121 113) scale(.86) translate(-121 -118) rotate(-4 121 110)',head())
