# NextZen Bazar

India super-app: multi-vendor marketplace + home services, healthcare, real estate, vehicle rental,
travel, govt-document help and gardening — one account, one wallet, one AI assistant
(Hindi / English / Hinglish). Website + Android/iOS app on one backend.

- **Plan:** [docs/00-OVERVIEW.md](docs/00-OVERVIEW.md) (what / why / when / how, 50-step roadmap)
- **Go-live approvals:** [docs/APPROVALS.md](docs/APPROVALS.md)
- **Hosting:** website on Vercel, API on a cPanel server: [docs/HOSTING.md](docs/HOSTING.md)
- **Status:** Home services (stage 2) are built: customers book at a fixed price and pick a time (`/services`, `/bookings`), workers join and take jobs (`/work`, `/provider`), staff check IDs, assign workers and set prices (`/admin/bookings`, `/admin/providers`, `/admin/services`); the customer's 4-digit code finishes a job. Shop stage 1 is built: vendors apply and are approved (`/sell`, `/vendor`, `/admin/vendors`), add products with photos, customers search, fill a cart and order with cash on delivery (`/shop`, `/cart`, `/orders`), delivery is confirmed with the customer's 4-digit code, commission and delivery charges are set in `/admin/shop`. Next stage: rides. Try it with made-up shops and workers: `pnpm --filter @nextzen/api db:demo`. Before that: Step 8 of 50 + admin console + trust pack A. Trust pack A: Dashboard (today's numbers in IST, staff without 2-step), Activity log, Pages (About, Privacy, Terms, Refund, Delivery, Cancellation — Hindi + English, starter drafts to review), Modules by city, Maintenance switch (bilingual message; staff keep working), Add staff by phone, 2-step verification (authenticator app + recovery codes; admin can reset), "Where you're logged in" with log out everywhere + new-login alert, profile edit (name, email, language). Brand: logo in `docs/brand/`, plum colours from the logo. Admin area on the website (`/admin`): Users (give/remove roles), Roles (Super Admin, Admin, Manager, Executive + your own custom roles with chosen permissions), Contact & social (phone, WhatsApp, email, Instagram, Facebook, YouTube, X, LinkedIn, Telegram, Pinterest, Threads, Google Maps, website + any other link), AI keys (Claude, OpenAI, Gemini, Grok, Groq, Mistral, DeepSeek, OpenRouter, Perplexity, any OpenAI-compatible — encrypted, last 4 only). Mobile app: `apps/mobile` (`pnpm --filter @nextzen/mobile start`) has the customer, shop and worker screens; online payment, admin and "add your shop" open the website. Set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SITE_URL` before a real build. Website: http://localhost:3050. Run API + web: `pnpm dev`. DB: `pnpm --filter @nextzen/api db:migrate | db:deploy | db:seed | db:studio`. Launch cities: Bettiah and Motihari.
- **Coupons, returns, accounts:** staff make coupons (`/admin/coupons`), customers return items from the order page, shops handle them at `/vendor/returns`. Shops and workers collect the cash themselves, so `/vendor/account`, `/provider/account` and `/admin/accounts` show who owes whom (commission, coupon money, payments). Payments to and from them are written down by staff.
- **Online payment:** customers pay for shop orders through Razorpay (`PAYMENT_PROVIDER=razorpay` and the three `RAZORPAY_*` values in `.env`; webhook address `<API_URL>/v1/payments/webhook`, events `payment.authorized`, `payment.captured`, `order.paid`, `refund.failed`). An unpaid order is kept 15 minutes. Cancelled, declined and returned orders are paid back by themselves; what fails waits at `/admin/refunds`. With `mock` payments are pretended in development and online payment is hidden in production.
- **Alerts:** customers, shops, workers and staff get a message for every step that matters to them, in the bell on the site (`/alerts`) and, if they turn it on, on the phone or computer also when the site is closed (Web Push, no account needed; the keys are made on first use). Code calls `AlertsService.add` in the same transaction as the change; the words are in `packages/i18n/src/locales/alerts.*.ts`. Needs https on the live site.
- **City directory:** public search of real shops and services in Bettiah and Motihari at `/city`. Load the data with `pnpm --filter @nextzen/api db:directory` (after `db:deploy`). Sources and licences: [apps/api/data/directory/NOTICE.md](apps/api/data/directory/NOTICE.md)

## Requirements

- Node.js 22+ · pnpm 10 (`corepack enable`) · Docker Desktop

## Quick start

```powershell
pnpm install
pnpm setup          # creates .env, starts Docker services, checks them
```

`pnpm setup` = `.env` from `.env.example` → `docker compose up` → health checks.

## Local services

| Service                | URL / port                                      | Login                          |
| ---------------------- | ----------------------------------------------- | ------------------------------ |
| Postgres 16 + pgvector | `localhost:5450` (db `nextzen`, `nextzen_test`) | nextzen / nextzen_local        |
| Redis 7                | `localhost:6390`                                | password `nextzen_local`       |
| S3 storage (SeaweedFS) | http://localhost:9050 · browser :9051           | nextzen / nextzen_local_secret |
| Mailpit (test inbox)   | http://localhost:8050 · SMTP `localhost:1050`   | —                              |
| Web (from Step 7)      | http://localhost:3050                           |                                |
| API (from Step 2)      | http://localhost:4050                           |                                |

These passwords are for local development only.

## Scripts

| Command                                      | What it does                                   |
| -------------------------------------------- | ---------------------------------------------- |
| `pnpm services:up`                           | Start Postgres, Redis, S3, Mailpit             |
| `pnpm services:check`                        | Verify every service + extensions + buckets    |
| `pnpm services:down`                         | Stop services (data is kept in Docker volumes) |
| `pnpm build`                                 | Build all packages/apps (Turborepo)            |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Quality checks                                 |
| `pnpm format`                                | Format code with Prettier                      |

## Structure

```
apps/        web (Next.js) · mobile (Expo) · api (NestJS)   ← added in Steps 2, 7, 8
packages/    shared (types, constants, money) · config (tsconfig, eslint)
infra/       postgres init (extensions, test DB)
scripts/     setup + health checks
docs/        overview, approvals
```

## Integrations

Every outside service (Razorpay, WhatsApp, SMS, email, maps, video, shipping, AI providers,
travel/pharmacy/govt partners) runs in **mock** mode by default — see `.env.example`.
Switch a provider to its real implementation by setting its `*_PROVIDER` variable and keys.
