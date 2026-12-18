#!/bin/zsh
# Publishes a snapshot of this private repository to the public repository:
# one fast-forward commit on public main, an annotated tag and a GitHub release
# marked Latest, and optionally the website on gh-pages. Without --publish it
# stops after the local build, the checks and a rehearsal of every push against
# a local bare repository. Usage and the scrub scope: scripts/release/README.md.
set -euo pipefail
setopt extended_glob null_glob

readonly PUBLIC_REPO=ivarhuni/ingjaldssandur_nfs
readonly PUBLIC_REPO_ID=1497103626
readonly PUBLIC_OWNER=ivarhuni
readonly PUBLIC_NAME=ivarhuni
readonly PUBLIC_EMAIL=7086317+ivarhuni@users.noreply.github.com
readonly GAME_TITLE='Need For Speed: Ingjaldssandur'
readonly APP=need-for-sandur
readonly BUILDS=win32-zip,win32-setup,darwin-zip,darwin-dmg,html
readonly PRIVATE_URL=https://github.com/ivarhuni/nfs_ingjaldssandur.git

usage() {
  cat <<'EOF'
Usage: scripts/release/publish-public.zsh --version X.Y.Z [options]

  --version X.Y.Z   release version; sets package.json in the snapshot and names the tag vX.Y.Z
  --source <rev>    private commit to snapshot (default HEAD)
  --dry-run         export, check, build and verify locally; push nothing (default)
  --publish         after every local stage passes, push main and the tag and create the release
  --site <dir>      also deploy this static directory to the public gh-pages branch and enable Pages
  --site-only       with --site: deploy only the site for vX.Y.Z, which must already be released;
                    no build, tag, release or asset upload. Its run directory is .studio/release/<version>-site/
  --films <dir>     attach the .mp4 films in this folder (default: the films of the current Latest release)
  --notes <file>    release notes, Icelandic first (default scripts/release/notes/vX.Y.Z.md)
  --title <text>    release title (default "Need For Speed: Ingjaldssandur X.Y.Z")
  --resume          reuse the run directory and skip build stages that passed for the same candidate commit

The run directory is .studio/release/<version>/: progress.log lists each stage as PASS or FAIL,
logs/<stage>.log holds its output and evidence/ the JSON records. A run directory that pushed to the
public repository is only ever resumed. --publish needs a clean checkout whose commit is on private
origin's main, and, for a build, a source commit on private origin's main.
EOF
}

version= source_rev=HEAD publish=0 site= site_only=0 films_dir= notes= title= resume=0
while (( $# )); do
  case $1 in
    --version) version=$2; shift 2 ;;
    --source) source_rev=$2; shift 2 ;;
    --dry-run) publish=0; shift ;;
    --publish) publish=1; shift ;;
    --site) site=${2:A}; shift 2 ;;
    --site-only) site_only=1; shift ;;
    --films) films_dir=${2:A}; shift 2 ;;
    --notes) notes=${2:A}; shift 2 ;;
    --title) title=$2; shift 2 ;;
    --resume) resume=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) print -u2 "Unknown option $1"; usage >&2; exit 2 ;;
  esac
done
[[ $version == <->.<->.<-> ]] || { print -u2 'Give --version X.Y.Z'; exit 2; }
(( ! site_only )) || [[ -n $site ]] || { print -u2 '--site-only needs --site <dir>'; exit 2; }

readonly here=${0:A:h}
readonly repo=$(git -C $here rev-parse --show-toplevel)
readonly helper=$here/public_snapshot.py
readonly tag=v$version
: ${notes:=$here/notes/$tag.md}
: ${title:="$GAME_TITLE $version"}
if (( site_only )); then readonly run=$repo/.studio/release/$version-site; else readonly run=$repo/.studio/release/$version; fi
readonly cand=$run/candidate
readonly progress=$run/progress.log

# Nothing from the calling shell steers which repository, identity or token a command uses.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_NAMESPACE \
  GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_AUTHOR_DATE GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL GIT_COMMITTER_DATE \
  GIT_CONFIG_PARAMETERS GIT_CONFIG_COUNT GH_CONFIG_DIR GH_TOKEN GITHUB_TOKEN GH_ENTERPRISE_TOKEN GITHUB_ENTERPRISE_TOKEN \
  GH_HOST GH_REPO
export GH_PROMPT_DISABLED=1 GIT_TERMINAL_PROMPT=0

# The public account's GitHub CLI login lives in the main checkout's ignored .studio/valley/gh.
# Never print, copy or delete it. Only gh and the authenticated Git commands get it, never npm or the builds.
readonly common=$(git -C $repo rev-parse --path-format=absolute --git-common-dir)
readonly gh_config=${NFS_PUBLIC_GH_CONFIG_DIR:-${common:h}/.studio/valley/gh}
gh() { GH_CONFIG_DIR=$gh_config command gh "$@" }
push_git=(env GH_CONFIG_DIR=$gh_config git -c credential.helper= -c 'credential.helper=!gh auth git-credential' -c push.followTags=false)
anon_git=(git -c credential.helper=)
# Where the publish steps push. A dry run first sends them to a local bare repository (use_rehearsal).
readonly public_url=https://github.com/$PUBLIC_REPO.git
pub_url=$public_url pub_push=($push_git) rehearsal=0

export LC_ALL=en_US.UTF-8 SANDUR_HEADLESS_SHELL=1
# Browser checks must use Playwright's headless shell. Without these, scripts/test-browser.mjs opens the installed Chrome.
export SANDUR_SHELL_PATH=${SANDUR_SHELL_PATH:-$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell}

# A run directory that pushed anything public (pushed.txt, or a PUBLISHED line) is the record of a
# release: it is never moved aside or deleted.
pushed_run() { [[ -f $1/pushed.txt ]] || grep -q ' PUBLISHED ' $1/progress.log 2>/dev/null }

note() { print -r -- "$(date -u +%FT%TZ) $*" | tee -a $progress }

