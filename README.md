# Spartan Developers

Responsive webpage for **Spartan Developers**, a fictional San José State University student organization.

## Live site

[https://spartan-developers.luck-twig.workers.dev](https://spartan-developers.luck-twig.workers.dev), on Cloudflare Workers.

This is a lasting deployment, not a temporary preview. On 2026-12-24 it served the same page as this code builds. The forms on the live site were not submitted in that check.

## Features

- Sticky accessible navbar with mobile menu
- Hero, About, Programs, Events, Join, Newsletter, and Contact sections
- Working backend endpoints:
  - `POST /api/newsletter`
  - `POST /api/join`
  - `POST /api/contact`
- Input validation, rate limiting, hashed IP storage, and security headers (HSTS, CSP, frame denial, nosniff)
- Insert-only access model (visitors cannot read other submissions)
- Responsive desktop / tablet / mobile layouts

## Local development

```bash
npm ci
npm run dev
```

Open [http://127.0.0.1:43125](http://127.0.0.1:43125). In Vite dev mode, form APIs use an in-memory local stand-in.

### Full stack (Worker + D1 locally)

```bash
npm run build
npx wrangler d1 migrations apply spartan-developers-db --local
npx wrangler dev --local --port 43126
```

## Test

```bash
npm test
```

The tests run the Worker in Node (22.13 or newer) against a real SQLite database built from `migrations/`. They need no Cloudflare account.

## Deploy (Cloudflare)

Needs access to the Cloudflare account that owns the site:

```bash
npx wrangler login
npx wrangler d1 migrations apply spartan-developers-db --remote   # only after adding a migration
npm run deploy
```

To deploy your own copy, first run `npx wrangler d1 create spartan-developers-db` and put the new `database_id` in `wrangler.jsonc`.

`npm run deploy:temporary` makes a throwaway preview without an account. It expires in 60 minutes unless you open the printed Claim URL.

## Security model

| Layer | What we use |
| --- | --- |
| Transport | Cloudflare HTTPS / TLS certificates on `workers.dev` (or your custom domain) |
| DNS / edge | Cloudflare Workers routing and CDN |
| Browser → API | Same-origin `POST` only, JSON validation, rate limits |
| Data access | Worker-only D1 binding (no public DB credentials in the client) |
| Postgres RLS | `database/postgres-rls.sql` — anon/authenticated may `INSERT` only; no `SELECT` |

### Limits

- Rate limits are kept in each Worker instance's memory (8 posts a minute per form and address), so they slow abuse but do not stop it.
- IP addresses are stored as plain SHA-256 hashes. Someone with the database could work them back out.
- There is no page for reading submissions, no email is sent, and there is no unsubscribe link, although the page mentions one. Use `npx wrangler d1 execute` to read the tables.
- The Postgres file is an alternative that the site does not use.

## Stack

- HTML + CSS + vanilla JavaScript
- Vite for frontend builds
- Cloudflare Workers + D1 for HTTPS hosting and persistence

## License

[MIT](LICENSE)
