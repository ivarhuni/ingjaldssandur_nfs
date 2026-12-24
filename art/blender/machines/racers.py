"""What the four sisters have and the old 135 has not.

Engines, pipes and intakes are drawn for a bonnet 1.65 m high; Tractor.at
moves them to the bonnet they belong to. Bodywork near the road is drawn where
it stands.
"""
import numpy as np
import kit
from kit import *

X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
C45 = np.sqrt(.5)
round_ = lambda r, n=8: np.stack([np.cos(np.arange(n) * tau / n), np.sin(np.arange(n) * tau / n)], 1) * r


def heated(m, line, hot, cold):
    """Blued steel along a pipe: hot at its start, cold at its end, 1 to 0."""
    c = np.asarray(line, float)
    q = np.vstack([np.linspace(a, b, 12, endpoint=False) for a, b in zip(c, c[1:])] + [c[-1:]])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    near = np.array([np.argmin(((q - p) ** 2).sum(1)) for p in m.P])
    m.uv[:, 1] = np.clip(hot + (cold - hot) * L[near] / L[-1], 0, 1)
    return m


def shell(out, back, at, axis, n=32, wear=.1):
    """A flared mouth: its outside, over the lip and a little way in."""
    return turn(list(out) + list(back), at, axis, n, 50, wear=wear)


