# NextZen Bazar — Project Overview

> Status: **PLANNING — decisions confirmed (§12), nothing built yet.** Next: Step 1 on owner's "go".
> Prepared: 2026-11-24

---

## 1. WHAT are we building?

**NextZen Bazar** is one Indian "super-app": a **website + Android/iOS app** where a customer, using **one account and one wallet**, can:

| Area            | What the customer does                                                              | Similar to                 |
| --------------- | ----------------------------------------------------------------------------------- | -------------------------- |
| Shop            | Buy products from many sellers (toys, clothes, gym, stationery, electronics, home…) | Flipkart / Amazon / Meesho |
| Home services   | Book a plumber, electrician, painter, carpenter, cleaner, AC repair                 | Urban Company              |
| Healthcare      | Book doctors, video consult, order medicines (with prescription), lab tests at home | Practo / Tata 1mg          |
| Real estate     | Rent / buy / sell rooms, flats, houses, land; contact owners                        | MagicBricks / 99acres      |
| Vehicle rental  | Rent cars and bikes by the hour/day                                                 | Zoomcar / Royal Brothers   |
| Travel          | Train, bus, flight, hotel, movies, holiday packages                                 | MakeMyTrip / redBus        |
| Govt documents  | Get help with PAN, passport, voter ID, DL, Aadhaar appointments                     | Assisted-service centres   |
| Plants & garden | Buy plants, pots, soil, tools; book a gardener                                      | Ugaoo                      |

Plus, for everyone:

- **NextZen Assistant** — an AI chatbot (Hindi / English / Hinglish) on web, app and **WhatsApp** that can search products, track orders, book services and hand over to a human.
- **Vendor / provider / agent dashboards** — sellers and service people manage their work.
- **Admin panel** — the business team controls everything (users, KYC, catalogue, payouts, AI settings, integrations).

**Four kinds of users:** Customer · Vendor (sells products) · Service provider (does jobs) · Agent (processes govt/travel requests). Plus internal Support and Admin.

---

## 2. WHY build it this way?

**Business reasons**

1. **One account, one wallet, many needs** → a customer who buys a shirt can later book a plumber without signing up again. That cross-selling is the main advantage over single-purpose apps.
2. **Bharat-first**: Hindi + English, WhatsApp-first communication, COD, UPI. Tier-2/3 towns are underserved by the big apps for services.
3. **Commission revenue from many streams**: product commission, service-booking fees, listing fees (real estate), convenience fees (travel/govt), ads/banners, featured listings.
4. **AI lowers running cost**: the chatbot handles routine "where is my order" questions; AI writes product descriptions for small sellers.

**Technical reasons for the chosen design**

| Decision                                                  | Why                                                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **One backend for web + app**                             | Build each feature once; same rules, prices and data everywhere.                                                                      |
| **Monorepo (Turborepo)**                                  | Web, app and API share types, validation and translations → fewer bugs.                                                               |
| **Modular monolith (NestJS), not microservices**          | One developer team can run it. Each module is self-contained, so it can be split into a separate service later if it grows.           |
| **PostgreSQL + pgvector**                                 | One database for business data _and_ AI search, instead of two systems.                                                               |
| **Every outside service behind an "adapter" with a mock** | We can build and test the whole platform _before_ getting Razorpay / WhatsApp / IRCTC approvals. Swap mock → real by changing config. |
| **AI Gateway**                                            | No lock-in to one AI company. If Claude is down, fall back to OpenAI/Gemini automatically; control cost from admin.                   |

**Honest caution:** Each module here is a whole company elsewhere. The code can be built; the _business_ (sellers, providers, licences, delivery, support staff) is the hard part. Recommendation: **launch Shop + Home Services in one city first**, then switch on other modules one at a time. The code will have all modules; the admin can enable/disable each.

---

## 3. WHO is it for?

