import type { Dwelling, Shed } from './farm-buildings'

// Measured centres, long-axis bearings and approximate envelopes adapted from
// © OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright.
// Split the compound outlines into wings. The earlier sheep-house wings and former
// farm sites have approximate footprints inferred from photographs and pins.
type Model = Dwelling | Shed | 'zinc' | 'westBarn' | 'astunBarn' | 'hraunBarn' | 'church' | 'cellar' | 'walls' | 'footing' | 'garage' | 'sheepFront' | 'sheepBack'
type Parcel = [model: Model, lat: number, lon: number, bearing: number, width: number, length: number,
  height?: number, offsetX?: number, offsetZ?: number]
/** The house of a farm that a visit brings along itself, with an inside. On the drive there the farm's own one stands. */
export const brings = (visit: string | undefined, travelling: boolean) => visit === 'bakery' && !travelling ? 'astunBarn' : undefined
export const parcels: Parcel[] = [
  ['brekka', 66.0347646, -23.6846637, 172.6, 7.1, 13.6],
  // Working-era L, from the family views and OSM way 279195940. The
  // perpendicular sheds share the same anchor and grade as the tall wing.
  ['garage', 66.0348737, -23.6838478, 166.8, 6.4, 36, 0, -12.2],
  ['sheepFront', 66.0348737, -23.6838478, 76.8, 9.75, 24.5, 0, 3.375, 3.25],
  ['sheepBack', 66.0348737, -23.6838478, 76.8, 9.75, 24.5, 0, 13.125, 3.25],
  ['hraun', 66.0282841, -23.6835325, 178.6, 11.7, 14.8],
  ['oxide', 66.0281281, -23.6843698, 86, 4.8, 5.6, 2.8],
  ['hraunBarn', 66.027466, -23.6842058, 83.1, 20.9, 21.4, 3.5, -1.75, 4.45],
  ['hraunBarn', 66.027466, -23.6842058, -6.9, 8.45, 24.3, 3.1, 10.75, 0],
  ['slate', 66.0266083, -23.6838337, 84.9, 3.6, 6.9, 2.8],
  ['astun', 66.0460031, -23.6991255, 174.5, 9.2, 11.6],
  ['astunBarn', 66.0462779, -23.6993818, 78.2, 8.9, 15.1, 3.2],
  ['vonarland', 66.0413753, -23.7001361, 90.6, 6.5, 12.6],
  ['south', 66.0557724, -23.7049218, 156, 11.9, 13.6],
  ['oxide', 66.0561366, -23.7057688, 158.7, 20.9, 19.6, 3.7, 2.5, 8.8],
  ['oxide', 66.0561366, -23.7057688, 158.7, 13.2, 17.3, 3.2, -.1, -9.9],
  ['west', 66.0568713, -23.7087458, 145.4, 13.4, 18.2],
  ['westBarn', 66.0570218, -23.7090381, 53.8, 15.1, 15.8, 3.5],
  ['saebol', 66.057152, -23.7049165, 81, 10.5, 20.5, 0, -1.8],
  ['zinc', 66.0575478, -23.7055518, 115.3, 15.5, 33.3, 4.1, 5.7],
  ['zinc', 66.0575478, -23.7055518, 115.3, 11.5, 9.4, 3.2, -7.9, -4.4],
  ['church', 66.057356, -23.7036313, 223.2, 6.5, 9.6],
  ['cellar', 66.0388, -23.69948, 90, 8, 8],
  ['walls', 66.042, -23.6807, 171, 7, 15],
  ['footing', 66.042, -23.6807, 171, 5, 9, 0, -8, 3],
  ['footing', 66.0203, -23.6789, 126, 6, 11],
]
