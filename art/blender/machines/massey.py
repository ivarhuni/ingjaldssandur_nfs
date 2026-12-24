"""The five red tractors. One kit of parts, five characters.

Places of wheels, seat, driver, lamps, roof and tail are those of src/tractor.ts
(the physics, the item mounts and the driver's seat lean on them): change
neither here alone.
"""
import numpy as np
import kit
from kit import *
from machine import Machine
from racers import Racing

X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
THRIFT = (.55, .27, .27)       # where the search for a machine that fits its budget begins


class Spec:
    """Measures shared with src/tractor.ts."""

    def __init__(s, name):
        s.name = name
        rally, rod, puller, best = (name == 'massey-' + k for k in ('rally', 'rod', 'super', 'max'))
        s.rally, s.rod, s.puller, s.max = rally, rod, puller, best
        s.legacy = not (rally or rod or puller or best)
        s.rearR = .76 if rod else 1.01 if puller else .86 if best else .92
        s.frontR = .405 if rod else .39 if puller else .49 if best else .615 if rally else .52
        s.rearW = .69 if puller or best or rod else .55
        s.frontW = .21 if puller else .44 if rod or best else .33
        s.rearX = 1.265 - s.rearW / 2
        s.rearZ = 1.1 if puller else 1.18
        s.frontZ = -1.77 if puller else -1.652 if rod else -1.43
        s.frontX = .84
        s.top = 1.32 if rod else 1.49 if best else 1.65
        s.deck = s.rearR + .514
        s.guardR = s.rearR + .112
        s.guardA = -.54 if rod else -.79 if puller else -1.228
        s.guardW = s.rearW + .072
        s.tailZ, s.tailY = s.rearZ + s.guardR * .807, s.rearR + s.guardR * .596
        s.eye = 1.785 if rod else 2.123 if rally else 1.896 if best else 2.073
        s.seat = s.eye - .738
        # The open cabs (src/tractor-cab.ts), and the closed ones of the Fjall and the Redline.
        s.roof = 2.19 if rod else 2.57 if puller else 2.812 if rally else 2.344 if best else 2.61
        s.belt = 1.318 if rod else 1.627 if puller else s.top + .06 if rally or best else 1.537
        s.width = .49 if rod or puller else .551 if rally or best else .54
        s.wind = .414 if rod else .38 if puller else .152 if rally else .510 if best else .131
        s.back = 1.204 if rod else 1.268 if puller else 1.516 if rally else 1.288 if best else 1.429
        s.brow = s.roof - (.138 if rod else .185 if puller else .187 if rally or best else .142)
        s.post = .053 if rally else .193 if best else .079
        s.rear = 1.57 if rally else 1.482 if best else 1.414
        s.can = .154 if best else .104
        # How far bonnet, front axle, back axle and seat stand from those of the old one.
        s.hood, s.fore, s.low, s.up = s.top - 1.65, s.frontR - .52, s.rearR - .92, s.eye - 2.073
        # Red is the tin. Each has one more colour, on the roof first of all.
        s.second = 'white' if rally else 'glossy' if rod else 'polished' if puller else 'yellow' if best else 'cream'


def badge(row, col, w, h, at, a, b):
    """A piece of the lettering sheet of src/tractor.ts."""
    at, a, b = V(*at), V(*a), V(*b)
    q = np.array([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]])
    P = at + np.outer(q[:, 0] * w, a) + np.outer(q[:, 1] * h, b)
    x, y = (q + .5).T
    v = y * .235 if (row, col) == (2, 0) else 1 - (row + (1 - y) * (2 if row == 2 else 1)) * .25
    return Mesh(P, np.tile(np.cross(a, b), (4, 1)), [[0, 1, 2], [0, 2, 3]], None, np.stack([(col + x) * (1 if row == 0 else .5), v], 1))


def crest(w, at, a, b):
    m = badge(1, 0, w, w * .65, at, a, b)
    m.uv = np.array([[168, 376], [336, 376], [336, 269], [168, 269]]) / [1024, 512] * [1, -1] + [0, 1]
    return m


def lensed(m, c, w, h, round_=False):
    """Where the moulded glass of src/tractor-lights.ts lies on a lamp."""
    m.uv = np.stack([(.25 if round_ else .75) + .46875 * (m.P[:, 0] - c[0]) / w, .5 + .9375 * (m.P[:, 1] - c[1]) / h], 1)
    return m


def guided(m, c, w, h):
    """The same for a strip whose filament runs its whole length."""
    x, y = (m.P[:, 0] - c[0]) / w, (m.P[:, 1] - c[1]) / h
    m.uv = np.stack([.75 + .423 * (x if w >= h else y), .52 + .44 * (y if w >= h else x)], 1)
    return m


def swell(x, c, w):
    """A pressed rib: flat on top, soft at the feet."""
    return step(w - np.abs(x - c), 0, w * .55)