# stage NAME [skippable] FUNCTION: runs FUNCTION with its output in logs/NAME.log and records PASS or FAIL.
stage() {
  local name=$1 skippable=0
  shift
  [[ $1 == skippable ]] && { skippable=1; shift }
  if (( resume && skippable )) && [[ -f $run/stages/$name && $(<$run/stages/$name) == $key ]]; then
    note "SKIP $name (passed for $key)"
    return 0
  fi
  note "START $name"
  if "$@" >$run/logs/$name.log 2>&1; then
    print -r -- $key >$run/stages/$name
    note "PASS $name"
  else
    note "FAIL $name"
    tail -25 $run/logs/$name.log >&2
    print -u2 "Stage $name failed. Full log: $run/logs/$name.log"
    exit 1
  fi
}

# Each stage function sets err_return, so any failing command or [[ ]] ends the stage.

preflight() {
  setopt local_options err_return pipe_fail
  local tool tools=(git python3 jq shasum gh curl)
  (( site_only )) || tools+=(node npm ffprobe ffmpeg zstd 7zz makensis hdiutil open pgrep)
  for tool in $tools; do
    command -v $tool >/dev/null || { print "Missing $tool"; return 1 }
  done
  python3 -I -c 'import PIL' || { print 'Missing Pillow for python3'; return 1 }
  (( site_only )) || [[ -x $SANDUR_SHELL_PATH ]] || { print "No chrome-headless-shell at $SANDUR_SHELL_PATH"; return 1 }
  [[ -d $gh_config ]] || { print 'The public account login folder is missing. Set NFS_PUBLIC_GH_CONFIG_DIR.'; return 1 }
  local login
  login=$(gh api user --jq .login)
  [[ $login == $PUBLIC_OWNER ]] || { print "gh is signed in as $login, expected $PUBLIC_OWNER"; return 1 }
  print "gh account $login"
  provenance
  destination
  if (( site_only )); then
    gh release view $tag --repo $PUBLIC_REPO --json tagName,isDraft,url >$run/evidence/release.json
    jq -e '.isDraft==false' $run/evidence/release.json >/dev/null || { print "Release $tag is still a draft"; return 1 }
    print "The site goes with the published release $(jq -r .url $run/evidence/release.json)"
  elif (( publish )); then
    [[ -s $notes ]] || { print "Missing release notes $notes"; return 1 }
    if [[ -n $($anon_git ls-remote $pub_url refs/tags/$tag) ]]; then
      (( resume )) && [[ -s $run/candidate.txt && $(remote_tag_commit) == $(<$run/candidate.txt) ]] ||
        { print "Tag $tag already exists on $PUBLIC_REPO"; return 1 }
      print "Tag $tag already points at this run's candidate; the publish resumes"
    fi
  fi
  [[ -z $site || -f $site/index.html ]] || { print "No index.html in $site"; return 1 }
  [[ -z $films_dir || -n $films_dir/*.mp4(#qN[1]) ]] || { print "No .mp4 films in $films_dir"; return 1 }
  (( site_only || ! publish || ${NFS_LAUNCH_ROUNDS:-8} >= 8 )) || { print 'Publishing needs at least 8 relaunches in the launch check'; return 1 }
  return 0
}

# The script, its lists and the notes come from this checkout, the snapshot from a private commit.
# A publish needs a clean checkout and a source on private origin's main, so both repositories record
# what ran. A dry run only notes either problem.
provenance() {
  setopt local_options err_return pipe_fail
  local dirty origin_main was pushed_candidate pushed_source
  dirty=$(git -C $repo status --porcelain)
  script_sha=$(git -C $repo rev-parse HEAD)
  print -r -- "script $script_sha on $(git -C $repo branch --show-current) in $repo" >$run/evidence/script.txt
  if [[ -n $dirty ]]; then
    print -r -- "uncommitted:"$'\n'"$dirty" >>$run/evidence/script.txt
    print -r -- $dirty | head -20
    (( publish )) && { print 'The checkout has uncommitted changes. Commit them first: the script, its lists and the notes are read from it.'; return 1 }
    print 'Note: uncommitted changes in the checkout. Publishing would refuse them.'
  fi
  print "Script commit $script_sha"
  [[ $(git -C $repo remote get-url origin) == $PRIVATE_URL ]] || { print "origin is not $PRIVATE_URL"; return 1 }
  origin_main=$($push_git -C $repo ls-remote origin refs/heads/main | cut -f1)
  [[ -n $origin_main ]] || { print 'Could not read main on private origin'; return 1 }
  on_private_main 'Script commit' $script_sha
  (( ! site_only )) || return 0
  source_sha=$(git -C $repo rev-parse --verify "$source_rev^{commit}")
  source_date=$(git -C $repo show -s --format=%cI $source_sha)
  # After a push to public main, this run directory builds from that source only (the candidate
  # check in candidate() follows). Otherwise a publish resume keeps the source it was built from.
  if [[ -s $run/pushed.txt ]]; then
    read -r pushed_candidate pushed_source <$run/pushed.txt
    [[ $pushed_source == $source_sha ]] || {
      print "This run pushed $pushed_candidate to public main from source $pushed_source. Continue it with --resume --source $pushed_source."
      return 1 }
  elif (( resume && publish )) && [[ -s $run/source.txt ]]; then
    was=${"$(<$run/source.txt)"%% *}  # quoted: unquoted $(...) splits into words and %% would trim each word
    [[ $was == $source_sha ]] || { print "This run was built from $was. Resume with --source $was, or start a new run without --resume."; return 1 }
  fi
  print -r -- "$source_sha $source_date" >$run/source.txt
  print "Source $source_rev = $source_sha, committed $source_date"
  on_private_main Source $source_sha
}

# A publish refuses a commit that is not on private origin's main (origin_main, from provenance);
# a dry run notes it.
on_private_main() {
  local what=$1 sha=$2 ok=0 problem
  git -C $repo cat-file -e "$origin_main^{commit}" 2>/dev/null && git -C $repo merge-base --is-ancestor $sha $origin_main && ok=1
  print -r -- "private origin main $origin_main, $what $sha on it: $ok" >>$run/evidence/script.txt
  (( ok )) && { print "$what $sha is on private origin main $origin_main"; return 0 }
  problem="$what $sha is not on private origin main $origin_main. Push it there first (or fetch origin if it is there)."
  (( publish )) && { print -r -- $problem; return 1 }
  print -r -- "Note: $problem Publishing would refuse it."
}

# The publish steps read the helper and the lists from the checkout again, so before each one
# the checkout must still be clean and at the commit provenance recorded.
checkout_unchanged() {
  (( rehearsal )) && return 0
  local now
  now=$(git -C $repo rev-parse HEAD)
  [[ $now == $script_sha ]] || { print "The checkout moved from $script_sha to $now after preflight. Rerun with --resume."; return 1 }
  [[ -z $(git -C $repo status --porcelain) ]] || { print 'The checkout changed after preflight. Commit or drop the change, then rerun with --resume.'; return 1 }
}

# The commit an annotated public tag points at; empty for a missing or lightweight tag.
remote_tag_commit() {
  $anon_git ls-remote $pub_url "refs/tags/$tag^{}" | cut -f1
}

# Read-only. The destination must be the known public repository, writable by this login, defaulting to main.
destination() {
  setopt local_options err_return pipe_fail
  gh api repos/$PUBLIC_REPO --jq '{id,full_name,visibility,private,default_branch,push:.permissions.push,has_pages}' >$run/evidence/destination.json
  cat $run/evidence/destination.json
  jq -e --argjson id $PUBLIC_REPO_ID --arg name $PUBLIC_REPO \
    '.id==$id and .full_name==$name and .visibility=="public" and .private==false and .default_branch=="main" and .push==true' \
    $run/evidence/destination.json >/dev/null
}

baseline() {
  setopt local_options err_return pipe_fail
  if [[ -d $cand/.git ]]; then
    [[ $(git -C $cand remote get-url origin) == $public_url ]]
    # Local tags only mirror the public ones (an earlier script version left rehearsal tags here).
    git -C $cand for-each-ref --format='delete %(refname)' refs/tags | git -C $cand update-ref --stdin
    $anon_git -C $cand fetch --quiet --prune --tags origin
  else
    $anon_git clone --quiet --no-checkout $public_url $cand
  fi
  parent=$(git -C $cand rev-parse --verify refs/remotes/origin/main)
  # A publish that stopped after pushing main resumes on the parent it built on.
  if (( resume )) && [[ -s $run/candidate.txt && -s $run/parent.txt && $parent == $(<$run/candidate.txt) ]]; then
    parent=$(<$run/parent.txt)
    print "Public main already is this run's candidate; resuming on its parent $parent"
  fi
  print -r -- $parent >$run/parent.txt
  local who
  who=$(git -C $cand log -1 --format='%an <%ae>|%cn <%ce>' $parent)
  [[ $who == "$PUBLIC_NAME <$PUBLIC_EMAIL>|$PUBLIC_NAME <$PUBLIC_EMAIL>" ]] || { print "Public main uses $who"; return 1 }
  print "Public main $parent by $who"
}

export_tree() {
  setopt local_options err_return pipe_fail
  rm -rf $run/export
  mkdir $run/export
  git -C $repo -c core.autocrlf=false -c core.attributesFile=/dev/null archive --format=tar $source_sha | tar -x -f - -C $run/export
  python3 -I -B $helper export --tree $run/export --exclude $here/public-exclude.txt --version $version --report $run/evidence/export.json
}

privacy() {
  setopt local_options err_return pipe_fail
  python3 -I -B $helper audit --tree $run/export --allow $here/public-audit-allow.txt --repo $repo --report $run/evidence/privacy.json
}

# One commit on public main whose tree is exactly the export. Build output in the
# candidate's ignored node_modules/, dist/ and release/ survives between runs.
candidate() {
  setopt local_options err_return pipe_fail
  local index=$run/export.index tree
  rm -f $index
  GIT_INDEX_FILE=$index git -c core.autocrlf=false -c core.attributesFile=/dev/null --git-dir=$cand/.git --work-tree=$run/export add -A -f
  tree=$(GIT_INDEX_FILE=$index git --git-dir=$cand/.git write-tree)
  rm -f $index
  candidate_sha=$(GIT_AUTHOR_NAME=$PUBLIC_NAME GIT_AUTHOR_EMAIL=$PUBLIC_EMAIL GIT_AUTHOR_DATE=$source_date \
    GIT_COMMITTER_NAME=$PUBLIC_NAME GIT_COMMITTER_EMAIL=$PUBLIC_EMAIL GIT_COMMITTER_DATE=$source_date \
    git -C $cand commit-tree $tree -p $parent -m "Release $GAME_TITLE $tag")
  # Replace the working files and keep the ignored build output (node_modules/, dist/, release/).
  # Clean untracked files first, while the old .gitignore still protects the build output.
  git -C $cand clean -fdq
  git -C $cand ls-files -z | (cd $cand && xargs -0 rm -f)
  find $cand -mindepth 1 -type d -empty -not -path "$cand/.git/*" -not -path "$cand/node_modules/*" -delete
  cp -Rp $run/export/. $cand/
  git -C $cand update-ref --no-deref HEAD $candidate_sha
  git -C $cand reset -q $candidate_sha
  [[ -z $(git -C $cand status --porcelain --untracked-files=normal) ]] || { git -C $cand status --short | head -20; return 1 }
  python3 -I -B $helper compare-trees --source-repo $repo --source $source_sha --candidate-repo $cand \
    --candidate $candidate_sha --export-report $run/evidence/export.json
  git -C $cand show -s --format='%H%n%P%n%an <%ae>%n%cn <%ce>%n%cI%n%B' $candidate_sha >$run/evidence/commit.txt
  python3 -I -B $helper scan $run/evidence/commit.txt --repo $repo
  if [[ -s $run/pushed.txt ]]; then
    local pushed_candidate rest
    read -r pushed_candidate rest <$run/pushed.txt
    [[ $candidate_sha == $pushed_candidate ]] || { print "This run pushed $pushed_candidate to public main; this build made $candidate_sha"; return 1 }
  fi
  print -r -- $candidate_sha >$run/candidate.txt
  key=$candidate_sha
  print "Candidate $candidate_sha on public main $parent, tree $tree"
}

in_cand() {
  setopt local_options err_return pipe_fail
  (cd $cand && "$@")
}

npm_ci() { in_cand npm ci --prefer-offline --no-audit --no-fund }
package_desktop() { in_cand npm run package:desktop }
package_installers() { in_cand npm run package:installers }
package_portable() { in_cand npm run package:portable }
unit_tests() { in_cand npm test }
check_mac() { in_cand npm run check:mac }
check_duel() { in_cand npm run check:duel }
check_portable() { in_cand npm run check:portable }
check_languages() { in_cand node scripts/check-languages.mjs }

# Launch the packaged Mac app the way a player does: LaunchServices, a visible
# window, a disposable profile. The first launch must stay up for 30 s while it is
# brought to the front, hidden and shown again. Startup crashes can be racy, so
# NFS_LAUNCH_ROUNDS (default 8) quick relaunches of 8 s follow. Any exit, and any new
# crash report for the app in ~/Library/Logs/DiagnosticReports that is from a launch
# here or cannot be read, fails the stage.
mac_launch() {
  setopt local_options err_return pipe_fail
  local app=$cand/release/$APP-darwin-arm64/$APP.app reports=$HOME/Library/Logs/DiagnosticReports
  local exe round rounds=$(( 1 + ${NFS_LAUNCH_ROUNDS:-8} )) seconds profile pid alive i failed=0 events_refused=0
  local -a new pids before
  exe=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' $app/Contents/Info.plist)
  ls -1 $reports >$run/reports-before.txt
  for round in {1..$rounds}; do
    seconds=$(( round == 1 ? 30 : 8 ))
    profile=$run/launch-profile
    rm -rf $profile
    mkdir -p $profile
    before=(${(f)"$(pgrep -f "^$app/Contents/MacOS/$exe" || true)"})
    open -n $app --args --user-data-dir=$profile --mute-audio
    pid= alive=1
    for i in {1..20}; do
      sleep 0.5
      pid=$(launched_pid)
      [[ -n $pid ]] && break
    done
    if [[ -z $pid ]]; then
      alive=0
      print "Launch $round: the app was gone before it could be seen"
    else
      pids+=($pid)
      for i in {1..$seconds}; do
        if (( round == 1 )); then
          case $i in
            3|20) system_events "set frontmost of (first process whose unix id is $pid) to true" ;;
            10) system_events "set visible of (first process whose unix id is $pid) to false" ;;
            12) system_events "set visible of (first process whose unix id is $pid) to true" ;;
          esac
        fi
        sleep 1
        kill -0 $pid 2>/dev/null || { alive=0; print "Launch $round: pid $pid exited after about $i s"; break }
      done
    fi
    if (( alive )); then
      kill $pid 2>/dev/null || true
      for i in {1..5}; do kill -0 $pid 2>/dev/null || break; sleep 1; done
      kill -9 $pid 2>/dev/null || true
      print "Launch $round: pid $pid ran for $seconds s"
    else
      failed=1
    fi
  done
  # A report can be written seconds after the crash. Other copies of the game may run at the
  # same time, so a readable report from another pid is ignored. A report from a process launched
  # here or from its children, such as the SDL input host, counts, and so does one that cannot be read.
  sleep 20
  local report rpid rparent
  for report in ${(f)"$(ls -1 $reports | comm -13 $run/reports-before.txt - | grep -F -- "$exe" || true)"}; do
    rpid=$(tail -n +2 $reports/$report | jq -r .pid 2>/dev/null || true)
    rparent=$(tail -n +2 $reports/$report | jq -r .parentPid 2>/dev/null || true)
    if [[ $rpid != <-> ]]; then
      print "Crash report $report cannot be read, so it counts"
      new+=($report)
    elif (( ${pids[(Ie)$rpid]} || ${pids[(Ie)$rparent]} )); then
      new+=($report)
    else
      print "Ignored crash report $report from pid $rpid (parent $rparent), not launched here"
    fi
  done
  if (( $#new )); then
    print -l 'New crash reports:' $new
    cp $reports/$^new $run/evidence/ 2>/dev/null || true
    failed=1
  fi
  (( failed )) && return 1
  if (( events_refused )); then
    (( publish )) && { print 'System Events refused the focus, hide or show steps, so this check did not exercise them. Let this terminal control System Events, then resume.'; return 1 }
    print 'Note: System Events refused some steps. Publishing would fail here.'
  fi
  print "All $rounds launches stayed up with no new crash report"
}

# The game's main process from this launch in mac_launch: a child of launchd running the app's
# executable that was not running before open (before), and not the SDL input host, which runs
# the same executable with pad-host.cjs.
launched_pid() {
  local p found=
  for p in ${(f)"$(pgrep -P 1 -f "^$app/Contents/MacOS/$exe" || true)"}; do
    (( ${before[(Ie)$p]} )) && continue
    [[ $(ps -o command= -p $p 2>/dev/null || true) == *pad-host.cjs* ]] && continue
    found=$p
  done
  print -r -- $found
}

# Sets events_refused in mac_launch when macOS refuses the request.
system_events() {
  osascript -e "tell application \"System Events\" to $1" >/dev/null 2>&1 && return 0
  print "System Events could not: $1"
  events_refused=1
}

# The source's own hide, show, focus and host-restart check, when it has one.
check_native_input() {
  setopt local_options err_return pipe_fail
  if [[ $(jq -r '.scripts["check:native-input"] // empty' $cand/package.json) == '' ]]; then
    print 'This source has no check:native-input script'
    return 0
  fi
  in_cand npm run check:native-input
}

release_check() { in_cand npm run release:check -- --require=$BUILDS }

sums() {
  setopt local_options err_return pipe_fail
  local out
  out=$(cd $cand/release/$tag && shasum -a 256 -c SHA256SUMS)
  print -r -- $out
  [[ $(print -r -- $out | grep -c ': OK$') == 5 ]]
  [[ $(git -C $cand rev-parse HEAD) == $candidate_sha ]]
  [[ -z $(git -C $cand status --porcelain --untracked-files=normal) ]]
  local f
  for f in $cand/release/$tag/*(.); do print -r -- "$(stat -f %z $f) $(shasum -a 256 $f | cut -d' ' -f1) ${f:t}"; done >$run/evidence/artifacts.txt
}

# Every file of both unpacked apps, Electron's included, the portable HTML, and every file beside
# the app in the DMG, mounted read-only as darwin-dmg/. The DMG and the ZIP files hold the same
# apps. Electron's own strings that match are named in build-audit-allow.txt.
artifact_privacy() {
  setopt local_options err_return pipe_fail
  local targets=($cand/release/$APP-darwin-arm64 $cand/release/$APP-win32-x64 $cand/release/$APP.html)
  local dmg=$cand/release/$tag/$APP-$version-darwin-arm64.dmg volume=$run/dmg/darwin-dmg
  [[ -d $targets[1] && -d $targets[2] && -f $targets[3] && -f $dmg ]] || { print -l 'Missing build output:' $targets $dmg; return 1 }
  [[ ! -e $volume ]] || hdiutil detach -quiet $volume 2>/dev/null || true
  rm -rf $run/dmg
  mkdir -p $volume
  hdiutil attach -quiet -nobrowse -readonly -noautoopen -mountpoint $volume $dmg
  {
    targets+=($volume/*(D))
    targets=(${targets:#$volume/$APP.app})
    print -l 'Beside the app in the DMG:' ${targets:#$cand/release/*}
    python3 -I -B $helper scan --binary --repo $repo --allow $here/build-audit-allow.txt --root $cand/release --root $run/dmg $targets
  } always {
    hdiutil detach -quiet $volume || hdiutil detach -quiet -force $volume || print "Could not detach $volume; the next run retries"
  }
}

# The release carries the films in --films, audited here, or else those attached to the current Latest release.
films() {
  setopt local_options err_return pipe_fail
  local f
  rm -rf $run/films
  mkdir -p $run/films
  if [[ -n $films_dir ]]; then
    cp -p $films_dir/*.mp4 $run/films/
    python3 -I -B $helper audit --tree $run/films --repo $repo --report $run/evidence/films-privacy.json
    for f in $run/films/*.mp4; do print -r -- "$(stat -f %z $f) $(shasum -a 256 $f | cut -d' ' -f1) ${f:t}"; done | tee $run/evidence/films.txt
    print "Films from $films_dir"
    return 0
  fi
  gh api repos/$PUBLIC_REPO/releases/latest --jq '{tag_name, films:[.assets[]|select(.name|endswith(".mp4"))|{name,size,digest}]}' >$run/evidence/films.json
  local from name digest
  from=$(jq -r .tag_name $run/evidence/films.json)
  for name digest in ${(f)"$(jq -r '.films[]|.name,.digest' $run/evidence/films.json)"}; do
    gh release download $from --repo $PUBLIC_REPO --pattern $name --dir $run/films
    [[ sha256:$(shasum -a 256 $run/films/$name | cut -d' ' -f1) == $digest ]] || { print "$name does not match $digest"; return 1 }
    print "$name from $from matches $digest"
  done
}

release_notes() {
  setopt local_options err_return pipe_fail
  local base=https://github.com/$PUBLIC_REPO/releases/download/$tag f
  {
    if [[ -s $notes ]]; then cat $notes; print; else print "(No notes yet at ${notes#$repo/}.)"; print; fi
    print '## Sækja · Download'
    print
    print "| | |"
    print "| --- | --- |"
    print "| **Mac** · Apple silicon | [DMG]($base/$APP-$version-darwin-arm64.dmg) · [ZIP]($base/$APP-$version-darwin-arm64.zip) |"
    print "| **Windows** · x64 | [Uppsetning · Setup]($base/$APP-$version-win32-x64-setup.exe) · [ZIP]($base/$APP-$version-win32-x64.zip) |"
    print "| **Vafri · Browser** | [HTML]($base/$APP-$version.html) |"
    local reel=($run/films/*.mp4) links=()
    for f in $reel; do links+=("[▶ ${f:t:r}]($base/${f:t})"); done
    (( $#links )) && print -r -- "| **Myndbönd · Films** | ${(j: · :)links} |"
    print
    print "Óundirritaðar útgáfur, byggðar og prófaðar á Mac úr [${candidate_sha[1,7]}](https://github.com/$PUBLIC_REPO/commit/$candidate_sha). Gatekeeper á Mac og SmartScreen á Windows vara við niðurhöluðum eintökum. Windows-útgáfan var skoðuð á Mac en ekki prófuð á Windows-vél."
    print
    print "Unsigned builds from [${candidate_sha[1,7]}](https://github.com/$PUBLIC_REPO/commit/$candidate_sha), built and checked on a Mac. Gatekeeper on macOS and SmartScreen on Windows warn about downloaded copies; the Mac app has an ad hoc signature only. The Windows build was inspected on macOS and not tested on Windows hardware."
    print
    print 'SHA256SUMS'
    print
    print '```'
    cat $cand/release/$tag/SHA256SUMS
    print '```'
  } >$run/notes.md
  print -r -- $title >$run/evidence/title.txt
  python3 -I -B $helper scan $run/notes.md $run/evidence/title.txt --repo $repo
}

push_main() {
  setopt local_options err_return pipe_fail
  checkout_unchanged
  (( rehearsal )) || destination
  local remote
  remote=$($anon_git ls-remote $pub_url refs/heads/main | cut -f1)
  if [[ $remote != $candidate_sha ]]; then
    [[ $remote == $parent ]] || { print "main on $pub_url moved to $remote since the build. Rerun without --resume."; return 1 }
    # A plain push: Git refuses anything but a fast-forward of main.
    $pub_push -C $cand push $pub_url ${candidate_sha}:refs/heads/main
    [[ $($anon_git ls-remote $pub_url refs/heads/main | cut -f1) == $candidate_sha ]]
  fi
  # From now on this run directory belongs to this source and candidate (provenance, candidate).
  (( rehearsal )) || print -r -- "$candidate_sha $source_sha" >$run/pushed.txt
  print "main on $pub_url is $candidate_sha"
}

# The tag object is written with git mktag and pushed by its id. The candidate clone never holds a
# local tag, so a rehearsal tag can never clash with the public one when a later run fetches tags.
push_tag() {
  setopt local_options err_return pipe_fail
  local tagobj
  checkout_unchanged
  [[ $(remote_tag_commit) == $candidate_sha ]] && { print "Annotated tag $tag already points at $candidate_sha"; return 0 }
  tagobj=$(printf 'object %s\ntype commit\ntag %s\ntagger %s <%s> %s +0000\n\n%s\n' \
    $candidate_sha $tag $PUBLIC_NAME $PUBLIC_EMAIL $(date +%s) $title | git -C $cand mktag)
  git -C $cand cat-file -p $tagobj >$run/evidence/tag.txt
  grep -q "^tagger $PUBLIC_NAME <$PUBLIC_EMAIL> " $run/evidence/tag.txt || { cat $run/evidence/tag.txt; return 1 }
  python3 -I -B $helper scan $run/evidence/tag.txt --repo $repo
  $pub_push -C $cand push $pub_url ${tagobj}:refs/tags/$tag
  $anon_git ls-remote $pub_url refs/tags/$tag "refs/tags/$tag^{}" | tee $run/evidence/tag-refs.txt
  [[ $(grep -F "refs/tags/$tag^{}" $run/evidence/tag-refs.txt | cut -f1) == $candidate_sha ]]
}

create_release() {
  setopt local_options err_return pipe_fail
  local assets=($cand/release/$tag/*(.) $run/films/*.mp4) f missing=()
  checkout_unchanged
  if gh release view $tag --repo $PUBLIC_REPO --json isDraft,assets >$run/evidence/release-existing.json 2>/dev/null; then
    for f in $assets; do
      jq -e --arg n ${f:t} '.assets | map(.name) | index($n)' $run/evidence/release-existing.json >/dev/null || missing+=($f)
    done
    if [[ $(jq -r .isDraft $run/evidence/release-existing.json) == false ]] && (( ! $#missing )); then
      print "Release $tag already exists with every asset; verify-release checks them"
      return 0
    fi
    print "Release $tag exists but is a draft or lacks assets. Finish it with the public account's login, then resume:"
    (( $#missing )) && print -r -- "  gh release upload $tag --repo $PUBLIC_REPO ${(j: :)${(q)missing}}"
    print -r -- "  gh release edit $tag --repo $PUBLIC_REPO --draft=false --latest"
    return 1
  fi
  gh release create $tag --repo $PUBLIC_REPO --verify-tag --latest --title "$title" --notes-file $run/notes.md $assets
}

verify_release() {
  setopt local_options err_return pipe_fail
  local f
  {
    print -n '{'
    local first=1
    for f in $cand/release/$tag/*(.) $run/films/*.mp4; do
      (( first )) || print -n ','
      first=0
      print -n "\"${f:t}\":{\"size\":$(stat -f %z $f),\"sha256\":\"$(shasum -a 256 $f | cut -d' ' -f1)\"}"
    done
    print '}'
  } >$run/evidence/expected-assets.json
  gh release view $tag --repo $PUBLIC_REPO --json url,isDraft,isPrerelease,tagName,publishedAt >$run/evidence/release.json
  jq -e '.isDraft==false and .isPrerelease==false' $run/evidence/release.json >/dev/null
  python3 -I -B $helper verify-release --repo $PUBLIC_REPO --tag $tag --expected $run/evidence/expected-assets.json
  local runs
  runs=$(gh api "repos/$PUBLIC_REPO/actions/runs?head_sha=$candidate_sha" --jq .total_count)
  print "GitHub Actions runs for $candidate_sha: $runs"
  [[ $runs == 0 ]]
}

# The site goes out exactly as audited: a copy in the run directory is audited and written as a
# tree object, and site-publish commits that tree without reading any folder again.
site_audit() {
  setopt local_options err_return pipe_fail
  rm -rf $run/site $run/site.index
  mkdir -p $run/site
  cp -Rp $site/. $run/site/
  python3 -I -B $helper audit --site --tree $run/site --allow $here/public-audit-allow.txt --repo $repo --report $run/evidence/site-privacy.json
  [[ -d $run/pages.git ]] || git init -q --bare $run/pages.git
  # No line-ending or attribute filter: the blobs must be the audited bytes, which same_bytes checks.
  GIT_INDEX_FILE=$run/site.index git -c core.autocrlf=false -c core.attributesFile=/dev/null \
    --git-dir=$run/pages.git --work-tree=$run/site add -A -f
  site_tree=$(GIT_INDEX_FILE=$run/site.index git --git-dir=$run/pages.git write-tree)
  rm -f $run/site.index
  same_bytes $run/pages.git $site_tree $run/site
  print -r -- $site_tree >$run/site-tree.txt
  print -r -- "site folder $site, tree $site_tree" >$run/evidence/site-source.txt
  print "Site $site copied to $run/site: tree $site_tree"
}

# Every blob of the tree must hold exactly the bytes of its file in the folder, and the tree must
# list every file of the folder.
same_bytes() {
  setopt local_options err_return pipe_fail
  local gitdir=$1 tree=$2 dir=$3 entry meta
  local -a names blobs hashed files
  for entry in ${(0)"$(git --git-dir=$gitdir ls-tree -r -z $tree)"}; do
    meta=${entry%%$'\t'*}
    [[ $meta == 100(644|755)' blob '* ]] || { print -r -- "Not a plain file in the tree: $entry"; return 1 }
    names+=($dir/${entry#*$'\t'}) blobs+=(${meta##* })
  done
  hashed=(${(f)"$(print -rl -- $names | git --git-dir=$gitdir hash-object --no-filters --stdin-paths)"})
  [[ ${(j: :)hashed} == "${(j: :)blobs}" ]] || { print 'A blob of the tree differs from its file in the folder'; return 1 }
  files=($dir/**/*(.DN))
  (( $#files == $#names )) || { print "The tree lists $#names files and the folder holds $#files"; return 1 }
  print "All $#names blobs hold the bytes of their files"
}

# The audited tree becomes the next commit on gh-pages (fast-forward only). On GitHub, Pages is then
# switched on from gh-pages if it is off, and the live site must serve every file of the commit.
site_publish() {
  setopt local_options err_return pipe_fail
  local tree remote parent= commit
  tree=$(<$run/site-tree.txt)
  git --git-dir=$run/pages.git cat-file -e "$tree^{tree}"
  checkout_unchanged
  (( rehearsal )) || destination
  remote=$($anon_git ls-remote $pub_url refs/heads/gh-pages | cut -f1)
  if [[ -n $remote ]]; then
    $anon_git --git-dir=$run/pages.git fetch --quiet $pub_url '+refs/heads/gh-pages:refs/remotes/pages/gh-pages'
    parent=$(git --git-dir=$run/pages.git rev-parse --verify refs/remotes/pages/gh-pages)
    [[ $parent == $remote ]]
  fi
  if [[ -n $parent && $(git --git-dir=$run/pages.git rev-parse "$parent^{tree}") == $tree ]]; then
    commit=$parent
    print "gh-pages on $pub_url already holds this site at $commit"
  else
    commit=$(GIT_AUTHOR_NAME=$PUBLIC_NAME GIT_AUTHOR_EMAIL=$PUBLIC_EMAIL GIT_COMMITTER_NAME=$PUBLIC_NAME GIT_COMMITTER_EMAIL=$PUBLIC_EMAIL \
      git --git-dir=$run/pages.git commit-tree $tree ${parent:+-p} ${parent:+$parent} -m "Publish the $GAME_TITLE site for $tag")
    # A plain push: Git refuses anything but a fast-forward of gh-pages.
    $pub_push --git-dir=$run/pages.git push $pub_url ${commit}:refs/heads/gh-pages
    print "gh-pages on $pub_url is $commit"
  fi
  [[ $($anon_git ls-remote $pub_url refs/heads/gh-pages | cut -f1) == $commit ]]
  print -r -- $commit >$run/site-commit.txt
  (( ! rehearsal )) || return 0
  pages_source
  pages_live $commit
}

# Pages serves gh-pages from the root. It is switched on once, through the API, and never re-pointed.
pages_source() {
  setopt local_options err_return pipe_fail
  if ! gh api repos/$PUBLIC_REPO/pages >$run/evidence/pages.json 2>$run/evidence/pages-get.err; then
    grep -q 'HTTP 404' $run/evidence/pages-get.err || { cat $run/evidence/pages-get.err; return 1 }
    gh api -X POST repos/$PUBLIC_REPO/pages -f 'source[branch]=gh-pages' -f 'source[path]=/' >$run/evidence/pages.json
    print 'Enabled GitHub Pages from gh-pages /'
  fi
  jq -e '.source.branch=="gh-pages" and .source.path=="/"' $run/evidence/pages.json >/dev/null || {
    print 'Pages is on with another source. Change it deliberately in the repository settings.'; return 1 }
}

# Waits up to 20 minutes for Pages to report the commit built, then up to 10 more for every file
# of the site to be served as published, checking again only the files that still differ.
pages_live() {
  setopt local_options err_return pipe_fail
  local url build i f got
  local -a waiting still
  gh api repos/$PUBLIC_REPO/pages >$run/evidence/pages.json
  url=$(jq -r .html_url $run/evidence/pages.json)
  url=${url%/}
  [[ $url == https://* ]]
  for i in {1..80}; do
    build=$(gh api repos/$PUBLIC_REPO/pages/builds/latest --jq '"\(.status) \(.commit)"' 2>/dev/null || true)
    [[ $build == "built $1" ]] && break
    [[ $build == "errored $1" ]] && { print "The Pages build of $1 failed"; return 1 }
    (( i % 4 != 1 )) || print -r -- "Pages build: ${build:-not reported yet}"
    sleep 15
  done
  [[ $build == "built $1" ]] || { print -r -- "Pages did not build $1 within 20 minutes; latest build: ${build:-none}"; return 1 }
  print "Pages built $1"
  waiting=($run/site/**/*(.))
  for i in {1..40}; do
    still=()
    for f in $waiting; do
      got=$(curl -fsSL --max-time 300 "$url/${f#$run/site/}?release-check=$1" | shasum -a 256 | cut -d' ' -f1 || true)
      [[ $got == "$(shasum -a 256 $f | cut -d' ' -f1)" ]] || still+=($f)
    done
    waiting=($still)
    (( $#waiting )) || break
    print -r -- "$#waiting files not served as published yet, such as $url/${waiting[1]#$run/site/}"
    sleep 15
  done
  (( ! $#waiting )) || { print -rl -- "Still different on $url after 10 minutes:" ${waiting#$run/site/}; return 1 }
  print "Every file of the site is live at $url/"
  print -r -- "$url/" >$run/site-url.txt
}

# Dry runs push to a local bare repository seeded from the public one, so every push step runs
# before it reaches GitHub. Creating the release, Pages and the live checks need GitHub itself.
rehearsal_remote() {
  setopt local_options err_return pipe_fail
  local bare=$run/rehearsal.git remote
  rm -rf $bare
  git init -q --bare $bare
  (( site_only )) || git -C $cand push -q $bare ${parent}:refs/heads/main
  remote=$($anon_git ls-remote $public_url refs/heads/gh-pages | cut -f1)
  if [[ -n $remote ]]; then
    [[ -d $run/pages.git ]] || git init -q --bare $run/pages.git
    $anon_git --git-dir=$run/pages.git fetch --quiet $public_url '+refs/heads/gh-pages:refs/remotes/pages/gh-pages'
    git --git-dir=$run/pages.git push -q $bare refs/remotes/pages/gh-pages:refs/heads/gh-pages
  fi
  print "Rehearsal remote $bare:"
  git --git-dir=$bare for-each-ref
}
use_rehearsal() { pub_url=$run/rehearsal.git; pub_push=(git -c push.followTags=false); rehearsal=1 }
use_public() { pub_url=$public_url; pub_push=($push_git); rehearsal=0 }

rehearse_tag() {
  setopt local_options err_return pipe_fail
  push_tag
  [[ $(git --git-dir=$run/rehearsal.git cat-file -t refs/tags/$tag) == tag ]]
  git --git-dir=$run/rehearsal.git cat-file -p refs/tags/$tag | grep -q "^tagger $PUBLIC_NAME <$PUBLIC_EMAIL> "
}

# Publishing an unchanged site again must add no commit.
rehearse_site() {
  setopt local_options err_return pipe_fail
  local first
  site_publish
  first=$(<$run/site-commit.txt)
  [[ $(git --git-dir=$run/rehearsal.git rev-parse "refs/heads/gh-pages^{tree}") == $(<$run/site-tree.txt) ]]
  site_publish
  [[ $(<$run/site-commit.txt) == $first && $(git --git-dir=$run/rehearsal.git rev-parse refs/heads/gh-pages) == $first ]]
  print "The rehearsal gh-pages holds the audited tree at $first"
}

audit_selftest() { python3 -I -B $here/test_public_snapshot.py }

# Everything that runs is in main, called from the last line, so zsh has read the whole file
# before the first stage starts.
main() {
  local archived old
  if [[ -e $run ]] && (( ! resume )); then
    if pushed_run $run; then
      print -u2 "$run records a push to the public repository. Continue it with --resume; it is never moved aside."
      exit 2
    fi
    mv $run $run.$(date -u +%Y%m%dT%H%M%SZ)
    # Keep the newest earlier run, and every run that pushed.
    archived=($run.<->T<->Z(N/On))
    for old in $archived[2,-1]; do
      pushed_run $old && continue
      chmod -R u+w $old
      rm -rf $old
    done
  fi
  mkdir -p $run/logs $run/stages $run/evidence
  key=none   # the candidate commit, once known; build stages that passed for it are skipped on --resume
  script_sha=

  : >>$progress
  note "RUN $tag source=$source_rev publish=$publish site=${site:-none} site_only=$site_only films=${films_dir:-latest} resume=$resume"
  source_sha= source_date= parent= candidate_sha= site_tree=
  stage preflight preflight
  stage audit-selftest audit_selftest

  if (( site_only )); then
    stage site-audit site_audit
    stage rehearsal-remote rehearsal_remote
    use_rehearsal
    stage rehearse-site rehearse_site
    use_public
    if (( ! publish )); then
      note "DRY-RUN-DONE site for $tag: tree $(<$run/site-tree.txt) rehearsed in $run/rehearsal.git. Nothing was pushed."
      exit 0
    fi
    stage site-publish site_publish
    note "PUBLISHED site for $tag gh-pages=$(<$run/site-commit.txt) $(<$run/site-url.txt)"
    exit 0
  fi

  stage baseline baseline
  stage export export_tree
  stage privacy privacy
  stage candidate candidate
  stage npm-ci skippable npm_ci
  stage package-desktop skippable package_desktop
  stage package-installers skippable package_installers
  stage package-portable skippable package_portable
  stage test skippable unit_tests
  stage check-mac skippable check_mac
  stage mac-launch mac_launch
  stage check-native-input check_native_input
  stage check-duel skippable check_duel
  stage check-portable skippable check_portable
  stage check-languages skippable check_languages
  stage release-check release_check
  stage sha256sums sums
  stage artifact-privacy artifact_privacy
  stage films films
  stage notes release_notes
  [[ -z $site ]] || stage site-audit site_audit
  stage rehearsal-remote rehearsal_remote
  use_rehearsal
  stage rehearse-main push_main
  stage rehearse-tag rehearse_tag
  [[ -z $site ]] || stage rehearse-site rehearse_site
  use_public

  if (( ! publish )); then
    note "DRY-RUN-DONE $tag candidate=$candidate_sha parent=$parent, rehearsed in $run/rehearsal.git. Nothing was pushed. Notes preview: $run/notes.md"
    exit 0
  fi

  stage push-main push_main
  stage push-tag push_tag
  stage release create_release
  stage verify-release verify_release
  [[ -z $site ]] || stage site-publish site_publish
  note "PUBLISHED $tag https://github.com/$PUBLIC_REPO/releases/tag/$tag main=$candidate_sha"
}

# One run per run directory at a time. The lock goes on any exit; INT, TERM and HUP exit too.
mkdir -p ${run:h}
if ! mkdir $run.lock 2>/dev/null; then
  print -u2 "Another run holds $run.lock (pid $(cat $run.lock/pid 2>/dev/null)). Delete that folder only if no such run is going."
  exit 2
fi
print $$ >$run.lock/pid
trap 'rm -rf $run.lock' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
main "$@"; exit
