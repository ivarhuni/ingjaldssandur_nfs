import { Vector3 } from 'three'
import { airstrip, airstripFrame } from './airstrip'
import { elevation } from './elevation'
import { familyCircuits } from './family-circuits'
import { tr } from './i18n'
import { riverDistance } from './terrain-hydrography'
import type { Track, TrackFrame } from './types'

type Plan = ReadonlyArray<readonly [east: number, south: number]>
type Route = Pick<Track, 'at' | 'length'>

export function makeTrackFrame(): TrackFrame {
  return { position: new Vector3(), forward: new Vector3(), right: new Vector3(), curvature: 0 }
}

// Uniform cubic B-splines give continuous steering demand even across the lap seam.
// Each piece spans one parameter unit, evaluated as a + bt + ct² + dt³.
function spline(points: Vector3[], subdivisions: number): Route {
  const n = points.length
  const pieces = points.map((q, i) => {
    const p = points[(i + n - 1) % n]
    const r = points[(i + 1) % n]
    const s = points[(i + 2) % n]
    return {
      a: q.clone().multiplyScalar(4).add(p).add(r).multiplyScalar(1 / 6),
      b: r.clone().sub(p).multiplyScalar(0.5),
      c: p.clone().add(r).multiplyScalar(0.5).sub(q),
      d: q.clone().sub(r).multiplyScalar(3).add(s).sub(p).multiplyScalar(1 / 6),
    }
  })

  // Invert 3D arc length once. Equal-distance bins make each runtime lookup O(1).
  const arc = new Float64Array(n * subdivisions + 1)
  const prev = pieces[0].a.clone()
  const next = new Vector3()
  for (let i = 0; i < n; ++i) {
    const { a, b, c, d } = pieces[i]
    for (let j = 1; j <= subdivisions; ++j) {
      const k = i * subdivisions + j
      const t = j / subdivisions
      next.copy(a).addScaledVector(b, t).addScaledVector(c, t * t).addScaledVector(d, t * t * t)
      arc[k] = arc[k - 1] + prev.distanceTo(next)
      prev.copy(next)
    }
  }
  const length = arc[arc.length - 1]
  const bins = Math.ceil(length * 2)
  const phases = new Float64Array(bins + 1)
  for (let i = 1, j = 1; i < bins; ++i) {
    const distance = length * i / bins
    while (arc[j] < distance) ++j
    phases[i] = (j - 1 + (distance - arc[j - 1]) / (arc[j] - arc[j - 1])) / subdivisions
  }
  phases[bins] = n

  function at(distance: number, out?: TrackFrame) {
    const rem = distance % length
    const u = (rem < 0 ? length + rem : rem) * bins / length
    const k = Math.min(bins - 1, Math.floor(u))
    const phase = phases[k] + (phases[k + 1] - phases[k]) * (u - k)
    const i = Math.floor(phase)
    const t = phase - i
    const { a, b, c, d } = pieces[i % n]
    if (out) {
      out.position.copy(a)
      out.forward.copy(b)
    } else {
      out = { position: a.clone(), forward: b.clone(), right: new Vector3(), curvature: 0 }
    }
    out.position.addScaledVector(b, t).addScaledVector(c, t * t).addScaledVector(d, t * t * t)
    const forward = out.forward.addScaledVector(c, 2 * t).addScaledVector(d, 3 * t * t)
    const { x, z } = forward
    out.right.set(-z, 0, x).normalize()
    // Horizontal heading change per metre travelled on the graded road, right positive.
    const speed = forward.length()
    out.curvature = (x * (2 * c.z + 6 * t * d.z) - z * (2 * c.x + 6 * t * d.x)) /
      ((x * x + z * z) * speed)
    forward.divideScalar(speed || 1)
    return out
  }
  return { at, length }
}

