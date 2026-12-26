# Working on Need For Speed: Ingjaldssandur

A family racing game for macOS and Windows, set in Ingjaldssandur. The owner builds it for his four-year-old son Aron Máni. Read [the design guide](DESIGN.md), [game brief](design/game-brief.md), [current handover](production/session-state/active.md) and [package notes](production/packages.md). Trust the running build and source over old handovers. Where the design guide or a production note disagrees with an AGENTS.md file, the AGENTS.md file holds the owner's later ruling.

Before working in a directory, read its AGENTS.md. Read [src/AGENTS.md](src/AGENTS.md) before any change to the game, its art or its films, wherever the files live: it holds the owner's rulings on the game itself. [scripts](scripts/AGENTS.md) covers benchmarks and films, [scripts/release](scripts/release/AGENTS.md) public releases and [site](site/AGENTS.md) the website.

## Collaboration

- Use the existing checkout and honor the owner's current instructions. Look at the working tree before editing. Keep ownership clear when working in parallel. Never replace another contributor's files wholesale.
- Every checkout of this game lives under `~/dev/nfs/`: the private `nfs_ingjaldssandur/` (`repo/`, `worktrees/`, `backup.git`) and the public clone `ingjaldssandur_nfs/`. Create no checkout or worktree of this game anywhere else.
- Remove a lane's worktree as soon as its branch merges, and a review or scratch worktree as soon as its run ends, after checking that it holds no uncommitted files. Keep no unneeded worktrees in either repository.
- Keep experiments, captures, review drafts and profiles in the ignored directory `.studio/`. Record durable decisions, limitations and reproduction steps in `production/`. Never commit local login state, profile data or credentials. The main checkout's ignored `.studio/valley/gh` folder holds the GitHub login. Never delete, print or copy it.
- Use the checked-in Game Studios workflow in `project.yaml` and `tools/game-studios/`. Preserve its provenance.
- When working autonomously, publish one official release a day on GitHub, starting the release process at 07:00 (owner, 25 December 2026), with what is whole by then, and finish each step before starting many more. Always know the next two or three steps.
- Use free tools and free GitHub features only. Local CI on this Mac (`npm run ci`, [scripts/local-ci.zsh](scripts/local-ci.zsh)) is the only CI. GitHub Actions is switched off in both repositories; add no `.github/` folder or workflow.

## Git

- Push often to private `origin` (https://github.com/ivarhuni/nfs_ingjaldssandur) and to the `local` backup remote.
- Use the main checkout's GitHub login for every `gh` call and GitHub push: set `GH_CONFIG_DIR=~/dev/nfs/nfs_ingjaldssandur/repo/.studio/valley/gh` and push with `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`. Before each push check the remote URL and that `gh api repos/ivarhuni/nfs_ingjaldssandur --jq .visibility` prints `private`; push only then.
- After pushing, check that each intended branch points at the expected commit. Never force-push or change repository access.
- Publish to the public repository (https://github.com/ivarhuni/ingjaldssandur_nfs) only through `scripts/release/publish-public.zsh`. Keep generated builds in `release/` outside source control.

## Models and reviews

- A Claude session leads. Codex helps with performance, 3D design and reviews while it has usage.
- Fable, Codex and Neon hold the creative direction, and Fable has the last say. Opus codes what they write and adds no ideas of its own (owner, 23 December 2026, after missions that Opus had designed). Where possible, collect design or prototype options from several models first.
- Builders work at high or xhigh effort. Max effort is for the leading Opus session alone, to orchestrate and to plan optimisations.
- Neon (Gemini 4 Neon) writes all story and mission text: dialogue, voice lines, instructions, hints and captions. It writes no code; another agent wires its text in. Beyond story text and mission reviews it is a brain only, used sparingly at a middle effort setting for ideas and optimisation plans, and it does not judge other UI or UX.
- Review each story mission adversarially with four models at high effort: Fable, Opus, Neon and Codex 6.3 (`gpt-6.3-astra`). Ask whether it makes sense, is fun, is long enough and looks good. A Fable xhigh agent is the storyline authority and breaks ties. This panel comes on top of the one review per lane. Work on at most three story missions at a time, but on all of them in time.
- three.js is the main 3D tool. Use Blender only where it clearly helps, and only through Codex or Opus. Fable may advise on art direction.
- Run at most 30 agents at once, Claude and Codex together.
- For a new mode, a large feature or a redesign, write the design, have another model family review it adversarially, then implement.
- Each lane or PR gets one review, by a model family other than its author's (Opus, Fable and Codex each count as one), and at most one fix round. Fix what the review confirms, test in play, then merge. Let no reviewed branch sit unmerged. Ask before any further optional review pass.
- Implementation comes first. Keep bughunting to about a fifth and reviewing to about two thirds of their 16 December 2026 level, when four multi-model bughunt waves ran in one day. Fix a crash, freeze or soft-lock found on the way inside the feature lane that touches it.
- Research and design proposals link a source for every external claim.

## Product constraints

Use **Áin** everywhere. Retain the white walls and green hipped roof of Brekka with no chimney, the pale strand at Sæbólsvík, Þorsteinshornið, the old airstrip and the name Samkomuhúsið. Cite new geographic details and label creative interpretations. Keep every Massey Ferguson red and the default CX-30 dark metallic Soul Red Crystal (`#ac0922`). Keep steel window frames and a roof on every Massey, even with no glass. Keep the farm roads and 624 gravel in all weather. Only the airport circuit gets fictional paving. A visual change must leave race handling as it was. Create original models and graphics.

Build every screen and mission for a four-year-old who cannot read. Pictures, icons and motion carry the meaning and text comes second. Calm, clear and finished comes first: on 23 December 2026 the owner sent a build back as too noisy and stimulating, half finished and glitchy, with siren-like sounds and birds round the driving. One thing at a time asks for attention, and nothing half done ships. Ambition goes into beauty, weight and detail, not into more things at once. Never harm a person in the game. Weapons and explosions hit vehicles and objects only. Do no reduced-motion work: add no setting, code path, test, check or review finding for it.

Ship Icelandic first and English as an option. Keep user-imported music in the player's own library. The packaged game must run locally with no online dependency. Only a user-requested multiplayer session may start a game server.

## Change and verify

- Use Node and npm from the project root. Run `npm ci` in a fresh checkout. Use `npm run dev` for a loopback preview. The entry point is `src/main.ts`.
- Use focused tests while iterating. Run `npm run check`, `npm test`, `SANDUR_RACE_SWEEP=1 npm test`, `npm run studio:test` and `npm run smoke` on integrated work.
- On macOS run `npm run studio:test -- --cmd 'env LC_ALL=en_US.UTF-8 npm test'` so the installer fixture can read Icelandic characters. Game Studios reports the test exit code inside its output. Require `exit 0` and verify a nonempty suite in the linked log.
- After a merge that touches a shader, a material or a mission, also run `npm run ci -- --only smoke,missions`: it opens every mission and race on all three qualities. A merge without a conflict once left a shader without its uniforms, and no unit test compiles shaders.
- Exercise the feature in the running game including pause, retry, exit, persistence and returning to the menu. Exercise controller focus and the small desktop viewport, daylight and night, and assists as relevant.
- Use disposable test profiles. Live profiles must never serve as test fixtures.
- State which devices and platforms were actually exercised. Report a scripted run, a virtual controller or audio that nobody heard as exactly that.
- Run browser checks in Playwright's headless shell, the default of `scripts/test-browser.mjs`. Leave `SANDUR_BROWSER` unset, so no check opens the owner's Google Chrome.
- Keep timing runs separate from capture and other GPU-heavy work.
