# Project Progress & Developer Tracker

> **Purpose:** Single source of truth for all 3 developers working in this monorepo — tracks what is done, who owns what, active technical decisions, and what comes next.
> **Rule:** Update the checklist and **Activity Log** at the end of every completed task or merged PR.

---

## 1. Current Status Snapshot

- **Project:** Hyperlocal Home Services Marketplace (Chhattisgarh — Bilaspur v1 Pilot)
- **Current Stage:** `Phase 1–6 MVP Codebase Scaffolded & Verified (Ready for Cloud DB & E2E Testing)`
- **Reference Spec:** [BLUEPRINT.md](./BLUEPRINT.md)
- **Active Blockers / Pending Decisions:**
  - [x] Mobile stack finalized: **React Native (Expo + TypeScript + Expo Router)**
  - [x] Database & Storage finalized: **PostgreSQL + PostGIS (Prisma)** & **Cloudflare R2**
  - [x] Backend stack finalized: **Node.js + TypeScript + Express + Zod + Socket.IO + Redis/BullMQ**
  - [x] Local Dev Constraint: **4 GB RAM PCs — No Docker / No Android Emulator** (Cloud DB/Redis + physical phone via Expo Go)
  - [ ] Confirm OTP strategy for dev/pilot: `Mock OTP + JWT` first vs `MSG91 / 2Factor`
  - [ ] Add all 3 developer names/handles in Section 2

---

## 2. Team Model — 3 Peer Full-Stack Developers

All 3 developers work at the **same level** across `backend/`, `admin/`, `customer-app/`, and `provider-app/` (no rigid silos — anyone can pick any open task).

*(Add names / GitHub handles once ready)*
- **Dev 1:** `TBD`
- **Dev 2:** `TBD`
- **Dev 3:** `TBD`

### How 3 Peer Devs Collaborate Without Conflicts
1. **Claim a task before coding:** Mark the checklist item with `(@your-name)` or list it in the **Active Tasks** table below before branching so two devs don't build the same feature.
2. **Never push directly to `main`:** Always create a short-lived branch `feat/<area>-<short-task>` (e.g., `feat/auth-otp`, `feat/booking-matching`).
3. **1 Peer Review before merge:** At least 1 other dev reviews changes (especially DB schemas, `/api/v1` routes, or Socket.IO events).
4. **Contract-first shared changes:** If your task changes a Prisma model, API payload, or Socket event, update the schema/contract first and notify the team.
5. **Rebase & update `PROGRESS.md`:** Pull latest `main`, update checklist + **Activity Log** at the bottom, then merge.

### Active Tasks Board (Claim Here)

| Task / Feature | Claimed By | Branch | Status |
|---|---|---|---|
| Connect Neon/Supabase `DATABASE_URL` + run `prisma:push` & `prisma:seed` | *AI / Lead* | *main* | **Done** |
| Wire Upstash Redis + Cloudflare R2 + Razorpay test keys | *TBD* | *feat/infra-keys* | *Open* |
| End-to-end integration test on physical phone via Expo Go | *TBD* | *feat/e2e-pilot-qa* | *Open* |

---

## 3. MVP Milestone Checklist (v1 Bilaspur Pilot)

### Phase 0 — Setup & Contracts
- [x] Initial business & technical blueprint documented (`BLUEPRINT.md`)
- [x] Pre-development gaps & v1 MVP cuts identified (`BLUEPRINT.md` Section 16)
- [x] Tracking & progress file created (`PROGRESS.md`)
- [x] Finalize stack decisions (Expo + TypeScript, PostgreSQL/PostGIS + Prisma, Cloudflare R2, Express + TS + Redis/BullMQ)
- [x] Initialize monorepo structure (`backend/`, `admin/`, `customer-app/`, `provider-app/`, `packages/shared/`)
- [x] Lock `schema.prisma` & shared TypeScript contracts (`packages/shared/`)

### Phase 1 — Backend Foundation
- [x] Express + TypeScript + Prisma schema + optional Redis/BullMQ setup
- [x] Auth module (OTP login, JWT access/refresh, RBAC middleware)
- [x] `service_zones` (Bilaspur cluster), `categories`, `services` CRUD + `prisma/seed.ts`
- [x] `audit_logs` & centralized Zod error handler / validation
- [x] Connect live Neon/Supabase PostgreSQL & run `prisma:push` + `prisma:seed`

### Phase 2 — Provider Onboarding & Availability
- [x] Provider registration + Cloudflare R2 private pre-signed URL document upload (with mock fallback)
- [x] Admin provider verification (`VERIFIED` / `REJECTED`)
- [x] Geo coordinates (`latitude`/`longitude` indexed) + Haversine/PostGIS matching filter
- [x] Online/offline toggle & scheduled availability slots
- [ ] Enable PostGIS `GIST` index migration on live Postgres if switching to polygon geofences

### Phase 3 — Booking & Matching Engine (Core)
- [x] Instant booking + batch offer dispatch (`booking_offers` with BullMQ/dev timer expiry)
- [x] Atomic booking acceptance (`SELECT ... FOR UPDATE` in `prisma.$transaction`)
- [x] Scheduled booking + travel-buffer overlap check (`SCHEDULED_BUFFER_MINUTES`)
- [x] Server-enforced Booking State Machine (`BOOKING_TRANSITIONS`) + `booking_events` timeline
- [x] 4-digit Start OTP verification (`ARRIVED` → `IN_PROGRESS`)
- [x] Socket.IO live booking updates + en-route location streaming
- [ ] Expo Push / FCM notification delivery hookup with live device tokens