// Limit the grade in both directions around the loop. Splitting the difference
// between the cut and fill envelopes avoids pushing a whole climb up or down.
function grade(heights: number[], spacing: number, limit: number) {
  const n = heights.length
  const rise = spacing * limit
  const cut = [...heights], fill = [...heights]
  for (const direction of [1, -1]) {
    for (let k = 0; k < 2 * n; ++k) {
      const i = (2 * n + k * direction) % n
      const prev = (i - direction + n) % n
      cut[i] = Math.min(cut[i], cut[prev] + rise)
      fill[i] = Math.max(fill[i], fill[prev] - rise)
    }
  }
  // Soften short bumps and sharp crests in the sampled terrain.
  let road = cut.map((y, i) => (y + fill[i]) * 0.5)
  for (let pass = 0; pass < 3; ++pass) {
    road = road.map((_, i) => {
      let sum = 0
      for (let j = -3; j <= 3; ++j) sum += road[(i + j + n) % n]
      return sum / 7
    })
  }
  return road
}

// Soften crests on the family routes, river flats and runway approach.
// The ridge and bank climbs keep the steeper grade limit.
// Each is laid out when something first asks for its length or a station, so
// the launch does not wait for twenty-two of them. The lookup keeps its
// identity, which is what tells a racing circuit from a valley route.
type Outline = Omit<Track, 'length' | 'at'>
const outlines = new WeakMap<Track, Outline>()
export function circuit(info: Outline, plan: Plan, maxGrade = 0.088): Track {
  let route: Route | undefined
  const road = () => route ??= layOut(info, plan, maxGrade)
  const track: Track = { ...info, at: (distance, out) => road().at(distance, out), get length() { return road().length } }
  outlines.set(track, info)
  return track
}

function layOut(info: Outline, plan: Plan, maxGrade: number): Route {
  const layout = spline(plan.map(([x, z]) => new Vector3(x, 0, z)), 256)
  const count = Math.ceil(layout.length / 8)
  const spacing = layout.length / count
  const points = Array.from({ length: count }, (_, i) => layout.at(i * spacing).position)
  const heights = points.map(({ x, z }) => {
    const lat = info.lat - z / 111500
    const lon = info.lon + x / 45400
    const channel = riverDistance(lat, lon)
    // A gentle lift onto the deck over a stream, blended into both approaches.
    return elevation(lat, lon) + 0.35 + 2.2 * Math.exp(-channel * channel / 2450)
  })
  const profile = grade(heights, spacing, maxGrade)
  points.forEach((p, i) => p.y = profile[i])
  return spline(points, 16)
}

// Align the entire sprint with the surveyed runway. Keep collinear controls
// beyond both ends so the turns start outside the strip, even after smoothing.
const runway = airstripFrame(airstrip)
const runwayPlan: Plan = [
  [airstrip.start, 0], [220, 0], [430, 0], [605, 0], [720, 0],
  [825, 0], [1007.5, 102.9], [1260.9, 278.1], [1311.7, 602.4], [1217.4, 842.4],
  [929.1, 827.8], [910.6, 495.4], [793.5, 225.4], [494, 199.6], [361.4, 396.9],
  [451.3, 606.4], [259.9, 741.3], [33.9, 584.6], [-174.5, 599.2], [-298.2, 538.2],
  [-539.8, 663.9], [-757.7, 530], [-966.3, 308.2], [-1175.1, 486.6], [-1503.5, 327.5],
  [-1331.2, 33.1], [-1053.9, -31.2], [-930.4, -246.9], [-773.2, -479.6], [-373.7, -367.5],
  [-402.8, -44.1], [-636.6, 132.3], [-551.5, 373.3], [-359.5, 254.9], [-275.2, 0],
  [-110, 0],
].map(([along, lateral]) => {
  const { x, z } = runway.at(along, lateral)
  return [x, z]
})

