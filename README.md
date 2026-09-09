# Spartan Developers

Responsive webpage for **Spartan Developers**, a fictional San José State University student organization.

## Live site

- **HTTPS deployment:** [https://spartan-developers.luck-twig.workers.dev](https://spartan-developers.luck-twig.workers.dev)
- Hosted on Cloudflare Workers with automatic TLS/SSL on `workers.dev` DNS
- Form posts write to Cloudflare D1 through secured API routes

> Temporary preview deployments expire unless claimed into a Cloudflare account within 60 minutes of deploy. Re-run `npm run deploy:temporary` if needed, then open the printed Claim URL.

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
npm install
npm run dev
```

Open [http://127.0.0.1:43125](http://127.0.0.1:43125). In Vite dev mode, form APIs use an in-memory local stand-in.

### Full stack (Worker + D1 locally)

```bash
npm run build
npx wrangler d1 migrations apply spartan-developers-db --local
npx wrangler dev --local --port 43126
```

## Deploy (Cloudflare)

Unauthenticated temporary preview:

```bash
npm run deploy:temporary
```

Create / migrate the database (after a temporary account exists):

```bash
npx wrangler d1 create spartan-developers-db --update-config --binding DB --temporary
npx wrangler d1 migrations apply spartan-developers-db --remote --temporary
npm run deploy:temporary
```

Claim the preview from the Claim URL printed by Wrangler, then attach a custom domain in the Cloudflare dashboard for permanent DNS.

Authenticated production deploy:

```bash
npx wrangler login
npm run deploy
```

## Security model

| Layer | What we use |
| --- | --- |
| Transport | Cloudflare HTTPS / TLS certificates on `workers.dev` (or your custom domain) |
| DNS / edge | Cloudflare Workers routing and CDN |
| Browser → API | Same-origin `POST` only, JSON validation, rate limits |
| Data access | Worker-only D1 binding (no public DB credentials in the client) |
| Postgres RLS | `database/postgres-rls.sql` — anon/authenticated may `INSERT` only; no `SELECT` |

## Stack

- HTML + CSS + vanilla JavaScript
- Vite for frontend builds
- Cloudflare Workers + D1 for HTTPS hosting and persistence