| User             | Main screens                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| Customer         | Home, search, product/service pages, cart, checkout, My Orders & Bookings, wallet, chat, assistant |
| Vendor           | Products, stock, orders, returns, payouts, AI description/video tools                              |
| Service provider | Job requests, schedule, live status, earnings                                                      |
| Agent            | Govt/travel application queue, document review, status updates                                     |
| Support          | Tickets, live chat takeover, chatbot handoffs                                                      |
| Admin            | Everything + KYC approvals, commissions, banners, coupons, analytics, AI & integration settings    |

---

## 4. WHEN — timeline (realistic)

Pace assumption: ~1 roadmap step per working session, each step tested before moving on.

| Phase                       | Steps | What you can see at the end                                             | Est. time             |
| --------------------------- | ----- | ----------------------------------------------------------------------- | --------------------- |
| A. Foundation               | 1–8   | Login with OTP on web + app, roles working                              | 2 weeks               |
| B. Core                     | 9–14  | Addresses, wallet, notifications, tickets, "My Orders" page             | 1.5 weeks             |
| C. AI Gateway               | 15–17 | Admin can add AI keys, test models, see costs                           | 1 week                |
| D. Marketplace              | 18–25 | **Full shopping flow**: browse → cart → pay → invoice → ship → return   | 3 weeks               |
| E. Communication            | 26–29 | SMS, email, WhatsApp, push, live chat                                   | 1.5 weeks             |
| F. Chatbot                  | 30–32 | NextZen Assistant on web/app/WhatsApp                                   | 1.5 weeks             |
| ★ **Milestone 1**           | —     | **Marketplace MVP ready for a pilot**                                   | **~10–11 weeks**      |
| G. Services                 | 33–42 | Home services, healthcare, real estate, rental, travel, govt, gardening | 6–7 weeks             |
| H. Admin & AI               | 43–46 | Full admin panel, smart search, AI product tools                        | 2.5 weeks             |
| I. Mobile, security, launch | 47–50 | All app screens, tests, CI, deployment, store builds                    | 4 weeks               |
| ★ **Milestone 2**           | —     | **Full platform**                                                       | **~5–6 months total** |

**Run in parallel (outside code, start early — these take weeks/months):** company/GST registration, Razorpay KYC, Meta Business verification for WhatsApp, Apple/Google developer accounts, domain, and any licences from §9.

---

## 5. WHERE — environments & hosting

| Stage             | Where                                                                          | Cost                  |
| ----------------- | ------------------------------------------------------------------------------ | --------------------- |
| Development (now) | Your PC, everything in Docker                                                  | ₹0                    |
| Pilot             | 1 VPS/cloud VM (API + DB + Redis) + Vercel/Cloudflare for web + object storage | ~₹3,000–8,000 / month |
| Scale             | Managed Postgres, managed Redis, container hosting with autoscale, CDN         | grows with traffic    |

**Local ports chosen to avoid clashing with your other projects:**
web `3050` · api `4050` · Postgres `5450` · Redis `6390` · S3 storage (SeaweedFS) `9050/9051` · Mailpit (test inbox) `8050`

**Usage-based costs (approx., verify at signup):** Razorpay ~2% per payment · SMS OTP ~₹0.15–0.25 each · WhatsApp ~₹0.12 per utility message, ~₹0.80 per marketing message · AI APIs pay-per-use (capped from admin) · Apple developer $99/yr · Google Play $25 once · domain ~₹800/yr.

---

## 6. HOW — architecture