// Fictional racing circuits. The measured roads, houses and shore that informed
// these control polygons are documented in docs/geography.md. Coordinates are
// local metres [east, south] relative to each farm or landmark pin. Fit each
// loop to the 3D road length, keeping the grid and its incoming tangent fixed.
export const tracks: Track[] = [
  circuit({
    id: 'brekka', name: 'Brekka', lat: 66.0346, lon: -23.6845,
    title: tr('Green Roof', 'Græna þakið'),
    description: tr('Pass Brekka on your right. Cross Áin on 624 and chase the bends past Hraun to Háls.',
      'Brekka er á hægri hönd og Áin fram undan. Aktu yfir brúna á vegi 624 og þjóttu fram hjá Hrauni að Hálsi.'),
    difficulty: 1, laps: 2, width: 15, seed: 624, theme: 'pass',
  }, [
    [98, 19], [12, 20], [-74, 2], [-127, -135], [-37, -315],
    [-105, -531], [-286, -610], [-446, -502], [-405, -355], [-294, -170],
    [-176, 22], [-119, 218], [18, 242], [172, 259], [352.8, 336.1],
    [292.8, 595.6], [-156.6, 459.7], [-106.4, 822.5], [265.5, 950.7], [193.4, 1229.7],
    [76.5, 1366.3], [170.8, 1511.9], [119.5, 1670.4], [129.1, 1873], [142.5, 2130.6],
    [446.2, 2159.5], [459, 1908.2], [295.3, 1654], [453.3, 1563.9], [446.3, 1353.7],
    [665.7, 1215.9], [440.4, 922.4], [308.9, 797.8], [439, 594.9], [544.7, 391.1],
    [385.4, 192.8], [328.6, -1.4], [213, 23],
  ], 0.075),
  circuit({
    id: 'astun', name: 'Ástún', lat: 66.0461, lon: -23.6992,
    title: tr('Meadow Run', 'Túnasprettur'),
    description: tr('Turn at the hall, cut across the meadows to Brekka and sprint home past the ruins.',
      'Beygðu við Samkomuhúsið, þvert yfir túnin að Brekku og svo heim fram hjá tóftunum.'),
    difficulty: 1, laps: 3, width: 15, seed: 1930, theme: 'meadow',
  }, [
    [55, 53], [-104, 25], [-162, 193], [-69.5, 320.2], [-138.3, 551.2],
    [-18.3, 677.1], [-51, 998.8], [49.5, 1226.1], [293.4, 1151.6], [394, 1357.8],
    [559.5, 1360.9], [777.5, 1274.1], [840, 1083], [729.8, 897.8], [509.9, 821.2],
    [500.9, 649], [686.2, 598], [907.9, 499.1], [849.3, 290.4], [745.9, 86.3],
    [561.9, -5.9], [403, 99.8], [439.8, 237.1], [510.2, 477.5], [316, 574.9],
    [205.7, 428.4], [258.2, 248.7], [205, 44],
  ], 0.062),
  circuit({
    id: 'saebol', name: 'Sæból', lat: 66.0572, lon: -23.7049,
    title: tr('White Sand', 'Hvítur sandur'),
    description: tr('Sweep along the pale sand at Sæbólsvík. Loop around the airstrip and descend to the church.',
      'Fylgdu ljósa sandinum í Sæbólsvík. Farðu kringum flugbrautina og niður að kirkjunni.'),
    difficulty: 1, laps: 2, width: 15, seed: 1929, theme: 'coast',
  }, [
    [-37, -91], [117, -47], [238, 120], [493.2, -6.8], [797.7, -177.5],
    [1076.2, -68.9], [926.7, 265.6], [659.5, 515], [990.3, 689.1], [911.4, 930.9],
    [627.9, 1013.4], [472.7, 1158], [462.8, 1524.8], [576, 1840.3], [317, 1904.5],
    [49.1, 1892.9], [-13.2, 1615.4], [223.1, 1490], [354.5, 1303.3], [388.7, 1047.6],
    [204.9, 825.7], [135, 583.7], [-138.6, 465.8], [-102.8, 198.1], [-292, 130.7],
    [-575.2, 28.8], [-459, -188], [-301, -220], [-190, -149],
  ]),
  circuit({
    id: 'hraun', name: 'Hraun', lat: 66.0282, lon: -23.6834,
    title: tr('Two Banks', 'Báðir bakkar'),
    description: tr('Áin divides the course. Brake for the uphill left hairpin, then link the bends down the east bank.',
      'Áin skiptir brautinni í tvennt. Hemlaðu fyrir kröppu vinstribeygjuna uppi í brekkunni.'),
    difficulty: 3, laps: 2, width: 14, seed: 275, theme: 'river',
  }, [
    [8, -82], [44, 61], [1, 183], [113.6, 262.6], [174.6, 337.4],
    [72.8, 486.5], [183.9, 597.6], [212.8, 698.3], [0.3, 780.3], [49.6, 923],
    [133.8, 1000.2], [121.6, 1140.3], [231.4, 1324.8], [329.5, 1143.4], [261.9, 968.3],
    [363.6, 787.7], [481.3, 612.1], [393.8, 456], [509, 305.7], [408.5, 176.5],
    [306.8, 94.2], [235.4, -60.6], [422.8, -147.5], [312, -302.6], [421.5, -397.2],
    [304.7, -536.8], [148.7, -624.4], [113, -747.8], [214.3, -894.5], [120.6, -974.5],
    [209.9, -1156.2], [46.7, -1283.5], [-151.5, -1130.5], [-68.7, -988.4], [-175.3, -851.1],
    [-344.4, -731.1], [-255.8, -621.2], [-397.2, -480.6], [-224.9, -365.3], [-121, -275],
    [-16, -208],
  ]),
  circuit({
    id: 'vonarland', name: 'Samkomuhúsið', lat: 66.0415, lon: -23.7002,
    title: tr('Hall Lights', 'Ljós í salnum'),
    description: tr('Leave the lights of the Vorblóm hall, circle the airstrip and brake for the last tight turns.',
      'Frá húsi Vorblóms liggur leiðin kringum flugbrautina. Hemlaðu fyrir síðustu kröppu beygjurnar.'),
    difficulty: 2, laps: 3, width: 14, seed: 311, theme: 'meadow',
  }, [
    [80, -27], [-71, -6], [-169, -132], [9.2, -263.4], [-147.3, -401.5],
    [-167.1, -598.5], [25.4, -780.2], [-154.8, -983.4], [-185.7, -1203.4], [-341.8, -1438.9],
    [-186.4, -1567.9], [60, -1279.4], [200.7, -1365.8], [436.8, -1598.5], [733.6, -1628.5],
    [634.2, -1384.5], [411.9, -1126.7], [315.6, -869.3], [581.1, -718.4], [799.1, -537.4],
    [668.9, -281.8], [307.6, -572.8], [235.8, -410.6], [276.8, -206.6], [273, -12],
    [155, -12],
  ]),
  circuit({
    id: 'saebol-1', name: 'Sæból 1', lat: 66.0569, lon: -23.7088,
    title: tr('Bay Circuit', 'Víkurhringur'),
    description: tr('Brake for the tight left by the airstrip. On the descent to the sea, slow for the right at the bottom.',
      'Hemlaðu fyrir kröppu vinstribeygjuna við flugbrautina og aftur fyrir hægribeygjuna neðst í brekkunni til sjávar.'),
    difficulty: 2, laps: 3, width: 14, seed: 101, theme: 'coast',
  }, [
    [-76, -45], [41, -50], [182, 30], [386.3, 113.1], [404.3, 368.7],
    [127.2, 557.8], [185.3, 816.7], [400.5, 637.3], [444.5, 307], [701.5, 176.1],
    [882.2, 252.9], [759.3, 575.2], [849.6, 819.3], [1062.5, 965.9], [1266.3, 636.6],
    [967.6, 442.4], [1170.7, 296], [1227.1, 42.4], [1080, -135.9], [861.9, -235.9],
    [577.3, -53.5], [392.7, -191], [190.6, -106.8], [67.8, -158.3], [-126, -262],
    [-300, -193], [-272, -59],
  ], 0.074),
  circuit({
    id: 'alfadalur', name: 'Álfadalur', lat: 66.0388, lon: -23.6995,
    title: tr('Cellar Loop', 'Kjallarahringur'),
    description: tr('Open up on the long straight. Watch for a tight right on the way back to the old cellar.',
      'Gefðu í á beina kaflanum. Varastu kröppu hægribeygjuna á leiðinni heim að gamla kjallaranum.'),
    difficulty: 3, laps: 2, width: 14, seed: 1969, theme: 'valley',
  }, [
    [-41, -15], [88, -31], [247, -20], [300.3, 139], [425.3, 357.2],
    [569.6, 524.8], [543.8, 723.7], [555.1, 1003.1], [819.3, 1152], [1005, 920.5],
    [844.6, 691.9], [931.3, 429.5], [689, 369.1], [493.7, 125.5], [766.4, -35],
    [836.8, -306.8], [659.2, -563.5], [338.4, -369.4], [321.2, -636.5], [241.2, -836.8],
    [-68.1, -739.2], [-266, -505.5], [104.8, -403.8], [268.6, -176.5], [-32, -178.9],
    [-193.8, -151.9], [-171, 3],
  ]),
  circuit({
    id: 'saebol-3', name: 'Sæból 3', lat: 66.0558, lon: -23.705,
    title: tr('South Fields', 'Suðurtún'),
    description: tr('Brake early for the left hairpin beside the airstrip, then head out across the flats.',
      'Hemlaðu fyrir kröppu vinstribeygjuna við flugbrautina og stefndu svo út á eyrarnar.'),
    difficulty: 3, laps: 2, width: 13.5, seed: 303, theme: 'valley',
  }, [
    [-35, 59], [91, 31], [251, 12], [278.1, 182.1], [388.2, 420.2],
    [505.8, 666.4], [624.6, 427.9], [564.1, 160.5], [711.1, -79.7], [1017.6, 39.8],
    [849.3, 254.9], [781.6, 484.5], [1023.8, 666.8], [990.7, 884.3], [780, 1044.8],
    [1003, 1218], [1068, 1450.3], [675.1, 1849.4], [505.7, 1728.8], [508.7, 1538.8],
    [494.7, 1382.8], [471.6, 1152], [224, 1262.9], [63.3, 1044.8], [233.4, 768.2],
    [-1.2, 625.5], [-46.4, 374], [-150, 87],
  ]),
  circuit({
    id: 'villingadalur', name: 'Villingadalur', lat: 66.042, lon: -23.6807,
    title: tr('East Bank', 'Austurbakkinn'),
    description: tr('Follow Áin from the ruins to the sea. Swing south past the airstrip for a final loop at Brekka.',
      'Áin vísar leiðina frá tóftunum til sjávar. Beygðu suður með flugbrautinni og taktu lokasveiginn við Brekku.'),
    difficulty: 3, laps: 2, width: 13, seed: 1936, theme: 'ruins',
  }, [
    [-28, 87], [-33, -102], [-117, -272], [75.7, -395], [1.5, -594.9],
    [-63.5, -767.9], [-128.5, -940.9], [-193.5, -1113.9], [-258.5, -1286.9], [-96.3, -1416.4],
    [-272.4, -1631.5], [-121, -1781.1], [-383.8, -1944.3], [-560, -1730.2], [-485.7, -1625.4],
    [-518, -1500.9], [-677.1, -1467.2], [-575.6, -1287.5], [-438.1, -1125.4], [-627.7, -917.4],
    [-544.4, -792.7], [-219.1, -449.1], [-541.9, -344.5], [-661.8, -285.9], [-593.4, -32.4],
    [-603.9, 188.1], [-770.9, 450.1], [-438.2, 636.4], [-253.4, 725.4], [-224.6, 1006.3],
    [45.5, 1031.1], [102.8, 851.7], [-49.2, 688.4], [-238, 632.9], [-426, 406.3],
    [-214.5, 265.2], [-129.5, 511.2], [27, 443.6], [-15, 244],
  ], 0.064),
  circuit({
    id: 'hals', name: 'Háls', lat: 66.0203, lon: -23.6789,
    title: tr('Þverá Rush', 'Sprettur við Þverá'),
    description: tr('Brake for the left by Brekka. Slow again before the crest. A sharp right follows just over the top.',
      'Hemlaðu fyrir vinstribeygjuna við Brekku og aftur fyrir brúnina. Rétt handan hennar er kröpp hægribeygja.'),
    difficulty: 3, laps: 1, width: 13, seed: 1921, theme: 'falls',
  }, [
    [44, -81], [43, 51], [99, 204], [-8.1, 327.2], [75.2, 526.1],
    [-58.5, 767.2], [-174.8, 519], [-128.2, 332.3], [-281.6, 142.4], [-95.7, -35.9],
    [-285.9, -273.8], [-196.9, -471.9], [-193.1, -685.1], [-135.9, -880.5], [-334.8, -1098.9],
    [-283.5, -1304.7], [-267, -1446.9], [-438.9, -1475.8], [-766.5, -1657.2], [-1008.9, -1707.5],
    [-1071.3, -1927], [-896.9, -2106.5], [-1054.6, -2288.5], [-1114.4, -2551.3], [-940.7, -2706.3],
    [-1026.1, -2936.9], [-1134.8, -3237.8], [-1241.2, -3391.9], [-1085, -3480.1], [-848.9, -3336.7],
    [-860.4, -3044.9], [-762, -2792.7], [-590.5, -2819], [-456.1, -2716.2], [-590.8, -2535.7],
    [-773.7, -2322.1], [-573.7, -2177.1], [-440.8, -2320], [-333.1, -2605.2], [-132.7, -2741.2],
    [-51.1, -2467.6], [-219.9, -2271.4], [-207.8, -2044.4], [-457, -1942.3], [-337.9, -1741.7],
    [-60.3, -1671.8], [3.3, -1494.8], [-103.7, -1250.6], [77.9, -1169], [203.9, -1316.5],
    [127.1, -1539.8], [35.5, -1780.9], [-130.2, -2028.7], [-32.1, -2105.2], [53.6, -2043.2],
    [130.3, -1738], [209.3, -1437], [253.1, -1140.1], [349.1, -1007], [250.7, -955.1],
    [236.6, -621.3], [153, -450], [35, -234],
  ]),
  circuit({
    id: 'airport', name: 'Flugvöllur', lat: airstrip.lat, lon: airstrip.lon,
    title: tr('Runway Sprint', 'Á flugbrautinni'),
    description: tr('The only paved circuit. Follow Áin inland and brake for the last left before the runway.',
      'Eina malbikaða brautin. Áin vísar leiðina inn dalinn. Hemlaðu fyrir síðustu vinstribeygjuna.'),
    difficulty: 1, laps: 2, width: 15, seed: 707, theme: 'meadow',
  }, runwayPlan, 0.057),
]

