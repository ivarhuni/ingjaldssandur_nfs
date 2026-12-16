# Working on Need For Speed: Ingjaldssandur

This is a family racing game for macOS and Windows, set in Ingjaldssandur. Read [the design guide](DESIGN.md), [game brief](design/game-brief.md), [current handover](production/session-state/active.md) and [package notes](production/packages.md). Trust the running build and source over old handovers.

## Collaboration

- Use the existing checkout and honor the user's current instructions. Look at the working tree before editing. Keep ownership clear when working in parallel. Never replace another contributor's files wholesale.
- Keep experiments, captures, review drafts and profiles in the ignored directory `.studio/`. Record durable decisions, limitations and reproduction steps in `production/`. Never commit local login state, profile data or credentials. The ignored .studio/valley/gh folder holds the local GitHub session. Never delete, print or copy it.
- Use the checked-in Game Studios workflow in `project.yaml` and `tools/game-studios/`. Preserve its provenance. Use the reviewers requested by the user for new modes and design work. Implement the findings and test in play. Ask before any optional additional review pass.
- Two Git destinations serve different purposes. The `local` remote backs up committed work on this machine. On 12 December 2026 the user superseded the earlier local-only instruction and authorized storing this game in private `origin` at https://github.com/ivarhuni/nfs_ingjaldssandur. Check the exact destination and private visibility before a requested push. Keep the local backup. Never publish publicly, force-push or change repository access.
- Keep generated builds in `release/` outside source control. A Git push stores the sources and scripts. Check that each intended branch points at the expected commit after pushing.

## Product constraints

Use **Áin** everywhere. Retain the white walls and green hipped roof of Brekka, the pale strand at Sæbólsvík, Þorsteinshornið, the old airstrip and the name Samkomuhúsið. Cite new geographic details and label creative interpretations. Keep every Massey Ferguson red and the default CX-30 dark metallic Soul Red Crystal (`#ac0922`). Keep steel window frames and a roof on every Massey, even with no glass. Keep the farm roads and 624 gravel in all weather. Only the airport circuit gets fictional paving. Preserve race handling across the visual change. Check [the countryside review](production/countryside.md) before capturing another film. Create original models and graphics. Keep the family game free of pedestrian harm.

Ship Icelandic first and English as an option. Translate visible and accessible names with `src/i18n.ts`. Keep IDs and saved data language-independent. Keep user-imported music in the player’s own library. The user reserves Blender work for Codex and Opus. Fable may advise on art direction.

## Change and verify

- Use Node and npm from the project root. Run `npm ci` in a fresh checkout. Use `npm run dev` for a loopback preview. The entry point is `src/main.ts`. Live profiles must never serve as test fixtures.
- Use focused tests while iterating. Run `npm run check`, `npm test`, `SANDUR_RACE_SWEEP=1 npm test`, `npm run studio:test` and `npm run smoke` on integrated work. Exercise the feature in the running game including pause, retry, exit, persistence and returning to the menu.
- On macOS run `npm run studio:test -- --cmd 'env LC_ALL=en_US.UTF-8 npm test'` so the installer fixture can read Icelandic characters. Game Studios reports the test exit code inside its output. Require `exit 0` and verify a nonempty suite in the linked log.
- Exercise controller focus and the small desktop viewport, daylight and night, assists and reduced motion as relevant. Use disposable test profiles. State which devices and platforms were actually exercised.
- Keep timing runs separate from capture and other GPU-heavy work. Use `npm run benchmark -- <label>` to measure frame intervals on a packaged build and include resolution, quality, hardware, route and tail latency. Compare like-for-like views and count submissions for renderer changes.
- For releases use `npm run package:desktop`, `npm run check:mac`, `npm run check:duel`, `npm run check:portable` and `node scripts/check-languages.mjs`. Verify archives, desktop input and offline play. Update the handover and package hashes. Distinguish binary inspection from playing on Windows. The packaged game must run locally with no online dependency. Only a user-requested multiplayer session may start a game server.
