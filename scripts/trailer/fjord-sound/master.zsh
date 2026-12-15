#!/bin/zsh
set -eu
cd "${0:A:h}"
base=${1:-trial}
gain=${2:-0}
nice -n 19 ffmpeg -nostdin -loglevel error -nostats -threads 1 -filter_threads 1 -y -f f32le -ar 48000 -ac 2 -i mix.f32 \
  -af "highpass=f=28,equalizer=f=245:t=q:w=1.1:g=-0.65,highshelf=f=4940:g=-.6,volume=${gain}dB,aresample=96000,alimiter=level=false:limit=0.77:attack=4:release=75:latency=1,aresample=48000,afade=t=in:st=0:d=0.002,afade=t=out:st=223.98:d=0.02" -c:a pcm_s24le "$base.wav"
nice -n 19 ffmpeg -nostdin -hide_banner -nostats -threads 1 -filter_threads 1 -i "$base.wav" -af 'ebur128=peak=true' -f null - >"$base-levels.log" 2>&1
ffprobe -hide_banner -v error -show_entries stream=duration,duration_ts,sample_rate,channels,bits_per_sample -of json "$base.wav" >"$base-format.json"
tail -16 "$base-levels.log"
cat "$base-format.json"