class Racing:

    # ---- eight cylinders ------------------------------------------------

    def vee(s):
        d = s.d
        yc, z0 = .78, -.955
        zs = [z0 + (i - 1.5) * .212 for i in range(4)]
        s.zs = zs
        B = lambda a, e, z, g=1: V(g * (a + e) * C45, yc + (a - e) * C45, z)     # a up the bank, e outwards and down
        R = np.stack([V(C45, -C45, 0), V(C45, C45, 0), Z], 1)
        side = lambda g: np.diag([g, 1, 1]) @ R
        c = Casting(.0074, .10)
        c.add(block((0, yc, z0), (.34, .22, .90), .03))
        c.add(block((0, yc - .085, z0), (.40, .09, .92), .010), .02)
        c.both(lambda g: block(B(.165, 0, z0, g), (.205, .23, .895), .012, side(g)), .03)
        for z in zs:
            c.both(lambda g: pill(B(.10, .080, z, g), B(.21, .080, z, g), .070), .020)
        c.add(drum((0, yc + .02, z0 + .44), (0, yc + .02, z0 + .475), .262), .012)
        c.add(drum((0, yc, z0 - .44), (0, yc, z0 - .490), .125), .012)
        c.add(drum((0, yc + .20, z0 - .44), (0, yc + .20, z0 - .490), .105), .06)
        c.both(lambda g: block((g * .235, yc - .05, z0 - .22), (.12, .07, .10), .012), .014)
        c.both(lambda g: block((g * .215, yc - .055, z0 + .10), (.012, .085, .55), .004), .010)
        s.add('block', 'iron', oiled(c.mesh(), lambda P, N: .5 * step(P[:, 1], yc + .1, yc - .1)))
        c = Casting(.0068, .10)
        c.add(block((0, yc - .138, z0), (.42, .020, .92), .005))
        c.add(block((0, yc - .185, z0 + .05), (.31, .085, .74), .028), .012)
        for k in range(9):
            c.add(block((0, yc - .225, z0 - .26 + k * .078), (.25, .022, .010), .003), .008)
        s.add('sump', 'alloy', oiled(c.mesh(), .35))
        s.add('sump bolts', 'zinc', bolts([(.197, yc - .127, z0 + z) for z in np.linspace(-.42, .42, 10)], Y, .0105), True)
        # Heads with their ports, and covers that say whose engine this is.
        head = 'iron' if d.rod else 'alloy'
        c = Casting(.0066, .10)
        c.add(block(B(.335, 0, z0), (.205, .10, .885), .010, R))
        for z in zs:
            c.add(drum(B(.330, .09, z), B(.327, .126, z), .041), .012)
            c.add(drum(B(.352, .085, z + .072), B(.375, .112, z + .072), .020), .008)
        s.add('head', head, c.mesh(), True)
        s.add('head nuts', 'steel', bolts([B(.386, .092, z0 + z) for z in np.linspace(-.40, .40, 9)], (1, 1, 0), .0125), True)
        tone = 'chrome' if d.rod else 'polished' if d.puller else 'crackle'
        c = Casting(.0052, .10)
        c.add(block(B(.392, -.004, z0), (.158, .012, .865), .004, R))
        c.add(block(B(.428, -.004, z0), (.128, .072, .835), .026, R), .010)
        for e in np.linspace(-.036, .030, 5):
            c.add(block(B(.465, e, z0), (.0065, .014, .72), .003, R), .004)
        s.add('rocker cover', tone, c.mesh(1.1), True)
        s.add('cover bolts', 'zinc', bolts([B(.398, e, z0 + z) for e in (-.074, .066) for z in (-.36, -.12, .12, .36)], (1, 1, 0), .0095), True)
        for g in (1, -1):
            s.add('cover letters', 'yellow' if d.max else 'black', letters('1 3 5', .044, plane(B(.4725, -.003, z0, g), (0, 0, -g), (-g * C45, C45, 0)), .004, .0006,
                                                                          'barlow-condensed/files/barlow-condensed-latin-800-italic.woff', 1.2, .2, 2))
        q = B(.455, -.004, z0 + .31)
        s.add('cover breather', 'chrome', turn([(0, .020), (.012, .020), (.014, .036)] + [(.018 + .010 * k + o, r) for k in range(5) for o, r in ((0, .036), (.004, .040), (.007, .036))] + [(.070, .034), (.076, .018), (.077, 0)], q, (1, 1, 0), 22), True)
        # The manifold in the valley.
        c = Casting(.0074, .11)
        c.add(block((0, yc + .315, z0), (.17, .13, .80), .035))
        c.add(block((0, yc + .375, z0), (.30, .020, .82), .006), .02)
        for z in zs:
            c.both(lambda g: pill((g * .05, yc + .31, z), B(.345, -.105, z, g), .040, .034), .022)
        s.add('manifold', 'alloy', c.mesh())
        # Leads from the magneto, each to its own plug.
        m = V(0, yc + .43, z0 + .47)
        s.add('magneto', 'black', turn([(-.02, 0), (-.02, .062), (.0, .070), (.030, .070), (.040, .058), (.044, 0)], m, Y, 26))
        s.add('magneto', 'polished', turn([(-.18, .036), (-.16, .040), (-.03, .040), (-.02, .056)], m, Y, 20, open_=True))
        lead = 'yellow' if d.max else 'scarlet' if d.rod else 'accent'
        for g in (1, -1):
            for i, z in enumerate(zs):
                a = tau * (i / 8 + (0 if g > 0 else .5)) - .6
                top = m + [.048 * np.cos(a), .040, .048 * np.sin(a)]
                plug = B(.378, .117, z + .072, g)
                s.add('lead', 'black', join([rod(plug, plug + unit(V(g, .45, 0)) * .052, .0105, 10), rod(top, top + [0, .028, 0], .0085, 8)]))
                s.add('lead', lead, tube([top + [0, .026, 0], top + [g * .02, .066, -.01], B(.545 + .012 * i, -.075 + .012 * i, z0 + .40, g), B(.540 + .006 * i, -.055 + .011 * i, z + .075, g), B(.505, .060, z + .072, g), plug + unit(V(g, .45, 0)) * .050], .0048, 7, .045))
        # Low down: starter, filter, stick, and the fuel pump with braided hose.
        s.add('starter', 'black', join([turn([(0, 0), (0, .048), (.03, .056), (.17, .056), (.20, .060), (.21, 0)], (-.265, yc - .075, z0 + .20), Z, 24), turn([(0, 0), (0, .024), (.12, .024), (.12, 0)], (-.262, yc + .004, z0 + .24), Z, 16)]))
        s.add('oil filter', 'white' if d.puller else 'black', turn([(0, .050), (.012, .056), (.13, .056), (.150, .044), (.152, 0)], (.235, yc - .095, z0 - .10), (.85, -.53, 0), 24))
        s.add('dipstick', 'steel', tube([(-.215, yc - .06, z0 + .02), (-.25, yc + .04, z0 + .03), (-.33, yc + .30, z0 + .04)], .0048, 7, .06))
        s.add('fuel pump', 'polished', turn([(0, .036), (.05, .036), (.055, .030), (.075, .030), (.08, 0)], (.17, yc + .02, z0 - .49), -Z, 20))
        s.add('fuel line', 'galvanised', tube([(.17, yc + .055, z0 - .53), (.17, yc + .24, z0 - .52), (.13, yc + .40, z0 - .44), (.12, yc + .40, z0 - .30)], .0085, 9, .05))
        s.drive(z0 - .49, yc)

    def port(s, z):
        """Where the gas comes out of a head."""
        return V((.327 + .128) * C45, .78 + (.327 - .128) * C45, z)

    def flanges(s):
        out = V(C45, -C45, 0)
        for z in s.zs:
            q = s.port(z)
            s.add('pipe flange', 'steel', pressed(rounded([(-.034, -.075), (.034, -.075), (.034, .075), (-.034, .075)], .022, 5), .010, plane(q, (C45, C45, 0), Z), .002), True)
            s.add('pipe flange', 'brass', bolts([q + out * .010 + Z * g * .056 for g in (1, -1)], out, .0115), True)

    def zoomies(s):
        """One pipe for each cylinder, straight up beside the bonnet, blue with heat."""
        s.flanges()
        for i, z in enumerate(s.zs):
            q = s.port(z)
            tip = V(.748, 1.65 + .57 + i * .072, z + .117)
            line = path([q, q + V(.085, -.085, 0), (.585, .79, z + .004), (.690, 1.27, z + .012), (.735, 1.62, z + .055), tip], (0, .05, .075, .35, .35, 0), 9)
            s.add('zoomie', 'blued', heated(tube(line, .0545, 24), line, .98, .10), True)
            t = unit(tip - V(.735, 1.62, z + .055))
            s.add('zoomie', 'polished', join([shell([(-.030, .0550), (-.004, .0560), (.004, .0585), (.009, .0570)], [(.009, .0525), (.0, .0505)], tip, t, 28), clamp(line[-1] - t * .16, t, .0555, .020)]), True)
            s.add('zoomie', 'dark', turn([(.004, .0510), (-.10, .048), (-.10, 0)], tip, t, 22, open_=True), True)
            # A pair of welds where the bends meet.
            for p, k in ((line[len(line) // 3], len(line) // 3), (line[len(line) // 2], len(line) // 2)):
                a = unit(line[k + 1] - line[k - 1])
                s.add('zoomie weld', 'blued', oiled(turn([(-.004, .0545), (0, .0572), (.004, .0545)], p, a, 24, 80), .55), True)
        s.add('zoomie brace', 'steel', bar([(.722, 1.50, s.zs[0] - .06), (.722, 1.50, s.zs[-1] + .13)], rect(.008, .030), X), True)
        s.measure['jets'] = [[.748, 1.65 + .57 + i * .072 + s.at[1], z + .117 + s.at[2]] for i, z in enumerate(s.zs)]

    def lakes(s):
        """Four pipes a side into one long trumpet along the sill, the way they did it on the salt lakes."""
        s.flanges()
        y, x = .760, .760
        main = path([(x, y, -1.13), (x, y, .02), (x + .115, y + .004, .235)], (0, .16, 0), 9)
        grow = lambda t: .72 + .42 * t
        s.add('lake pipe', 'blued', heated(tube(main, .066, 30, scale=grow), main, .60, -.5), True)
        s.add('lake pipe', 'polished', turn([(-.030, 0), (-.026, .030), (-.012, .044), (.0, .048)], main[0], Z, 24), True)
        for i, z in enumerate(s.zs):
            q = s.port(z)
            line = path([q, q + V(.080, -.080, 0), (.600, .845, z + .050), (x - .008, y + .012, z + .200)], (0, .05, .11, 0), 8)
            s.add('lake header', 'blued', heated(tube(line, .0415, 20), line, .95, .35), True)
            a = unit(line[-1] - line[-2])
            s.add('zoomie weld', 'blued', oiled(turn([(-.004, .0415), (0, .0445), (.004, .0415)], line[-1] - a * .055, a, 20, 80), .5), True)
        end, a = main[-1], unit(main[-1] - main[-2])
        r = .066 * 1.14
        s.add('lake pipe', 'polished', shell([(-.02, r), (-.004, r + .004), (.006, r + .016), (.016, r + .015)], [(.017, r - .002), (.004, r - .008)], end, a, 32), True)
        s.add('lake pipe', 'dark', turn([(.008, r - .007), (-.10, r - .010), (-.10, 0)], end, a, 26, open_=True), True)
        # A bright shield with slots keeps trousers off it.
        rs = .066 * 1.02 + .020

        def shield(u, v):
            t = (u - .5) * 2.4 + .15
            return np.stack([x + rs * np.cos(t), y + rs * np.sin(t), -.74 + .72 * v], 1)
        s.add('lake shield', 'chrome', skin(shield, 20, 3, .0018, (1, 1, 1, 1), .0032, out=lambda P: (P - [x, y, 0]) * [1, 1, 0], wear=.25), True)
        if kit.LEVEL == 0:
            s.add('shield holes', 'dark', join([pressed(rect(.055, .0085, .004, 4), .0006, plane(V(x + (rs + .0002) * np.cos(t), y + (rs + .0002) * np.sin(t), -.67 + k * .082), (0, 0, 1), (np.sin(t), -np.cos(t), 0)), .0001, False) for k in range(8) for t in (-.55, -.20, .15, .50, .85)]), True)
        s.add('lake stay', 'black', join([bar([(x, y + .07, z), (x - .01, y + .16, z), (.40, y + .18, z)], rect(.026, .006), Z) for z in (-.60, -.06)]), True)
        s.measure['jets'] = [[float(end[0]), float(end[1] + s.at[1]), float(end[2] + s.at[2])]]

    def collectors(s):
        """Four into one, and up into the pair of stacks."""
        s.flanges()
        into = V(.520, .880, -.485)
        for i, z in enumerate(s.zs):
            q = s.port(z)
            o = V(.026 * (1 if i % 2 else -1), .026 * (1 if i > 1 else -1), 0)
            line = path([q, q + V(.075, -.075, 0), (.475 + .02 * (3 - i), .810 + .012 * i, z + .070), into + o + V(0, -.004, -.10), into + o], (0, .045, .07, .05, 0), 8)
            s.add('lake header', 'blued', heated(tube(line, .0345, 18), line, .95, .45), True)
        line = path([into + [0, 0, -.02], into + [0, .0, .055], (.56, 1.02, -.431), (.56, 1.47, -.431)], (0, .09, .12, 0), 9)
        s.add('down pipe', 'blued', heated(tube(line, .052, 24, scale=lambda t: 1.22 - .30 * np.clip(t * 4, 0, 1)), line, .50, .12), True)
        s.add('down pipe', 'steel', join([clamp((.56, 1.425, -.431), Y, .050, .020), clamp(into + [0, 0, .01], Z, .064, .016)]), True)

    # ---- what breathes for them -------------------------------------------

    def trumpets(s, o='-turbo'):
        """Eight bells over the bonnet of the Lowboy."""
        t, x = 1.65, .152
        zs = [-1.267 + i * .224 for i in range(4)]
        s.add('intake plate', 'polished', pressed(rect(.50, .98, .045), .008, plane((0, t + .001, -.931), X, (0, 0, -1)), .002), option=o)
        s.add('intake plate', 'zinc', bolts([(g * .232, t + .009, -.931 + z) for g in (1, -1) for z in np.linspace(-.44, .44, 6)], Y, .009), option=o)
        c = Casting(.0056, .11)
        for z in zs:
            c.add(drum((x, t + .004, z), (x, t + .105, z), .066, .061), .012)
            c.add(drum((x - .080, t + .055, z), (x + .080, t + .055, z), .016), .008)
        c.add(block((x, t + .016, -.931), (.12, .022, .80), .006), .014)
        s.add('throttle', 'alloy', c.mesh(), True, option=o)
        for z in zs:
            out = [(t + .100, .058), (t + .150, .0575), (t + .200, .062), (t + .235, .074), (t + .256, .092), (t + .262, .098), (t + .259, .1015), (t + .252, .1005)]
            back = [(t + .254, .092), (t + .236, .072), (t + .200, .0585)]
            s.add('trumpet', 'polished', turn(out[::1] + [(t + .2645, .098), (t + .262, .093), (t + .243, .073), (t + .205, .0585)], (x, 0, z), Y, 40, 60, open_=True), True, option=o)
            s.add('trumpet', 'dark', turn([(t + .206, .0588), (t + .12, .0545), (t + .12, 0)], (x, 0, z), Y, 26, open_=True), True, option=o)
            s.add('trumpet', 'steel', clamp((x, t + .112, z), Y, .0605, .012), True, option=o)
        # Shafts, levers, the rod that ties them, and fuel to every one.
        s.add('throttle rod', 'steel', join([rod((-.25, t + .055, z), (.25, t + .055, z), .0062, 8) for z in zs] + [rod((.252, t + .092, zs[0] - .03), (.252, t + .092, zs[-1] + .06), .0052, 8)]
                                            + [pressed(rounded([(-.010, -.012), (.010, -.012), (.007, .046), (-.007, .046)], .005, 3), .004, plane((.250, t + .055, z), (0, 0, -1), Y)) for z in zs]), option=o)
        s.add('fuel rail', 'accent', tube([(.258, t + .150, zs[0] - .05), (.258, t + .150, zs[-1] + .05)], .0125, 12), True, option=o)
        s.add('fuel rail', 'zinc', join([rod((.250, t + .148, z), (.196, t + .082, z), .0072, 10) for z in zs] + [turn([(-.012, .014), (.012, .014), (.012, 0)], (.258, t + .150, zs[0] - .055), -Z, 12)]), True, option=o)
        s.add('fuel line', 'galvanised', tube([(.258, t + .150, zs[-1] + .05), (.258, t + .150, -.42), (.10, t + .10, -.38), (-.10, t + .10, -.38), (-.258, t + .150, -.42), (-.258, t + .150, zs[-1] + .05)], .0085, 9, .045), option=o)

    def blower(s):
        """Two lobed rotors in a ribbed case, a belt as wide as a hand, and a mouth with three throats."""
        y, z0 = 1.815, -.955
        c = Casting(.0072, .10)
        c.both(lambda g: pill((g * .072, y, z0 - .32), (g * .072, y, z0 + .32), .118), .05)
        c.add(block((0, y - .03, z0), (.37, .13, .66), .03), .03)
        for k in range(9):
            c.add(block((0, y, z0 - .28 + k * .07), (.395, .258, .011), .003), .008)
        c.add(block((0, y - .125, z0), (.42, .026, .76), .008), .012)
        c.add(block((0, y, z0 - .345), (.40, .262, .030), .05), .008)
        c.add(block((0, y, z0 + .345), (.40, .262, .030), .05), .008)
        c.add(drum((0, y, z0 - .35), (0, y, z0 - .445), .062), .02)
        s.add('blower', 'polished', c.mesh())
        s.add('blower bolts', 'black', bolts([(gx * a, y + gy * b, z0 + g * .361) for g in (1, -1) for gx in (1, -1) for gy in (1, -1) for a, b in ((.17, .095), (.17, .03), (.07, .112))], -Z, .0095))
        s.add('blower bolts', 'zinc', bolts([(.196, y - .111, z0 + z) for z in np.linspace(-.34, .34, 7)], Y, .0105), True)
        zb = z0 - .500
        for yy, r in ((y, .105),):
            teeth = 40
            a = np.arange(teeth * 4) * tau / (teeth * 4)
            rr = r - .006 * ((np.arange(teeth * 4) // 2) % 2)
            s.add('blower pulley', 'black', bar([(0, yy, zb - .044), (0, yy, zb + .044)], np.stack([np.cos(a), np.sin(a)], 1) * rr[:, None], X) if kit.LEVEL == 0 else turn([(-.044, 0), (-.044, r), (.044, r), (.044, 0)], (0, yy, zb), Z, 28))
            s.add('blower pulley', 'polished', join([turn([(-.052, r - .02), (-.052, r + .013), (-.044, r + .013), (-.044, r - .02)], (0, yy, zb), Z, 36), turn([(.044, r - .02), (.044, r + .013), (.052, r + .013), (.052, r - .02)], (0, yy, zb), Z, 36), turn([(-.050, .046), (-.066, .040), (-.066, 0)], (0, yy, zb), Z, 20)]))
        pts = np.vstack([np.stack([r * np.cos(np.arange(0, tau, .16)), yy + r * np.sin(np.arange(0, tau, .16))], 1) for yy, r in ((y, .109), (1.42, .088))])
        loop = s.hull(pts)
        s.add('blower belt', 'rubber', bar(np.c_[loop, np.full(len(loop), zb)], [(-.040, -.002), (.040, -.002), (.040, .006), (-.040, .006)][::-1], Z, closed=True))
        s.add('blower slot', 'dark', pressed(rect(.29, .13, .03), .0015, plane((0, 1.651, zb), X, (0, 0, -1)), .0005))
        s.add('blower slot', 'polished', bar(np.c_[rect(.31, .15, .035)[:, 0], np.full(len(rect(.31, .15, .035)), 1.654), zb + rect(.31, .15, .035)[:, 1]], round_(.006), Y, closed=True))
        # The mouth: high in front, falling away behind, so the driver sees over it.
        c = Casting(.0074, .10)
        c.add(slab([(-1.455, 1.965), (-1.470, 2.215), (-1.36, 2.262), (-1.12, 2.225), (-.76, 2.055), (-.70, 1.985), (-.72, 1.950), (-1.40, 1.950)], (0, 0, 0), Z, Y, -.338, .338, .045))
        c.add(block((0, 1.945, z0), (.36, .04, .52), .010), .03)
        for x in (-.212, 0, .212):
            c.add(drum((x, 2.110, -1.44), (x, 2.110, -1.492), .107, e=.010), .016)
        for x in (-.212, 0, .212):
            c.cut(drum((x, 2.110, -1.56), (x, 2.110, -1.26), .088, e=.002), .012)
        s.add('mouth', 'polished', c.mesh())
        for x in (-.212, 0, .212):
            s.add('mouth throat', 'dark', turn([(0, .0885), (.0, 0)], (x, 2.110, -1.30), -Z, 24, open_=True))
            s.add('mouth throat', 'scarlet', turn([(.0, .0872), (.03, .0872)], (x, 2.110, -1.475), Z, 30, open_=True).flipped())
        h = V(0, 2.110, -1.415)
        plates = [put(turn([(-.0022, 0), (-.0022, .0850), (.0022, .0850), (.0022, 0)], (0, 0, 0), Z, 30, 50), (x, 0, 0)) for x in (-.212, 0, .212)]
        s.add('butterfly', 'brass', join(plates), live='butterfly')
        s.add('butterfly', 'steel', join([rod((-.372, 0, 0), (.372, 0, 0), .0075, 10), pressed(rounded([(-.014, -.014), (.014, -.014), (.008, .062), (-.008, .062)], .006, 3), .005, plane((.362, 0, 0), (0, 0, -1), Y)), bolt((.372, 0, 0), X, .012)]), live='butterfly')
        s.measure['butterfly'] = [float(v) for v in h + s.at]
        s.add('mouth bolts', 'black', bolts([(x, 2.252 - .02, -1.28) for x in (-.27, -.106, .106, .27)], (0, .95, .15), .0105))
        s.add('fuel line', 'galvanised', join([tube([(g * .30, 1.96, -1.10), (g * .375, 1.94, -1.02), (g * .375, 1.80, -.94), (g * .30, 1.665, -.90)], .0085, 9, .05) for g in (1, -1)]))
        # Straps that hold it down if it lets go.
        for z in (z0 - .16, z0 + .20):
            s.add('strap', 'accent', bar(path([(-.365, 1.52, z), (-.355, 1.655, z), (-.215, 1.70, z), (-.205, 1.925, z), (.205, 1.925, z), (.215, 1.70, z), (.355, 1.655, z), (.365, 1.52, z)], .03, 4), rect(.004, .046), Y))

    def scoop(s, o=''):
        """A low pressing on the bonnet with a wide mouth."""
        t = 1.65
        lip = [(-1.545, t - .02), (-1.520, t + .205), (-1.42, t + .238), (-1.10, t + .190), (-.70, t + .060), (-.56, t - .02)]
        c = Casting(.0066, .11)
        c.add(slab(lip, (0, 0, 0), Z, Y, -.268, .268, .040))
        c.cut(block((0, t + .110, -1.52), (.455, .135, .32), .032), .010)
        s.add('scoop', 'enamel', worn(c.mesh(.8), lambda P, N: .2 * step(-N[:, 2], .4, .9)), option=o)
        q = rect(.470, .150, .040, 6)
        zz = lambda y: -1.541 + (y - t) * .11
        s.add('scoop lip', 'yellow' if s.d.max else 'accent', bar(np.c_[q[:, 0], t + .110 + q[:, 1], zz(t + .110 + q[:, 1])], round_(.0095), Z, closed=True), option=o)
        s.add('scoop mesh', 'black', join([box((x, t + .110, -1.44), (.0035, .15, .0035), .001, 0) for x in np.linspace(-.21, .21, 25 if kit.LEVEL == 0 else 5)] + [box((0, t + .110 + y, -1.438), (.46, .0035, .0035), .001, 0) for y in np.linspace(-.055, .055, 8 if kit.LEVEL == 0 else 3)]), option=o)
        s.add('scoop mesh', 'dark', box((0, t + .110, -1.372), (.45, .13, .004), .001, 0), option=o)
        s.add('scoop', 'zinc', screws([(g * .270, t + .012, z) for g in (1, -1) for z in np.linspace(-1.40, -.72, 5)], Y, .007), option=o)

    # ---- the front of each --------------------------------------------------

    def splitter(s):
        """A blade over the road, the pan above it, two slits of light."""
        d = s.d
        best = d.max
        w = .655
        bow = lambda x, k=.17, w=w: k * (np.abs(x) / w) ** 2.6
        sec = path([(.262, .050), (.262, .004), (.300, -.012), (.392, -.006), (.440, .040), (.452, .215)], (0, .012, .03, .05, .04, 0), 6)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]
        L /= L[-1]

        def pan(u, v):
            x = (u * 2 - 1) * w
            y, dz = np.interp(v, L, sec[:, 0]), np.interp(v, L, sec[:, 1])
            return np.stack([x, y, -2.292 + bow(x) + dz], 1)
        s.add('front pan', 'enamel', skin(pan, 44, 26, .003, (1, 1, 1, 1), .004, out=lambda P: P - [0, .35, -1.9], wear=.7))
        # The ends turn back to the wheels.
        s.add('front pan', 'enamel', pressed(rounded([(-2.11, .262), (-2.115, .440), (-1.99, .452), (-1.965, .300), (-1.99, .262)], .02, 4), .004, lambda a, b, h: np.stack([w - .002 + h, b, a], 1)), True)
        x = np.linspace(-.775, .775, 41)
        edge = np.stack([x, -2.352 + bow(x, .185, .775)], 1)
        out = np.vstack([edge, [(.775, -2.02), (.30, -1.98), (-.30, -1.98), (-.775, -2.02)]])
        s.add('splitter', 'crackle' if best else 'black', pressed(out * [1, -1], .018, plane((0, .222, 0), X, (0, 0, -1)), .004))
        s.add('splitter', d.second if best else 'polished', bar(np.c_[edge[:, 0], np.full(len(edge), .231), edge[:, 1] - .002], rounded([(-.011, -.004), (.011, -.004), (.011, .004), (-.011, .004)], .003, 3), Y))
        s.add('splitter stay', 'steel', join([rod((.52, .245, -2.27), (.33, .60, -2.04), .0078, 10), bolt((.52, .243, -2.27), Y, .014), turn([(-.012, .012), (.012, .012), (.012, 0)], (.33, .60, -2.04), X, 10)]), True)
        s.add('splitter stay', 'black', join([box((.30, .335, -2.06), (.014, .11, .34), .004, 1), box((.30, .39, -1.93), (.014, .22, .12), .004, 1)]), True)
        # A mouth in the middle with a mesh behind it.
        s.add('front mouth', 'black', pressed(rounded([(-.235, -.045), (.235, -.045), (.205, .045), (-.205, .045)], .018, 4), .010, plane((0, .345, -2.300), (-1, 0, 0), Y), .003))
        s.add('front mouth', 'dark', pressed(rounded([(-.220, -.034), (.220, -.034), (.192, .034), (-.192, .034)], .014, 4), .002, plane((0, .345, -2.3095), (-1, 0, 0), Y), .0005))
        s.add('front mouth', 'polished', join([box((0, .345 + y, -2.3135), (.40, .0045, .004), .001, 0) for y in (-.018, 0, .018)]))
        c = V(.408, .353, -2.268)
        tilt = euler(0, -.16)
        s.add('slit lamp', 'black', put(box((0, 0, 0), (.300, .070, .080), .014, 2), c, tilt), True)
        q = s.lensed(put(box((0, 0, 0), (.252, .030, .016), .005, 2), (0, 0, -.040)), (0, 0), .252, .030)
        s.add('slit lamp', 'light', put(q, c, tilt), True)
        s.add('slit lamp', 'chrome', put(bar(np.c_[rect(.262, .040, .008), np.full(len(rect(.262, .040, .008)), -.0405)], round_(.0032, 6), Z, closed=True), c, tilt), True)
        if best:
            # Fences at the tips and two small wings above them.
            s.add('fence', 'enamel', pressed(rounded([(-2.215, .205), (-1.99, .205), (-1.99, .375), (-2.10, .385)], .02, 4), .012, lambda a, b, h: np.stack([.768 + h, b, a], 1), .003), True)
            for y, k in ((.345, 1.), (.435, .8)):
                def plane_(u, v, y=y, k=k):
                    xx = w - .01 + .150 * k * v
                    return np.stack([xx, y + .055 * (u - .25) + .010 * np.sin(np.pi * v), -2.130 + .165 * u + .03 * v], 1)
                s.add('dive plane', 'crackle', skin(plane_, 8, 5, .005, (1, 1, 1, 1), .0035, out=Y), True)
        else:
            s.add('nerf bar', 'polished', join([tube([(-.50, .500, -2.150), (-.46, .505, -2.300), (0, .505, -2.325), (.46, .505, -2.300), (.50, .500, -2.150)], .0205, 16, .09), tube([(-.30, .505, -2.316), (-.27, .46, -2.10), (-.25, .46, -1.98)], .016, 12, .05), tube([(.30, .505, -2.316), (.27, .46, -2.10), (.25, .46, -1.98)], .016, 12, .05)]))

    def bullbar(s, o=''):
        """Bent tube, four lamps with stone guards, and on the Fjall a winch."""
        d = s.d
        y, z, low = d.top - .72, -2.225, d.frontR + .064
        hoop = [(-.43, low - .10, z + .02), (-.47, low + .05, z), (-.53, y + .065, z), (-.40, y + .165, z), (.40, y + .165, z), (.53, y + .065, z), (.47, low + .05, z), (.43, low - .10, z + .02)]
        s.add('bull bar', 'black', join([tube(hoop, .0255, 18, .09), tube([(-.50, y - .075, z), (.50, y - .075, z)], .019, 14), tube([(-.46, low - .02, z + .008), (.46, low - .02, z + .008)], .019, 14)]
                                        + [tube([(g * .235, y + .165, z), (g * .235, low - .02, z)], .0165, 12) for g in (1, -1)] + [tube([(g * .455, low + .02, z), (g * .30, low + .02, -2.02), (g * .24, low + .02, -1.86)], .021, 12, .05) for g in (1, -1)]), option=o)
        s.add('bull bar', 'zinc', bolts([(g * .235, low - .02, z - .017) for g in (1, -1)], -Z, .012), option=o)
        for x in (-.326, -.107, .107, .326):
            s.lamp(V(x, y + .045, z - .075), .088, 'white' if d.rally else 'black', 'light' if abs(x) < .2 else 'amber', o, True)
            s.add('bull lamp stay', 'black', rod((x, y - .075, z), (x, y - .035, z - .035), .009, 10), option=o)
        if o or not d.rally:
            return
        c = V(0, low - .115, -2.085)
        s.add('winch', 'black', join([turn([(-.175, 0), (-.175, .070), (-.165, .074), (-.120, .074), (-.115, .040), (.115, .040), (.120, .074), (.200, .074), (.215, .060), (.215, 0)], c, X, 28), box(c + [0, -.085, .0], (.46, .014, .17), .004, 1)]))
        wraps = 9
        s.add('winch', 'steel', join([turn([(-.012, .040), (-.010, .056), (0, .060), (.010, .056), (.012, .040)], c + [(k - 4) * .0245, 0, 0], X, 26) for k in range(wraps)]))
        s.add('winch', 'zinc', join([bolts([c + [-.176, .045 * np.cos(a), .045 * np.sin(a)] for a in np.arange(5) * tau / 5], -X, .009), pressed(rect(.27, .085, .02), .012, plane(c + [0, -.005, -.105], (-1, 0, 0), Y))]))
        s.add('winch', 'dark', pressed(rect(.17, .036, .016), .001, plane(c + [0, -.005, -.1175], (-1, 0, 0), Y), .0003))
        s.add('winch', 'steel', tube([c + [.02, -.005, -.10], c + [.02, -.005, -.150], c + [.05, -.03, -.165]], .0055, 8, .02))
        s.add('winch hook', 'scarlet', join([bar([c + V(.055, -.075, -.165) + .034 * V(np.cos(k), np.sin(k), 0) for k in np.linspace(-2.3, 2.2, 18)], round_(.0095), Z), rod(c + [.05, -.022, -.165], c + [.053, -.045, -.165], .011, 10)]))
        # A plate under the nose to slide over stones.
        s.add('skid plate', 'galvanised', skin(lambda u, v: np.stack([(u * 2 - 1) * (.36 - .05 * v), low - .16 - .13 * np.sin(v * np.pi / 2), -2.13 + .42 * v], 1), 12, 10, .005, (1, 1, 1, 1), 0, out=lambda P: V(0, -1, -.4) * np.ones((len(P), 1)), wear=.8))
        s.add('skid plate', 'dark', join([pressed(rounded([(-.022, -.05), (.022, -.05), (.022, .05), (-.022, .05)], .02, 5), .001, plane((x, low - .16 - .13 * np.sin(.45 * np.pi / 2) - .008, -2.13 + .42 * .45), (-1, 0, 0), (0, .37, -.93)), .0003, False) for x in (-.18, -.06, .06, .18)]))

    def lamp(s, c, r, mat, tone, o='', guard=False, side=False):
        """A round lamp that looks ahead."""
        s.add('bull lamp', mat, turn([(.0, r * 1.02), (.018, r * 1.03), (.045, r * .97), (.080, r * .72), (.098, r * .34), (.102, 0)], c + [0, 0, .012], Z, 30, 60, wear=.12), side, option=o)
        s.add('bull lamp', 'chrome', join([turn([(.020, r * 1.02), (.014, r * 1.085), (.002, r * 1.09), (-.006, r * 1.04), (-.002, r * .955)], c, Z, 32, 60), turn([(.002, r * .95), (.030, r * .72), (.042, r * .28), (.042, 0)], c, Z, 26, 60, open_=True)]), side, option=o)
        s.add('bull lamp', tone, s.lensed(turn([(.008, r * .90), (-.004, r * .70), (-.010, r * .35), (-.011, 0)], c, Z, 28, 60), c, r * 1.8, r * 1.8, True), side, option=o)
        if guard and kit.LEVEL == 0:
            s.add('lamp guard', 'black', join([tube([c + [q, -np.sqrt(max(r * r - q * q, 1e-6)), -.012], c + [q * .9, 0, -.030], c + [q, np.sqrt(max(r * r - q * q, 1e-6)), -.012]], .0021, 5, .06) for q in (-r * .5, 0, r * .5)]
                                              + [tube([c + [-np.sqrt(max(r * r - q * q, 1e-6)), q, -.012], c + [0, q * .9, -.031], c + [np.sqrt(max(r * r - q * q, 1e-6)), q, -.012]], .0021, 5, .06) for q in (-r * .5, 0, r * .5)]), side, option=o)

    # ---- roofs ------------------------------------------------------------------

    def lid(s, top, drop, rw, z0, z1, mat, press=None, square=.28, n=(60, 26), bead=.006, sag=.020, fore=.012):
        """A sheet turned down all round. press adds height at (x, z)."""
        rz, rl = (z0 + z1) / 2, (z1 - z0) / 2

        def fn(u, v):
            a, b = (u * 2 - 1), (v * 2 - 1)
            k = np.maximum(np.abs(a), np.abs(b))
            fall = step(k, .905, 1.0)
            x, z = a * rw, b * rl
            y = top - sag * (a * a) - fore * b * b + (press(x, rz + z) * (1 - fall) if press else 0) - drop * fall ** 2
            e = np.maximum(np.abs(a) + np.abs(b) - 1.86, 0)
            return np.stack([x * (1 - .9 * e * square), y, rz + z * (1 - .9 * e * square * .8)], 1)
        s.add('roof', mat, skin(fn, *n, .003, bead=bead, out=Y, wear=.8))
        return fn

    def roofs(s):
        d = s.d
        under = d.brow + (.060 if d.rally or d.max else .034)
        z0, z1 = d.wind, d.back
        swell = lambda x, c, w: step(w - np.abs(x - c), 0, w * .55)
        if d.rally:
            # A thick white cap with a visor, a hatch and a rack: it carries snow half the year.
            top = 2.800
            s.lid(top, .120, .672, z0 - .235, z1 + .150, 'white', lambda x, z: .012 * sum(swell(x, i * .30, .10) for i in (-1, 0, 1)) * swell(z, .84, .62), .30, bead=.009)
            s.add('roof', 'black', box((0, under - .004, (z0 + z1) / 2 - .02), (1.262, .030, z1 - z0 + .28), .010, 1, gap=.25))
            s.add('visor', 'white', skin(lambda u, v: np.stack([(u * 2 - 1) * (.640 - .02 * v), 2.700 - .070 * v - .020 * (u * 2 - 1) ** 2, z0 - .215 - .175 * v + .05 * np.abs(u * 2 - 1) ** 3], 1), 30, 6, .006, (1, 1, 1, 1), .006, out=Y, wear=.7))
            s.add('hatch', 'white', put(box((0, 0, 0), (.44, .030, .42), .012, 2), (0, top + .018, .60)))
            s.add('hatch', 'black', bar(np.c_[rect(.462, .442, .02)[:, 0], np.full(len(rect(.462, .442, .02)), top + .008), .60 + rect(.462, .442, .02)[:, 1]], round_(.007, 6), Y, closed=True))
            # Rails, cross bars, and two boards to drive out of a drift on.
            y = 2.859
            for g in (1, -1):
                s.add('rack', 'black', join([tube([(g * .511, y - .085, .12), (g * .511, y, .20), (g * .511, y, 1.175), (g * .511, y - .085, 1.255)], .0165, 12, .05)] + [rod((g * .511, y - .075, z), (g * .511, y, z), .012, 10) for z in (.48, .84)]))
            s.add('rack', 'black', join([rod((-.511, y, z), (.511, y, z), .0125, 10) for z in (.30, .84, 1.08)]))
            for x in (-.262, .262):
                m = [box((x, y + .020, .70), (.250, .012, .84), .004, 1, gap=.2)] + [box((x + g * .118, y + .032, .70), (.014, .026, .84), .004, 1) for g in (1, -1)]
                if kit.LEVEL == 0:
                    m += [put(ridge(.075, .016, .012), (x + (i - 1) * .072, y + .026, .335 + k * .052), euler(0, .5 if (i + k) % 2 else -.5)) for i in range(3) for k in range(15)]
                s.add('boards', 'accent', worn(join(m), .10))
            s.add('beacon base', 'black', turn([(0, .100), (.012, .100), (.030, .094), (.052, .092), (.054, 0)], (-.472, 2.797, 1.247), Y, 28))
            s.add('beacon base', 'chrome', turn([(.052, .094), (.058, .096), (.060, .090)], (-.472, 2.797, 1.247), Y, 28))
            s.add('beacon base', 'black', turn([(0, .080), (.008, .080), (.016, .066), (.018, 0)], (-.472, 2.962, 1.247), Y, 26))
            for x in (-.438, -.258, .258, .438):
                s.lamp(V(x, 2.723, z0 - .262), .066, 'black', 'light')
            s.add('aerial', 'black', tube([(.560, 2.75, 1.42), (.560, 2.90, 1.43), (.556, 3.45, 1.50)], .0032, 6, .3))
            s.add('aerial', 'chrome', turn([(0, .014), (.05, .009), (.09, .006)], (.560, 2.76, 1.42), Y, 12))
        elif d.rod:
            # Chopped, black as a stove, punched full of louvres.
            top = 2.176
            s.lid(top, .060, .604, z0 - .120, z1 + .120, 'glossy', lambda x, z: .010 * swell(np.abs(x), .43, .028), .34, sag=.016)
            s.add('lining', 'black', box((0, under - .012, (z0 + z1) / 2), (1.10, .018, z1 - z0 + .10), .006, 1, gap=.2))
            for x in (-.20, .20):
                for i in range(8 if kit.LEVEL < 2 else 0):
                    zz = z0 + .10 + i * .070
                    s.add('roof louvre', 'glossy', skin(lambda u, v, zz=zz, x=x: np.stack([x + (u - .5) * .30, top - .016 * (x / .6) ** 2 - .004 + .020 * np.sin(np.pi * u) ** .5 * np.sin(np.pi * np.clip(v, 0, 1) * .62), zz + .038 * v], 1), 10, 4, 0, (0, 0, 0, 1), wear=.5, out=Y))
                    s.add('roof louvre', 'dark', box((x, top - .006, zz + .043), (.26, .004, .009), .001, 0))
            s.add('roof edge', 'chrome', bar(np.c_[rect(1.198, z1 - z0 + .235, .09, 8)[:, 0], np.full(len(rect(1.198, z1 - z0 + .235, .09, 8)), top - .087), (z0 + z1) / 2 + rect(1.198, z1 - z0 + .235, .09, 8)[:, 1]], round_(.0075), Y, closed=True))
        elif d.puller:
            # Bare polished plate, cross broken and riveted.
            top = 2.552
            s.lid(top, .072, .640, z0 - .150, z1 + .150, 'polished', lambda x, z: .016 * (1 - np.abs(np.abs(x) / .64 - np.abs(z - (z0 + z1) / 2) / ((z1 - z0) / 2 + .15))) ** 6, .22, sag=.008, fore=.006)
            s.add('lining', 'black', box((0, under - .012, (z0 + z1) / 2), (1.18, .018, z1 - z0 + .16), .006, 1, gap=.2))
            rz, rl = (z0 + z1) / 2, (z1 - z0) / 2 + .150
            s.add('rivets', 'zinc', screws([(x, top - .006, rz + g * rl * .86) for g in (1, -1) for x in np.linspace(-.52, .52, 15)] + [(g * .555, top - .008, z) for g in (1, -1) for z in np.linspace(rz - rl * .80, rz + rl * .80, 13)], Y, .0075))
            s.add('roof edge', 'black', bar(np.c_[rect(1.268, 2 * rl * .985, .07, 8)[:, 0], np.full(len(rect(1.268, 2 * rl * .985, .07, 8)), top - .088), rz + rect(1.268, 2 * rl * .985, .07, 8)[:, 1]], round_(.008), Y, closed=True))
        else:
            # Short, yellow, with a channel down the middle that feeds the wing.
            top = 2.330
            s.lid(top, .095, .664, z0 - .185, z1 + .175, 'yellow', lambda x, z: -.030 * swell(x, 0, .20) * step(z, z0 - .05, z0 + .20) + .012 * swell(np.abs(x), .235, .022) * step(z, z0 - .1, z0 + .1), .34, bead=.007)
            s.add('roof', 'black', box((0, under - .004, (z0 + z1) / 2), (1.235, .030, z1 - z0 + .24), .010, 1, gap=.25))
            s.add('roof duct', 'black', box((0, top + .004, z0 - .02), (.36, .050, .20), .018, 2))
            s.add('roof duct', 'dark', pressed(rect(.32, .030, .012), .002, plane((0, top + .008, z0 - .1205), (-1, 0, 0), Y), .0005))
            s.add('roof lip', 'black', skin(lambda u, v: np.stack([(u * 2 - 1) * (.610 - .02 * v), top - .055 + .050 * v ** 1.5 - .012 * (u * 2 - 1) ** 2, z1 + .145 + .10 * v], 1), 24, 6, .008, (1, 1, 1, 1), .004, out=Y))
            c = V(.299, under - .012, z0 - .165)
            s.add('slit lamp', 'black', box(c + [0, 0, .030], (.450, .058, .080), .012, 2), True)
            s.add('slit lamp', 'light', s.lensed(box(c, (.413, .034, .020), .006, 2), c, .413, .034), True)
            # Blades across the back window.
            for i in range(4):
                s.add('back blade', 'crackle', box((0, 2.217 - .290 - .125 * i, z1 + .150 + .042 * i), (.973, .018, .150), .006, 1, euler(-.30), gap=.3))
            s.add('back blade', 'black', join([bar([(g * .49, 2.150, z1 + .06), (g * .49, 1.50, z1 + .285)], rect(.012, .05), X) for g in (1, -1)]))

    # ---- glass --------------------------------------------------------------------

    def glazing(s):
        """Screens and panes with a bead of rubber round each. Without them the frames still stand."""
        d, o = s.d, 'glazed'
        w, header, rail, cowl = d.width, d.brow - .048, d.belt + .012, d.top + .012
        slope = lambda z, z2, lo: (lambda y: z2 + (z - z2) * (y - lo) / (header - lo))
        f, b = slope(d.wind, d.post, cowl), slope(d.back, d.rear, rail)
        m0, m1 = .565, .579

        def pane(q, frame, out, side=False):
            s.add('pane', 'glass', pressed(rounded(q, .030, 5), .004, frame, .001), side, option=o)
            r = rounded(q, .030, 5)
            s.add('pane bead', 'rubber', bar(frame(r[:, 0], r[:, 1], np.full(len(r), .004)), round_(.0075, 6), out, closed=True), side, option=o)
        # Front and back, tilted planes.
        for k, lo, way in ((f, cowl + .030, -1), (b, rail + .030, 1)):
            hi = header - .030
            a = V(0, k(lo), 0)
            o0, up = V(0, lo, k(lo)), V(0, hi - lo, k(hi) - k(lo))
            h = np.linalg.norm(up)
            u = up / h
            pane([(-(w - .035), 0), (w - .035, 0), (w - .035, h), (-(w - .035), h)], plane(o0 + V(0, 0, way * .012), (-way * -1, 0, 0) if way > 0 else (-1, 0, 0), u), V(0, 0, way))
        # The sides: a door light and a quarter light, either side of the middle frame.
        side = lambda a, b_, h: np.stack([w + .010 + h, b_, a], 1)
        lo, hi = rail + .028, header - .028
        pane([(d.post + .036, lo), (m0 - .026, lo), (m1 - .026, hi), (f(hi) + .036, hi)] if hi > cowl else [(d.post + .036, lo), (m0 - .026, lo), (m0 - .026, hi), (d.post + .036, hi)], side, X, True)
        pane([(m0 + .026, lo), (b(lo) - .036, lo), (b(hi) - .036, hi), (m1 + .026, hi)], side, X, True)
        # One wiper for the screen.
        y0 = cowl + .055
        k = f
        s.add('wiper', 'black', join([rod((-.16, y0, k(y0) - .012), (-.16, y0, k(y0) - .045), .014, 12), bar([(-.16, y0, k(y0) - .040), (.02, y0 + .30, k(y0 + .30) - .040)], rect(.010, .006), Z), bar([(.10, y0 + .18, k(y0 + .18) - .026), (-.06, y0 + .42, k(y0 + .42) - .026)], rect(.012, .014), Z)]), option=o)

    # ---- behind -----------------------------------------------------------------

    def pods(s):
        """The lamps on the mudguards, a face of its own for each."""
        d = s.d
        x0, y, z, W = d.rearX, d.tailY, d.tailZ, d.rearW
        guide = s.guided
        if d.rod:
            pod = rounded(rect(W + .05, .206, 0, at=(x0, y)), .060, 7)
            s.add('lamp pod', 'enamel', pressed(pod, .125, lambda a, b, h: np.stack([a, b, z - .068 + h], 1), .018, wear=.4), True)
            for g, r in ((-1, .128), (1, .150)):
                c = V(x0 + g * .16, y, z + .050)
                s.add('tail lamp', 'chrome', turn([(0, r), (.030, r * 1.02), (.052, r * .97), (.060, r * .90), (.050, r * .84)], c, Z, 40, 60), True)
                s.add('tail lamp', 'tail', s.lensed(turn([(.044, r * .86), (.066, r * .72), (.074, r * .58), (.064, r * .44)], c, Z, 40, 60, open_=True), c, r * 1.77, r * 1.77, True), True)
                s.add('tail lamp', 'black', turn([(.055, r * .46), (.068, r * .43), (.072, r * .30), (.072, 0)], c, Z, 30, 50), True)
                s.add('tail lamp', 'chrome', turn([(.070, r * .21), (.080, r * .19), (.086, r * .10), (.087, 0)], c, Z, 22, 50), True)
        elif d.max:
            s.add('lamp pod', 'crackle', pressed(rounded(rect(W + .069, .190, 0, at=(x0, y)), .040, 5), .110, lambda a, b, h: np.stack([a, b, z - .050 + h], 1), .014), True)
            for dy in (-.049, .049):
                s.add('tail lamp', 'tail', guide(put(box((0, 0, 0), (W + .008, .046, .034), .010, 2), (x0, y + dy, z + .066)), (x0, y + dy), W + .008, .046), True)
            s.add('tail lamp', 'tail', guide(put(box((0, 0, 0), (.046, .144, .030), .010, 2), (x0 + .329, y, z + .068)), (x0 + .329, y), .046, .144), True)
            s.add('tail lamp', 'black', join([box((x0 + g * dx, y, z + .080), (.010, .150, .016), .003, 1) for g in (1, -1) for dx in (.114, .228)]), True)
            for i in range(3):
                s.add('pod fin', 'black' if i % 2 else 'yellow', put(box((0, 0, 0), (.50, .010, .100), .004, 1, gap=.2), (x0, y - .150 - i * .066, z + .080), euler(.385)), True)
            s.add('pod fin', 'black', join([box((x0 + g * .262, y - .215, z + .070), (.014, .200, .110), .005, 1) for g in (1, -1)]), True)
        elif d.puller:
            shoe = np.array([(-.087, .088), (-.087, -.072), (-.053, -.11), (.053, -.11), (.087, -.072), (.087, .088), (.029, .088), (.029, -.039), (.021, -.05), (-.021, -.05), (-.029, -.039), (-.029, .088)])
            for i in range(3):
                c = V(x0 + (i - 1) * .23, y + (i - 1) * .064, z)
                s.add('lamp pod', 'polished', pressed(rounded(rect(.228, .275, 0, at=c[:2]), .040, 6), .095, lambda a, b, h: np.stack([a, b, z - .010 + h], 1), .016), True)
                s.add('lamp pod', 'black', pressed(rounded(rect(.196, .240, 0, at=c[:2]), .030, 5), .003, lambda a, b, h: np.stack([a, b, z + .085 + h], 1), .001), True)
                s.add('tail lamp', 'tail', guide(pressed(rounded(shoe * .97, .010, 3) + c[:2], .024, lambda a, b, h: np.stack([a, b, z + .086 + h], 1), .006), c, .174, .22), True)
            c = V(x0 + .23, y + .064 + .118, z + .090)
            s.add('tail lamp', 'amber', s.lensed(box(c, (.128, .020, .020), .005, 2), c, .128, .020), True)
        else:
            s.add('lamp pod', 'black', pressed(rounded(rect(W + .05, .215, 0, at=(x0, y)), .035, 5), .120, lambda a, b, h: np.stack([a, b, z - .048 + h], 1), .012), True)
            for j in range(4):
                x = x0 - W * .30 + j * W * .205
                tone = 'amber' if j == 3 else 'tail'
                s.add('tail lamp', 'chrome', bar(np.c_[rect(W * .192, .136, .018) + [x, y], np.full(len(rect(W * .192, .136, .018)), z + .074)], round_(.0045, 6), Z, closed=True), True)
                s.add('tail lamp', tone, s.lensed(put(box((0, 0, 0), (W * .175, .122, .034), .014, 2), (x, y, z + .074)), (x, y), W * .175, .122), True)
            s.add('lamp hood', 'white', skin(lambda u, v: np.stack([x0 + (u - .5) * (W + .05), y + .112 - .030 * v ** 2, z - .02 + .175 * v], 1), 12, 6, .004, (1, 1, 1, 1), .004, out=Y), True)
            s.add('lamp cage', 'black', join([tube([(x0 + (j - 1.5) * W * .205 - .0 * W, y + .090, z + .110), (x0 + (j - 1.5) * W * .205, y, z + .135), (x0 + (j - 1.5) * W * .205, y - .092, z + .090)], .0065, 8, .05) for j in range(4)] + [tube([(x0 - W * .46, y - g * .034, z + .092), (x0 - W * .44, y - g * .034, z + .126), (x0 + W * .44, y - g * .034, z + .126), (x0 + W * .46, y - g * .034, z + .092)], .0065, 8, .02) for g in (1, -1)]), True)

    def diffuser(s):
        """Seven fences under the tail of the Redline."""
        flat = lambda u, v: np.stack([(u * 2 - 1) * (.52 + .05 * v), .262 + .185 * v ** 1.8, 1.50 + .74 * v], 1)
        s.add('diffuser', 'crackle', skin(flat, 20, 12, .010, (1, 1, 1, 1), .005, out=lambda P: V(0, -1, .3) * np.ones((len(P), 1)), wear=.5))
        for i in range(-3, 4):
            top = .40 if i == 0 else .455
            s.add('diffuser', 'yellow' if i % 3 == 0 else 'crackle', pressed(rounded([(1.574, .248), (2.229, .238), (2.245, top), (1.62, .30)], .012, 3), .010, lambda a, b, h, x=i * .172: np.stack([x - .005 + h, b, a], 1), .003))
        s.add('diffuser stay', 'steel', join([rod((g * .40, .42, 2.12), (g * .32, .74, 1.90), .008, 10) for g in (1, -1)]))
        # Pods along the sill, open in front, with slots behind.
        q = rounded([(-1.02, .300), (-.86, .600), (.26, .600), (.33, .480), (.33, .262), (-1.02, .262)], .05, 6)
        x = .705
        s.add('side pod', 'enamel', pressed(q, .055, lambda a, b, h: np.stack([x - .055 + h, b, a], 1), .018, wear=.6), True)
        s.add('side pod', 'enamel', box((.565, .575, -.30), (.24, .040, 1.10), .016, 2, gap=.2), True)
        s.add('side pod', 'yellow', bar(np.array([(x + .001, .272, z) for z in np.linspace(-1.0, .32, 9)]), rounded([(-.012, -.004), (.012, -.004), (.012, .005), (-.012, .005)], .003, 3), Y), True)
        for i in range(5):
            s.add('side pod', 'dark', pressed(rounded([(-.16 + i * .078, .345), (-.125 + i * .078, .345), (-.085 + i * .078, .530), (-.120 + i * .078, .530)], .010, 3), .002, lambda a, b, h: np.stack([x + .0002 + h, b, a], 1), .0005, False), True)
        s.add('side pod', 'crackle', box((.62, .245, -.35), (.30, .016, 1.36), .005, 1, gap=.3), True)

    def skids(s):
        """The rails of the Superstock end in shoes: she stands on them when the nose goes up."""
        c = Casting(.0068, .12)
        c.add(slab([(1.36, .300), (1.773, .300), (1.850, .398), (1.850, .560), (1.689, .573), (1.665, .372), (1.36, .372)], (.232, 0, 0), Z, Y, -.048, .048, .010))
        s.add('skid', 'steel', c.mesh(1.6), True)
        s.add('skid', 'scarlet', bar([(-.30, .379, 1.788), (.30, .379, 1.788)], rounded(rect(.050, .060), .012, 4), Y))
        s.add('skid', 'zinc', bolts([(.281, y, z) for y, z in ((.336, 1.44), (.336, 1.58), (.47, 1.79))], X, .016), True)

    def sled(s):
        """A long box of iron out in front, so that the nose comes down again."""
        y = s.d.frontR + .064
        n = 9
        for i in range(n):
            x = (i - (n - 1) / 2) * .089
            c = Casting(.0064, .10)
            c.add(slab([(-2.350, y - .15), (-2.335, y + .12), (-2.30, y + .145), (-2.045, y + .145), (-2.02, y + .12), (-2.02, y - .13), (-2.05, y - .16), (-2.32, y - .175)], (x, 0, 0), Z, Y, -.0400, .0400, .008))
            c.cut(block((x, y + .03, -2.350), (.052, .13, .014), .003), .003)
            s.add('weight', 'polished' if i % 2 == 0 else 'scarlet', c.mesh(1.0))
        s.add('weight rail', 'steel', join([rod((-.425, y + .075, -2.13), (.425, y + .075, -2.13), .016, 16), rod((-.425, y - .085, -2.13), (.425, y - .085, -2.13), .016, 16)] + [bolt((g * .418, y + v, -2.13), (g, 0, 0), .026) for g in (1, -1) for v in (.075, -.085)]))
        s.add('weight rail', 'black', join([box((g * .17, y + .02, -1.86), (.070, .14, .46), .012, 1) for g in (1, -1)]))

    def fenders(s):
        """Sheet over the front wheels of the Fjall. It steers with them."""
        d = s.d
        x0, R, w = d.frontX, d.frontR + .062, d.frontW + .050
        sec = path([(-w / 2, -.035), (-w / 2 + .004, .0), (0, .014), (w / 2 - .004, 0), (w / 2, -.045)], (0, .022, .6, .022, 0), 6)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]
        L /= L[-1]

        def fn(u, v):
            a = -1.15 + 2.15 * v
            x, r = np.interp(u, L, sec[:, 0]), R + np.interp(u, L, sec[:, 1])
            return np.stack([x0 + x, d.frontR + r * np.cos(a), d.frontZ + r * np.sin(a)], 1)
        s.add('front fender', 'white', skin(fn, 18, 24, .003, (1, 1, 1, 1), .005, out=lambda P: P - V(x0, d.frontR, d.frontZ), wear=.7), True, live='hub')
        s.add('front fender', 'black', join([tube([(.70, d.frontR + .08, d.frontZ + g * .02), (.655, d.frontR + .40, d.frontZ + g * .14), (.72, d.frontR + (R - .006) * np.cos(.42), d.frontZ + g * (R - .006) * np.sin(.42)), (1.0, d.frontR + (R - .006) * np.cos(.42), d.frontZ + g * (R - .006) * np.sin(.42))], .0115, 10, .05) for g in (1, -1)]), True, live='hub')

    def drive4(s):
        """The front axle of the Fjall pulls: a diff off to one side, a shaft, and boxes at the hubs."""
        zf, y = -1.43, .575
        c = Casting(.0066, .11)
        c.add(ball((.10, y, zf), (.125, .130, .125)))
        c.add(drum((.10, y, zf), (.10, y + .01, zf + .20), .075, .050), .03)
        c.add(drum((-.42, y, zf), (.42, y, zf), .056), .03)
        c.add(drum((.10, y, zf - .115), (.10, y, zf - .140), .085), .012)
        s.add('front diff', 'iron', oiled(c.mesh(), .4), live='axle')
        s.add('front diff', 'steel', bolts(ring((.10, y, zf - .139), Z, .070, 8), -Z, .011), live='axle')
        s.add('front shaft', 'steel', join([rod((.10, y + .012, zf + .20), (.10, .66, -.48), .026, 18), turn([(-.03, 0), (-.03, .046), (.03, .046), (.03, 0)], (.10, y + .016, zf + .23), Z, 14)]))
