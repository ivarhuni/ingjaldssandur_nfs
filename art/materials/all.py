"""Bakes several surfaces one after the other: zsh bake.zsh materials py art/materials/all.py mud cliff [--quick]. Without names: every one."""
import glob, os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); flags = [a for a in sys.argv[1:] if a.startswith('--')]; names = [a for a in sys.argv[1:] if not a.startswith('--')]
if not names: names = sorted(os.path.basename(f)[:-3] for f in glob.glob(os.path.join(here, '*.py')) if 'Tray(' in open(f).read() and os.path.basename(f) != 'tray.py')
bad = [n for n in names if subprocess.run([sys.executable, '-B', os.path.join(here, n + '.py')] + flags).returncode]
sys.exit('Failed: ' + ' '.join(bad) if bad else 0)