// Laps in a full circuit race, Cup rounds included. A dev switch races
// another count before the flip: the SANDUR_LAPS=2 environment variable
// under Node (tests and scripts), or ?laps=2 on the Vite dev server.
// Release builds ignore both.
const shippedLaps = 3 as 2 | 3
function devLaps(): 2 | 3 | undefined {
  if (import.meta.env?.PROD) return undefined
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  let value = env?.SANDUR_LAPS
  if (value === undefined && import.meta.env?.DEV && typeof location !== 'undefined')
    value = new URLSearchParams(location.search).get('laps') ?? undefined
  return value === '2' || value === '3' ? Number(value) as 2 | 3 : undefined
}
export const raceLaps: 2 | 3 = devLaps() ?? shippedLaps

// Keep the full valley routes available to other activities and old events.
export const racingTracks: Track[] = tracks.map(site => {
  const { plan, width, grade, difficulty, description } = familyCircuits[site.id]
  return circuit({ ...outlines.get(site)!, openSides: true, laps: raceLaps, width, difficulty, description }, plan, grade)
})

// A timed lap or network round may override laps while sharing the geometry.
const racingRoutes = new Set(racingTracks.map(track => track.at))
export function isRacingTrack(track: Pick<Track, 'at'>) {
  return racingRoutes.has(track.at)
}

