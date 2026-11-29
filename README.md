# Classless CSS Demo

A small [Cloudflare Worker](https://developers.cloudflare.com/workers/) that
lets you compare and preview classless CSS stylesheets on the same semantic HTML
specimen page.

- `src/index.ts` — Worker entry point: routing, `GET`/`HEAD` only, the
  `/favicon.ico` → `/favicon.svg` alias, and path-traversal checks before
  anything is handed to the static assets binding.
- `src/render.ts` — streams the specimen page with a strict
  Content-Security-Policy (`script-src 'none'`) and other security headers.
- `src/flora.ts` — tiny streaming HTML tagged template that escapes
  interpolated values by default.
- `src/frameworks.ts` — the list of frameworks.
- `static/` — self-hosted stylesheets, fonts and images, served through
  [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
  (`env.ASSETS`). `run_worker_first` is enabled so every response gets the
  same `nosniff` header and traversal checks.

## Requirements

- Node.js 22+ and npm

## Usage

```sh
npm ci
npm run dev        # wrangler dev on http://localhost:8787/
```

Then open <http://localhost:8787/> and switch between stylesheets via the
framework list (for example `/tufte.html`, `/sakura.html`, or `/marx.html`).

> [!NOTE]
> If your local Wrangler's `workerd` binary is older than the
> `compatibility_date` in `wrangler.jsonc`, run
> `npx wrangler dev --compatibility-date <supported-date>` for local testing.

## Checks & tests

```sh
npm run typecheck         # tsc --noEmit
npm test                  # Vitest inside the Workers runtime (@cloudflare/vitest-pool-workers)
npm run deploy:dry-run    # bundle + validate without uploading
npm run cf-typegen        # regenerate worker-configuration.d.ts after editing wrangler.jsonc
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, `wrangler types --check`,
typecheck, tests and `wrangler deploy --dry-run` on every push and pull request.

## Deploy

```sh
npx wrangler login
npm run deploy
```

The Worker is published on `workers.dev` with Workers Logs and Traces enabled
(see `wrangler.jsonc`). It needs no secrets.

## Adding a framework

Add an entry in alphabetical order in
[`src/frameworks.ts`](./src/frameworks.ts), and place any self-hosted stylesheet
under [`static/styles/`](./static/styles/). The tests check that every local
stylesheet referenced there exists.
