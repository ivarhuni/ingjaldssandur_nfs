#!/usr/bin/env zsh
# Local CI for Need For Speed: Ingjaldssandur. This Mac is the only CI: GitHub
# Actions is switched off in the private and public repositories, and the tree
# keeps no .github/ folder (test/no-github-ci.test.ts guards that).
#
#   npm run ci                          every step: cpu, then browser
#   npm run ci -- cpu                   type check, tests, studio test run, race sweep
#   npm run ci -- browser               page checks in the headless shell
#   npm run ci -- --only languages,duel named steps only
#   npm run ci -- all --install --out DIR
#
# --install runs npm ci first. Each step writes <out>/<step>.log and a line in
# <out>/ci.log; the default <out> is .studio/ci/<short sha>. Every step runs
# even after a failure, and the exit code is 1 when any step failed. The
# browser steps use the Playwright chrome-headless-shell (install it with
# npx playwright-core install chromium-headless-shell) or SANDUR_SHELL_PATH, and
# never open the desktop Chrome. Run one browser pass at a time per machine:
# several of those checks time frames on the GPU.
set -uo pipefail
root=${0:A:h:h}
cd $root || exit 2

typeset -a cpu_steps browser_steps only
cpu_steps=(check test studio sweep sound-lab)
browser_steps=(smoke missions presets cups portable languages drivers story films arena duel split warmup loadfocus menu settings shore racing-audio loudness music)
mode=all out= install=0
while (( $# )); do
  case $1 in
    cpu|browser|all) mode=$1 ;;
    --only) [[ -n ${2:-} ]] || { print -u2 'local-ci: --only needs step names'; exit 2 }; only=(${(s:,:)2}); shift ;;
    --out) [[ -n ${2:-} ]] || { print -u2 'local-ci: --out needs a folder'; exit 2 }; out=$2; shift ;;
    --install) install=1 ;;
    -h|--help) sed -n '2,18p' ${0:A}; exit 0 ;;
    *) print -u2 "local-ci: unknown argument $1 (try --help)"; exit 2 ;;
  esac
  shift
done

typeset -a steps
case $mode in
  cpu) steps=($cpu_steps) ;;
  browser) steps=($browser_steps) ;;
  all) steps=($cpu_steps $browser_steps) ;;
esac
if (( $#only )); then
  for s in $only; do
    (( ${cpu_steps[(Ie)$s]} || ${browser_steps[(Ie)$s]} )) || { print -u2 "local-ci: no step named $s"; exit 2 }
  done
  steps=($only)
fi

sha=$(git rev-parse --short=7 HEAD 2>/dev/null || print unknown)
[[ -n $out ]] || out=$root/.studio/ci/$sha
mkdir -p $out || exit 2
out=${out:A}
log=$out/ci.log
export LC_ALL=en_US.UTF-8

needs_shell=0
for s in $steps; do (( ${browser_steps[(Ie)$s]} )) && needs_shell=1; done
if (( needs_shell )); then
  if [[ -z ${SANDUR_SHELL_PATH:-} ]]; then
    typeset -a found
    found=($HOME/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell(N*nOn))
    (( $#found )) && SANDUR_SHELL_PATH=$found[1]
  fi
  if [[ ! -x ${SANDUR_SHELL_PATH:-} ]]; then
    print -u2 'local-ci: no chrome-headless-shell found. Run npx playwright-core install chromium-headless-shell or set SANDUR_SHELL_PATH.'
    exit 2
  fi
  export SANDUR_HEADLESS_SHELL=1 SANDUR_SHELL_PATH
fi

stamp() { print -r -- "$(date -u +%T) $*" >> $log }

# The Game Studios test runner reports observations; this step passes only on
# exit 0 with a non-zero test count, as /smoke-check reads them.
studio_test() {
  npm run studio:test -- --cmd 'env LC_ALL=en_US.UTF-8 npm test' --timeout 900 || return 1
}
studio_verdict() {
  local report=$out/studio.log run_log
  rm -f $out/studio-count.log
  grep -q $'exit\t0' $report || return 1
  run_log=$(awk -F '\t' '$1=="log"{print $2}' $report)
  [[ -f $run_log ]] || return 1
  cp $run_log $out/studio-count.log
  grep -qE 'ℹ tests [1-9]' $out/studio-count.log 2>/dev/null
}

run_step() {
  local key=$1
  case $key in
    check) npm run check ;;
    test) npm test ;;
    studio) studio_test ;;
    sweep) env SANDUR_RACE_SWEEP=1 npm test ;;
    sound-lab) npm run sound-lab -- engines && npm run sound-lab -- sounds ;;
    smoke) npm run smoke ;;
    missions) npm run build && node scripts/check-missions.mjs --out $out/missions ;;
    presets) npm run check:presets ;;
    cups) node scripts/check-cup.mjs ;;
    portable) node scripts/portable.mjs ;;
    languages) node scripts/check-languages.mjs ;;
    drivers) node scripts/check-drivers.mjs ;;
    story) node scripts/check-story.mjs ;;
    films) node scripts/check-films.mjs ;;
    arena) node scripts/check-arena.mjs ;;
    duel) npm run check:duel ;;
    split) npm run check:split ;;
    warmup) npm run check:warmup ;;
    loadfocus) npm run check:load-focus ;;
    menu) node scripts/check-menu-flow.mjs ;;
    settings) node scripts/check-settings-flow.mjs ;;
    shore) node scripts/check-shore.mjs --pages && node scripts/check-shore.mjs ;;
    racing-audio) node scripts/check-racing-audio.mjs --portable ;;
    loudness) node scripts/check-loudness.mjs ;;
    music) node scripts/check-music.mjs ;;
  esac
}

typeset -a failed
stamp "BEGIN $sha $mode ${(j:,:)steps}"
if (( install )); then
  stamp 'START install'
  if npm ci --prefer-offline --no-audit --no-fund > $out/install.log 2>&1; then stamp 'PASS install'
  else stamp 'FAIL install'; tail -16 $out/install.log; print -r -- "$(<$log)"; exit 1; fi
fi
for key in $steps; do
  stamp "START $key"
  if run_step $key > $out/$key.log 2>&1 && { [[ $key != studio ]] || studio_verdict }; then
    stamp "PASS $key"
  else
    stamp "FAIL $key"; failed+=($key)
    print -u2 -- "--- $key failed; last lines of $out/$key.log:"; tail -16 $out/$key.log >&2
  fi
done
if (( $#failed )); then stamp "DONE FAIL ${(j:,:)failed}"; else stamp 'DONE PASS'; fi
print -r -- "$(<$log)"
(( ! $#failed ))
