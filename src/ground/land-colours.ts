// What each kind of land reflects (linear), so that the game's own daylight shows the art direction's swatch.
// Solved by laying flat colours on the sunlit floor and reading the picture back (design-ground.md, section 3); do it
// again whenever the light, the exposure or the tone curve changes.
const table = {
  hay: [.226, .316, .086], stubble: [.327, .325, .129], regrowth: [.195, .324, .081], // #8aa63c #a8a85a #7fa838
  heath: [.213, .194, .099], shrub: [.093, .091, .063], moss: [.237, .274, .114], straw: [.377, .309, .151], bog: [.126, .145, .075], // #86804a #4a4a33 #8e9a52 #b5a468 #5f6a3a
  gravel: [.223, .222, .218], drySand: [.391, .354, .292], strand: [.678, .559, .372], wetSand: [.300, .235, .155], // #8a8a86 #b9b09c #e3d2ac
  scree: [.251, .219, .186], basalt: [.125, .109, .095], redBed: [.181, .092, .073], lichen: [.327, .341, .277], // #93897b #5e554c #7a4a3a #a9ad98
  rolled: [.374, .319, .254], stone: [.188, .166, .149], earth: [.086, .062, .042], peat: [.032, .028, .020],
} satisfies Record<string, [number, number, number]>
export type LandColour = keyof typeof table
export const landColours: Readonly<Record<LandColour, readonly [number, number, number]>> = table
/** hay, heath and the others as constants of a shader: LAND_HAY and so on. */
export const landColourGLSL = Object.entries(table).map(([name, c]) =>
  'const vec3 LAND_' + name.replace(/[A-Z]/g, l => '_' + l).toUpperCase() + ' = vec3(' + c.map(v => v.toFixed(4)).join(', ') + ');').join('\n') + '\n'