```
          ┌──────────────┐   ┌───────────────────┐   ┌──────────────────┐
Customers │  Website     │   │  Mobile app       │   │  WhatsApp        │
Vendors → │  Next.js     │   │  React Native     │   │  (Cloud API)     │
Admins    │  (SEO, PWA)  │   │  (Expo) And+iOS   │   │                  │
          └──────┬───────┘   └────────┬──────────┘   └────────┬─────────┘
                 │  HTTPS REST /v1 + WebSocket (chat, live status)│ webhook
                 └──────────────┬─────┴─────────────────────────┘
                     ┌──────────▼───────────────────────────────┐
                     │          API  (NestJS, one codebase)     │
                     │  auth · users · catalog · cart · orders  │
                     │  bookings · services · health · property │
                     │  rental · travel · govt · wallet · chat  │
                     │  notifications · admin · AI GATEWAY      │
                     │  ── adapters (mock | real) ──────────────│
                     └──┬─────────┬──────────┬──────────┬───────┘
                        │         │          │          │
                 ┌──────▼──┐ ┌────▼────┐ ┌───▼─────┐ ┌──▼──────────────────┐
                 │Postgres │ │ Redis   │ │ S3 /    │ │ Outside services:   │
                 │+pgvector│ │ cache,  │ │ S3 obj. │ │ Razorpay, MSG91,    │
                 │(Prisma) │ │ queues  │ │ files   │ │ Gmail/SMTP, FCM,    │
                 └─────────┘ │(BullMQ) │ └─────────┘ │ Google Maps, Daily, │
                             └─────────┘             │ Shiprocket, Claude, │
                                                     │ OpenAI, Grok, Gemini│
                                                     │ travel/pharma APIs  │
                                                     └─────────────────────┘
```

**Key design rules**

- **Shop orders and service bookings have their own tables** (`orders`, `bookings`) because their steps differ (stock and packing vs. a worker and a time slot). Both use the same payment method, payment status and commission fields, so payments and payouts can treat them alike, and the customer switches between them on one screen.
- **Partner accounts are one ledger** (`ledger_entries`): commission, coupon money, returns and payments are lines that are only ever added, and the balance is their sum. A return is settled by the shop in cash and closed with the customer’s code, so no customer money is stored by us.
- **Money in paise (integers)**, never decimals. **Times stored in UTC, shown in IST.**
- **Ledger-based wallet** — balance is calculated from transactions, never edited directly.
- **Webhooks are idempotent** — each incoming payment/WhatsApp event is stored once and processed once.
- **Background jobs (BullMQ)** for SMS/email/WhatsApp, invoices, AI jobs, payouts — so the app never waits on slow services.
- **Feature flags per module** — admin turns modules on/off per city.
- **Secrets only in `.env` or encrypted admin settings** (AES-256-GCM); never in code.

### Tech stack

| Layer   | Choice                                                                               |
| ------- | ------------------------------------------------------------------------------------ |
| Web     | Next.js (App Router), TypeScript, Tailwind, shadcn/ui, PWA                           |
| Mobile  | React Native + Expo (EAS cloud builds — iOS build works from Windows, no Mac needed) |
| API     | NestJS, REST `/v1` + WebSocket (Socket.IO), OpenAPI/Swagger docs                     |
| Shared  | zod validation, typed API client, i18n (Hindi/English), design tokens                |
| Data    | PostgreSQL 16 + pgvector, Prisma ORM, Redis, BullMQ                                  |
| Files   | S3-compatible (SeaweedFS locally; Cloudflare R2 / AWS S3 later), ClamAV virus scan   |
| Auth    | Phone OTP + Google, JWT (15 min) + refresh token (30 days, rotated), RBAC            |
| DevOps  | Docker Compose, GitHub Actions CI, seed data                                         |
| Testing | Vitest/Jest (unit), Supertest (API), Playwright (web), Maestro (mobile)              |

---

## 7. Folder structure