class Tractor(Racing, Machine):
    lensed, guided, badge = staticmethod(lensed), staticmethod(guided), staticmethod(badge)
    hull = staticmethod(lambda p: _hull(p))

    def __init__(s, name):
        super().__init__()
        d = s.d = Spec(name)
        s.at, s.pair = V(0, 0, 0), False
        s.measure = {'pin': [.612, d.frontR, d.frontZ], 'link': [.335, .735 + d.low, -.30]}
        v8 = d.rod or d.puller or d.max
        # Everything on the engine hangs from the bonnet, and shakes with it.
        s.at, s.rocks = V(0, d.hood, 0), True
        if v8:
            s.vee()
            (s.zoomies if d.puller else s.lakes if d.rod else s.collectors)()
        else:
            s.engine()
        if d.legacy or d.rally:
            s.stack()
        elif d.max:
            s.at, s.pair = V(0, d.hood - .02, 0), True
            s.stack()
            s.at, s.pair = V(0, d.hood, 0), False
        if d.puller:
            s.blower()
        elif d.rod:
            s.trumpets()
        s.rocks = False
        if d.max:
            s.scoop()
        elif not d.puller:
            s.scoop('turbo')
        s.radiator()
        s.at = V(0, d.fore, 0)
        s.front()
        s.at = V(0, d.low, 0)
        s.gearbox()
        s.steps()
        s.at = V(0, 0, 0)
        s.controls()
        s.axle()
        s.bonnet()
        s.nose()
        s.lamps()
        s.seat()
        s.cab()
        s.glazing()
        s.guards()
        s.tail()
        s.linkage()
        s.wings()
        if d.legacy:
            s.weights()
        elif d.puller:
            s.sled()
            s.skids()
        elif d.rally:
            s.fenders()
        else:
            s.splitter()
        if d.max:
            s.diffuser()
        if not v8:
            s.bullbar('' if d.rally else 'rally')
        s.wheels()

    def add(s, label, mat, m, side=False, option='', live=''):
        if m is None:
            return
        if s.pair:
            m, side = join([m, m.mirrored()]), False
        super().add(label, mat, put(m, s.at) if s.at.any() else m, side, option, live)

    def wheels(s):
        """Plain tyres, so that the light knows they are there."""
        d = s.d
        s.ghosts = []
        for x, y, z, r, w in ((d.frontX, d.frontR, d.frontZ, d.frontR, d.frontW), (d.rearX, d.rearR, d.rearZ, d.rearR, d.rearW)):
            m = turn([(-w / 2, .5 * r), (-w / 2, .86 * r), (-w * .4, .96 * r), (w * .4, .96 * r), (w / 2, .86 * r), (w / 2, .5 * r)], (x, y, z), X, 24)
            s.ghosts.append(dict(label='tyre', mat='rubber', m=m, side=True, option=''))

    # ---- the engine -----------------------------------------------------

    def engine(s):
        d = s.d
        z0 = -.98
        cyl = [z0 - .255, z0, z0 + .255]
        c = Casting(.0062, .10)
        c.add(block((0, .86, z0), (.40, .24, .82), .035))
        c.add(block((0, 1.07, z0), (.31, .25, .80), .02), .02)
        for z in cyl:
            for g in (1, -1):
                c.add(pill((g * .072, .93, z), (g * .072, 1.13, z), .100), .022)
        # Webs between the cylinders, the oil gallery and the pads things bolt to.
        for z in (z0 - .1275, z0 + .1275):
            c.both(lambda g: block((g * .165, 1.0, z), (.035, .24, .022), .006), .012)
        c.add(pill((.185, .90, z0 - .39), (.185, .90, z0 + .39), .024), .016)
        c.add(block((0, .755, z0), (.44, .022, .85), .006), .006)
        c.add(block((.205, 1.045, z0 - .30), (.05, .13, .16), .01), .012)
        c.add(drum((.18, .87, z0 + .12), (.235, .87, z0 + .12), .064), .012)
        c.add(drum((-.17, .80, z0 + .22), (-.17, .80, z0 + .43), .078), .02)
        c.add(block((0, .95, z0 + .405), (.46, .50, .035), .012), .010)
        s.add('block', 'iron', oiled(c.mesh(), lambda P, N: .5 * step(P[:, 1], .95, .72)))
        # The sump hangs from its flange by a row of bolts.
        c = Casting(.0065, .10)
        c.add(block((0, .738, z0), (.43, .020, .84), .005))
        c.add(block((0, .672, z0 + .10), (.33, .125, .60), .045), .012)
        c.add(block((0, .70, z0 - .2), (.31, .075, .42), .03), .02)
        c.add(drum((0, .62, z0 + .20), (0, .598, z0 + .20), .028), .008)
        for z in np.linspace(-.16, .30, 5):
            c.add(block((0, .632, z0 + z), (.25, .06, .012), .004), .008)
        s.add('sump', 'iron', oiled(c.mesh(), .45))
        s.add('sump bolts', 'zinc', bolt((0, .596, z0 + .20), -Y, .021))
        zs = np.linspace(-.38, .38, 9)
        s.add('sump bolts', 'zinc', bolts([(.198, .728, z0 + z) for z in zs], -Y, .0105), True)
        # The head, its nuts, and what sits on it.
        c = Casting(.0058, .10)
        c.add(block((0, 1.243, z0), (.35, .092, .81), .012))
        for z in cyl:
            for dz in (-.055, .055):
                c.add(drum((-.16, 1.232, z + dz), (-.196, 1.232, z + dz), .034), .010)
                c.add(drum((.15, 1.236, z + dz), (.186, 1.236, z + dz), .030), .010)
            c.add(drum((.115, 1.27, z), (.135, 1.318, z), .024), .008)
        c.add(drum((.0, 1.23, z0 - .40), (.0, 1.23, z0 - .445), .05), .012)
        s.add('head', 'iron', c.mesh())
        gasket = box((0, 1.1965, z0), (.353, .0035, .813), .001, 0)
        s.add('gasket', 'copper', gasket)
        s.add('head nuts', 'steel', bolts([(.150, 1.289, z0 + z) for z in np.linspace(-.37, .37, 7)], Y, .0145), True)
        c = Casting(.006, .09)
        c.add(block((0, 1.337, z0), (.205, .085, .72), .032))
        c.add(block((0, 1.298, z0), (.245, .012, .76), .004), .008)
        for z in np.linspace(-.24, .24, 7):
            c.add(block((0, 1.381, z0 + z), (.15, .010, .010), .003), .006)
        c.add(drum((0, 1.36, z0 - .27), (0, 1.398, z0 - .27), .040), .010)
        s.add('rocker cover', 'scarlet' if not d.legacy else 'iron', oiled(c.mesh(), lambda P, N: 1. * np.exp(-(((P[:, 2] - z0 + .27) / .12) ** 2))))
        s.add('filler cap', 'black', turn([(0, .047), (.010, .050), (.020, .050), (.026, .044), (.027, 0)], (0, 1.396, z0 - .27), Y, 24))
        s.add('cover bolts', 'zinc', bolts([(.112, 1.304, z0 + z) for z in (-.34, -.17, 0, .17, .34)], Y, .0095), True)

        # Three injectors with their lines from the pump, and the thin pipe that takes back the leak.
        pump = V(.255, 1.045, z0 - .30)
        c = Casting(.004, .16)
        c.add(drum(pump + [0, 0, -.075], pump + [0, 0, .035], .046))
        c.add(drum(pump + [0, 0, .035], pump + [0, 0, .078], .040), .004)
        c.add(block(pump + [.004, .050, -.015], (.050, .040, .085), .008), .006)
        c.add(block(pump + [0, 0, -.080], (.115, .105, .014), .012), .006)
        c.add(drum(pump + [.02, -.03, 0], pump + [.062, -.03, 0], .016), .005)
        s.add('pump', 'alloy', oiled(c.mesh(), .35))
        s.add('pump bolts', 'zinc', bolts([pump + [x, y, -.072] for x in (-.042, .042) for y in (-.038, .038)], Z, .0085))
        s.add('pump lever', 'zinc', join([pressed(rect(.075, .014, .006), .004, plane(pump + [.054, .055, -.015], (0, .3, .95), (0, .95, -.3))), bolt(pump + [.050, .055, -.015], X, .009)]))
        for i, z in enumerate(cyl):
            top = V(.157, 1.366, z)
            s.add('injector', 'steel', join([rod((.127, 1.300, z), (.146, 1.346, z), .0125, 12), rod((.142, 1.336, z), (.158, 1.374, z), .0085, 10)]))
            s.add('injector', 'zinc', join([bolt((.146, 1.346, z), (.38, .92, 0), .0155, False), box((.128, 1.306, z), (.020, .012, .072), .003, 1, euler(0, 0, -.38)),
                                            bolt((.130, 1.312, z - .027), (.38, .92, 0), .0085), bolt((.130, 1.312, z + .027), (.38, .92, 0), .0085)]))
            a = tau * (i / 3) + .5
            out = pump + [np.cos(a) * .024, np.sin(a) * .024, .078]
            s.add('fuel line', 'steel', tube([out, out + [0, 0, .045 + .012 * i], (.247 + .009 * i, 1.12 + .02 * i, z0 - .13 + .02 * i), (.236 + .009 * i, 1.305 + .014 * i, z - .03), (.215, 1.375 + .006 * i, z), top + [.018, .002, 0]], .0042, 7, .028))
            s.add('fuel line', 'zinc', join([bolt(out, Z, .0085, False), bolt(top + [.002, -.004, 0], (.9, .1, 0), .0082, False)]))
        s.add('leak pipe', 'copper', tube([(.160, 1.380, cyl[0]), (.160, 1.396, cyl[0] + .05), (.160, 1.396, cyl[1] - .05), (.160, 1.384, cyl[1]), (.160, 1.396, cyl[1] + .05), (.160, 1.396, cyl[2] - .05), (.160, 1.382, cyl[2]), (.185, 1.30, cyl[2] + .09), (.23, 1.21, cyl[2] + .04)], .0030, 6, .02))
        # Two fuel filters under one alloy head, glass below them.
        f = V(.262, 1.205, z0 + .19)
        c = Casting(.0045, .15)
        for dz in (-.056, .056):
            c.add(drum(f + [0, -.012, dz], f + [0, .022, dz], .050))
        c.add(block(f + [-.030, .004, 0], (.055, .034, .15), .008), .008)
        s.add('filter head', 'alloy', c.mesh())
        for dz in (-.056, .056):
            s.add('filter', 'zinc', turn([(0, .045), (-.004, .047), (-.075, .047), (-.080, .044)], f + [0, -.012, dz], Y, 22, open_=False))
            s.add('filter', 'brass', join([turn([(0, .044), (-.026, .040), (-.032, .028), (-.034, 0)], f + [0, -.092, dz], Y, 20), bolt(f + [0, .022, dz], Y, .012)]))
        s.add('fuel hose', 'black', join([tube([f + [.0, .012, -.10], f + [.01, .0, -.17], pump + [.02, .08, .05], pump + [.02, .066, -.01]], .0062, 8, .03),
                                          tube([f + [-.01, .012, .10], f + [-.02, .02, .20], (.22, 1.24, -.42), (.20, 1.33, -.30)], .0062, 8, .04)]))
        # The oil filter hangs, the dipstick stands, the breather bends down.
        s.add('oil filter', 'black', turn([(0, .052), (-.012, .056), (-.150, .056), (-.168, .046), (-.172, 0)], (.262, .925, z0 + .12), Y, 26))
        c = Casting(.005, .14)
        c.add(drum((.262, .925, z0 + .12), (.262, .955, z0 + .12), .058)).add(block((.225, .92, z0 + .12), (.06, .08, .09), .012), .012)
        s.add('oil filter head', 'iron', oiled(c.mesh(), .6))
        s.add('filter bolts', 'zinc', bolts([(.262, .956, z0 + .12)], Y, .015))
        s.add('dipstick', 'steel', join([tube([(.205, .90, z0 + .27), (.232, .98, z0 + .28), (.236, 1.13, z0 + .29)], .0048, 7, .03), turn([(0, .010), (.006, .012), (.012, .010)], (.236, 1.128, z0 + .29), Y, 10),
                                         tube([(.236 + .014 * np.sin(a), 1.158 - .014 * np.cos(a), z0 + .29) for a in np.linspace(0, tau, 13)], .0024, 5)]))
        s.add('breather', 'black', tube([(-.10, 1.34, z0 + .30), (-.19, 1.35, z0 + .31), (-.225, 1.27, z0 + .31), (-.225, .80, z0 + .33)], .0135, 10, .04))
        # A plate over the tappets, core plugs, a drain tap.
        s.add('tappet cover', 'iron', join([pressed(rect(.42, .115, .018), .008, plane((.196, .985, z0 + .10), (0, 0, -1), (0, 1, 0))), pressed(rect(.36, .07, .012), .014, plane((.198, .985, z0 + .10), (0, 0, -1), (0, 1, 0)), .006)]))
        s.add('tappet cover', 'zinc', bolts([(.205, .985 + y, z0 + .10 + z) for y in (-.044, .044) for z in (-.19, 0, .19)], X, .0085))
        for z in cyl:
            s.add('core plug', 'zinc', turn([(0, .029), (.004, .029), (.004, .025), (-.004, .021), (-.005, 0)], (-.176, 1.035, z + .02), -X, 20))

        # Exhaust side. Three pairs of ports into one log, bronze nuts, and a flange for the pipe.
        c = Casting(.0052, .12)
        c.add(pill((-.262, 1.226, cyl[0] - .05), (-.268, 1.226, cyl[2] + .13), .037, .044))
        for z in cyl:
            for dz in (-.055, .055):
                c.add(drum((-.198, 1.232, z + dz), (-.262, 1.227, z + dz), .029), .022)
                c.add(block((-.201, 1.232, z + dz), (.013, .090, .066), .008), .006)
        c.add(pill((-.268, 1.226, cyl[2] + .13), (-.35, 1.228, cyl[2] + .185), .046), .03)
        c.add(drum((-.37, 1.230, cyl[2] + .19), (-.388, 1.231, cyl[2] + .196), .072), .008)
        s.add('manifold', 'rust', c.mesh())
        s.add('manifold nuts', 'brass', bolts([(-.208, 1.232 + g * .035, z + dz) for z in cyl for dz in (-.055, .055) for g in (1, -1)], -X, .0095))
        # Starter motor with its switch on its back.
        m = V(-.172, .80, z0 + .20)
        s.add('starter', 'black', join([turn([(0, .0), (.0, .044), (.008, .054), (.030, .057), (.150, .057), (.165, .061), (.205, .061), (.21, .05), (.21, 0)], m + [0, 0, -.22], Z, 26),
                                        turn([(0, 0), (0, .022), (.005, .026), (.10, .026), (.105, .022), (.105, 0)], m + [-.035, .078, -.15], Z, 18)]))
        s.add('starter', 'copper', join([rod(m + [-.035, .078, -.15], m + [-.035, .078, -.172], .006, 8), box(m + [-.022, .058, -.166], (.012, .05, .004), .001, 0)]))
        s.add('starter', 'zinc', join([bolt(m + [-.035, .078, -.172], -Z, .009), bolts([m + [x, y, -.222] for x, y in ((-.03, .02), (.03, -.02))], -Z, .007)]))
        s.add('cable', 'rubber', tube([m + [-.035, .078, -.168], m + [-.05, .11, -.20], m + [-.03, .19, -.16], (-.21, 1.06, z0 + .36), (-.20, 1.16, z0 + .46)], .0085, 8, .04))

        # Timing case, water pump and what the belt drives.
        front = z0 - .41
        lobes = [(0, .86, .135), (.115, .995, .10), (-.075, 1.06, .085)]
        c = Casting(.0055, .11)
        for x, y, r in lobes:
            c.add(drum((x, y, front), (x, y, front - .052), r), .04)
        c.add(drum((0, .86, front - .05), (0, .86, front - .075), .058), .010)
        s.add('timing case', 'iron', c.mesh())
        rim = [(np.cos(a) * r * .90 + x, np.sin(a) * r * .90 + y, front - .053) for x, y, r in lobes for a in np.arange(0, tau, tau / 8)
               if all(np.hypot(np.cos(a) * r * .9 + x - u, np.sin(a) * r * .9 + y - v) > q * .97 for u, v, q in lobes if (u, v) != (x, y))]
        s.add('timing bolts', 'zinc', bolts(rim, -Z, .0092))
        # Intake on the right: a log under the injectors, a rubber elbow, up to the bowl beside the bonnet.
        c = Casting(.0055, .12)
        c.add(pill((.232, 1.214, cyl[0] - .02), (.232, 1.214, cyl[2] + .06), .028))
        for z in cyl:
            c.add(drum((.188, 1.232, z + .055), (.232, 1.216, z + .055), .024), .015)
        s.add('intake', 'alloy', c.mesh())
        s.drive(front, .86)

    def drive(s, front, crank):
        """Water pump, belt, dynamo and fan."""
        w = V(0, 1.135, front)
        c = Casting(.005, .12)
        c.add(drum(w, w + [0, 0, -.045], .062)).add(drum(w + [0, 0, -.045], w + [0, 0, -.085], .030), .02)
        c.add(pill(w + [-.03, .02, -.02], w + [-.11, .055, -.03], .030), .02)
        c.add(drum(w + [-.105, .053, -.03], w + [-.150, .072, -.034], .027), .008)
        s.add('water pump', 'iron', c.mesh())
        zb = front - .102                                  # the belt runs here
        sheave = lambda r, wide=.020: [(-wide, 0), (-wide, r + .008), (-wide + .003, r + .010), (-wide + .008, r + .008), (-.004, r - .009), (.004, r - .009), (wide - .008, r + .008), (wide - .003, r + .010), (wide, r + .008), (wide, 0)]
        dyn = V(.262, 1.105, front + .02)
        wheels = [(0, crank, .082), (dyn[0], dyn[1], .043), (0, 1.135, .070)]
        s.add('pulleys', 'black', join([turn(sheave(r), (x, y, zb), Z, 30, 26) for x, y, r in wheels]))
        s.add('pulleys', 'zinc', join([bolt((0, crank, zb - .020), -Z, .022), bolt((dyn[0], dyn[1], zb - .020), -Z, .016)]))
        pts = np.vstack([np.stack([x + (r + .001) * np.cos(np.arange(0, tau, .11)), y + (r + .001) * np.sin(np.arange(0, tau, .11))], 1) for x, y, r in wheels])
        loop = _hull(pts)
        s.add('belt', 'rubber', bar(np.c_[loop, np.full(len(loop), zb)], [(-.0075, -.004), (.0075, -.004), (.0055, .007), (-.0055, .007)][::-1], Z, closed=True))
        # The dynamo: a cast nose, slots at both ends and long bolts.
        s.add('dynamo', 'black', join([turn([(-.062, 0), (-.062, .036), (-.055, .048), (-.048, .060), (.120, .060), (.128, .052), (.132, 0)], dyn, Z, 28)]))
        s.add('dynamo', 'alloy', join([turn([(-.064, .026), (-.064, .058), (-.060, .062), (-.040, .062), (-.040, .058)], dyn, Z, 28), turn([(.108, .058), (.108, .062), (.126, .062), (.131, .054)], dyn, Z, 28)]))
        s.add('dynamo', 'dark', join([box(dyn + [.0605 * np.cos(a), .0605 * np.sin(a), -.052], (.010, .012, .010), .001, 0, euler(0, 0, a)) for a in np.arange(0, tau, tau / 10)]))
        s.add('dynamo', 'zinc', join([bolts([dyn + [.045 * np.cos(a), .045 * np.sin(a), .131] for a in (.6, 3.7)], Z, .007), pressed(rect(.19, .020, .009), .006, plane((.165, 1.185, front - .035), (.92, -.39, 0), (.39, .92, 0))), bolt((.225, 1.158, front - .034), Z, .010)]))
        s.add('bracket', 'iron', box((.215, 1.03, front + .07), (.05, .035, .12), .006, 1))
        # The fan: five blades of pressed steel, each twisted, on a spider. It turns in the game.
        zf = zb - .058
        blades = []
        for i in range(5):
            a = tau * i / 5
            R = euler(0, 0, a)

            def blade(u, v, R=R):
                r = .055 + .175 * v
                w_ = (.030 + .026 * v) * (u * 2 - 1)
                t = .62 - .25 * v
                P = np.stack([w_ * np.cos(t), r, w_ * np.sin(t) + .010 * (1 - (2 * u - 1) ** 2)], 1)
                return P @ R.T + [0, 1.135, zf]
            blades.append(skin(blade, 4, 7, .0022, wear=.5))
        s.add('fan', 'scarlet', join(blades), live='fan')
        s.add('fan', 'zinc', join([turn([(-.012, 0), (-.012, .050), (-.008, .055), (.004, .055), (.030, .030), (.030, 0)], (0, 1.135, zf), Z, 20), bolts([(.036 * np.cos(a), 1.135 + .036 * np.sin(a), zf - .012) for a in np.arange(4) * tau / 4 + .4], -Z, .008)]), live='fan')
        s.measure['fan'] = [0, round(1.135 + float(s.at[1]), 4), round(float(zf), 4)]

    # ---- radiator, front support, front axle -----------------------------

    def radiator(s):
        d = s.d
        zr = -1.70
        s.add('radiator', 'black', join([box((0, 1.165, zr), (.565, .60, .075), .006, 1, gap=.12), box((0, 1.500, zr), (.50, .085, .095), .022, 2), box((0, .855, zr), (.56, .060, .090), .016, 2)]))
        fins = np.linspace(-.262, .262, 40 if kit.LEVEL == 0 else 0)
        s.add('core', 'dark', join([box((x, 1.165, zr + g * .039), (.0022, .54, .006), .0005, 0) for x in fins for g in (1, -1)]))
        s.add('core', 'cast', join([box((0, y, zr + g * .0385), (.52, .003, .004), .0005, 0) for y in np.linspace(.92, 1.41, 22 if kit.LEVEL == 0 else 0) for g in (1, -1)]))
        s.add('filler', 'brass', join([rod((0, 1.535, zr), (0, 1.575, zr), .026, 16), turn([(0, .034), (.006, .036), (.014, .034), (.018, .020), (.019, 0)], (0, 1.575, zr), Y, 18)]))
        # Hoses, creased where they bend, with their clips.
        top = [(-.150, 1.207, -1.424), (-.185, 1.222, -1.44), (-.20, 1.30, -1.50), (-.14, 1.46, -1.57), (-.12, 1.49, -1.655)]
        low = [(.0, .90, -1.40), (.10, .885, -1.46), (.17, .865, -1.55), (.18, .86, -1.655)]
        s.add('hose', 'rubber', join([tube(top, .024, 14, .05), tube(low, .025, 14, .05)]))
        s.add('hose clips', 'zinc', join([clamp((-.172, 1.216, -1.434), (.9, -.38, .2), .0245), clamp((-.121, 1.488, -1.632), (0, 0, 1), .0245), clamp((.18, .861, -1.632), Z, .0255)]))
        # A ring of sheet steel round the fan.
        s.add('shroud', 'black', skin(lambda u, v: np.stack([(.250 + .020 * v) * np.cos(u * tau), 1.135 + (.250 + .020 * v) * np.sin(u * tau), -1.545 - .105 * v], 1), 36, 3, .002, (0, 0, 1, 1), out=lambda P: (P - [0, 1.135, 0]) * [1, 1, 0]))

    def front(s):
        """Drawn for the front wheels of the old one, .52 m in radius."""
        d = s.d
        dz = d.frontZ + 1.43
        # The iron that carries the nose and lets the axle rock.
        c = Casting(.0068, .10)
        c.add(block((0, .755, -1.66), (.46, .055, .50), .016))
        c.both(lambda g: block((g * .185, .70, -1.60), (.050, .15, .62), .014), .024)
        c.add(block((0, .70, -1.885), (.42, .14, .050), .014), .02)
        c.add(block((0, .74, -1.365), (.40, .16, .040), .014), .02)
        for z in (-1.545, -1.315):
            c.add(slab([(-.12, .10), (.12, .10), (.062, -.045), (.03, -.07), (-.03, -.07), (-.062, -.045)], (0, .625, z + dz), X, Y, -.020, .020, .008), .016)
        c.both(lambda g: block((g * .215, .765, -1.70), (.075, .035, .13), .010), .010)
        c.cut(drum((0, .70, -1.70), (0, .80, -1.70), .11), .008)
        s.add('front support', 'iron', c.mesh())
        s.add('support bolts', 'steel', join([bolts([(x, y, -1.912) for x in (-.15, .15) for y in (.66, .74)], -Z, .016), bolts([(.235, .784, z) for z in (-1.745, -1.655)], Y, .014), bolts([(-.235, .784, z) for z in (-1.745, -1.655)], Y, .014)]))
        s.at = s.at + [0, 0, dz]
        s.add('axle pin', 'steel', join([rod((0, .575, -1.585), (0, .575, -1.275), .030, 18), bolt((0, .575, -1.585), -Z, .024)]))

        # The axle: a channel beam in the middle, arms that slide in it, and bolts through both.
        zf, y, R = -1.43, .575, .52
        c = Casting(.006, .11)
        c.add(slab([(-.40, .046), (.40, .046), (.42, .020), (.42, -.046), (-.42, -.046), (-.42, .020)], (0, y, zf), X, Y, -.046, .046, .008))
        c.add(drum((0, y, zf - .066), (0, y, zf + .066), .066), .018)
        for g in (1, -1):
            c.cut(block((0, y, zf + g * .052), (.70, .052, .030), .008), .006)
            for x in np.linspace(.12, .37, 4):
                c.add(drum((g * x, y, zf - .036), (g * x, y, zf + .036), .021), .006)
                c.cut(drum((g * x, y, zf - .06), (g * x, y, zf + .06), .0105), .002)
        s.add('axle beam', 'iron', c.mesh(), live='axle')
        c = Casting(.006, .12)
        c.add(slab([(.30, .030), (.52, .036), (.592, .040), (.592, -.040), (.52, -.030), (.30, -.026)], (0, y + .010, zf), X, Y, -.030, .030, .008))
        c.add(drum((.612, .455, zf), (.612, .735, zf), .044), .024)
        c.add(drum((.612, .725, zf), (.612, .752, zf), .052), .006)
        s.add('axle arm', 'iron', c.mesh(), True, live='axle')
        s.add('axle bolts', 'steel', join([join([bolt((x, y, zf + g * .038), (0, 0, g), .0185) for g in (1, -1)]) for x in (.2033, .37)]), True, live='axle')
        s.add('grease', 'brass', join([rod((.612, .752, zf), (.612, .768, zf), .006, 8), rod((.612, .768, zf), (.612, .776, zf), .0038, 6)]), True, live='axle')
        # What turns with the wheel: the pin, its arm and the stub the hub runs on. Measured from the middle of the wheel.
        o = V(d.frontX, R, zf)
        c = Casting(.0055, .13)
        c.add(drum((.612, .765, zf), (.612, .800, zf), .040))
        c.add(slab([(-.034, -.034), (.034, -.034), (.020, .170), (.0, .190), (-.020, .170)], (.612, .782, zf), X, Z, -.0135, .0135, .006), .010)
        s.add('steering arm', 'iron', c.mesh(), True, live='knuckle')
        c = Casting(.0055, .13)
        c.add(drum((.612, .395, zf), (.612, .452, zf), .042))
        c.add(drum((.600, .435 + (R - .52), zf), (.70, R, zf), .040, .050), .02)
        c.add(drum((.70, R, zf), (.742, R, zf), .072), .010)
        s.add('stub axle', 'iron', c.mesh(), True, live='knuckle')
        s.add('stub axle', 'steel', put(join([bolt((.612, .800, zf), Y, .022), bolts(ring((.703, R, zf), X, .056, 6), -X, .009)]), V(0, 0, 0)), True, live='knuckle')
        # The two long links from the steering box.
        a, b = V(.612, .815, zf + .175), V(.335, .735 + d.low, -.30) - s.at
        t = unit(b - a)
        s.add('drag link', 'steel', join([rod(a + t * .06, b - t * .06, .0145, 14), rod(a + t * .05, a + t * .14, .020, 6), rod(b - t * .14, b - t * .05, .020, 6)]), True, live='link')
        s.add('drag link', 'black', join([join([put(turn([(-.022, 0), (-.022, .018), (-.012, .025), (.010, .025), (.020, .014), (.020, 0)], (0, 0, 0), Y, 16), p) for p in (a, b)]), rod(a, a + t * .06, .013, 10), rod(b - t * .06, b, .013, 10)]), True, live='link')
        s.add('drag link', 'zinc', join([bolt(a + [0, .020, 0], Y, .013), bolt(b + [0, .020, 0], Y, .013)]), True, live='link')
        # Radius rods hold the axle back.
        s.add('radius rod', 'iron', join([tube([(.44, .545, zf + .03), (.40, .545, zf + .10), (.185, .60, -.50)], .0225, 14, .10), turn([(-.028, 0), (-.028, .030), (-.02, .036), (.02, .036), (.028, .030), (.028, 0)], (.185, .60, -.50), X, 16)]), True, live='axle')
        s.add('radius rod', 'steel', join([bolt((.213, .60, -.50), X, .018), bolts([(.44, .545 + g * .03, zf + .048) for g in (1, -1)], Z, .013)]), True, live='axle')

        if d.rally:
            s.drive4()

    def weights(s):
        # Slabs of iron on the nose, hooked over a rail, so she keeps her front wheels down.
        n = 8
        for i in range(n):
            x = (i - (n - 1) / 2) * .083
            c = Casting(.0062, .10)
            c.add(slab([(-2.292, .735), (-2.275, .765), (-2.02, .765), (-1.995, .74), (-1.995, .66), (-2.02, .64), (-2.05, .62), (-2.05, .455), (-2.075, .425), (-2.265, .425), (-2.292, .455)], (x, 0, 0), Z, Y, -.0365, .0365, .007))
            c.cut(slab([(-2.245, .735), (-2.10, .735), (-2.10, .695), (-2.245, .695)], (x, 0, 0), Z, Y, -.06, .06, .010), .006)
            c.cut(block((x, .575, -2.300), (.050, .20, .012), .003), .003)
            c.cut(slab([(-2.052, .66), (-1.98, .66), (-1.98, .60), (-2.052, .60)], (x, 0, 0), Z, Y, -.06, .06, .003), .003)
            s.add('weight', 'scarlet' if i in (3, 4) else 'iron', c.mesh(1.25))
        s.add('weight rail', 'black', join([box((0, .635, -2.015), (.70, .048, .040), .006, 1), box((.13, .70, -1.96), (.05, .14, .10), .006, 1), box((-.13, .70, -1.96), (.05, .14, .10), .006, 1)]))
        s.add('weight rod', 'steel', join([rod((-.365, .715, -2.17), (.365, .715, -2.17), .0095, 12), bolt((.352, .715, -2.17), X, .017), bolt((-.352, .715, -2.17), -X, .017)]))
        s.add('weight letters', 'cream', join([letters('135', .030, plane(((i - 3.5) * .083, .600, -2.2945), (-1, 0, 0), (0, 1, 0)), .0045, .0006, 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff', 1.12, res=1) for i in range(n)]
                                                + [letters('KG', .018, plane(((i - 3.5) * .083, .553, -2.2945), (-1, 0, 0), (0, 1, 0)), .0045, .0004, 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff', 1.12, res=1) for i in range(n)]))

    # ---- clutch housing, gearbox, back axle -------------------------------

    def gearbox(s):
        c = Casting(.0072, .10)
        # Bell, waist, box, and the seams where they bolt together.
        c.add(slab([(-.225, 1.14), (.225, 1.14), (.245, 1.05), (.245, .78), (.17, .665), (-.17, .665), (-.245, .78), (-.245, 1.05)], (0, 0, 0), X, Y, -.575, -.540, .010))
        c.add(block((0, .91, -.42), (.43, .42, .26), .07), .02)
        c.add(block((0, .88, -.13), (.35, .38, .42), .045), .06)
        c.add(slab([(-.185, 1.095), (.185, 1.095), (.205, 1.05), (.205, .70), (.17, .665), (-.17, .665), (-.205, .70), (-.205, 1.05)], (0, 0, 0), X, Y, .055, .100, .010), .008)
        c.add(block((0, .885, .33), (.335, .375, .52), .035), .012)
        for x in (.0, ):
            c.add(block((0, 1.092, .29), (.24, .045, .36), .012), .010)
        for z in (.19, .33, .47):
            c.both(lambda g: block((g * .172, .88, z), (.018, .30, .016), .005), .010)
        c.both(lambda g: drum((g * .165, .84, -.12), (g * .205, .84, -.12), .060), .014)
        c.both(lambda g: block((g * .175, 1.0, -.30), (.09, .12, .16), .02), .02)
        s.add('gearbox', 'iron', oiled(c.mesh(), lambda P, N: .5 * step(P[:, 1], .95, .72)))
        for z, w in ((-.540, .225), (.055, .188)):
            s.add('flange bolts', 'steel', join([bolts([(w, y, z + (0 if z < 0 else .045)) for y in (.78, .88, .98, 1.05)], Z, .013), bolts([(x, 1.118 if z < 0 else 1.072, z + (0 if z < 0 else .045)) for x in (.07, .16)], Z, .013)]), True)
        s.add('side plug', 'steel', join([bolt((.206, .84, -.12), X, .026), bolts(ring((.206, .84, -.12), X, .046, 5), X, .008)]), True)
        # Steering box on top of the housing, its shafts out to either side, and the drop arms.
        c = Casting(.0065, .11)
        c.add(block((0, 1.17, -.20), (.20, .15, .26), .035))
        c.add(drum((-.255, 1.13, -.22), (.255, 1.13, -.22), .040), .02)
        c.add(drum((0, 1.20, -.10), (0, 1.335, .015), .046, .040), .02)
        s.add('steering box', 'iron', oiled(c.mesh(), .35))
        s.add('steering box', 'zinc', bolts([(x, 1.247, z) for x in (-.07, .07) for z in (-.30, -.20, -.115)], Y, .0095))
        c = Casting(.006, .13)
        c.add(drum((.262, 1.13, -.22), (.306, 1.13, -.22), .044))
        c.add(slab([(-.262, 1.13), (-.178, 1.13), (-.272, .735), (-.30, .710), (-.328, .735)], (.294, 0, 0), Z, Y, -.013, .013, .006), .012)
        c.add(drum((.280, .735, -.30), (.318, .735, -.30), .026), .010)
        s.add('drop arm', 'iron', c.mesh(), True)
        s.add('drop arm', 'steel', bolt((.306, 1.13, -.22), X, .024), True)
        # Pedals.
        for g, x in ((1, .235), (-1, -.235)):
            s.add('pedal', 'iron', join([bar(path([(x, .80, .16), (x + g * .01, .83, -.03), (x + g * .02, .90, -.10)], .06), rounded([(-.016, -.007), (.016, -.007), (.016, .007), (-.016, .007)], .004, 3), X), rod((x - .02, .80, .16), (x + .02, .80, .16), .026, 14)]))
            s.add('pedal', 'rubber', put(join([box((0, 0, 0), (.085, .012, .075), .005, 1)] + [box((0, .008, z), (.076, .006, .007), .002, 1) for z in (-.026, -.013, 0, .013, .026)]), (x + g * .02, .915, -.108), euler(-.85)))

    def controls(s):
        d = s.d
        up = d.up
        s.add('column', 'black', join([rod((0, 1.335 + d.low, .010), (0, 1.560 + up, .125), .026, 18), rod((0, 1.560 + up, .125), (0, 1.735 + up, .405), .015, 14)]), live='controls')
        # Two gear levers through a rubber boot each.
        for x, tip, tone in ((-.055, (-.075, 1.47 + up, .46), 'black'), (.065, (.105, 1.40 + up, .50), 'scarlet')):
            foot = V(x, 1.115 + d.low, .26)
            s.add('lever', 'chrome', tube([foot, foot + [0, .10, .01], V(*tip) - [0, .10, .03], V(*tip)], .0082, 10, .08), live='controls')
            s.add('lever boot', 'rubber', turn([(0, .046), (.012, .044), (.016, .036), (.024, .036), (.030, .027), (.038, .027), (.045, .018), (.060, .011)], foot - [0, .002, 0], Y, 18), live='controls')
            s.add('knob', tone, turn([(-.030, .010), (-.022, .020), (-.004, .0275), (.012, .0265), (.024, .017), (.029, 0)], tip, (0, .95, .25), 18, 70, wear=.35), live='controls')

    def axle(s):
        d = s.d
        y, z = d.rearR, d.rearZ
        c = Casting(.0078, .10)
        c.add(slab([(-.19, y + .25), (.19, y + .25), (.215, y + .20), (.215, y - .20), (.16, y - .26), (-.16, y - .26), (-.215, y - .20), (-.215, y + .20)], (0, 0, 0), X, Y, .575, .620, .010))
        c.add(block((0, y, 1.05), (.38, .46, .90), .05), .02)
        c.add(drum((0, y, .84), (0, y, 1.50), .205), .03)
        c.add(block((0, y + .255, 1.12), (.36, .06, .74), .018), .014)
        c.add(block((0, y + .30, 1.33), (.30, .10, .30), .03), .02)
        c.both(lambda g: drum((g * .10, y, z), (g * .245, y, z), .196), .02)
        c.add(slab([(-.175, y + .20), (.175, y + .20), (.19, y + .15), (.19, y - .16), (.13, y - .235), (-.13, y - .235), (-.19, y - .16), (-.19, y + .15)], (0, 0, 0), X, Y, 1.485, 1.545, .012), .010)
        for x in (-.09, .09):
            c.add(block((x, y - .02, 1.555), (.016, .30, .020), .004), .010)
        c.add(drum((0, y - .115, 1.54), (0, y - .115, 1.585), .078), .012)
        s.add('back axle', 'iron', oiled(c.mesh(), lambda P, N: .35 + .3 * step(P[:, 1], y, y - .25)))
        # The trumpets to the wheels, ribbed, bolted at both ends, and the drums of the brakes.
        c = Casting(.0072, .10)
        c.add(drum((.246, y, z), (.274, y, z), .205))
        c.add(drum((.27, y, z), (.585, y, z), .150, .098), .035)
        c.add(drum((.575, y, z), (.612, y, z), .150), .012)
        for a in np.arange(8) * tau / 8 + tau / 16:
            q = V(0, np.cos(a), np.sin(a))
            c.add(slab([(.262, .10), (.262, .185), (.32, .160), (.50, .125), (.585, .135), (.585, .08)], (0, y, z), X, q, -.0075, .0075, .004), .012)
        c.add(drum((.612, y, z), (.672, y, z), .172, .165), .006)
        c.add(block((.46, y + .135, z), (.15, .07, .15), .012), .02)
        s.add('trumpet', 'iron', c.mesh(), True)
        s.add('trumpet bolts', 'steel', join([bolts(ring((.274, y, z), X, .186, 12, .13), X, .0145), bolts(ring((.576, y, z), X, .134, 10, .1), -X, .012)]), True)
        s.add('cover bolts', 'steel', bolts([(x, yy, 1.546) for x, yy in ((-.15, y + .165), (0, y + .178), (.15, y + .165), (.168, y + .02), (-.168, y + .02), (.15, y - .16), (-.15, y - .16), (.06, y - .21), (-.06, y - .21))], Z, .0125))
        s.add('drain', 'brass', bolt((0, y - .262, 1.1), -Y, .024))
        # The power take-off: six splines under a bent guard.
        spl = np.arange(48) * tau / 48
        rr = np.where((np.arange(48) // 4) % 2 == 0, .024, .0185)
        s.add('pto', 'steel', bar([(0, y - .115, 1.58), (0, y - .115, 1.70)], np.stack([np.cos(spl), np.sin(spl)], 1) * rr[:, None], Y))
        s.add('pto guard', 'enamel', skin(lambda u, v: np.stack([.115 * np.cos(np.pi * u), y - .10 + .10 * np.sin(np.pi * u) ** .8, 1.555 + .165 * v], 1), 18, 4, .003, out=Y))

    # ---- sheet metal ----------------------------------------------------

    def hood(s, w, top, low, r=.085, crown=.016):
        """Half round the bonnet at a station: sides, rolled shoulders and a crowned top. Returns points for u in 0..1."""
        side, arc, flat = top - r - low, r * np.pi / 2, w - r
        total = 2 * (side + arc + flat)

        def at(u):
            q = np.abs(u - .5) * total
            g = np.sign(u - .5)
            x = np.where(q < flat, q, np.where(q < flat + arc, flat + r * np.sin(np.clip((q - flat) / r, 0, np.pi / 2)), w))
            y = np.where(q < flat, top - crown * (q / flat) ** 2, np.where(q < flat + arc, top - crown - (r - crown) * (1 - np.cos(np.clip((q - flat) / r, 0, np.pi / 2))), top - r - (q - flat - arc)))
            return g * x, y
        return at

    def bonnet(s):
        d = s.d
        top, low = d.top, d.top - .365
        wide = lambda z: .345 + .022 * step(z, -1.7, .1)
        rise = lambda z: top - .022 * step(-z, .3, 1.9)

        def cover(z0, z1):
            def fn(u, v):
                z = z0 + (z1 - z0) * v
                out = np.empty((len(u), 3))
                for zz in np.unique(z):
                    on = z == zz
                    x, y = s.hood(float(wide(zz)), float(rise(zz)), low)(u[on])
                    # A long pressed spine, and a swage line that stiffens each side.
                    y = y + .0075 * swell(x, 0, .062)
                    side = (np.abs(x) > float(wide(zz)) - 1e-3)
                    x = x - np.sign(x) * .0055 * side * swell(y, low + .055, .020)
                    out[on] = np.stack([x, y, np.full(on.sum(), zz)], 1)
                return out
            return fn
        n = 84 if kit.LEVEL == 0 else 60
        s.add('bonnet', 'enamel', skin(cover(-1.735, -.262), n, 15, .003, (1, 1, 1, 1), .0045, out=lambda P: P - [0, 1.3 + d.hood, 0] * np.ones(3) - P * [0, 0, 1], wear=.6))
        s.add('tank cover', 'enamel', skin(cover(-.256, .085), n, 5, .003, (1, 1, 1, 1), .0045, out=lambda P: P - [0, 1.3 + d.hood, 0] * np.ones(3) - P * [0, 0, 1], wear=.6))
        s.add('seam', 'rubber', tube([(x, y - .004, -.259) for x, y in zip(*s.hood(float(wide(-.26)), float(rise(-.26)), low)(np.linspace(0, 1, 40)))], .005, 6))
        # The tank fills what shows below, between bonnet and scuttle.
        s.add('tank', 'black', box((0, 1.40 + d.hood, -.12), (.60, .30, .36), .05, 2, gap=.1))
        s.add('fuel cap', 'chrome', turn([(0, .040), (.006, .046), (.018, .046), (.024, .040), (.026, 0)], (0, top + .005, -.07), Y, 30, wear=.2))
        s.add('fuel cap', 'black', turn([(-.004, .056), (.001, .058), (.003, .050)], (0, top + .005, -.07), Y, 30))
        # Louvres: each a lip of sheet pushed outwards.
        # The Lowboy is full of them, the Redline has gills instead.
        for i, y0, tall in [(i, .092, .072) for i in range(9)] if not (d.rod or d.max) else [(i, y, .044) for y in (.038, .096) for i in range(19)] if d.rod else [(i * 2.1, .096, .092) for i in range(4)]:
            zz = -1.56 + i * .066
            w = float(wide(zz))

            def lip(u, v, zz=zz, w=w):
                a = np.sin(np.pi * u) ** .5
                return np.stack([w - .001 + (.022 if d.max else .013) * a * np.sin(np.pi * np.clip(v, 0, 1) * .62), low + y0 + (u - .5) * tall + 0 * v, zz + (.075 if d.max else .030) * v], 1)
            s.add('louvre', 'enamel', skin(lip, 10, 5, 0, (0, 0, 0, 1), wear=.7, out=X), True)
            s.add('louvre', 'dark', box((w + .0008, low + y0, zz + (.082 if d.max else .035)), (.003, tall * .84, .012 if d.max else .009), .001, 0), True)
        # A black strip let into the side carries the name in bright metal.
        zz, yy = -1.0, top - .165
        w = float(wide(zz))
        lean = float(wide(-.4) - wide(-1.6)) / 1.2
        for g in (1, -1):
            a = unit(V(-g * lean * g, 0, -g))
            f = plane((g * (w - .0002), yy, zz), a, (0, 1, 0))
            s.add('name strip', 'black' if d.legacy else d.second, pressed(rect(1.40, .118, .010), .0045, f, .0015, False))
            for y in (-.0605, .0605):
                p = [f(np.array([q]), np.array([y]), np.array([.004]))[0] for q in (-.70, .70)]
                s.add('name strip', 'black' if d.rally or d.max else 'chrome', tube(p, .0036, 8))
            s.add('name', 'silver' if d.legacy else 'chrome' if d.rod else 'black', letters('MASSEY FERGUSON', .078, plane((g * (w + .0040), yy, zz), a, (0, 1, 0)), .0075, .0014, 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff', 1.5, .2, 2))
            w2 = float(wide(-.085))
            s.add('number', 'yellow' if d.max else 'white' if d.rally else 'chrome' if d.rod or d.puller else 'cream', letters('135', .118, plane((g * (w2 - .0005), yy, -.085), a, (0, 1, 0)), .0065, .0014, 'barlow-condensed/files/barlow-condensed-latin-800-italic.woff', 1.08, .3))
        # Over-centre catches, one ahead and one behind.
        for zz in (-1.66, -.33):
            w = float(wide(zz))
            s.add('catch', 'chrome', join([pressed(rect(.030, .078, .008), .0030, plane((w - .0045, low + .040, zz), (0, 0, -1), (0, 1, 0))),
                                           tube([(w + .006, low + .070, zz - .010), (w + .012, low + .030, zz - .010), (w + .012, low - .002, zz), (w + .012, low + .030, zz + .010), (w + .006, low + .070, zz + .010)], .0024, 6, .006),
                                           bolt((w - .002, low + .066, zz), X, .009)]), True)
            s.add('catch', 'rubber', turn([(-.006, .0), (-.006, .010), (.012, .010), (.012, 0)], (w + .006, low - .006, zz), X, 10), True)
        # The scuttle behind the bonnet, seen by the driver: a black panel with its clocks.
        s.add('scuttle', 'enamel', skin(lambda u, v: np.stack([*[q * (1 - .0 * v) for q in s.hood(float(wide(.09)), float(rise(.09)), low)(u)], .083 + .020 * v], 1), 60, 1, .003, (0, 0, 0, 1), .004, out=lambda P: P - [0, 1.3 + d.hood, 0] * np.ones(3) - P * [0, 0, 1]))
        s.add('dash', 'black', pressed([(-.33, low), (.33, low), (.33, top - .10), (.27, top - .035), (-.27, top - .035), (-.33, top - .10)], .006, plane((0, 0, .100), (1, 0, 0), (0, 1, 0)), .002))
        for x, r in ((-.20, .040), (-.095, .030), (.095, .030), (.20, .040)):
            c = (x, top - .115, .106)
            s.add('clock', 'chrome', turn([(0, r * 1.13), (.008, r * 1.13), (.011, r * 1.05), (.007, r * .98)], c, Z, 24), live='controls')
            s.add('clock', 'gauge', turn([(0, r), (.006, r * .99), (.006, 0)], c, Z, 24), live='controls')

    def nose(s):
        d = s.d
        top, w, foot = d.top - .022, .345, .815 + d.hood
        rc, back, face = .085, -1.742, -1.955
        lean = lambda y: -.034 * step(y, foot, top)

        # Along the arch: up one side, over, and down the other.
        side = top - rc - foot
        arc = rc * np.pi / 2
        flat = w - rc
        total = 2 * (side + arc + flat)

        def arch(u):
            q = np.abs(u - .5) * total
            g = np.sign(u - .5)
            t = np.clip((q - flat) / rc, 0, np.pi / 2)
            x = np.where(q < flat, q, np.where(q < flat + arc, flat + rc * np.sin(t), w))
            y = np.where(q < flat, top - .016 * (q / flat) ** 2, np.where(q < flat + arc, top - .016 - (rc - .016) * (1 - np.cos(t)), top - rc - (q - flat - arc)))
            nx = np.where(q < flat, 0, np.where(q < flat + arc, np.sin(t), 1))
            ny = np.where(q < flat, 1, np.where(q < flat + arc, np.cos(t), 0))
            return g * x, y, g * nx, ny
        # Across the sheet: back edge, round the front corner, the lip that turns in to the grille.
        q = path([(0, back), (0, face), (.066, face), (.066, face + .060)], (0, .052, .016, 0), 9)
        q = np.vstack([q[:1], [(0, back - .012), (0, back - .030), (0, (back + face) / 2 + .02)], q[1:]])
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        L /= L[-1]

        def cowl(u, v):
            x, y, nx, ny = arch(u)
            k = np.round(v * (len(L) - 1)).astype(int)
            o, z = q[k].T
            spine = .0075 * swell(x, 0, .062) * step(-(z), -face - .02, -face - .075)
            return np.stack([x - nx * o, y - ny * (o * (.80 + .2 * nx * nx)) + spine, z + lean(y) * step(-z, -back, -face)], 1)
        keep = kit.LEVEL
        P = np.vstack([cowl(np.linspace(0, 1, 77), np.full(77, v)) for v in np.linspace(0, 1, len(L))])
        m = hemmed(P, 76, len(L) - 1, .003, (1, 1, 1, 1), 0, None, True, .6)
        if (m.N * (m.P - V(0, 1.2 + d.hood, -1.6))).sum() < 0:
            m = hemmed(P.reshape(len(L), 77, 3)[:, ::-1].reshape(-1, 3), 76, len(L) - 1, .003, (1, 1, 1, 1), 0, None, True, .6)
        # Stones have been at the front of it.
        s.add('cowl', 'enamel', worn(m, lambda P, N: .30 * step(-N[:, 2], .3, .9)))
        # The apron below the grille.
        s.add('apron', 'enamel', skin(lambda u, v: np.stack([(u * 2 - 1) * (w - .004), foot + .062 - .085 * v, face + .010 - .012 * np.sin(np.pi * v) - 0 * u], 1), 24, 5, .003, (1, 1, 1, 1), .004, out=-Z, wear=.7))

        # The grille: a bright frame, a bar down the middle, and two ladders of pressed slats.
        gw, y0, y1 = w - .074, foot + .070, top - .078
        zg = face + .030
        out = rounded([(-gw, y0), (gw, y0), (gw, y1), (-gw, y1)], (.012, .012, .035, .035), 5)
        frame = np.c_[out, zg - .012 + lean(out[:, 1])]
        s.add('grille frame', 'chrome', worn(bar(np.vstack([frame]), rounded([(-.010, -.008), (.010, -.008), (.010, .008), (-.010, .008)], .004, 3), Z, closed=True), .1))
        s.add('grille bar', 'chrome', bar([(0, y0, zg - .016 + lean(y0)), (0, (y0 + y1) / 2, zg - .018 + lean((y0 + y1) / 2)), (0, y1, zg - .016 + lean(y1))], rounded([(-.019, -.006), (.019, -.006), (.012, .007), (-.012, .007)], .003, 3), X))
        rows = (25, 25, 12)[kit.LEVEL]
        prof = rounded([(-.0052, -.013), (.0052, -.013), (.0068, .004), (.0, .012), (-.0068, .004)], .003, 3) if kit.LEVEL < 2 else np.array([(-.009, -.013), (.009, -.013), (0, .012)])
        slats = []
        for i in range(rows):
            y = y0 + (y1 - y0) * (i + .6) / (rows + .2)
            zz = zg + lean(y)
            for g in (1, -1):
                line = np.array([(g * .015, y, zz), (g * .10, y, zz - .003), (g * (gw - .02), y, zz), (g * (gw - .002), y, zz + .006)])[::1 if kit.LEVEL < 2 else 3]
                m = bar(line, prof * [1, -1], Y)
                m.uv[:, 0] = .30 * step(-m.N[:, 2], .4, .95)
                slats.append(m)
        face_ = 'silver' if d.legacy else 'black' if d.max else 'polished' if d.puller else 'white' if d.rally else 'chrome'
        s.add('grille slats', face_, join(slats))
        s.add('grille stays', face_, join([box((g * .14, (y0 + y1) / 2, zg + .020 + lean((y0 + y1) / 2)), (.010, y1 - y0, .006), .002, 0, euler(.034 / .8)) for g in (1, -1)]))
        s.add('behind', 'dark', box((0, 1.20 + d.hood, -1.775), (.60, .74, .004), .001, 0))
        # The maker's crest on a plate of its own.
        yy = y1 - .070
        zz = zg - .030 + lean(yy)
        tilt = euler(-.045)
        s.add('crest', 'chrome', put(join([pressed(rounded([(-.105, -.068), (.105, -.068), (.105, .068), (-.105, .068)], .024, 5), .012, plane((0, 0, 0), (-1, 0, 0), (0, 1, 0)), .004)]), (0, yy, zz), tilt))
        s.add('crest', 'black', put(pressed(rounded([(-.096, -.059), (.096, -.059), (.096, .059), (-.096, .059)], .018, 5), .002, plane((0, 0, -.012), (-1, 0, 0), (0, 1, 0)), .0008), (0, yy, zz), tilt))
        s.add('crest', 'decal', put(crest(.172, (0, 0, -.0146), (-1, 0, 0), (0, 1, 0)), (0, yy, zz), tilt))
        s.add('cowl bolts', 'zinc', join([bolt((w + .0005, y + d.hood, -1.765), X, .0085) for y in (.90, 1.10)]), True)

    def lamps(s):
        d = s.d
        c, r = V(.592, d.top - .486, -1.945 if d.puller else -2.115), .118
        if d.max:
            # Three square eyes in a slim pod.
            s.add('lamp pod front', 'crackle', box(c + [0, 0, .050], (.300, .112, .130), .028, 3), True)
            s.add('lamp pod front', 'yellow', box(c + [0, .060, .040], (.250, .008, .110), .003, 1), True)
            for k in (-1, 0, 1):
                q = c + [k * .088, 0, -.012]
                s.add('lamp pod front', 'chrome', bar(np.c_[rect(.078, .078, .014) + q[:2], np.full(len(rect(.078, .078, .014)), q[2] - .002)], np.stack([np.cos(np.arange(6) * tau / 6), np.sin(np.arange(6) * tau / 6)], 1) * .0042, Z, closed=True), True)
                s.add('lamp pod front', 'light', lensed(box(q, (.070, .070, .020), .010, 2), q, .074, .074), True)
            s.add('lamp stay', 'black', join([tube([(.335, c[1] + g * .03, -1.90), (.45, c[1] + g * .03, -1.99)], .013, 12) for g in (1, -1)]), True)
            return
        # A spun bowl, a rolled bright rim, fluted glass, and a fork that holds it.
        bowl = [(.000, r * 1.02), (.018, r * 1.03), (.050, r * .99), (.095, r * .84), (.130, r * .58), (.150, r * .30), (.156, 0)]
        dz = c[2] + 2.115
        s.add('lamp bowl', 'white' if d.rally else 'enamel' if d.legacy else 'polished', turn(bowl, c + [0, 0, .022], Z, 40, 60, wear=.12), True)
        s.add('lamp rim', 'chrome', turn([(.030, r * 1.02), (.026, r * 1.085), (.012, r * 1.105), (-.004, r * 1.085), (-.010, r * 1.02), (-.006, r * .965), (.006, r * .955)], c + [0, 0, .008], Z, 44, 60), True)
        s.add('reflector', 'chrome', turn([(.004, r * .95), (.030, r * .80), (.050, r * .52), (.058, r * .20), (.058, 0)], c, Z, 36, 60, open_=True), True)
        s.add('bulb', 'light', lensed(turn([(.030, r * .60), (.012, r * .50), (.002, r * .30), (0, 0)], c, Z, 30, 60, open_=False), c, r * 1.74, r * 1.74, True), True)

        def glass(u, v):
            q = r * .985 * v
            return np.stack([c[0] + q * np.cos(u * tau), c[1] + q * np.sin(u * tau), c[2] + .004 - .020 * (1 - v * v) + .0010 * np.cos(q * np.cos(u * tau) * 420) * (v < .92)], 1)
        s.add('lamp glass', 'lens', skin(glass, 48, 9, 0, out=-Z), True)
        s.add('lamp stay', 'black', join([tube([(.340, c[1] - .02, dz - 1.93), (.44, c[1] - .035, dz - 1.955), (.592, c[1] - .165, dz - 2.02), (.592, c[1] - .128, dz - 2.045)], .013, 12, .04), rod((.592, c[1] - .15, dz - 2.045), (.592, c[1] - .112, dz - 2.045), .017, 12)]), True)
        s.add('lamp stay', 'zinc', join([bolt((.592, c[1] - .15, dz - 2.045), -Y, .015), bolts([(.348, c[1] - .02 + g * .026, dz - 1.925) for g in (1, -1)], X, .011)]), True)
        s.add('lamp stay', 'black', pressed(rect(.055, .085, .012), .006, plane((.342, c[1] - .02, dz - 1.925), (0, 0, -1), (0, 1, 0))), True)
        s.add('lamp wire', 'rubber', tube([(.592, c[1] - .03, dz - 1.945), (.55, c[1] - .07, dz - 1.92), (.44, c[1] - .02, dz - 1.90), (.335, c[1] + .03, dz - 1.86)], .0052, 7, .03), True)

    # ---- the stack, the seat, the cab -----------------------------------

    def stack(s):
        d = s.d
        x, z, tip = -.56, -.431, 2.52
        a = V(-.392, 1.232, -.53)
        if not s.pair:
            s.add('down pipe', 'rust', tube([a, (-.47, 1.236, -.50), (x, 1.25, -.465), (x, 1.33, z), (x, 1.46, z)], .036, 18, .06))
            s.add('down pipe', 'steel', join([clamp((x, 1.425, z), Y, .037, .020)]))
            s.add('pipe flange', 'rust', put(turn([(-.007, .0), (-.007, .068), (.007, .068), (.007, 0)], (0, 0, 0), (-1, 0, .33), 20), a + [.004, 0, 0]))
            s.add('pipe flange', 'brass', bolts([a + V(.0, .050 * np.cos(t), .050 * np.sin(t)) + [-.008, 0, 0] for t in (.6, 2.7, 4.8)], (-1, 0, .33), .011))
        # The silencer: rolled ends, two bands, a seam, and a shield with rows of holes to keep hands off.
        lo, hi, r = 1.455, 2.060, .082
        can = [(lo, .036), (lo + .004, .044), (lo + .030, .072), (lo + .042, r), (lo + .052, r + .003), (lo + .062, r), (hi - .062, r), (hi - .052, r + .003), (hi - .042, r), (hi - .030, .072), (hi - .004, .048), (hi, .042)]
        s.add('silencer', 'black', turn(can, (x, 0, z), Y, 40, 40, wear=.12))
        s.add('silencer', 'steel', join([turn([(y - .014, r + .001), (y - .014, r + .004), (y + .014, r + .004), (y + .014, r + .001)], (x, 0, z), Y, 40) for y in (1.60, 1.915)] + [box((x + (r + .012), y, z), (.022, .024, .012), .002, 1) for y in (1.60, 1.915)] + [bolt((x + r + .012, y, z + .006), Z, .0085) for y in (1.60, 1.915)]))

        def shield(u, v):
            t = np.pi + (u - .5) * 2.5
            return np.stack([x + (r + .017) * np.cos(t), 1.635 + .245 * v, z + (r + .017) * np.sin(t)], 1)
        s.add('shield', 'chrome', skin(shield, 22, 2, .0018, (1, 1, 1, 1), .003, out=lambda P: (P - [x, 0, z]) * [1, 0, 1], wear=.3))
        if kit.LEVEL == 0:
            slots = []
            for i in range(8):
                for k in range(7):
                    t = np.pi + (k - 3) * .33
                    q = V(np.cos(t), 0, np.sin(t))
                    slots.append(pressed(rect(.0105, .021, .005, 4), .0006, plane(V(x, 1.668 + i * .0256, z) + q * (r + .0172), np.cross(Y, q), Y), .0001, False))
            s.add('shield holes', 'dark', join(slots))
        s.add('pipe', 'blued', oiled(tube([(x, hi - .01, z), (x, 2.30, z), (x, 2.455, z)], .0425, 26), lambda P, N: .34 * np.clip(1 - (P[:, 1] - hi) / .34, 0, 1) if d.legacy else np.clip((P[:, 1] - hi) / .40, 0, 1)))
        s.add('pipe', 'chrome', turn([(2.452, .0425), (2.452, .0455), (2.458, .0470), (2.466, .0455), (2.467, .040), (2.440, .0385)], (x, 0, z), Y, 28))
        s.add('pipe', 'dark', turn([(2.40, .0385), (2.40, 0)], (x, 0, z), Y, 20))
        s.add('pipe clamp', 'steel', clamp((x, hi + .012, z), Y, .0445, .018))
        # The rain flap. In the game it taps in time with the engine.
        h = V(x, 2.474, z + .052)
        flap = join([put(turn([(0, .049), (.003, .050), (.005, .045), (.0075, .020), (.008, 0)], (0, 0, 0), Y, 26, 50, wear=.4), (0, 0, -.052)), pressed(rounded([(-.012, -.03), (.012, -.03), (.012, .045), (-.012, .045)], .006, 3), .003, plane((0, .004, 0), (1, 0, 0), (0, 0, 1))),
                     box((0, .006, .052), (.028, .020, .020), .004, 1), tube([(-.016, 0, 0), (.016, 0, 0)], .0055, 8)])
        s.add('flap', 'steel', flap, live='flap')
        s.add('flap hinge', 'steel', join([box((x + g * .014, 2.462, z + .050), (.004, .030, .018), .001, 1) for g in (1, -1)] + [turn([(-.012, .043), (-.012, .047), (.004, .047), (.004, .043)], (x, 2.448, z), Y, 24)]))
        s.measure['flap'] = [round(float(v), 4) for v in h + s.at]
        s.measure['stacks'] = [[g * x, round(2.47 + float(s.at[1]), 4), z] for g in ((1, -1) if s.pair else (1,))]
        if s.pair:
            return
        if d.rally:
            # Breathes from up beside the screen, clear of rivers and of its own dust.
            x = .600
            line = [(.30, 1.52, -.42), (.46, 1.55, -.36), (x, 1.66, -.175), (x, 1.95, -.165), (x, 2.42, -.150)]
            s.add('snorkel', 'black', join([ribbed(line[:3], .044, .014, .003, 18, .06), tube(line[2:], .042, 20, .08), rod((x, 2.405, -.150), (x, 2.460, -.149), .049, 20)]))
            c = Casting(.0058, .11)
            c.add(block((x, 2.522, -.172), (.118, .135, .150), .036)).add(drum((x, 2.460, -.150), (x, 2.51, -.150), .050), .02)
            c.cut(block((x, 2.525, -.250), (.092, .098, .10), .018), .006)
            s.add('snorkel', 'black', c.mesh())
            s.add('snorkel', 'dark', box((x, 2.525, -.203), (.090, .096, .004), .001, 0))
            s.add('snorkel', 'galvanised', join([box((x, 2.525 + y, -.237), (.092, .004, .010), .001, 0) for y in (-.030, -.010, .010, .030)]))
            s.add('snorkel', 'steel', join([clamp((x, 2.40, -.150), Y, .0425, .014)] + [bar([(x, y, -.13), (.565, y, .075)], rect(.020, .005), Y) for y in (1.98, 2.36)]))
            return
        # Air goes in on the other side: a pre-cleaner with a glass bowl of dust.
        x, z = .322, -.34
        s.add('snorkel', 'black', join([rod((x, 1.60, z), (x, 1.79, z), .036, 22), turn([(1.768, .038), (1.776, .070), (1.784, .073), (1.794, .073), (1.798, .066), (1.798, 0)], (x, 0, z), Y, 30)]))
        s.add('snorkel', 'lens', turn([(1.798, .066), (1.802, .069), (1.890, .069), (1.896, .066)], (x, 0, z), Y, 32))
        s.add('snorkel', 'cream', turn([(1.799, .060), (1.818, .063), (1.826, .055), (1.822, .030), (1.825, 0)], (x, 0, z), Y, 24))
        s.add('snorkel', 'steel', rod((x, 1.80, z), (x, 1.90, z), .012, 10))
        s.add('snorkel', 'black', join([turn([(1.893, .070), (1.893, .076), (1.900, .080), (1.925, .076), (1.950, .058), (1.965, .030), (1.968, 0)], (x, 0, z), Y, 32, 50)] + [box((x + .056 * np.cos(a), 1.876, z + .056 * np.sin(a)), (.003, .028, .020), .001, 0, euler(0, -a + .6)) for a in np.arange(10) * tau / 10]))
        s.add('snorkel', 'zinc', bolt((x, 1.966, z), Y, .012))
        s.add('snorkel', 'rubber', turn([(1.640, .036), (1.640, .050), (1.648, .056), (1.660, .050), (1.668, .037)], (x, 0, z), Y, 24))

    def seat(s):
        d = s.d
        y = d.seat

        def cushion(at, w, l, h, tilt, rows):
            """Vinyl over foam: fat rolls between the seams."""
            def fn(u, v):
                a, b = u * tau, (v - .5) * np.pi
                p = lambda q, e: np.sign(q) * np.abs(q) ** e
                X_, Z_, Y_ = p(np.cos(b), .28) * p(np.cos(a), .30), p(np.cos(b), .28) * p(np.sin(a), .30), p(np.sin(b), .45)
                roll = np.abs(np.sin((Z_ * .5 + .5) * np.pi * rows)) ** .5
                top = step(Y_, .2, .9)
                return np.stack([X_ * w / 2 * (1 - .02 * Y_), Y_ * h / 2 + top * (.012 * roll - .010 - .010 * (1 - X_ ** 2)), Z_ * l / 2], 1)
            m = skin(fn, 64, 30, 0, (0, 0, 0, 0), out=lambda P: P)
            g = m.N.reshape(kit.seg(30) + 1, -1, 3)
            for e in (0, -1):
                g[e] = [0, -1 if e == 0 else 1, 0]
            n = unit(g[:, 0] + g[:, -1])
            g[:, 0] = g[:, -1] = n
            m.N = g.reshape(-1, 3)
            # Cracked where the driver slides in and out.
            m.uv[:, 0] = np.clip(.55 * step(np.abs(m.P[:, 0]) / (w / 2), .62, 1.) + .25 * step(m.P[:, 1] / h, .1, .5), 0, 1)
            return put(m, at, euler(tilt))
        s.add('cushion', 'vinyl', cushion((0, y - .055, .835), .56, .50, .13, .04, 4))
        s.add('backrest', 'vinyl', cushion((0, y + .32, 1.100), .53, .56, .10, -np.pi / 2 + .13, 5))
        # Piping round both, and the red pan they sit in.
        loop = lambda w, l, r: np.vstack([rounded([(-w / 2, -l / 2), (w / 2, -l / 2), (w / 2, l / 2), (-w / 2, l / 2)], r, 6)])
        q = loop(.555, .495, .06)
        s.add('piping', 'cream', bar(np.c_[q[:, 0], np.full(len(q), y - .012) - .04 * q[:, 1], .835 + q[:, 1]], np.stack([np.cos(np.arange(6) * tau / 6), np.sin(np.arange(6) * tau / 6)], 1) * .0055, Y, closed=True))
        s.add('pan', 'enamel', skin(lambda u, v: np.stack([(u * 2 - 1) * (.285 + .02 * np.abs(2 * v - 1)), y - .125 + .060 * np.abs(2 * u - 1) ** 6 + .05 * np.abs(2 * v - 1) ** 6, .835 + (v - .5) * .54], 1), 18, 14, .004, bead=.006, out=-Y, wear=.7))
        R = euler(.13)
        back = lambda u, v: np.stack([(u * 2 - 1) * .275, (v - .5) * .60, .058 - .035 * np.maximum(np.abs(2 * u - 1), np.abs(2 * v - 1)) ** 6 + .008 * swell((v - .5) * .60, .12, .035) + .008 * swell((v - .5) * .60, -.02, .035) + .008 * swell((v - .5) * .60, -.16, .035)], 1) @ R.T + [0, y + .32, 1.100]
        s.add('back pan', 'enamel', skin(back, 18, 30, .004, bead=.006, out=Z, wear=.6))
        s.add('seat stay', 'black', join([tube([(.17, y - .12, 1.06), (.17, y - .08, 1.17), (.17, y + .15, 1.185)], .015, 12, .05)]), True)
        # It rides on two springs and a pair of hinged arms.
        h = d.rearR + .285
        s.add('seat spring', 'steel', spring((.13, h, 1.00), (.13, y - .125, .98), .032, .0065, 6), True)
        s.add('seat arm', 'iron', join([bar([(.20, h + .01, .60), (.20, y - .13, .74)], rect(.030, .012), X), rod((.15, h + .01, .60), (.24, h + .01, .60), .014, 10)]), True)
        s.add('seat base', 'iron', box((0, h - .012, .82), (.44, .024, .52), .005, 1))

    def cab(s):
        d = s.d
        w, belt, brow, post, rear = d.width, d.belt, d.brow, d.post, d.rear
        cowl, header, rail = d.top + .012, brow - .048, belt + .012
        sq = rounded([(-.025, -.025), (.025, -.025), (.025, .025), (-.025, .025)], .007, 3)
        slim = rounded([(-.016, -.020), (.016, -.020), (.016, .020), (-.016, .020)], .005, 3)

        def run(pts, sec=sq, start=X, r=0.):
            m = bar(path(pts, r, 5) if r else np.asarray(pts, float), sec, start)
            m.uv[:, 0] = .16
            return m
        # Welded square tube, painted with the rest of her: two hoops, tied at the waist and round the top.
        s.add('cab frame', 'enamel', join([run([(w, .67 + d.low, post), (w, cowl, post), (w, header, d.wind)]), run([(w, .98 + d.low, rear), (w, rail, rear), (w, header, d.back)]),
                                           run([(w, rail, post + .025), (w, rail, rear - .025)], sq * [.9, .8], Y), run([(w, header, d.wind + .02), (w, header, d.back - .02)], sq * [.9, .9], Y)]), True)
        s.add('cab frame', 'enamel', join([run([(-w, header, z), (w, header, z)], sq * .92, Y) for z in (d.wind, d.back)] + [run([(-w, rail, rear), (w, rail, rear)], sq * .92, Y), run([(-w, cowl + .012, post), (w, cowl + .012, post)], sq * .8, Y)]))
        # Gussets in the corners and beads where the tubes meet.
        corner = [(0, 0), (.105, 0), (.10, -.014), (.014, -.10), (0, -.105)]
        g = []
        for z, k, yy in ((d.wind, 1, header), (d.back, -1, header), (post, 1, rail), (rear, -1, rail)):
            for up in ((1,) if yy == header else (1, -1)):
                g.append(pressed(np.array(corner) * [k, up], .005, plane((w + .0245, yy - .02 * up, z + k * .02), (0, 0, 1), (0, 1, 0))))
        s.add('gussets', 'enamel', join(g), True)
        if kit.LEVEL == 0:
            beads = []
            for z, yy in ((d.wind, header - .024), (d.back, header - .024), (post, rail - .022), (rear, rail - .022), (post, rail + .022), (rear, rail + .022)):
                zz = z + (.004 if yy > rail + .1 else 0)
                q = np.c_[np.linspace(-.026, .026, 22)]
                beads.append(tube([(w + .025, yy + .0015 * np.sin(k * 2.2), zz + v) for k, v in enumerate(q[:, 0])], .0048, 6, scale=lambda t: 1 + .22 * np.sin(t * 60)))
            m = join(beads)
            m.uv[:, 0] = .45
            s.add('welds', 'enamel', m, True)
        # The steel window frames: folded channel, screwed to the tube. They stand even where no glass does.
        mid, rake = .565, .014
        hz = header - .137
        frames = [run([(w + .006, rail + .02, mid), (w + .006, header - .02, mid + rake)], slim, Z), run([(w + .004, rail + .02, .283), (w + .004, hz, .361)], slim * .72, Z), run([(w + .004, hz, d.wind + .02), (w + .004, hz, d.back - .02)], slim * .8, Y)]
        s.add('window frames', 'black', join(frames), True)
        across = []
        for z, z2, lo_ in ((d.wind, post, cowl), (d.back, rear, rail)):
            k = lambda y, z=z, z2=z2, lo_=lo_: z2 + (z - z2) * (y - lo_) / (header - lo_)
            across += [run([(-w + .03, hz, k(hz)), (w - .03, hz, k(hz))], slim * .8, Y)]
            for g in (1, -1):
                across += [run([(g * .337, hz, k(hz)), (g * .337, header - .02, k(header - .02))], slim * .7, X), run([(g * (w - .032), lo_ + .03, k(lo_ + .03)), (g * (w - .032), header - .02, k(header - .02))], slim * .8, X)]
        s.add('window frames', 'black', join(across))
        s.add('frame screws', 'zinc', join([screws([(w + .023, y, mid + rake * (y - rail) / (header - rail)) for y in np.linspace(rail + .08, header - .06, 6)], X, .006), screws([(w + .0165, hz, z) for z in np.linspace(.25, d.back - .10, 7)], X, .0055)]), True)

        # The door: a pressing with a raised panel and a rolled edge, on two strap hinges.
        f0, f1 = post + .039, rear - .042
        lo = .735 + d.low
        o = [(f0, lo), (f0, belt - .030), (f1, belt - .030), (f1, belt - .150), (.975, belt - .405), (.790, lo + .065), (.690, lo)]
        out = rounded(o, (.03, .02, .02, .05, .10, .07, .06), 6)
        c = out.mean(0)
        inner = rounded([(f0 + .082, lo + .085), (f0 + .082, belt - .110), (1.12, belt - .110), (1.16, belt - .180), (.905, belt - .395), (.715, lo + .120), (.65, lo + .085)], (.04, .035, .03, .04, .08, .07, .05), 6)
        f = plane((w + .012, 0, 0), (0, 0, 1), (0, 1, 0))
        fx = lambda a, b, h: np.stack([w + .010 + h, b, a], 1)
        s.add('door', 'enamel', join([pressed(out, .005, fx, .0015), pressed(inner, .014, fx, .010, False)]), True)
        s.add('door', 'enamel', worn(bar(np.stack([np.full(len(out), w + .013), out[:, 1], out[:, 0]], 1), np.stack([np.cos(np.arange(8) * tau / 8), np.sin(np.arange(8) * tau / 8)], 1) * .0065, X, closed=True), .30), True)
        fz = post - .079
        for yy in (belt - .15, lo + .135):
            s.add('hinge', 'black', join([pressed(rounded([(fz + .085, yy - .018), (fz + .26, yy - .011), (fz + .275, yy), (fz + .26, yy + .011), (fz + .085, yy + .018)], .006, 3), .005, lambda a, b, h: np.stack([w + .0235 + h, b, a], 1)), rod((w + .030, yy - .030, fz + .083), (w + .030, yy + .030, fz + .083), .0105, 12)]), True)
            s.add('hinge', 'zinc', bolts([(w + .0285, yy, fz + z) for z in (.145, .19, .235)], X, .008), True)
        s.add('handle', 'chrome', join([rod((w + .012, belt - .20, 1.06), (w + .048, belt - .20, 1.06), .010, 12), tube([(w + .046, belt - .20, 1.06), (w + .050, belt - .205, 1.02), (w + .046, belt - .22, .955)], .0085, 10, .01), turn([(0, .022), (.004, .022), (.007, .014)], (w + .022, belt - .20, 1.06), X, 18)]), True)
        yy = belt - .335
        for g in (1, -1):
            s.add('roundel', 'decal', badge(2, 0, .30, .152, (g * (w + .0265), yy, .455 + fz * .4), (0, 0, -g), (0, 1, 0)))
        # A grab rail up the front post.
        y0, y1, z0 = belt - .437, belt + .263, post - .044
        foot = lambda y: turn([(0, .021), (.005, .021), (.008, .014)], (w + .024, y, z0), X, 14)
        s.add('grab rail', 'chrome', join([tube([(w + .022, y0, z0), (w + .075, y0 + .02, z0), (w + .075, y1 - .02, z0 + .005), (w + .022, y1, z0 + .015)], .0115, 12, .035), foot(y0), foot(y1)]), True)

        # The roof: one sheet with five pressed ribs, turned down all round over a cream drip rail.
        rz, rl, rw = (d.wind + d.back) / 2, (d.back - d.wind) / 2 + .172, .640

        def lid(u, v, drop=0.):
            a, b = (u * 2 - 1), (v * 2 - 1)
            m = (np.abs(a) ** 9 + np.abs(b) ** 12) ** (1 / 9)
            k = np.maximum(np.abs(a), np.abs(b))
            fall = step(k, .905, 1.0)
            x, z = a * rw, b * rl
            ribs = .011 * sum(swell(x, i * .212, .034) for i in (-2, -1, 0, 1, 2)) * step(1 - np.abs(b), .10, .17)
            y = d.roof - .011 - .020 * (a * a) - .012 * b * b + ribs - .078 * fall ** 2
            # Rounded corners in plan.
            e = np.maximum(np.abs(a) + np.abs(b) - 1.86, 0)
            return np.stack([x * (1 - .9 * e * .28), y, rz + z * (1 - .9 * e * .22)], 1)
        if d.legacy:
            s.add('roof', 'cream', skin(lid, 60, 26, .003, bead=.006, out=Y, wear=.8))
        q = rounded([(-rw, -rl), (rw, -rl), (rw, rl), (-rw, rl)], .075, 8)
        if not d.legacy:
            s.roofs()
        else:
            s.add('drip rail', 'enamel', worn(bar(np.c_[q[:, 0] * .992, np.full(len(q), brow + .046 - .012), rz + q[:, 1] * .994], rounded([(-.020, -.006), (.020, -.006), (.020, .006), (-.020, .006)], .004, 3), Y, closed=True), .12))
            s.add('lining', 'black', box((0, brow + .008, rz), (rw * 1.86, .022, rl * 1.90), .006, 1, gap=.2))
        s.add('roof stays', 'enamel', join([run([(x, brow - .010, d.wind), (x, brow - .010, d.back)], sq * .55, Y) for x in (-.27, .27)]))
        # A plough lamp at each front corner, one amber eye behind, and the name on the brow.
        if d.legacy or d.puller:
            c = V(.467, brow - .061, d.wind - .112)
            s.add('work lamp', 'black', turn([(.0, .062), (.010, .064), (.060, .058), (.085, .036), (.092, 0)], c, Z, 26, 50), True)
            s.add('work lamp', 'chrome', turn([(.012, .062), (.008, .067), (-.004, .068), (-.010, .062), (-.006, .055)], c, Z, 28, 60), True)
            s.add('work lamp', 'light', lensed(turn([(-.003, .056), (-.010, .040), (-.013, 0)], c, Z, 24, 70), c, .116, .116, True), True)
            s.add('work lamp', 'black', join([tube([c + [0, .06, .03], c + [0, .085, .035]], .009, 10)]), True)
        if not d.max:
            c = V(.528, brow + (.058 if d.legacy else .050 if d.rod else .040 if d.puller else .118), rz + rl + (.006 if d.legacy else -.046 if d.rod else -.016 if d.puller else -.008))
            s.add('marker', 'chrome', put(join([pressed(rect(.112, .050, .014), .014, plane((0, 0, 0), (1, 0, 0), (0, 1, 0)), .003)]), c - [0, 0, .010]), True)
            s.add('marker', 'amber', lensed(put(box((0, 0, 0), (.094, .034, .016), .006, 2), c + [0, 0, .010]), c, .094, .034), True)
        s.add('brow', 'black', box((0, brow - .077, d.back + .036), (.80, .122, .036), .008, 1))
        s.add('brow', 'decal', badge(1, 1, .756, .105, (0, brow - .075, d.back + .0555), X, Y))
        s.add('brow lamp', 'chrome', box((0, brow - .008, d.back + .066), (.640, .044, .070), .010, 2))
        c = V(0, brow - .008, d.back + .100)
        s.add('brow lamp', 'tail', lensed(put(box((0, 0, 0), (.606, .028, .018), .006, 2), c), c, .606, .028))
        # Mirrors on bent arms.
        a = V(w, brow - .040, d.wind - .010)
        c = V(w + .231, brow - .057, d.wind - .045)
        s.add('mirror arm', 'black', tube([a, a + [.10, .010, -.02], c + [0, .10, .012], c + [0, .055, .012]], .0085, 10, .05), True)
        s.add('mirror', 'black', put(join([pressed(rounded(rect(.128, .186), .028, 5), .030, plane((0, 0, 0), (-1, 0, 0), (0, 1, 0)), .012), turn([(0, .013), (.02, .013)], (0, .035, -.034), Y, 10)]), c), True)
        s.add('mirror', 'chrome', put(pressed(rounded(rect(.112, .168), .022, 5), .0018, plane((0, 0, 0), (1, 0, 0), (0, 1, 0)), .0006), c + [0, 0, .0005]), True)
        s.add('mirror', 'black', put(bar(np.c_[rounded(rect(.124, .182), .026, 5), np.zeros(len(rounded(rect(.124, .182), .026, 5)))], np.stack([np.cos(np.arange(6) * tau / 6), np.sin(np.arange(6) * tau / 6)], 1) * .005, Z, closed=True), c), True)

    # ---- behind ---------------------------------------------------------

    def guards(s):
        d = s.d
        R, a0, a1, wide = d.guardR, d.guardA, .939, d.guardW
        x0 = d.rearX
        end = 1.0
        # Across the sheet: a turned-in edge by the cab, a crowned top, and a deep rolled lip outside.
        sec = path([(-wide / 2 + .004, -.040), (-wide / 2, 0), (0, .020), (wide / 2 - .002, 0), (wide / 2 + .006, -.058)], (0, .030, .9, .034, 0), 9)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]
        L /= L[-1]
        rows = (34, 24, 12)[kit.LEVEL]
        a = np.linspace(a0, a1, rows + 1)
        cols = len(sec)
        P, uv = [], []
        for ai in a:
            t = (ai - a0) / (a1 - a0)
            ends = .010 * (step(t, .03, 0) + step(t, .97, 1))
            r = R + sec[:, 1] + .006 * (swell(sec[:, 0], -.17, .020) + swell(sec[:, 0], .17, .020)) * step(np.minimum(t, 1 - t), .02, .06)
            P.append(np.stack([x0 + sec[:, 0], d.rearR + r * np.cos(ai), d.rearZ + r * np.sin(ai)], 1))
            f = np.clip((sec[:, 0] + wide / 2) / wide, 0, 1)
            uv.append(np.stack([.5 + .5 * (.01 + .98 * f), np.full(cols, 1 - t)], 1))
        P, uv = np.vstack(P), np.vstack(uv)
        m = smooth(P, quads(cols - 1, rows), None)
        if (m.N * (P - V(x0, d.rearR, d.rearZ))).sum() < 0:
            m = m.flipped()
        m.uv = uv
        s.add('guard', 'guard', m, True)
        # Its underside and cut edges are the plain red of the shop, dirtier than anything.
        inside = hemmed(P, cols - 1, rows, .0035, (1, 1, 1, 1), 0)
        if (smooth(P, quads(cols - 1, rows), None).N * (P - V(x0, d.rearR, d.rearZ))).sum() < 0:
            inside = hemmed(P.reshape(rows + 1, cols, 3)[:, ::-1].reshape(-1, 3), cols - 1, rows, .0035, (1, 1, 1, 1), 0)
        n = (rows + 1) * cols
        under = inside.F[(inside.F >= n).all(1)]
        s.add('guard inside', 'enamel', Mesh(inside.P, inside.N, under, None, inside.uv).compact(), True)
        edge = [V(x0 + wide / 2 + .006, d.rearR + (R - .058) * np.cos(q), d.rearZ + (R - .058) * np.sin(q)) for q in a]
        s.add('guard bead', 'chrome' if d.legacy or d.rod or d.puller else 'black', worn(tube(edge, .0105, 10), .25), True)

        # The upright side against the cab, with its stiffening cross.
        xi = x0 - wide / 2 + .004
        low = d.rearR + .16

        def side(u, v):
            q = a0 + (a1 - a0) * u
            r1 = R - .036
            r0 = np.maximum(np.where(np.cos(q) > .12, .0, 0), 0) + np.clip((low - d.rearR) / np.maximum(np.cos(q), .16), .30, r1 - .10)
            r = r1 + (r0 - r1) * v
            emb = .010 * swell(r, (r1 + r0) / 2 + .10, .030) * step(np.minimum(u, 1 - u), .04, .10)
            return np.stack([xi - .002 - emb, d.rearR + r * np.cos(q), d.rearZ + r * np.sin(q)], 1)
        s.add('guard side', 'enamel', skin(side, 34, 14, .0035, (1, 1, 0, 1), .005, out=-X, wear=.5), True)
        # Struts to the axle housing and to the cab.
        s.add('guard stay', 'black', join([tube([(.46, d.rearR + .16, d.rearZ + .04), (.60, d.rearR + .34, d.rearZ + .05), (xi - .012, d.rearR + .52, d.rearZ + .06)], .016, 12, .06), pressed(rect(.12, .10, .02), .008, plane((xi - .0025, d.rearR + .53, d.rearZ + .06), (0, 0, 1), (0, 1, 0)))]), True)
        s.add('guard stay', 'zinc', bolts([(xi - .012, d.rearR + .53 + v, d.rearZ + .06 + u) for u in (-.04, .04) for v in (-.03, .03)], -X, .012), True)

        # Lamps at the back: a red bull's eye and an amber one in a pod.
        ty, tz = d.tailY, d.tailZ
        if d.legacy or d.rally:
            # A flap of rubber keeps the mud off whoever follows.
            s.add('mud flap', 'rubber', skin(lambda u, v: np.stack([x0 + (u - .5) * (wide - .05), ty - .115 - .30 * v, tz + .010 - .045 * v * v + .006 * np.sin(u * 9) * v], 1), 14, 8, .009, out=Z, wear=.2), True)
            s.add('mud flap', 'steel', join([box((x0, ty - .118, tz + .013), (wide - .05, .026, .006), .002, 1), bolts([(x0 + q, ty - .118, tz + .016) for q in np.linspace(-.24, .24, 5)], Z, .009)]), True)
            if d.rally:
                s.add('mud flap', 'white', join([put(box((0, 0, 0), (.27, .040, .006), .002, 1), (x0 + g * .118, ty - .29, tz + .006), euler(.12, 0, g * .38)) for g in (1, -1)]), True)
        if not d.legacy:
            return s.pods()
        pod = rounded([(x0 - .29, ty - .105), (x0 + .29, ty - .105), (x0 + .29, ty + .100), (x0 - .29, ty + .100)], .045, 6)
        s.add('lamp pod', 'enamel', pressed(pod, .115, lambda a_, b_, h: np.stack([a_, b_, tz - .062 + h], 1), .016, wear=.4), True)
        for side_, r in ((-1, .098), (1, .084)):
            c = V(x0 + side_ * .135, ty - .002, tz + .052)
            s.add('tail lamp', 'chrome', turn([(0, r * 1.02), (.022, r * 1.04), (.030, r * 1.0), (.032, r * .93), (.024, r * .885)], c, Z, 36, 50), True)
            s.add('tail lamp', 'amber' if side_ > 0 else 'tail', lensed(turn([(.022, r * .90), (.032, r * .84), (.041, r * .60), (.046, r * .30), (.047, 0)], c, Z, 34, 60), c, r * 1.8, r * 1.8, True), True)
            s.add('tail lamp', 'zinc', screws([c + [r * .955 * np.cos(q), r * .955 * np.sin(q), .031] for q in (np.pi / 2, -np.pi / 2)], Z, .005), True)

    def tail(s):
        d = s.d
        deck, y = d.deck, d.rearR
        # A rail between the guards carries plate, lamp and wiring.
        s.add('rail', 'enamel', bar(path([(-.69, deck + .045, 1.60), (-.52, deck + .045, 1.66), (.52, deck + .045, 1.66), (.69, deck + .045, 1.60)], .10), rounded([(-.022, -.022), (.022, -.022), (.022, .022), (-.022, .022)], .006, 3), Y))
        s.add('rail', 'black', join([bar([(g * .30, deck + .030, 1.66), (g * .30, deck - .10, 1.745), (g * .30, deck - .22, 1.775)], rect(.036, .008), X) for g in (1, -1)]))
        py, pz = deck - .146, 1.82
        s.add('plate', 'black', put(pressed(rounded(rect(.795, .222), .020, 5), .016, plane((0, 0, 0), (1, 0, 0), (0, 1, 0)), .004), (0, py, pz - .0225)))
        s.add('plate', 'decal', badge(1, 0, .75, .181, (0, py, pz), X, Y))
        q = rounded(rect(.760, .191), .010, 4)
        s.add('plate', 'chrome', bar(np.c_[q[:, 0], py + q[:, 1], np.full(len(q), pz - .003)], np.stack([np.cos(np.arange(8) * tau / 8), np.sin(np.arange(8) * tau / 8)], 1) * .0050, Z, closed=True))
        s.add('plate', 'zinc', bolts([(x, py, pz - .002) for x in (-.386, .386)], Z, .0075))
        s.add('plate lamp', 'chrome', join([box((0, deck + .036, 1.728), (.70, .060, .075), .016, 2)]))
        c = V(0, deck + .038, 1.768)
        s.add('plate lamp', 'tail', lensed(put(box((0, 0, 0), (.640, .036, .016), .007, 2), c), c, .640, .036))
        # The two cans of the boost: rolled stainless, a welded seam, a blued mouth.
        x, ey, r = .439, y + .060, d.can
        # Wide mouths flare only once they are past the tyres.
        q = min(r, .118)
        s.add('can', 'steel', join([turn([(1.40, 0), (1.40, .045), (1.43, q * .80), (1.462, q * 1.02), (1.95, q * 1.02), (1.985, q * .97)], (x, ey, 0), Z, 40, 30, wear=.1)] + [turn([(z - .010, q * 1.02), (z - .010, q * 1.055), (z + .010, q * 1.055), (z + .010, q * 1.02)], (x, ey, 0), Z, 40) for z in (1.50, 1.92)]), True)
        mouth = turn([(1.980, q * .96), (2.020, (q + r) / 2 * .95), (2.060, r * .985), (2.090, r * 1.03), (2.099, r * 1.035), (2.102, r * 1.0), (2.098, r * .955)], (x, ey, 0), Z, 44, 50)
        s.add('mouth', 'blued', oiled(mouth, lambda P, N: 1 - np.clip((P[:, 2] - 1.98) / .12, 0, 1)), True)
        s.add('mouth', 'dark', turn([(2.098, r * .955), (2.060, r * .90), (1.90, q * .86), (1.90, 0)], (x, ey, 0), Z, 32, open_=True), True)
        s.add('can stay', 'black', join([bar([(x, ey + q, 1.72), (x, ey + q + .10, 1.70), (x + .10, ey + q + .20, 1.66)], rect(.030, .006), Z), turn([(-.016, 0), (-.016, .020), (.016, .020), (.016, 0)], (x, ey + q + .035, 1.713), Z, 14)]), True)
        s.add('can pipe', 'rust', tube([(x, ey, 1.41), (x, ey, 1.34), (.36, y - .02, 1.36), (.27, y - .245, .95), (.25, y - .27, .30)], .040, 16, .06), True)

    def linkage(s):
        d = s.d
        y = d.rearR
        # Rockshaft and lift arms.
        c = Casting(.0062, .11)
        c.add(drum((.150, y + .315, 1.36), (.215, y + .315, 1.36), .062))
        c.add(slab([(1.36, y + .355), (1.60, y + .335), (1.80, y + .262), (1.825, y + .235), (1.80, y + .205), (1.58, y + .250), (1.36, y + .265)], (.235, 0, 0), Z, Y, -.017, .017, .007), .014)
        c.add(drum((.208, y + .235, 1.80), (.262, y + .235, 1.80), .034), .012)
        s.add('lift arm', 'scarlet', c.mesh(), True)
        s.add('lift arm', 'steel', join([bolt((.216, y + .315, 1.36), X, .030), rod((.195, y + .235, 1.80), (.280, y + .235, 1.80), .015, 12), bolt((.280, y + .235, 1.80), X, .018)]), True)
        # The rod that hangs from it: a forged fork, a screw, and on the right a crank to level the plough.
        a, b = V(.235, y + .200, 1.805), V(.262, y - .315, 1.835)
        t = unit(b - a)
        s.add('lift rod', 'iron', join([rod(a, a + t * .10, .021, 14), rod(a + t * .24, a + t * .40, .024, 6), rod(b - t * .06, b, .020, 12)]), True)
        s.add('lift rod', 'steel', join([rod(a + t * .08, b - t * .04, .0135, 12)] + ([tube(np.stack([a + t * (.10 + .14 * k / 60) + .0140 * (np.cos(k * tau / 8) * X + np.sin(k * tau / 8) * Z) for k in range(61)]), .0022, 4)] if kit.LEVEL == 0 else [])), True)
        # Lower links: flat bar with a ball at the end.
        p, q, e = V(.205, y - .33, 1.32), V(.275, y - .335, 1.835), V(.345, y - .335, 2.170)
        c = Casting(.0058, .12)
        c.add(slab([(-.045, -.034), (.0, -.040), (.54, -.034), (.82, -.030), (.86, 0), (.82, .030), (.54, .034), (.0, .040), (-.045, .034)], p, unit(e - p), Y, -.0125, .0125, .005))
        c.add(ball(e, (.040, .044, .044)), .012)
        c.cut(drum(e - [.06, 0, 0], e + [.06, 0, 0], .019), .003)
        s.add('lower link', 'iron', c.mesh(1.3), True)
        s.add('lower link', 'steel', join([turn([(-.034, .013), (-.034, .019), (-.012, .031), (.012, .031), (.034, .019), (.034, .013)], e, X, 18, 60), bolt(q + [.018, 0, 0], X, .019), bolt(p + [.020, 0, 0], X, .022)]), True)
        # Stay chains, so the links cannot swing into the tyres.
        a, b = V(.40, y - .13, 1.33), V(.315, y - .30, 2.02)
        n = (11, 0, 0)[kit.LEVEL]
        links = []
        for i in range(n):
            f = (i + .5) / n
            c_ = a + (b - a) * f - [0, .055 * 4 * f * (1 - f), 0]
            h = unit(b - a - V(0, .055 * 4 * (1 - 2 * f), 0))
            side = unit(np.cross(h, Y)) if i % 2 else unit(np.cross(np.cross(h, Y), h))
            o = [c_ + h * u + side * v for u, v in [(.030 * np.cos(k) + .012 * np.sign(np.cos(k)), .0155 * np.sin(k)) for k in np.arange(10) * tau / 10]]
            k_ = 5
            links.append(bar(np.array(o), np.stack([np.cos(np.arange(k_) * tau / k_), np.sin(np.arange(k_) * tau / k_)], 1) * .0052, np.cross(h, side), closed=True))
        s.add('chain', 'zinc', join(links) if links else tube([a, (a + b) / 2 - [0, .055, 0], b], .009, 5), True)
        # The top link, folded up on its hook.
        a, b = V(0, y + .235, 1.560), V(0, y + .175, 2.045)
        t = unit(b - a)
        s.add('top link', 'scarlet', join([rod(a + t * .10, b - t * .10, .026, 16), rod(a + t * .22, a + t * .30, .031, 6)]))
        s.add('top link', 'steel', join([rod(a, a + t * .12, .0155, 12), rod(b - t * .12, b, .0155, 12)] + [turn([(-.024, .012), (-.024, .017), (-.009, .031), (.009, .031), (.024, .017), (.024, .012)], p_, X, 18, 60) for p_ in (a, b)] + [bolt(a + [.045, 0, 0], X, .017), bolt(a - [.045, 0, 0], -X, .017)]))
        c = Casting(.006, .13)
        c.add(block((0, y + .235, 1.505), (.13, .14, .035), .012))
        c.both(lambda g: slab([(1.50, y + .295), (1.565, y + .272), (1.592, y + .235), (1.565, y + .198), (1.50, y + .165)], (g * .036, 0, 0), Z, Y, -.0095, .0095, .004), .010)
        s.add('rocker', 'iron', c.mesh())
        # Drawbar with a row of holes, its pin on a chain, and two oil couplings with their caps.
        bar_ = rect(.72, .070, .012)
        holes = Casting(.0062, .14)
        holes.add(slab([(-.40, -.036), (.40, -.036), (.40, .036), (-.40, .036)], (0, y - .345, 1.965), X, Z, -.012, .012, .004))
        for i in range(-4, 5):
            holes.cut(drum((i * .075, y - .40, 1.965), (i * .075, y - .28, 1.965), .0135), .002)
        s.add('drawbar', 'cast', holes.mesh(1.4))
        s.add('drawbar', 'iron', join([bar(path([(g * .13, y - .27, 1.40), (g * .13, y - .375, 1.62), (g * .13, y - .375, 1.97)], .05), rounded([(-.022, -.012), (.022, -.012), (.022, .012), (-.022, .012)], .004, 3), X) for g in (1, -1)]))
        c = V(0, y - .352, 1.985)
        s.add('hook', 'scarlet', join([bar([V(0, y - .356 + .0, 2.060) + .058 * V(np.cos(k), 0, np.sin(k)) for k in np.arange(24) * tau / 24], np.stack([np.cos(np.arange(9) * tau / 9), np.sin(np.arange(9) * tau / 9)], 1) * .0165, Y, closed=True)]))
        s.add('hook', 'steel', join([rod((0, y - .40, 1.998), (0, y - .295, 1.998), .0125, 12), turn([(0, .021), (.010, .021), (.014, .013), (.014, 0)], (0, y - .30, 1.998), Y, 14)]))
        for x, tone in ((-.105, 'scarlet'), (.105, 'accent')):
            c = V(x, y + .085, 1.575)
            s.add('coupling', 'zinc', turn([(-.03, 0), (-.03, .020), (.010, .020), (.012, .024), (.034, .024), (.036, .018)], c, Z, 16))
            s.add('coupling', tone, turn([(.034, .026), (.052, .026), (.058, .020), (.059, 0)], c, Z, 16))
            s.add('coupling', 'black', tube([c + [0, 0, -.02], c + [np.sign(x) * .03, .06, -.05], (np.sign(x) * .175, y + .22, 1.42), (np.sign(x) * .165, y + .30, 1.24)], .0098, 9, .04))

    def steps(s):
        # Foot plates with a pressed tread, and a step below the door.
        def plate_(x0, x1, z0, z1, y):
            out = [box(((x0 + x1) / 2, y, (z0 + z1) / 2), (x1 - x0, .006, z1 - z0), .002, 1, gap=.12), box((x1 - .003, y - .016, (z0 + z1) / 2), (.006, .036, z1 - z0), .002, 1)]
            if kit.LEVEL == 0:
                nx, nz = int((x1 - x0) / .036), int((z1 - z0) / .036)
                for i in range(nx):
                    for k in range(nz):
                        a = np.pi / 4 if (i + k) % 2 else -np.pi / 4
                        out.append(put(ridge(.029, .0075, .0032), (x0 + .02 + i * .036, y + .003, z0 + .02 + k * .036), euler(0, a)))
            m = join(out)
            return worn(m, lambda P, N: .5 * step(N[:, 1], .5, .95) * step(-np.abs(P[:, 0] - (x0 + x1) / 2), -.12, -.04))
        s.add('foot plate', 'galvanised', plate_(.215, .660, -.26, .60, .640), True)
        s.add('foot plate', 'iron', join([bar([(.19, .70, z), (.24, .625, z), (.62, .625, z)], rect(.030, .012), Z) for z in (-.17, .18, .48)]), True)
        s.add('step', 'galvanised', plate_(.545, .775, -.135, .165, .385), True)
        s.add('step', 'black', join([tube([(.60 + .0, .630, z), (.655, .56, z), (.66, .372, z)], .0125, 10, .04) for z in (-.115, .145)]), True)
        # Battery box on the left, tool box on the right, behind the plates.
        s.add('tool box', 'enamel', join([box((-.47, .755, .52), (.24, .20, .30), .014, 2, gap=.1), box((-.47, .862, .52), (.256, .020, .316), .006, 1)]))
        s.add('tool box', 'chrome', join([box((-.595, .845, .52), (.010, .050, .030), .003, 1), rod((-.60, .826, .505), (-.60, .826, .535), .005, 8)]))
        s.add('battery', 'black', join([box((.47, .735, .52), (.20, .17, .28), .010, 1, gap=.1), box((.47, .828, .52), (.21, .018, .29), .005, 1)]))
        s.add('battery', 'scarlet', join([turn([(0, .013), (.012, .013), (.016, .009), (.016, 0)], (.47 + x, .837, .52 + z), Y, 12) for x in (-.045, .045) for z in (-.09, 0, .09)]))
        s.add('battery', 'brass', join([rod((.47, .835, z), (.47, .860, z), .012, 10) for z in (.415, .625)]))
        s.add('battery', 'steel', join([bar([(.375, .66, .52), (.375, .842, .52), (.565, .842, .52), (.565, .66, .52)], rect(.024, .005), Z)]))

    # ---- wings ------------------------------------------------------------

    def wings(s):
        """One of three stands behind the cab. Places are those of src/tractor.ts, for the lamps and the glow on them."""
        d = s.d
        deck, legacy = d.deck, d.legacy

        def foil(chord, thick, camber, n=13):
            """The section of a wing that pushes down: (along, up)."""
            t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2
            y = 5 * thick * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1015 * t ** 4)
            c = -camber * np.sin(np.pi * t) + .35 * camber * t
            up, down = np.stack([t - .5, c + y], 1), np.stack([t - .5, c - y], 1)[::-1]
            return np.vstack([up, down[1:-1]]) * chord

        def spar(w, at, chord, thick, camber, pitch, mat, opt, stations=9):
            q = foil(chord, thick, camber)
            c, s_ = np.cos(pitch), np.sin(pitch)
            q = np.stack([q[:, 0] * c + q[:, 1] * s_, q[:, 1] * c - q[:, 0] * s_], 1)
            # pitch below 0 lifts the trailing edge
            m = bar([(x, at[0], at[1]) for x in np.linspace(-w / 2, w / 2, stations)], q * [1, -1], Z, crease=50)
            s.add('wing', mat, worn(m, lambda P, N: .22 * step(-N[:, 2], .5, .95)), option=opt)

        def side_plate(x, outline, t, mat, opt, wear=.45):
            q = rounded(outline, .035, 5)
            f = plane((x - t / 2, 0, 0), (0, 0, -1), (0, 1, 0))
            s.add('wing plate', mat, pressed(q * [-1, 1], t, f, .0045, wear=wear), True, option=opt)

        def lampbox(x, y, z, span, opt):
            s.add('wing lamp', 'black', box((x, y, z - .012), (span + .040, .092, .062), .014, 2), True, option=opt)
            s.add('wing lamp', 'chrome', bar(np.c_[rounded(rect(span + .012, .076), .012, 4) + [x, y], np.full(len(rounded(rect(span + .012, .076), .012, 4)), z + .019)], np.stack([np.cos(np.arange(6) * tau / 6), np.sin(np.arange(6) * tau / 6)], 1) * .0042, Z, closed=True), True, option=opt)
            c = V(x, y, z + .018)
            s.add('wing lamp', 'tail', lensed(put(box((0, 0, 0), (span, .066, .020), .008, 2), c), c, span, .066), True, option=opt)

        # A folded lip between the mudguards.
        h, o = deck + .236, 'lip'
        side_plate(.375, [(1.53, deck - .01), (1.709, deck - .01), (1.974, h), (1.875, h)], .036, 'black', o)
        side_plate(.496, [(1.783, h - .04), (2.112, h + .015), (2.11, h + .119), (1.813, h + .021)], .022, 'enamel', o)
        spar(.985, (h, 1.955), .33, .10, .05, -.20, 'enamel', o)
        s.add('wing', 'accent', box((0, h + .092, 2.092), (.98, .026, .010), .003, 1), option=o)
        s.add('wing', 'decal', badge(1, 1, .556, .100, (0, h + .036, 1.945), X, V(0, np.sin(.20), -np.cos(.20))), option=o)
        s.add('wing', 'zinc', bolts([(.395, deck + .03, 1.60), (.395, deck + .03, 1.67), (.395, h - .02, 1.94)], X, .010), True, option=o)

        for o in ('blade', 'gt'):
            gt = o == 'gt'
            h = (1.729 if d.rod else 2.341 if d.max else 2.269 if d.puller else 2.087) + (.169 if gt else 0)
            w = 2.574 if gt else 1.203 if legacy else 1.814 if d.rod else 2.463
            tip = w / 2
            if gt:
                # Swan necks hold it from above, so nothing stands in the air below.
                neck = [(1.516, deck - .01), (1.715, deck - .01), (1.756, h + .059), (1.91, h + .079), (1.951, h - .008), (2.043, h), (1.963, h + .164), (1.684, h + .126)]
                side_plate(.418, neck, .046, 'black', o)
                side_plate(tip, [(1.754, h - .089), (2.289, h - .121), (2.459, h + .326), (2.028, h + .331), (1.791, h + .099)], .030, 'enamel', o)
            else:
                strut = [(1.457, deck - .01), (1.722, deck - .01), (2.167, h - .010), (1.975, h - .010)]
                side_plate(.418, strut, .040, 'black', o)
                side_plate(.418, [(1.560, deck + .05), (1.690, deck + .05), (2.075, h - .06), (2.000, h - .06)], .052, 'dark', o, 0)
                plate = [(1.751, h - .019), (1.783, h - .071), (2.244, h - .139), (2.312, h - .122), (2.36, h - .069), (2.37, h + .04), (2.349, h + .11), (2.284, h + .148), (1.88, h + .136), (1.791, h + .091)]
                if d.rod:
                    plate = [(1.756, h - .06), (2.165, h - .106), (2.402, h - .228), (2.345, h + .188), (2.181, h + .147), (1.794, h + .07)]
                elif d.rally:
                    plate = [(1.739, h - .054), (2.267, h - .165), (2.375, h - .089), (2.375, h + .14), (2.31, h + .198), (1.797, h + .147)]
                elif d.puller:
                    plate = [(1.722, h - .084), (2.32, h - .141), (2.425, h + .264), (2.201, h + .264), (2.175, h + .19), (1.989, h + .19), (1.958, h + .124), (1.748, h + .095)]
                elif d.max:
                    plate = [(1.717, h - .092), (2.289, h - .152), (2.383, h - .106), (2.491, h + .303), (1.959, h + .304), (1.721, h + .073)]
                side_plate(tip, plate, .030, 'enamel' if legacy or d.rod else d.second, o)
                q = rounded(plate, .035, 5)
                s.add('wing plate', 'chrome' if legacy else 'black', bar(np.stack([np.full(len(q), tip), q[:, 1], q[:, 0]], 1), rounded([(-.018, -.0045), (.018, -.0045), (.018, .0045), (-.018, .0045)], .003, 2), X, closed=True), True, option=o)
            # The feet: a plate on the deck, four bolts, and a stay.
            s.add('wing foot', 'black', join([box((.418, deck - .014, 1.590), (.110, .012, .30), .003, 1), rod((.418, deck - .07, 1.60), (.418, h - .05, 2.13 if not gt else 1.74), .0125, 12)]), True, option=o)
            s.add('wing foot', 'zinc', bolts([(.418 + g * .042, deck - .008, 1.590 + k) for g in (-1, 1) for k in (-.12, .12)], Y, .0125), True, option=o)
            s.add('wing foot', 'zinc', bolts([(.440, y, z) for y, z in ((deck + .03, 1.535), (deck + .03, 1.67), (h - .045 if not gt else h + .10, 2.05 if not gt else 1.80))], X, .0125), True, option=o)
            main = d.second if (legacy or d.rally) and not gt else 'black'
            spar(w - .026, (h, 2.052), .47, .115, .055, -.13, main, o, 13)
            s.add('wing', 'accent', box((0, h + .060, 2.284), (w - .03, .040, .008), .002, 1), option=o)
            s.add('wing', 'zinc', screws([(x, h + .066, 2.2795) for x in np.linspace(-w * .46, w * .46, 9)], -Z, .006), option=o)
            t = V(0, np.sin(.13), -np.cos(.13))
            s.add('wing', 'decal', badge(1, 1, .777, .160, (0, h + .0345, 2.052), X, t), option=o)
            for g in (1, -1):
                s.add('wing number', 'decal', badge(2, 0, .297, .128, (g * (tip + .0165), h + .019, 2.064), (0, 0, -g), (0, 1, 0)), option=o)
            span = w * (.23 if legacy else .36 if d.max else .19 if d.rally else .255)
            lampbox(w * .5 - span * .5 - .067, h + .03, 2.296, span, o)
            if d.max and not gt:
                # A second blade on two bearings stands up when she brakes.
                s.add('wing', 'black', join([rod((.94, h + .02, 2.093), (.94, h + .211, 2.093), .020, 14), rod((.90, h + .211, 2.093), (.985, h + .211, 2.093), .034, 20)]), True, option=o)
                n = len(s.parts)
                spar(w - .10, (0, .102), .323, .12, .05, -.02, 'yellow', o, 13)
                s.add('wing', 'black', box((0, .012, .262), (w - .10, .036, .007), .002, 1), option=o)
                s.add('wing', 'black', join([box((w / 2 - .05 - q, .004, .102), (.030, .060, .275), .008, 1) for q in (.075, .150)]), True, option=o)
                s.add('wing', 'decal', badge(2, 1, .582, .18, (0, .0245, .102), X, (0, 0, -1)), option=o)
                s.add('wing', 'decal', badge(1, 1, .845, .202, (0, -.0245, .102), X, (0, 0, 1)), option=o)
                for p in s.parts[n:]:
                    p['option'] += '~brake'
                s.measure['brake'] = [0, h + .211, 2.093]
            if gt and not d.max:
                spar(w - .03, (h + .232, 2.191), .32, .11, .06, -.22, 'enamel', o)
                s.add('wing', 'black', box((0, h + .268, 2.343), (w - .03, .030, .008), .002, 1), option=o)
                s.add('wing', 'decal', badge(2, 1, .697, .173, (0, h + .2545, 2.185), X, V(0, np.sin(.22), -np.cos(.22))), option=o)


def _hull(p):
    """Round a set of points, the way a belt goes."""
    p = p[np.lexsort((p[:, 1], p[:, 0]))]

    def half(q):
        out = []
        for a in q:
            while len(out) > 1 and np.cross(out[-1] - out[-2], a - out[-2]) <= 0:
                out.pop()
            out.append(a)
        return out[:-1]
    h = np.array(half(p) + half(p[::-1]))
    # Even steps, so the straight runs have corners too.
    q = np.vstack([h, h[0]])
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    s = np.unique(np.r_[L[:-1], np.arange(0, L[-1], .05)])
    keep = np.r_[True, np.diff(s) > 1e-4]
    return np.stack([np.interp(s[keep], L, q[:, k]) for k in range(2)], 1)


def make(name):
    return Tractor(name)
