"""Check chapter seeks, decoded cadence, visible motion, audio and map coverage."""
from array import array
from pathlib import Path
import hashlib
import json
import math
import subprocess
import sys

chapter_file = Path(__file__).with_name('fjord-titles') / 'chapters.json'
chapters = json.loads(chapter_file.read_text())
duration = chapters[-1][1]
assert len(set(row[2] for row in chapters)) == len(set(row[4] for row in chapters)) == 12


def decode(file, *options):
    args = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-xerror', '-threads', '5',
            '-filter_threads', '2', '-i', file, *options, '-']
    return subprocess.Popen(args, stdout=subprocess.PIPE)


def check(file):
    meta = json.loads(subprocess.check_output([
        'ffprobe', '-loglevel', 'error', '-show_chapters', '-show_streams', '-of', 'json', file
    ]))
    video = next(s for s in meta['streams'] if s['codec_type'] == 'video')
    sound = next(s for s in meta['streams'] if s['codec_type'] == 'audio')
    for stream in (video, sound):
        assert float(stream['start_time']) == 0 and float(stream['duration']) == duration
    assert sound['channels'] == 2 and sound['sample_rate'] == '48000'
    fps = int(video['avg_frame_rate'].split('/')[0])
    assert fps in (30, 60) and video['avg_frame_rate'] == str(fps) + '/1'
    frames = duration * fps
    assert int(video['nb_frames']) == frames
    assert len(meta['chapters']) == len(chapters)
    for tag, (start, end, _, name, *rest) in zip(meta['chapters'], chapters):
        assert float(tag['start_time']) == start and float(tag['end_time']) == end
        assert tag['tags']['title'].startswith(name + ' · ')
    packets = json.loads(subprocess.check_output([
        'ffprobe', '-loglevel', 'error', '-select_streams', 'v:0', '-show_packets',
        '-show_entries', 'packet=pts_time,flags', '-of', 'json', file
    ]))['packets']
    assert len(packets) == frames
    chronological = sorted(packets, key=lambda p: float(p['pts_time']))
    for i, packet in enumerate(chronological):
        assert abs(float(packet['pts_time']) - i / fps) < .000002, i
    for start, *_ in chapters:
        assert 'K' in chronological[start * fps]['flags'], start

    # Decode both tracks completely. Judge the quiet fades separately from racing frames.
    picture = decode(file, '-map', '0:v:0', '-vf', 'scale=160:90:flags=area,format=gray',
                     '-fps_mode', 'passthrough', '-f', 'rawvideo')
    previous = None
    changes = 0
    repeats, dark, seen = [], [], set()
    for i in range(frames):
        raw = picture.stdout.read(160 * 90)
        assert len(raw) == 160 * 90, i
        if fps <= i < frames - fps:
            if raw == previous:
                repeats.append(i)
            if max(raw) < 24 or min(raw) > 248:
                dark.append(i)
        changes += raw != previous
        previous = raw
        seen.add(hashlib.sha256(raw).digest())
    assert not picture.stdout.read(1) and picture.wait() == 0
    assert not dark, dark[:10]
    assert not repeats, repeats[:10]
    audio = decode(file, '-map', '0:a:0', '-ac', '2', '-ar', '48000', '-f', 's16le')
    samples = []
    for i in range(duration):
        block = array('h', audio.stdout.read(2 * 2 * 48000))
        assert len(block) == 96000, i
        if sys.byteorder == 'big':
            block.byteswap()
        rms = math.sqrt(sum(x*x for x in block) / len(block))
        samples.append(round(20*math.log10(max(1, rms)/32768), 2))
    padding = len(audio.stdout.read())
    assert audio.wait() == 0 and padding < 4096
    assert min(samples[1:-1]) > -60
    return dict(file=str(file), frames=frames, fps=fps, chapters=len(chapters),
                distinct_thumbnails=len(seen), different_from_previous=changes,
                interior_repeats=len(repeats), blank_interior=len(dark),
                min_second_dbfs=min(samples), max_second_dbfs=max(samples), aac_padding=padding//4)


if __name__ == '__main__':
    for arg in sys.argv[1:]:
        print(json.dumps(check(Path(arg))), flush=True)