```
nextzen-bazar/
├─ apps/
│  ├─ web/                    Next.js — customer site + vendor/provider/admin dashboards
│  │  ├─ app/(shop)/          home, category, product, cart, checkout
│  │  ├─ app/(services)/      home-services, health, property, rental, travel, govt, garden
│  │  ├─ app/account/         orders, bookings, wallet, addresses, chat
│  │  ├─ app/vendor/          vendor dashboard
│  │  ├─ app/provider/        service-provider dashboard
│  │  ├─ app/agent/           agent queue
│  │  ├─ app/admin/           admin panel
│  │  └─ app/(legal)/         terms, privacy, refund, disclaimer
│  ├─ mobile/                 Expo app (same modules, tab navigation)
│  └─ api/                    NestJS
│     ├─ prisma/              schema.prisma, migrations, seed
│     └─ src/
│        ├─ common/           guards, filters, pipes, crypto, audit, pagination
│        ├─ modules/          auth, users, rbac, addresses, wallet, notifications,
│        │                    files, catalog, cart, orders, payments, shipping,
│        │                    home-services, health, property, rental, travel,
│        │                    govt, garden, chat, chatbot, support, admin, search
│        ├─ ai/               gateway + providers/{claude,openai,grok,gemini,compat,video,mock}
│        └─ integrations/     razorpay, whatsapp, msg91, twilio, gmail, smtp, fcm,
│                             maps, daily, shiprocket, travel-partners, pharmacy…
│                             (each = interface + mock + real)
├─ packages/
│  ├─ shared/                 types, zod schemas, API client, constants
│  ├─ i18n/                   en.json, hi.json (+ more languages later)
│  ├─ ui-tokens/              colours, spacing, typography (web + mobile)
│  └─ config/                 eslint, tsconfig, prettier presets
├─ docs/                      this overview, approvals checklist, API notes
├─ docker-compose.yml         postgres, redis, s3 (seaweedfs), mailpit
├─ .env.example
├─ turbo.json · pnpm-workspace.yaml
└─ .github/workflows/ci.yml
```

---

## 8. Database — main tables (≈90)

Full Prisma schema is written in Step 3 (core) and grows with each module.

| Group                      | Tables                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Identity & access**      | users, user_identities (phone/google), refresh_tokens, devices (push tokens), roles, permissions, role_permissions, user_roles, consents, kyc_documents, audit_logs                                                                                                                                          |
| **Partners**               | vendors, vendor_staff, service_providers, provider_skills, provider_availability, provider_service_areas, agents, bank_accounts (encrypted)                                                                                                                                                                  |
| **Core**                   | addresses, cities, serviceable_areas, files, wallets, wallet_transactions, loyalty_ledger, referrals, notifications, notification_templates, notification_preferences, support_tickets, ticket_messages, banners, coupons, coupon_redemptions, feature_flags, app_settings, integration_settings (encrypted) |
| **Unified commerce**       | orders (module = product/service/health/rental/travel/govt/property), order_items, order_status_events, payments, refunds, invoices (GST), commissions, payouts, payout_items, webhook_events, outbox_events                                                                                                 |
| **Marketplace**            | categories, brands, products, product_variants, product_images, product_attributes, inventory, inventory_movements, carts, cart_items, wishlists, reviews, review_media, returns, shipments, shipment_events                                                                                                 |
| **Home services & garden** | service_categories, services, service_packages, bookings, booking_slots, booking_assignments, booking_status_events, job_photos, ratings                                                                                                                                                                     |
| **Healthcare**             | doctors, clinics, doctor_schedules, appointments, consultations (video room), prescriptions, prescription_items, lab_tests, lab_packages, lab_bookings, health_records, reminders _(medicines = products with `rx_required`)_                                                                                |
| **Real estate**            | properties, property_media, property_amenities, property_enquiries, site_visits, saved_properties, property_verifications                                                                                                                                                                                    |
| **Vehicle rental**         | vehicles, vehicle_media, vehicle_blocks (calendar), rentals, rental_deposits, vehicle_inspections                                                                                                                                                                                                            |
| **Travel**                 | travel_bookings, travel_passengers, travel_segments, holiday_packages, travel_search_cache                                                                                                                                                                                                                   |
| **Govt services**          | govt_services (fee, docs needed), govt_applications, govt_application_documents, govt_application_events                                                                                                                                                                                                     |
| **Chat**                   | conversations, conversation_participants, messages, message_attachments, message_reads                                                                                                                                                                                                                       |
| **AI**                     | ai_providers (encrypted keys), ai_models, ai_task_routes (task → model + fallbacks), ai_limits, ai_usage_logs (tokens, cost), ai_prompt_logs (PII-masked), ai_generation_jobs (image/video), kb_documents, kb_chunks (vector), product_embeddings, chatbot_sessions, chatbot_feedback                        |

---

## 9. Reality check — approvals needed before going LIVE

