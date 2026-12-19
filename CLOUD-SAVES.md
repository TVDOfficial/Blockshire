# Blockshire account cloud saves

Blockshire requires a Google account on hosted deployments. Existing sessions
are verified and continue without a sign-in prompt. New accounts start a new
village with a confirmed cloud snapshot before play begins. Older browser-only
saves stay untouched and are not uploaded. A transient authentication-service
outage pauses startup with a retry instead of treating the account as signed out.
Only explicit loopback previews can play locally without the cloud service.

This backend protects account ownership of private save
copies; it does not make a client-side game server-authoritative or cheat-proof.

## Preview, then production

1. Use a dedicated Blockshire Neon project. Enable Managed Better Auth on the
   intended branch. Keep preview and production credentials and auth branches
   separate. Use Google sign-in only; disable unused sign-in methods. Register
   the exact Vercel app origin with Neon Trusted Domains. For production use
   the project's own Google OAuth client, not the provider's shared test
   credentials. Google's authorized OAuth redirect URI is Neon's callback URI
   shown in the Neon setup UI, not Blockshire's session-exchange route.
   Neon Console: Auth → Configuration → Domains → add the full HTTPS origin
   with no trailing slash. In Google Auth Platform → Clients, create a **Web
   application** OAuth client. Register the exact
   `NEON_AUTH_BASE_URL/callback/google` value shown under the branch’s Neon
   Auth → OAuth providers, and add the app HTTPS origin as an authorized
   JavaScript origin if requested. Configure Branding and Audience (test users
   for staging; publish for intended production users). In the Neon branch’s
   OAuth providers configuration, replace the shared Google keys with your
   client ID and secret. This is intentionally separate from the app callback
   `/api/cloud-callback`.
   See [Neon domains](https://neon.com/docs/auth/guides/configure-domains)
   and [Neon Google setup](https://neon.com/docs/auth/guides/setup-oauth).
2. Apply db/001-cloud-saves.sql using the branch's direct migration connection.
   Create a dedicated, non-owner login role for the app and grant only the
   following privileges (replace blockshire_app with the actual role;
   generate credentials in Neon, not SQL committed to Git):

       GRANT USAGE ON SCHEMA blockshire_cloud TO blockshire_app;
       GRANT EXECUTE ON FUNCTION blockshire_cloud.read(text), blockshire_cloud.status(text,uuid,integer) TO blockshire_app;
       GRANT EXECUTE ON FUNCTION blockshire_cloud.change(text,text,uuid,integer,integer,jsonb) TO blockshire_app;

   Do not grant direct table reads/writes, auth-schema, role-admin or public access. Do not enable/expose
   Neon Data API for these tables. Isolate the runtime connection from other
   projects and store it only as a server-side secret.
3. Set these Vercel **server-only** variables. Do not place them in source,
   client bundles, publicly-prefixed environment variables or commit messages.

   | Variable | Set to |
   | --- | --- |
   | BLOCKSHIRE_DATABASE_URL | Pooled connection for the dedicated runtime login |
   | NEON_AUTH_BASE_URL | This branch's Managed Better Auth URL, including its path |
   | NEON_AUTH_COOKIE_SECRET | Random secret of at least 32 characters; separate per environment |
   | BLOCKSHIRE_CLOUD_ORIGIN | Exact scheme and host serving the game, with no trailing slash |

   Production example for the origin only: https://blockshire.vercel.app.
   A preview deployment must have its own exact stable origin (and trusted
   domain/auth branch), never a wildcard allowlist or production test account
   data. Disable Neon local-host access on the production branch. Never
   auto-clone live user saves or Managed Auth sessions into a preview after
   launch; keep the staging base separate and seeded with synthetic fixtures.
4. In the preview use two Google accounts, two separate browser profiles and
   disposable saves. Verify OAuth return, logout/revocation, stale revision,
   identical write, size errors, desktop/phone switching, and no account
   crossover. Visit a second device and confirm it cannot take ownership until
   the player explicitly chooses to switch. For production, confirm the HTTPS
   deployment, Neon logs, no secret in the frontend, and the same flows with
   designated QA accounts. Do not modify a real player's browser save for QA.

## API and persistence

- GET /api/cloud-session returns the verified account summary or user:null.
  POST accepts action sign-in or sign-out. The server only starts Google OAuth
  and uses the official Neon SDK to exchange its one-use verifier at
  /api/cloud-callback; the browser then goes back to a clean game URL. The
  session's token is never sent to client JavaScript. Cross-origin mutations
  are denied, and all cloud responses are private and non-cacheable.
- GET /api/cloud-save returns the account's revision, save and updatedAt, or
  404 no_save. PUT expects clientId, generation, baseRevision and a supported
  version-2 save. Base 0 means no previous cloud copy. A stale changed
  revision receives 409 revision_conflict with metadata only. The client
  can explicitly GET the cloud copy; no two saves are automatically merged.
  Server validates the structure, rejects dangerous object keys, and caps the
  UTF-8 envelope at 2 MiB. Identical snapshots are no-ops even after retries.
- POST /api/cloud-lease claim, switch, renew or release with clientId (a
  per-active-game UUID); renew/release also require generation. GET requires
  X-Blockshire-Client and X-Blockshire-Generation. It returns generation,
  expiresAt, revision and updatedAt without writing. A competing claim
  returns 409 already_playing; only explicit switch revokes the old
  generation. Every save requires the current generation. Renewals are
  deferred until the last minute of a three-minute lease and can piggyback
  on a successful changed save. The old device should stop at its next lease
  check, not silently reclaim. A switch can only recover the most recently
  accepted cloud snapshot, not another device's unsynced local progress.
- Writes serialize per account in Postgres. At most one changed snapshot is
  normally accepted every 45 seconds; 429 includes Retry-After. No-op saves
  and early renewals do not write. There is one snapshot and one small
  lease record per account, not a growing history table. Keep auth/DB compute
  budgets and function usage monitored separately; active players do still
  use API reads.

## Tests

npm ci; npm run test:cloud runs the HTTP endpoints with a simulated provider
and real PostgreSQL behavior through PGlite. It also exercises actual Vercel
entrypoint modules through the installed Neon SDK with a simulated upstream.
Real Google consent, actual managed account lifecycle, branch permissions and
Vercel deployment still require the preview checks above. To run against a
disposable native PostgreSQL installation instead of PGlite, set
BLOCKSHIRE_LOCAL_TEST_DATABASE to a loopback (`127.0.0.1`) instance's admin
connection; the tests create and clean up distinct temporary databases and
roles there. Do not point the test runner at a real player's data.
