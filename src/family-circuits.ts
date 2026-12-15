import { airstrip, airstripFrame } from './airstrip'
import { tr } from './i18n'
import type { Track } from './types'

interface Layout {
  plan: ReadonlyArray<readonly [east: number, south: number]>
  width: number
  difficulty: Track['difficulty']
  grade?: number
  description: string
}

const runway = airstripFrame(airstrip)

// Fictional closed courses, in local metres from the same landmark pins as
// the valley routes (docs/geography.md). Share the launch and approach, then
// turn back within sight of home. Only Flugvöllur uses runway coordinates.
// Rate the tightest sustained turn over 20 m of driving (docs/tracks.md).
// A long straight can conceal a demanding final corner on the course map.
export const familyCircuits: Record<string, Layout> = {
  brekka: {
    width: 18, grade: .075, difficulty: 1,
    description: tr('Pass the green roof on your right. Sweep down the valley and sprint over Áin on 624.',
      'Græna þakið er á hægri hönd. Áin er fram undan. Gefðu í yfir brúna á vegi 624.'),
    plan: [
      [98, 19], [12, 20], [-74, 2], [-109, -135], [-47, -268],
      [-161, -433], [-358, -458], [-440, -322], [-300, -180], [-186, 5],
      [-119, 218], [18, 242], [172, 259], [257, 405], [98, 505],
      [178, 652], [349, 590], [392, 431], [332, 286], [361, 85],
      [304, 10], [213, 23],
    ],
  },
  astun: {
    width: 18, grade: .062, difficulty: 1,
    description: tr('Swing wide around Samkomuhúsið, follow 624 and dive back across the meadows.',
      'Taktu víðan sveig kringum Samkomuhúsið, fylgdu vegi 624 og þjóttu heim yfir túnin.'),
    plan: [
      [55, 53], [-104, 25], [-162, 193], [-70, 331], [-151, 530],
      [-16, 654], [214, 610], [247, 456], [231, 262], [390, 228],
      [449, 421], [600, 563], [721, 420], [594, 282], [521, 153],
      [552, 2], [385, -42], [205, 44],
    ],
  },
  saebol: {
    width: 18, difficulty: 1,
    description: tr('Start by the church. Turn inland, then follow the pale sand of Sæbólsvík home.',
      'Leggðu af stað við kirkjuna. Beygðu inn dalinn og fylgdu svo ljósum sandinum í Sæbólsvík heim.'),
    plan: [
      [-37, -91], [117, -47], [238, 120], [436, 53], [558, 202],
      [731, 105], [814, 277], [656, 474], [485, 492], [436, 299],
      [211, 225], [52, 375], [-137, 335], [-148, 109],
      [-385, 89], [-446, -90], [-406, -225], [-291, -225], [-190, -149],
    ],
  },
  hraun: {
    width: 17, difficulty: 2,
    description: tr('Áin winds between the two banks. Brake for the uphill left and link the turns back to Hraun.',
      'Áin liðast milli bakkanna. Hemlaðu fyrir vinstribeygjuna uppi í brekkunni og tengdu beygjurnar heim að Hrauni.'),
    plan: [
      [8, -82], [44, 61], [1, 183], [108, 278], [15, 450],
      [207, 493], [289, 264], [193, 124], [364, -6], [340, -183],
      [184, -232], [153, -489], [209, -664], [101, -802], [-100, -815],
      [-259, -737], [-160, -573], [-213, -449], [-100, -369], [-16, -208],
    ],
  },
  vonarland: {
    width: 17, difficulty: 2,
    description: tr('Leave the lights of the Vorblóm hall. Round Ástún and swing past the end of the airstrip.',
      'Frá ljósunum við hús Vorblóms liggur leiðin kringum Ástún og fram hjá suðurenda flugbrautarinnar.'),
    plan: [
      [80, -27], [-71, -6], [-169, -132], [-26, -286], [-125, -523],
      [58, -664], [162, -437], [348, -480], [403, -681], [594, -769],
      [725, -615], [581, -424], [758, -295], [664, -166], [510, -180],
      [298, -195], [291, 3], [155, -12],
    ],
  },
  'saebol-1': {
    width: 17, difficulty: 2,
    description: tr('Race past the three farms, turn left on the climb and swing back along the bay.',
      'Þjóttu fram hjá bæjunum þremur, beygðu til vinstri í brekkunni og fylgdu víkinni heim.'),
    plan: [
      [-76, -45], [41, -50], [182, 30], [337, 65], [263, 277],
      [65, 403], [147, 600], [319, 706], [398, 498], [351, 354],
      [518, 261], [479, 137], [600, -18], [519, -168],
      [335, -103], [156, -142], [-126, -245], [-266, -193], [-272, -59],
    ],
  },
  alfadalur: {
    width: 17, difficulty: 3,
    description: tr('Open up past the old cellar. Set up for a double turn on the climb back.',
      'Gefðu í fram hjá gamla kjallaranum. Búðu þig undir tvöfalda beygju á leiðinni aftur upp.'),
    plan: [
      [-41, -16], [88, -34], [247, -20], [375, 50], [291, 223],
      [429, 402], [634, 331], [571, 166], [665, 7], [478, -88],
      [376, -295], [285, -432], [109, -518], [-130, -460], [-84, -296],
      [108, -339], [217, -197], [68, -134], [-155, -154], [-171, 2],
    ],
  },
  'saebol-3': {
    width: 16.5, difficulty: 3,
    description: tr('Follow 624 towards the strip. Brake early for the tight left just before the finish.',
      'Fylgdu vegi 624 að flugbrautinni. Hemlaðu tímanlega fyrir kröppu vinstribeygjuna rétt fyrir mark.'),
    plan: [
      [-35, 59], [91, 31], [251, 12], [280, 212], [458, 325],
      [515, 534], [704, 596], [878, 495], [745, 327], [832, 194],
      [716, 65], [505, 18], [618, -145], [464, -291], [264, -130],
      [145, -295], [-108, -267], [-138, -92], [-150, 87],
    ],
  },
  villingadalur: {
    width: 16.5, grade: .064, difficulty: 3,
    description: tr('Charge past the ruins, cross Áin and link the bends on the way back up the east bank.',
      'Þjóttu fram hjá tóftunum. Áin er fram undan. Tengdu beygjurnar á leiðinni aftur upp austurbakkann.'),
    plan: [
      [-28, 87], [-33, -102], [-117, -272], [35, -364], [-63, -512],
      [-226, -456], [-323, -261], [-535, -355], [-607, -212], [-589, 53],
      [-710, 261], [-544, 536], [-319, 458], [-462, 297],
      [-428, 161], [-271, 99], [-191, 272], [-80, 352], [-15, 244],
    ],
  },
  hals: {
    width: 16.5, difficulty: 3,
    description: tr('Climb above Þverá. Brake for the right at the top and swing down through the valley.',
      'Klifraðu upp fyrir Þverá. Hemlaðu fyrir hægribeygjuna efst og þjóttu niður dalinn.'),
    plan: [
      [44, -81], [43, 51], [99, 204], [-15, 327], [42, 560],
      [-117, 543], [-210, 412], [-103, 248], [-244, 93], [-150, -74],
      [-253, -240], [-210, -415], [-465, -452], [-454, -649], [-183, -664],
      [65, -656], [10, -518], [85, -475], [179, -380], [35, -234],
    ],
  },
  airport: {
    width: 18, grade: .057, difficulty: 2,
    description: tr('Use the full paved runway. Swing right towards Áin and slalom back to the lights.',
      'Nýttu alla malbikuðu flugbrautina. Áin er á hægri hönd. Taktu svigið heim að ljósunum.'),
    plan: [
      [airstrip.start, 0], [220, 0], [430, 0], [605, 0], [720, 0], [822, 0],
      [910, 86], [847, 220], [694, 255], [674, 486], [426, 587],
      [289, 414], [451, 200], [246, 131], [75, 341], [-130, 443],
      [-316, 278], [-207, 109], [-167, 0], [-110, 0],
    ].map(([along, lateral]) => {
      const { x, z } = runway.at(along, lateral)
      return [x, z]
    }),
  },
}