### Phase 4 — Pricing, Cash Ledger & Payments
- [x] Fixed-price checkout + quotation / 1-tap extra-work estimate approval flow
- [x] Commission calculation & `providers.ledgerBalancePaise` (cash commission cap enforcement)
- [x] Razorpay order creation, signature verification, and idempotent raw-body webhook
- [x] Cancellation fee & refund state handling

### Phase 5 — Admin Web Dashboard (`admin/`)
- [x] Admin auth & overview metrics
- [x] Provider KYC verification queue (with R2 signed URL inspection)
- [x] Zones, categories, services & commission config
- [x] Live bookings monitor + manual dispatch override (for unassigned jobs)
- [x] Commission ledger / payout balances & complaint resolution / audit logs

### Phase 6 — Customer & Provider Mobile Apps
- [x] **Customer App (`customer-app/`):** Auth, Home/Categories, Instant & Scheduled booking, Extra-work approval, Live tracking & Start OTP display, Cash/Online flow, Reviews
- [x] **Provider App (`provider-app/`):** KYC onboarding, Bilingual EN/HI UI, Incoming job offer cards, Accept/Reject, Navigation link, Start OTP entry, Extra-work estimate, Cash ledger & earnings
- [ ] Live device QA with Expo Go + Razorpay mobile checkout SDK integration

### Phase 7 — Testing & Bilaspur Pilot Launch
- [x] Backend unit tests (`vitest`: 16/16 passing for state machine, commission/ledger, validators)
- [ ] Integration / E2E tests against live Postgres (atomic matching race condition, double-booking, webhook idempotency)
- [ ] Onboard 20–30 verified providers in Bilaspur across 5–6 core categories
- [ ] Controlled pilot launch & day-1 metrics verification

---

## 4. Technical Decisions Log

| Date | Decision | Status | Notes |
|---|---|---|---|
| 2026-12-12 | Modular Monolith (`Node + TypeScript + Express + Zod`) | **Locked** | Shared TS types across 3 peer devs; Socket.IO + BullMQ/Redis |
| 2026-12-12 | Database (`PostgreSQL + PostGIS + Prisma`) | **Locked** | ACID transactions, `SELECT FOR UPDATE`, ledger safety, PostGIS geo |
| 2026-12-12 | Object Storage (`Cloudflare R2`) | **Locked** | Zero egress cost, S3 pre-signed URLs for private KYC docs |
| 2026-12-12 | Mobile Apps (`React Native Expo + TypeScript`) | **Locked** | Faster builds/testing for 3 devs; Expo Push + FCM |
| 2026-12-12 | Admin Dashboard (`React + Vite + TypeScript + Tailwind`) | **Locked** | Fast internal ops console |
| 2026-12-12 | Cloud Dev Infra (**Neon/Supabase + Upstash Redis + Expo Go**) | **Locked** | 4 GB RAM PC constraint: no local Docker or Android Studio Emulator |
| 2026-12-12 | Bilaspur-first city rollout via `service_zones` | Proposed | Enable categories/cities per supply readiness |
| 2026-12-12 | Cash commission cap via `ledger_balance` | Proposed | Prevents cash commission default before payouts |
| 2026-12-12 | Paid inspection + 1-tap estimate for v1 | Proposed | Simpler than multi-provider blind bidding |

---

## 5. Activity Log

| Date | Who | What Was Done | Next Step |
|---|---|---|---|
| 2026-12-12 | AI / Lead | Reviewed initial blueprint, added critical fixes to `BLUEPRINT.md`, created `PROGRESS.md` | Confirm remaining project clarifications & dev stack choices |
| 2026-12-12 | AI / Lead | Updated `PROGRESS.md` for 3 peer devs; locked final stack (Postgres/PostGIS + Prisma, Cloudflare R2, Express/TS, Expo) in `BLUEPRINT.md` & `PROGRESS.md` | Initialize monorepo scaffold & `schema.prisma` |
| 2026-12-12 | AI Swarm (4 Builders) | Built full MVP codebase (`packages/shared`, `backend`, `admin`, `customer-app`, `provider-app`) + `README.md`; verified all TS builds, Vite production build, and 16/16 backend unit tests | Set `backend/.env` with Neon/Supabase `DATABASE_URL`, run `prisma:push` + `prisma:seed`, and run E2E tests |
| 2026-12-12 | AI / Lead + User | Configured Cloudflare R2 & Supabase Mumbai Session Pooler in `backend/.env`; pushed Prisma schema and seeded Bilaspur data (`6` categories, admin, 2 providers, 1 customer) | Test live API flows (`admin` + `customer-app` + `provider-app` via Expo Go) |
| 2026-12-12 | AI / Lead | Upgraded `customer-app` & `provider-app` to **Expo SDK 58** (`expo ~58.1.3`) for Expo Go `58.0.5` and configured Wi-Fi LAN IP (`10.230.82.142:4000`) | Run backend + Expo Go on phone and verify E2E booking flow |