// A full race on a circuit: the laps every festival feature, the silk game
// and the Cup's Pro grid are built for. Timed laps and network rounds share
// the geometry with fewer laps and go without them.
export function isFullRace(track: Pick<Track, 'at' | 'laps'>) {
  return isRacingTrack(track) && track.laps === raceLaps
}

// Selected IS 50V Samgöngur vectors in [longitude, latitude], simplified to 5 m.
// Ingjaldssandsvegur (624) is followed by the short access roads.
export const surveyRoads: [number, number][][] = [
  [
    [-23.6402, 65.9908], [-23.6428, 65.9928], [-23.6458, 65.9949], [-23.6466, 65.9956],
    [-23.6469, 65.9961], [-23.6469, 65.9968], [-23.6466, 65.9974], [-23.6442, 65.9998],
    [-23.644, 66.0004], [-23.6441, 66.0014], [-23.6446, 66.0023], [-23.6452, 66.0028],
    [-23.6484, 66.0049], [-23.6488, 66.005], [-23.6499, 66.0056], [-23.6501, 66.0059],
    [-23.65, 66.0061], [-23.6494, 66.0063], [-23.6485, 66.0063], [-23.6476, 66.0061],
    [-23.6469, 66.0061], [-23.6466, 66.0062], [-23.6465, 66.0064], [-23.6467, 66.0066],
    [-23.6496, 66.0074], [-23.6499, 66.0076], [-23.6512, 66.008], [-23.6521, 66.0081],
    [-23.654, 66.0086], [-23.6545, 66.0086], [-23.6553, 66.0088], [-23.6557, 66.0088],
    [-23.6564, 66.009], [-23.6568, 66.0092], [-23.6584, 66.0096], [-23.6587, 66.0098],
    [-23.6594, 66.01], [-23.6602, 66.0105], [-23.6605, 66.0111], [-23.6604, 66.0117],
    [-23.66, 66.012], [-23.659, 66.0132], [-23.6571, 66.0144], [-23.6571, 66.0147],
    [-23.6578, 66.0152], [-23.6599, 66.0158], [-23.6632, 66.0158], [-23.6636, 66.0157],
    [-23.6673, 66.0157], [-23.6685, 66.0155], [-23.6689, 66.0155], [-23.6692, 66.0154],
    [-23.6704, 66.0154], [-23.671, 66.0156], [-23.6713, 66.0159], [-23.6709, 66.0161],
    [-23.6705, 66.0162], [-23.6694, 66.0162], [-23.6677, 66.0165], [-23.6672, 66.0165],
    [-23.6671, 66.0166], [-23.6673, 66.0167], [-23.6683, 66.0167], [-23.6686, 66.0168],
    [-23.669, 66.0168], [-23.6715, 66.0175], [-23.6727, 66.0208], [-23.6727, 66.0213],
    [-23.6717, 66.0218], [-23.6707, 66.0226], [-23.6709, 66.0245], [-23.6714, 66.0253],
    [-23.6737, 66.0275], [-23.6753, 66.0301], [-23.6768, 66.0316], [-23.6774, 66.0319],
    [-23.6785, 66.0322], [-23.679, 66.0322], [-23.6794, 66.0323], [-23.6807, 66.0323],
    [-23.6812, 66.0324], [-23.6834, 66.0324], [-23.6838, 66.0325], [-23.6862, 66.0325],
    [-23.6865, 66.0326], [-23.6871, 66.0326], [-23.6871, 66.0331], [-23.6877, 66.0338],
    [-23.6889, 66.0348], [-23.6933, 66.0378], [-23.6939, 66.039], [-23.6938, 66.042],
    [-23.6941, 66.0434], [-23.6983, 66.051], [-23.699, 66.0531], [-23.699, 66.0539],
    [-23.6995, 66.0558], [-23.6998, 66.0561], [-23.7003, 66.0561], [-23.7004, 66.0562],
    [-23.7011, 66.0562], [-23.7015, 66.0563], [-23.7028, 66.0563], [-23.7032, 66.0564],
    [-23.7044, 66.0564], [-23.7048, 66.0565], [-23.7058, 66.0565], [-23.706, 66.0566],
    [-23.7059, 66.0572],
  ],
  [
    [-23.6958, 66.0466], [-23.6974, 66.0465], [-23.6986, 66.0463],
  ],
  [
    [-23.6799, 66.0323], [-23.6793, 66.0334], [-23.6792, 66.0339], [-23.6799, 66.0348],
    [-23.6801, 66.0349], [-23.6816, 66.0349], [-23.6819, 66.0348], [-23.6827, 66.0348],
    [-23.6838, 66.0344], [-23.6841, 66.0345], [-23.6842, 66.0347],
  ],
  [
    [-23.6998, 66.0561], [-23.7013, 66.0569], [-23.7014, 66.0571], [-23.7026, 66.0577],
    [-23.7029, 66.0577], [-23.7036, 66.0579], [-23.7047, 66.058], [-23.7054, 66.0582],
    [-23.7065, 66.0583], [-23.7074, 66.0585], [-23.7078, 66.0584], [-23.7082, 66.0584],
    [-23.7084, 66.0585], [-23.7089, 66.0585], [-23.7101, 66.0589], [-23.7109, 66.0593],
    [-23.7119, 66.0596], [-23.7122, 66.0598], [-23.7125, 66.0598], [-23.7126, 66.0599],
    [-23.713, 66.0599], [-23.7135, 66.0602],
  ],
  [
    [-23.687, 66.0326], [-23.687, 66.0324], [-23.6859, 66.0316], [-23.6854, 66.0307],
    [-23.6849, 66.0302], [-23.6841, 66.0297], [-23.6833, 66.029], [-23.6831, 66.0282],
  ],
  [
    [-23.6939, 66.039], [-23.695, 66.039], [-23.6953, 66.0389], [-23.6981, 66.0389],
    [-23.6984, 66.0388], [-23.6991, 66.0388],
  ],
  [
    [-23.6938, 66.0415], [-23.6999, 66.0415],
  ],
  [
    [-23.7057, 66.0565], [-23.7062, 66.0565], [-23.7064, 66.0566], [-23.7076, 66.0566],
    [-23.7079, 66.0567], [-23.7086, 66.0567], [-23.7089, 66.0568],
  ],
]

// Distinguish stretches following a surveyed road from fictional links. The
// heading test avoids marking the point where a route merely crosses a road.
export function followsRoad(track: Track, distance: number): boolean {
  const { position, forward } = track.at(distance)
  if (track.id === 'airport') {
    const { along, lateral } = runway.project(position.x, position.z)
    if (along >= 0 && along <= airstrip.length && Math.abs(lateral) <= airstrip.width / 2) return true
  }
  for (const line of surveyRoads) {
    for (let i = 1; i < line.length; i++) {
      const [lon, lat] = line[i - 1]
      const x = position.x - (lon - track.lon) * 45400
      const z = position.z - (track.lat - lat) * 111500
      const dx = (line[i][0] - lon) * 45400
      const dz = (lat - line[i][1]) * 111500
      const squared = dx * dx + dz * dz
      const dot = forward.x * dx + forward.z * dz
      if (dot * dot < 0.88 * squared) continue
      const f = Math.max(0, Math.min(1, (x * dx + z * dz) / squared))
      if ((x - f * dx) ** 2 + (z - f * dz) ** 2 < 15 ** 2) return true
    }
  }
  return false
}
