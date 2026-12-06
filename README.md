# NextZen Bazar

India super-app: multi-vendor marketplace + home services, healthcare, real estate, vehicle rental,
travel, govt-document help and gardening — one account, one wallet, one AI assistant
(Hindi / English / Hinglish). Website + Android/iOS app on one backend.

- **Plan:** [docs/00-OVERVIEW.md](docs/00-OVERVIEW.md) (what / why / when / how, 50-step roadmap)
- **Go-live approvals:** [docs/APPROVALS.md](docs/APPROVALS.md)
- **Status:** Step 8 of 50 — mobile app `apps/mobile` (Expo SDK 58 + expo-router): Home and Account tabs, phone OTP login (mock code 123456), Google test login, Hindi/English toggle, light/dark from the phone, login kept in encrypted SecureStore. Run: `pnpm --filter @nextzen/mobile start` (Expo Go on the same Wi-Fi; the app finds the API on your computer at port 4050), `... web` for a browser preview, `... bundle:check` to verify the Android bundle. Website: `apps/web` on http://localhost:3050. Run API + web: `pnpm dev`. DB commands: `pnpm --filter @nextzen/api db:migrate | db:deploy | db:seed | db:studio`. Pilot: Bihar (Shop + Home Services).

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
