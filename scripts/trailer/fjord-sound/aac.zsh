#!/bin/zsh
set -eu
cd "${0:A:h}"
base=${1:-fjord}
nice -n 19 ffmpeg -v error -nostdin -nostats -threads 1 -filter_threads 1 -y -i "$base.wav" -threads 1 -c:a aac -b:a 256k -ar 48000 -ac 2 "$base-aac.m4a"
nice -n 19 ffmpeg -nostdin -hide_banner -nostats -threads 1 -filter_threads 1 -i "$base-aac.m4a" -af 'ebur128=peak=true' -f null - >"$base-aac-levels.log" 2>&1
ffprobe -v error -show_entries stream=duration,duration_ts,sample_rate,channels,bit_rate,codec_name -of json "$base-aac.m4a" >"$base-aac-format.json"
tail -16 "$base-aac-levels.log"
