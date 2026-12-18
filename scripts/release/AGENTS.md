# Public releases

[README.md](README.md) documents every option and stage of `publish-public.zsh`. Read it before running the script.

- The private repository is the source of truth. The public repository is a snapshot of it and its history does not matter.
- Release a commit only after it passed local CI (`npm run ci`) and sits on `main` of private `origin`. Dry-run first, then publish that run with `--resume --publish`. The release is done when **verify-release** passes, and **site-publish** too when `--site` was given.
- Update the website and the trailers with a release when it is required: when the release changes what the site or the trailers show.
- The script's stages are the release gate. Never skip a stage, least of all **mac-launch**, the packaged-app launch check.
- To rehearse by hand use the same checks: `npm run package:desktop`, `npm run check:mac`, `npm run check:duel`, `npm run check:portable`, `node scripts/check-languages.mjs`, `npm run check:native-input` and `npm run release:check`.
- The scrub covers account and machine details only, listed in the README under "What the scrub covers". Everything the private game ships goes public, including family names, synthetic voices, films and songs. Do not widen the scrub. Real-world photos and raw reference recordings never ship.
- Verify archives, desktop input and offline play. Distinguish binary inspection from playing on Windows.
- After a release update [the handover](../../production/session-state/active.md) and the hashes in [package notes](../../production/packages.md).
