# Cloudflare feasibility gates

These isolated experiments do not migrate TinyNotes. They use synthetic data,
separate dependencies, no database bindings, and no application secrets. The
application and its eight baseline commits remain unchanged.

## Result recorded on 2026-10-18

**Decision: pending deployed measurements; do not begin the D1 refactor yet.**
Wrangler is not authenticated on the development machine. Local success does not
establish that authentication fits Workers Free's CPU budget.

| Check                                                | Result                                                  |
| ---------------------------------------------------- | ------------------------------------------------------- |
| Better Auth 1.7.7 default password hashing           | Pass in local workerd, unchanged parameters             |
| Correct and incorrect password verification          | Pass in local workerd                                   |
| Protected probe endpoints and React SSR              | Pass in local workerd                                   |
| Next.js 16.4.0 + OpenNext 1.20.12 production build   | Pass                                                    |
| Dynamic Next.js SSR and Server Action submission     | Pass in local workerd                                   |
| Public-share headers and unique script nonces        | Pass in local workerd                                   |
| Password/React probe bundle                          | 554.80 KiB uncompressed; 96.93 KiB gzip                 |
| Next.js fixture bundle                               | 6,834.85 KiB uncompressed; 1,417.52 KiB gzip; 33 assets |
| Deployed CPU, startup, and memory limits             | **Not measured**                                        |
| Complete TinyNotes bundle, D1, and deployed journeys | **Not verified**                                        |

Ten local requests per password operation took approximately 69–91 ms each;
React-only rendering took approximately 2–9 ms. These are **client wall times,
not Workers CPU times**. Do not infer a pass or failure from them. The rendering
fixtures omit authentication, database reads, Tiptap rendering, and sanitization;
they establish compatibility, not whole-application capacity.

OpenNext emitted a warning that Node.js middleware support is experimental and
not officially maintained. The copied `proxy.js` exercises the application's
nonce/header logic; keep it synchronized with `../../proxy.ts` when repeating
the experiment.

## Run locally

Prerequisites: Bun, Node 24 LTS >=24.15.0 on `PATH`, and `bun install` at the
repository root. The password fixture deliberately imports the root's installed
Better Auth and React versions. It uses Better Auth's exported password functions
without overrides. The installed password package selects its `workerd` export.

From `experiments/cloudflare-feasibility`:

```sh
bun install --frozen-lockfile
# Generate a separate local probe credential without printing it. Run only once.
bun -e 'const p=".dev.vars"; if (await Bun.file(p).exists()) throw new Error("Already configured"); await Bun.write(p, `PROBE_SECRET=${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url")}\n`);'
chmod 600 .dev.vars
bun run bundle
bun run dev
```

In another terminal in the same directory, run `bun run check`. It checks access
control and ten requests each for hashing, correct-password verification,
incorrect-password verification, and React rendering. It fails on unexpected
responses and prints only synthetic operation names and wall timings.

From `experiments/cloudflare-next`:

```sh
bun install --frozen-lockfile
bun run build:worker
bun run bundle
bun run dev
```

In another terminal, run `bun run check`. It verifies the actual HTTP security
headers, changing nonces on all rendered script tags, dynamic rendering, and
progressive-enhancement Server Action submission. It discovers the action ID
from the generated form. These checks do not replace application browser tests.

Stop both local servers with Ctrl+C. Generated output, credentials, and local
Wrangler state are ignored by Git.

## Deployment measurement procedure

1. Run `bunx wrangler@4.151.1 login` and complete authentication in your browser.
   Keep credentials out of chat. Confirm the account is on **Workers Free**;
   do not subscribe, upgrade, or configure paid bindings.
2. Deploy only these uniquely named synthetic probes. From the password probe
   directory, run `bun run deploy`. It initially rejects all work until a
   `PROBE_SECRET` is configured. Use `bunx wrangler secret put PROBE_SECRET` to
   supply the same isolated credential through the terminal prompt. Never use
   `AUTH_SECRET`, `SHARE_TOKEN_SECRET`, or application credentials.
3. From the Next.js fixture, deploy the already built output using
   `bunx wrangler deploy`. No migration command is involved.
4. Run each directory's `bun run check https://<its-worker>.workers.dev`.
   Record deployment startup time and per-operation CPU times from the Workers
   dashboard's invocation logs, plus outcomes. Repeat cold and warm requests.
   A few successful HTTP responses are not sufficient: occasional CPU overruns
   can be tolerated by the platform before enforcement.
5. Stop if repeated requests exceed 10 ms CPU, produce `exceededCpu`/1102, or
   violate any other free-tier limit. Do not weaken password hashing. If the
   primitive tests pass, next measure representative complete synthetic
   authentication, notes-list, and sanitized public-render requests before
   approving the application refactor. These small fixtures alone cannot approve it.
6. Remove each test Worker using `bunx wrangler delete` from its own directory
   when measurements are complete. Never delete the application's future Worker
   or database as part of experiment cleanup.

## Limits and alternatives

Cloudflare's [current Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
list 10 ms CPU/request, 100,000 requests/day, 128 MB memory, 1 second startup,
64 MiB **uncompressed** Worker size, and 20,000 static assets on Free. The
[OpenNext overview](https://opennext.js.org/cloudflare) still gives older
compressed-size limits; use Cloudflare's current platform documentation.
[Workers invocation logs](https://developers.cloudflare.com/changelog/post/2025-04-09-workers-timing/)
expose CPU separately from wall time. D1's [limits](https://developers.cloudflare.com/d1/platform/limits/)
and [pricing](https://developers.cloudflare.com/d1/platform/pricing/) must also
be checked before approving the eventual database workload.

If the free CPU gate fails, a candidate alternative for a personal,
non-commercial app is [Vercel Hobby](https://vercel.com/docs/plans/hobby) with
[Turso Free](https://turso.tech/pricing). This would require a separately verified
remote database adapter and transaction changes; the current `bun:sqlite`
deployment cannot simply be uploaded unchanged. No alternative migration or
paid hosting change has been made.

The existing intermittent empty-draft browser failure remains for the conditional
implementation phase. It has not been hidden, skipped, or claimed fixed here.

Repository checks after adding the probes: formatting, lint, TypeScript, 69 unit
tests, and 78 integration tests passed. Both local probe checkers passed. The
full application E2E suite was not rerun for these isolated additions.