The code will work end-to-end with **mock** partners. To take real money / real bookings you need:

| Module           | What's needed in real life                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Business (all)   | Registered company/LLP, **GST registration**, current bank account, e-commerce rules compliance (grievance officer, seller details shown)                                                                                                                                                  |
| Payments         | **Razorpay** account + business KYC; Route/payouts activation for vendor payouts                                                                                                                                                                                                           |
| WhatsApp         | **Meta Business verification**, WhatsApp Business number, each message template approved by Meta                                                                                                                                                                                           |
| SMS              | DLT registration (TRAI) — sender ID + templates; MSG91/Twilio account                                                                                                                                                                                                                      |
| Email            | Gmail API OAuth consent screen (or SMTP), SPF/DKIM on your domain                                                                                                                                                                                                                          |
| Pharmacy         | **Drug licence (Form 20/21)**, registered pharmacist; or tie-up with a licensed partner (e.g. 1mg/Netmeds/PharmEasy B2B)                                                                                                                                                                   |
| Doctors          | Doctors must be registered medical practitioners; follow **Telemedicine Practice Guidelines 2020**                                                                                                                                                                                         |
| Lab tests        | Tie-up with NABL-accredited labs                                                                                                                                                                                                                                                           |
| Train            | **IRCTC authorised agent** (via a principal service provider)                                                                                                                                                                                                                              |
| Flights / hotels | Travel-API partner (GDS/consolidator such as TBO, Travelport, or similar); IATA if ticketing directly                                                                                                                                                                                      |
| Bus / movies     | Aggregator partner API agreements                                                                                                                                                                                                                                                          |
| Govt documents   | Can only be **assisted service** — agents apply on official portals (NSDL/UTIITSL for PAN, Passport Seva, etc.). Aadhaar biometric updates happen only at Aadhaar centres; we can book appointments/assist with online address update. Must clearly say "we are not a government website". |
| Real estate      | **RERA agent registration** in each state where you broker deals                                                                                                                                                                                                                           |
| Vehicle rental   | **Rent-a-cab / rent-a-motorcycle permit** (commercial plates) from state transport dept; insurance                                                                                                                                                                                         |
| Data protection  | **DPDP Act 2023 + DPDP Rules** — consent notices, purpose limits, data-deletion requests, breach reporting, encrypted KYC documents                                                                                                                                                        |
| App stores       | Apple Developer + Google Play accounts; health/finance apps get extra review                                                                                                                                                                                                               |

A detailed `docs/APPROVALS.md` with links will be written in Step 1.

---

## 10. Integrations (all pluggable: mock + real)

Payments: Razorpay (UPI, card, netbanking, wallets) + COD + internal wallet → later Cashfree/PhonePe/Stripe
Messaging: WhatsApp Cloud API · MSG91/Twilio SMS · Gmail API + SMTP · Firebase push · in-app chat (WebSocket)
Location & video: Google Maps · Daily/Zoom/Jitsi
Logistics: Shiprocket/Delhivery
AI: Claude · OpenAI · Grok · Gemini · any OpenAI-compatible (self-hosted) · video AI (Runway/Veo/Luma/Kling)
Reports: Google Sheets export
Partners: travel, pharmacy, lab, govt-service APIs (mock first)

**AI Gateway** gives one interface — `chat · stream · embed · vision · tools · moderate · generateVideo` — with per-task model choice, fallback order, retries, daily per-user limits, cost caps, usage/cost logs and PII-masked prompt logs, all managed from the admin panel.

---

## 11. Roadmap — 50 steps

Every step ends with: code in the repo, commands run, **tested**, and a one-line "next step". Nothing moves on until the step works.

### Software components, phase by phase (in short)

