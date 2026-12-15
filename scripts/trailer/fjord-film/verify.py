from pathlib import Path
import json,hashlib,subprocess,sys,collections
home=Path(__file__).resolve().parent
root=home.parent.parent
def load(name):return json.loads((home/name).read_text())
def sha(file):return hashlib.sha256(file.read_bytes()).hexdigest()
plan=load('edl.json')
ref=load('cameras/poses.json')
chapters=load('../fjord-titles/chapters.json')
assert len(ref)==plan['frames']==224*60
def stats(data):
 for j,s in enumerate(plan['shots']):
  rows=data[s['firstFrame']:s['firstFrame']+s['count']]
  assert all(r['frame']==s['firstFrame']+idx and r['shot']==j and r['tick']==s['startTick']+2*idx and r['track']==s['track'] for idx,r in enumerate(rows))
  assert min(r['clearance'] for r in rows)>.28 and max(r['impact'] for r in rows)<.0001
  if s['scenic']: continue
  assert all(r['speed']>=0 for r in rows)
  assert all(len(r['rivals'])==(0 if s['track']=='road-624' else 3) for r in rows)
  if 'box' in rows[0]:
   assert not any(r['rival'] for r in rows),('Rival',j)
   assert all(0<r['box'][0]<r['box'][2]<1920 and 0<r['box'][1]<r['box'][3]<1080 for r in rows),('Crop',j)
 for idx,(start,end,track,title,car,sky) in enumerate(chapters):
  shots=[s for s in plan['shots'] if s['chapter']==idx]
  assert all(s['sky']==sky and s['car']==car and (s['track']==track or s['camera']=='fjord' and s['track']=='saebol') for s in shots)
  assert sum(s['count'] for s in shots)==(end-start)*60 and shots[0]['firstFrame']==start*60
  actual=[r for r in data[start*60:end*60] if not plan['shots'][r['shot']]['scenic']]
  peak=max(actual,key=lambda r:r['speed'])
  print(idx,track,car,sky,len(actual),'driving frames,',round(peak['speed']*3.6,1),'km/h at',round(peak['frame']/60,3),'boost frames',sum(r['boost'] for r in actual))
 print('Coverage',collections.Counter('landscape' if s['scenic'] else 'chase' if s['camera'] in ['chase','wide'] else 'custom' for s in plan['shots'] for i in range(s['count'])))
 print('Minimum lens clearance',min(r['clearance'] for r in data),'m. Peak impact',max(r['impact'] for r in data))
 print('Distinct playable routes',len({s['track'] for s in plan['shots'] if not s['scenic']}),'and playable vehicles',len({s['car'] for s in plan['shots'] if not s['scenic']}))
if '--cpu' in sys.argv:
 stats(ref)
 sys.exit(0)
source=load('final/source.json')
assert source['lens']==sha(home/'camera.ts')
for f,h in source['includes'].items():assert sha(root/f)==h,f
for f,h in source['modules'].items():assert sha(root/'src'/f)==h,f
print(len(source['modules']),'imported game files,',len(source['includes']),'input files match at verification')
poses=load('final/poses.json')
assert len(poses)==len(ref)
errors={}
def same(x,y,key):
 if x==y:return True
 if type(x) in (float,int) and type(y) in (float,int):
  errors[key]=max(errors.get(key,0),abs(x-y))
  return abs(x-y)<2e-6
 if isinstance(x,dict) and isinstance(y,dict):return x.keys()==y.keys() and all(same(x[j],y[j],key+'.'+j) for j in x)
 if isinstance(x,list) and isinstance(y,list):return len(x)==len(y) and all(same(xx,yy,key) for xx,yy in zip(x,y))
 return False
for n,(p,r) in enumerate(zip(poses,ref)):
 for k,v in r.items():
  if same(p[k],v,k):continue
  raise AssertionError((n,k,v,p[k]))
print(len(poses),'camera and simulation poses including rival positions agree')
print('Peak cross-runtime numeric discrepancy',max(errors.values(),default=0),'by field',errors)
stats(poses)
shots=load('final/segments.json')
assert len(shots)==len(plan['shots'])==54 and all(not s['alerts'] for s in shots)
assert all(s['frames']==plan['shots'][i]['count'] and s['i']==i for i,s in enumerate(shots))
driving=[r for r in poses if not plan['shots'][r['shot']]['scenic']]
assert len(driving)==9240 and sum(len(r['rivals']) for r in driving)==23400
margin=min(min(x,y,1920-x2,1080-y2) for x,y,x2,y2 in [r['box'] for r in driving])
print('54 shots, 0 framing alerts. 9,240 driving frames with 23,400 rival states. Minimum car edge clearance in pixels',margin)
video=home/'final/film.mp4'
j=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','packet=pts,dts,duration,size,flags:stream=width,height,codec_name,nb_frames,avg_frame_rate,duration,time_base,bit_rate','-of','json',str(video)]))
assert len(j['streams'])==1
v=j['streams'][0]
print(v)
assert v['codec_name']=='h264' and v['avg_frame_rate']=='60/1' and v['width']==1920 and v['height']==1080
assert int(v['nb_frames'])==len(poses) and float(v['duration'])==224
assert len(j['packets'])==len(poses)
num,den=map(int,v['time_base'].split('/'))
for i,p in enumerate(j['packets']):
 assert p['pts']==p['dts'] and p['pts']*num*60==i*den and p['duration']*num*60==den,(i,p)
assert all('K' in j['packets'][s['firstFrame']]['flags'] for s in plan['shots'])
print('Monotonic exact frame presentation, keyframe at every cut.')
paths=[video]+[home/f for f in ['edl.json','camera.ts','drive.ts','telemetry.ts','scene.ts','scene.html','render.mjs','cpu.ts','plan.mjs','verify.py','final/source.json','final/poses.json','cameras/poses.json','../fjord-titles/titles.ts','../fjord-titles/chapters.json']]
lines=[]
for p in paths:
 with p.open('rb') as f:h=hashlib.file_digest(f,'sha256').hexdigest()
 lines.append(h+'  '+str(p.relative_to(root)))
print(lines[0])
(home/'final/sha256.txt').write_text('\n'.join(lines)+'\n')
