# Blockshire account and cloud-save handoff

Updated: 2026-12-19. Status: **private preview verified; not enabled on production.**

## Scope and coordination

- This lane owns Google sign-in, startup session restoration, Settings → Account, automatic Neon saves, fresh accounts, and single-device takeover. Gameplay is tracked separately in [GAMEPLAY-BACKLOG.md](./GAMEPLAY-BACKLOG.md); do not include gameplay, tutorial, art, or balance changes in the account release.
- Public main was `8389e4ff5379c78bc5d3e3d9a93e2fe2334ea21d` when this handoff was written. The account preview was composed against gameplay baseline `392615119d1b58e09771ac3f64cb93ec8bcb8307` (0.40.35). Recheck main just before integrating; do not overwrite changes made by the gameplay owner.
- Private preview branch: `blockshire-cloud-preview`. Current tested deployment: **0.41.4**, commit `94abd235169c9ef33f3e995353925373219a10ae`. This is not the production branch.
- Account implementation commits, in order: `e3a0a11`, `051c608`, `61cd630`, `bf5a75e`. Use an isolated release branch from the newest main and carry forward these account-related changes, not the preview merge commit. Resolve overlapping `game.js` and `index.html` hunks without replacing either file wholesale. Re-test after every integration. Do not force push.

## Implemented

- Google-only splash for signed-out visitors; a valid session resumes at startup without asking again. A temporary sync issue is not treated as a sign-out. Account settings show Google profile, last confirmed sync, current device status, and sign-out.
- New account worlds start fresh. Legacy browser saves are neither imported into an account nor deleted. Routine saving has no manual upload step.
- Saves capture meaningful progress, coalesce rapid updates, and are server-scoped to the signed-in user. The active device holds a lease; a competing tab/device must choose **Switch to this device** or **Cancel**. On takeover the old session pauses, and stale saves cannot overwrite the confirmed revision.
- Changes are confined to account startup/save integration, Account UI, the auth/save APIs and schema, the public build boundary, and account test files. The schema and credentials are not bundled into public assets.

## Verification performed

- Exact preview: 9 Chromium account tests and 7 disposable Postgres/Neon SDK/backend tests passed; public build passed. Coverage includes account isolation, changed-only saves, lease fencing, stale writes, sign-out, and the provider callback allowlist.
- Real hosted test (isolated preview, not production): completed Google sign-in, started a fresh Day 1 village, assigned the first villager a profession, and confirmed cloud sync in Settings. A second session showed the device-lock warning. Cancel left the first session active. Explicit takeover restored the changed world and paused the old session. Reload at 390×844 retained the session and the saved world, and sign-out returned to the Google splash.
- The hosted takeover test used a separate browser tab and mobile-sized viewport. It was not a physical phone or independent browser-profile test. Automated desktop/mobile coverage uses separate browser contexts.
- Production remains on the existing local-save game; the private preview and this documentation-only commit do not activate accounts.

## Production release gates

- [x] Create the dedicated Blockshire Google Cloud project and production web OAuth client; configure the exact production origin and managed Neon callback. Do not reuse Brikk credentials.
- [x] Verify real Google sign-in, a fresh world, a confirmed live Neon save, startup restoration, cancel/takeover, old-device pause, and sign-out in the isolated hosted preview.
- [ ] Complete administrator access to the isolated Neon production service, configure the dedicated Google client, and verify the required public consent/privacy links and publishing status. The Neon administration browser currently requires the account owner’s passkey.
- [ ] Verify the production save branch contains no preview or player data; apply the reviewed additive schema and least-privilege app role only after release checks. Set production-only Vercel values using its secret store. Never copy credentials, auth cookies, callback tokens, or player records into this file or Git.
- [ ] Rebase the account-only release on the latest main without the gameplay owner's pending changes being lost. Re-run the account/DB suites and verify the public output. Confirm the production candidate and rollback target before switching the canonical alias.
- [ ] Smoke-test Google’s production callback, fresh-account creation, save/readback, two-session takeover and recovery. Confirm version and deployment at the canonical site before reporting it live; roll back if auth or save checks fail.

## Account change log

- 2026-12-19: Fixed the hosted sign-in redirect so only the configured Neon OAuth initialization path (or the allowed Google OAuth path) can be followed. Deployed the change to protected preview only and verified real sign-in and sync. Dedicated production OAuth client created; production data and app behavior are unchanged.