| Phase                                    | Software components built                                                                                                                                                        | What it means in plain words                                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Foundation** (1–8)                  | Monorepo, Docker services (Postgres, Redis, S3 storage, Mailpit), API skeleton, database schema, OTP/Google login, roles & permissions, shared packages, web shell, mobile shell | The "ground floor": the project skeleton, database, login and the empty web + app that everything else plugs into.                                   |
| **B. Core** (9–14)                       | File upload service, address + maps, wallet ledger, loyalty/referral, notification engine + job queue, support tickets, unified orders/bookings                                  | Common building blocks every module reuses — so a plumber booking and a shirt order share the same wallet, notifications and "My Orders" page.       |
| **C. AI Gateway** (15–17)                | One AI interface, adapters for Claude/OpenAI/Grok/Gemini/self-hosted, fallback + retry, cost/usage logs, admin AI settings                                                       | A single "AI switchboard": any feature asks for AI once, and the gateway picks the model, falls back if one fails, and keeps spending under the cap. |
| **D. Marketplace** (18–25)               | Catalogue, vendor onboarding/KYC, storefront, cart/wishlist/coupons, checkout, Razorpay, orders + GST invoice + returns, shipping                                                | The full online shop: seller lists a product → customer finds, pays → invoice → shipped → tracked → return/refund if needed.                         |
| **E. Communication** (26–29)             | SMS, email, WhatsApp, push notifications, real-time chat                                                                                                                         | Every way the platform talks to people: OTPs, order updates on WhatsApp, emails, phone alerts, and live chat with sellers/support.                   |
| **F. Chatbot** (30–32)                   | Knowledge base + vector search, NextZen Assistant with tools and guardrails, WhatsApp bot, human handoff                                                                         | The AI helper that answers in Hindi/English, finds products, tracks orders, books services, and passes to a human when needed.                       |
| **G. Service modules** (33–42)           | Partner dashboards, home services, healthcare, real estate, vehicle rental, travel, govt services, gardening                                                                     | The "services" side: each module reuses Core + payments + chat, and adds its own booking flow.                                                       |
| **H. Admin & intelligence** (43–46)      | Admin panel, commissions/payouts/analytics, smart search & recommendations, AI product tools                                                                                     | The control room for the business team, plus smarter search and AI tools that write listings and make promo videos.                                  |
| **I. Mobile, hardening, launch** (47–50) | All mobile screens, legal + consent + DPDP, security hardening, automated tests + CI, deployment & store builds                                                                  | Finishing: complete app, legal/safety, tests that run automatically, and putting it live on the web and app stores.                                  |

**A. Foundation**

1. Monorepo (Turborepo + pnpm), lint/format, Docker Compose (Postgres+pgvector, Redis, S3 storage, Mailpit), `.env.example`, `APPROVALS.md`
2. API skeleton: config, health check, logging, error format, Swagger at `/docs`, `/v1` versioning
3. Prisma schema — identity, RBAC, core tables; first migration + seed
4. Auth: phone OTP (mock SMS), JWT + refresh rotation, Google login
5. RBAC guards & permissions, audit log, rate limiting
6. Shared packages: zod schemas, typed API client, i18n (hi/en), design tokens
7. Web shell: Next.js + Tailwind + shadcn, layout, Hindi/English toggle, login screens
8. Mobile shell: Expo, navigation, login, shared tokens + i18n

**B. Core** 9. Secure file uploads (S3 storage, type/size check, ClamAV scan, signed URLs) 10. Addresses + Maps adapter (autocomplete, distance; mock + Google) 11. Wallet (ledger), loyalty points, referrals 12. Notifications engine (in-app + BullMQ queue) + templates 13. Support tickets 14. Unified orders/bookings model + "My Orders & Bookings" (web + app)

**C. AI Gateway** 15. Gateway interface + Claude / OpenAI / Grok / Gemini / OpenAI-compatible / mock adapters 16. Fallback, retry, streaming, usage + cost logging, PII masking, limits & caps 17. Admin AI settings (encrypted keys, enable/disable, task routing, test console)

**D. Marketplace** 18. Catalogue API: categories, brands, products, variants, inventory 19. Vendor onboarding + KYC + vendor product management 20. Storefront: home (search, banners, Shop/Services), category, product page, filters 21. Cart, wishlist, coupons 22. Checkout: address, COD, wallet 23. Razorpay adapter: orders, verification, webhooks, refunds 24. Order lifecycle, GST invoice PDF, returns & refunds, reviews 25. Shipping adapter (Shiprocket mock + real), tracking page

