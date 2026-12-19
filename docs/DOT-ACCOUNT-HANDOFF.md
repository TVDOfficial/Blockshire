# Blockshire account and cloud-save handoff

Updated: 2026-12-19. **Blockshire 0.41.5 account features are live** at [blockshire.vercel.app](https://blockshire.vercel.app/).

## Scope and releases

- Account lane: Google sign-in, startup session restoration, Settings → Account, automatic Neon saves, new accounts, device switching, and the [public privacy policy](https://blockshire.vercel.app/privacy). Gameplay is owned separately; see [GAMEPLAY-BACKLOG.md](./GAMEPLAY-BACKLOG.md).
- Account runtime release: `ae251ab35024fc1effe39fe11f8013a5dc97b882`. Vercel production deployment: `dpl_9eE8LcQ1HzLNwXuJsn25FCPMLAN9`. Deployment was Ready and the canonical site served version 0.41.5. It contains the exact runtime tree shipped to protected preview at `561cd38c63931448b64071792f6b21e8077f6058`.
- Prior known-good public build, with the privacy page but without the account gate: `de2bae38719cfccad2ad8a433b3c2f2c8ae0b95c` / `dpl_6MChgGYMbvMvuthv7oT9owzJsrQ8`. If the release must be rolled back, retain the production Neon data and credentials. Do not roll back shared Git history or overwrite gameplay.
- Preview remains on the `blockshire-cloud-preview` branch with its own database, credentials, and protected deployment. Do not share secrets or copy live accounts/worlds into staging.

## Account behavior

- Valid Google sessions resume automatically. Settings → Account shows the signed-in profile, last confirmed sync, device status and sign-out.
- New accounts start fresh. Existing local browser saves are not imported, deleted or overwritten. Automatically saved worlds are scoped to the signed-in account.
- A second device must explicitly choose **Switch to this device**. The previous device stops saving, and stale changes cannot overwrite the confirmed revision. Switching resumes the last synced world, not work the other device has not uploaded.
- Designed for desktop and mobile web. A future native mobile client needs its own supported Google OAuth setup and native device QA; it can use the same account/save backend.

## Verified

- The exact release candidate passed 17 automated account checks (10 Chromium tests and seven database/backend tests), plus the public build. Desktop and phone-size automated tests use separate browser contexts.
- Protected hosted preview exercised real Google sign-in, fresh village creation, changed-world autosaving, restoration, the cancel/switch choice, stopping the previous device, startup session resume at phone size, and sign-out. The exact 0.41.5 protected tree was retested with real Google sign-in, the saved village restored, Account showed Synced, and sign-out returned to Google entry.
- Production Google audience is In production. The canonical public app started OAuth with Blockshire’s production client and the exact managed Neon callback. Only `openid`, `email` and `profile` were requested.
- The production database role was verified non-admin, with no raw table access. A disposable, rolled-back production database test covered a first save, saved revision readback, rejecting a competing claim, accepting an explicit device switch, and fencing out the old device. Production data was not seeded from preview.
- The public app served 0.41.5, a reachable privacy policy and a signed-out, non-cacheable session response. Anonymous save requests and cross-origin writes were refused. Database scripts and private server sources were not publicly served.

## Remaining verification

- Real Google consent through to a fresh authenticated save on the public site is not yet independently exercised with a designated production QA Google account. The owner’s test authorization was for private preview only.
- Phone-size browser coverage is not a substitute for a real handset-to-PC test. Use an authorized disposable QA account rather than a real player’s existing local village.
- Google brand verification is separate from enabling the sign-in client; no verification claim is made. Never log or commit OAuth secrets, connection strings, browser cookies or callback tokens.
