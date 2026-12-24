"""Write a car's parts for a look: python shape.py cx30[+blade+turbo][@fine] out.npz [group,group]"""
import sys, os, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np

if __name__ == '__main__':
    t = time.time()
    who, out = sys.argv[1:3]
    name, _, fine = who.partition('@')
    name, *kit = name.split('+')
    mod = importlib.import_module(name)
    car = getattr(mod, {'cx30': 'CX30'}.get(name, name.upper()))()
    car.fine = float(fine or 1)
    data, total = {}, 0
    count = {}
    for i, (label, mat, m) in enumerate(car.build(sys.argv[3].split(',') if len(sys.argv) > 3 else None)):
        want = label.partition('@')[2]
        if want and ((want[1:] in kit) if want[0] == '-' else (want not in kit)):
            continue
        n = len(m.F) * (1 if 'whole' in label else 2)
        total += n
        count[mat] = count.get(mat, 0) + n
        data.update({f'{i}|{label}|{mat}|P': m.P, f'{i}|{label}|{mat}|N': m.N, f'{i}|{label}|{mat}|F': m.F, f'{i}|{label}|{mat}|A': m.ao})
    np.savez(out, **data)
    print(' '.join('%s %d' % kv for kv in count.items()))
    print('%d triangles, %.1f s' % (total, time.time() - t))