**E. Communication** 26. SMS (MSG91/Twilio) + Email (SMTP/Gmail API) with templates 27. WhatsApp Cloud API: OTP, templates, order updates, inbound webhook 28. Push notifications (FCM) + user notification preferences 29. Real-time chat: conversations, images/files, read receipts, support takeover

**F. Chatbot** 30. Knowledge base + RAG (pgvector): catalogue, FAQs, policies 31. NextZen Assistant: tool-calling, guardrails, confirm-before-action, web + app widget 32. WhatsApp bot, human handoff, thumbs up/down, unresolved-queries dashboard
— ★ **Milestone 1: Marketplace MVP pilot-ready**

**G. Service modules** 33. Vendor & provider dashboards (earnings, payouts, schedule) 34. Home services: catalogue, packages, slot booking 35. Home services: provider assignment, live status/tracking, ratings, payouts 36. Healthcare I: doctors, schedules, appointments, video consult 37. Healthcare II: medicines with prescription upload, lab tests + home collection, records, reminders 38. Real estate: listings, photos, filters, enquiries, site visits, owner dashboard, verified badge 39. Vehicle rental: availability calendar, deposit, licence KYC, pickup/return inspection 40. Travel: adapters + flows for train, bus, flight, hotel, movies, holiday packages (mock) 41. Govt services: application → documents → fee → agent queue → status tracking 42. Plants & gardening: catalogue + gardener / garden-cleaning booking

**H. Admin & intelligence** 43. Admin I: users, vendors, providers, KYC approvals, catalogue, listings, orders, bookings 44. Admin II: commissions, payouts, banners, coupons, analytics, integration settings, Sheets export 45. Smart search & recommendations (keyword + vector hybrid) 46. AI tools: photo → title/description/SEO, moderation, Hindi↔English, image/video generation, admin assistant

**I. Mobile, hardening, launch** 47. Mobile screens for all modules (done in sub-steps 47a–47h, one module each) 48. Legal pages, consent flows, DPDP data rights (export/delete), security hardening (CSP, CSRF, headers) 49. Test suites (unit, API, Playwright, mobile) + GitHub Actions CI 50. Deployment: API + web hosting, EAS Android/iOS builds, store listings, SEO/performance, monitoring & backups
— ★ **Milestone 2: Full platform**

---

## 12. Decisions (confirmed 2026-12-03)

| #   | Topic         | Decision                                                                                                                                                                                  |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Code delivery | Files written **directly into `C:\Users\ravi\nextzen-bazar`**, run and tested each step; short summary + test commands to owner                                                           |
| 2   | First launch  | **Bettiah and Motihari**, Bihar (decided 2026-12-31; was Patna). Scope: Shop + Home Services + NextZen Assistant first; other modules built but switched off                              |
| 3   | Spend         | **Local only (₹0)** until everything is tested; hosting decided after                                                                                                                     |
| 4   | Business      | Brand **NextZen Bazar** · Owner: **Ravi Kumar** (sole proprietor) · GSTIN: not yet · Support: **8851015209** · Logo: not yet — a temporary text logo + theme will be designed in Step 6/7 |
| 5   | Domain        | Not bought yet — buy after testing                                                                                                                                                        |
| 6   | Git           | Local git commits from Step 1; GitHub remote to be provided by owner; **no push without approval**                                                                                        |
| 7   | Nexora        | **Not related** — NextZen Bazar starts from scratch                                                                                                                                       |

**Notes on these decisions**

- **GST:** an online marketplace operator must register for GST (and collect TCS on seller sales) regardless of turnover. Not needed for local building/testing; needed **before the first real sale**.
- **Sole proprietor** is fine for Razorpay (PAN + bank account of the proprietor) and for app-store accounts; a company/LLP can be formed later.
- **Bihar:** Hindi is the default language for Bihar users; English toggle available.
