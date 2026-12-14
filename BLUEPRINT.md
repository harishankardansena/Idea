# Home Services Marketplace — Chhattisgarh (Bilaspur Pilot)

## Business Model & Developer-Ready MVP Specification

- **Project type:** Hyperlocal On-Demand Service Marketplace (Rapido-inspired real-time matching + scheduled bookings)
- **Initial market:** Chhattisgarh, India (phased city rollout, starting with Bilaspur)
- **Business model:** Commission-based, 3-sided marketplace (Customer, Service Provider, Platform Administrator)
- **Booking:** Instant + Scheduled
- **Pricing:** Hybrid (Fixed-price + Provider Quotation / Estimate)
- **MVP objective:** Connect customers with verified local service professionals and facilitate reliable service bookings.

> **Working principle:** Customer requests a service → platform finds suitable nearby professionals → professional accepts → service gets completed → platform earns commission.
>
> **Strategic rollout note:** Although the business targets all of Chhattisgarh, cities will be activated progressively. Launching statewide does not mean promising immediate availability in every district.

---

# 1. Business Model

## 1.1 Stakeholders

### A. Customer
People who need home, personal, vehicle, or maintenance services.

- Discover services.
- Find nearby professionals.
- Book instantly or schedule for a future slot.
- Compare quotations / approve estimates.
- Track live booking status.
- Pay and rate professionals.
- Raise complaints.

### B. Service Provider
Independent professionals, technicians, and local service businesses.

- Register and complete verification.
- Select service categories.
- Set service areas.
- Configure availability (online/offline & working hours).
- Receive nearby job requests.
- Accept or reject bookings.
- Submit quotations / estimates.
- Manage jobs and earnings.
- Receive payouts / settle commission dues.

### C. Platform Administrator
The marketplace operator.

- Verify providers.
- Manage customers and providers.
- Manage service categories and cities/zones.
- Configure commissions.
- Monitor bookings (and manually dispatch escalated/unassigned bookings).
- Handle disputes and refunds.
- Manage promotional offers.
- Monitor transactions and platform analytics.

## 1.2 Service Categories

Initial category structure:

| Main Category | Subcategories |
|---|---|
| Home Repair | Electrician, plumber, carpenter, painter, locksmith |
| Appliance Repair | AC, fridge, washing machine, RO, TV, geyser |
| Cleaning | Home, bathroom, sofa, kitchen, water tank |
| Construction | Mason, tiles fitter, welder, POP, waterproofing |
| Vehicle | Bike mechanic, car mechanic, puncture repair |
| Personal | Barber, beautician, tailor, laundry |
| Other | Pest control, gardener, packers and movers |

Categories and subcategories must be dynamically manageable through the admin panel.

**MVP launch categories:** Electrician, plumber, AC technician, carpenter, appliance repair, and cleaning.

> Do not activate every category before enough verified providers are available.

---

# 2. Booking & Pricing Model

## 2.1 Instant Booking (Rapido-Inspired Matching)

1. Customer selects a service.
2. Customer enters address and location.
3. Customer selects instant booking.
4. Backend searches available providers.
5. Matching providers receive the request.
6. Provider accepts the request.
7. Customer receives provider details and ETA.
8. Provider visits the location (verifies arrival/start via 4-digit Start OTP).
9. Service is completed.
10. Customer confirms completion and pays.
11. Platform records its commission.

**Matching factors:**
- Distance from customer
- Provider availability & current workload
- Service category and skills
- Provider verification status
- Provider rating

The first provider who accepts a valid request gets the assignment. Use an **atomic assignment mechanism** to prevent two providers from accepting the same booking.

## 2.2 Scheduled Booking

1. Customer chooses service.
2. Selects a future date and time slot.
3. Adds service address and description.
4. System finds providers available for that slot.
5. Providers accept or submit quotations.
6. Customer confirms the booking.
7. Provider receives the confirmed appointment.
8. Service is completed.

The system must prevent double-booking of providers (including travel-time buffer checks between scheduled slots and instant jobs).

## 2.3 Hybrid Pricing

### Mode A: Fixed Pricing
For standardized services where the customer sees the price before booking.

Examples:
- Basic electrician visit
- Basic plumbing inspection
- AC servicing
- Bathroom cleaning

### Mode B: Quotation-Based Pricing
For jobs where the final cost depends on the scope of work.

Examples:
- Full house painting
- Furniture manufacturing
- Major electrical repairs
- Plumbing installation
- Renovation work

Workflow:
1. Customer submits job details and photos (or books a paid inspection visit).
2. Eligible providers receive the request.
3. Providers submit quotations.
4. Customer compares quotations.
5. Customer accepts one quotation.
6. Booking becomes confirmed.

Quotations should contain:
- Labour cost
- Material cost (if applicable)
- Estimated duration
- Exclusions
- Validity period

> **Important:** Any additional work or price change requires explicit customer approval through the app before execution.

## 2.4 Cancellation & Refund Policy

Configure cancellation rules in the admin panel:
- **Customer cancellation before provider acceptance:** Normally free.
- **Cancellation after provider acceptance:** Configurable cancellation fee.
- **Provider cancellation:** No customer penalty.
- **Provider no-show:** Complaint and potential refund.
- **Disputed completion:** Payment remains under review if the payment system supports delayed settlement.

The platform must clearly communicate all applicable fees before confirmation.

---

# 3. Revenue Model

The primary revenue source will be commission on completed service bookings.

### Revenue Streams
1. Commission per completed booking.
2. Customer convenience / platform fee.
3. Provider subscription plans *(future)*.
4. Featured provider listings *(future)*.
5. Business and bulk-service contracts *(future)*.

### Illustrative Commission Model

| Booking Value | Commission | Platform Revenue |
|---:|---:|---:|
| ₹300 | 10% | ₹30 |
| ₹500 | 15% | ₹75 |
| ₹1,000 | 15% | ₹150 |
| ₹2,000 | 12% | ₹240 |

*Note: These are example rates, not finalized market prices. Commission percentages should be configurable per category.*

### Example Monthly Business Calculation

| Metric | Example |
|---|---:|
| Completed bookings/day | 50 |
| Average booking value | ₹500 |
| Average commission | 15% |
| Monthly gross commission | ₹1,12,500 |

*Note: This is gross commission revenue before expenses, refunds, taxes, payment processing, and other operating costs. It is not projected profit.*

---

# 4. Application Architecture

The MVP consists of three interfaces.

## 4.1 Customer Mobile Application

- **Authentication:** Phone number login, OTP verification, profile management.
- **Home:** Search services, category grid, popular services, nearby available professionals, previous bookings.
- **Service Discovery:** Category/subcategory filters, location-based search, provider ratings, price information, availability.
- **Booking:** Instant booking, scheduled booking, fixed-price checkout, quotation requests, booking confirmation.
- **Live Booking:** Provider details, booking status, live location & ETA, contact provider (masked/in-app where possible), Start OTP verification, cancel booking.
- **Payments:** Cash payment option, online payment (UPI/cards/netbanking), transaction history, payment receipts.
- **Other:** Reviews and ratings, notifications, support and complaints, profile and saved addresses.

## 4.2 Service Provider Mobile Application

- **Registration:** Name, mobile number, profile photo, address, identity verification, service categories, experience, service coverage area, bank/UPI payout details.
- **Verification:** Document submission, admin approval, verification status, re-verification when required.
- **Provider Dashboard:** Online/offline toggle, incoming requests (with loud alert/ringing), today's jobs, earnings, ratings, commission ledger balance.
- **Job Management:** Accept/reject requests, view job details, submit quotations/estimates, navigate to customer, mark arrived, verify Start OTP & start service, complete service, upload completion photos.
- **Financial Management:** Earnings history, commission deductions, cash-commission dues, pending settlements, payout history.

## 4.3 Admin Web Dashboard

Admin modules:
1. Dashboard and analytics
2. Customer management
3. Provider management
4. Document verification
5. Service category management
6. Booking management & manual dispatch queue
7. Quotation management
8. Commission configuration
9. Payment and settlement management
10. Cancellation and refund management
11. Complaint resolution
12. Coupons and promotions
13. Notifications
14. Service area / city zone management
15. Audit logs and reports

**Role-Based Access Control (RBAC):** Super Admin, Operations Admin, Verification Staff, Support Staff.

---

# 5. Technical Architecture

## Recommended Technology Stack

| Layer | Technology |
|---|---|
| Customer application | React Native (**Expo + TypeScript + Expo Router**) |
| Provider application | React Native (**Expo + TypeScript + Expo Router**) |
| Admin dashboard | **React + Vite + TypeScript + Tailwind CSS** |
| Backend | **Node.js + TypeScript + Express + Zod** (Modular Monolith) |
| Database | **PostgreSQL + PostGIS + Prisma ORM** (Supabase / Neon) |
| Real-time events | **Socket.IO** (with Redis adapter when scaling) |
| Background jobs / timers | **Redis + BullMQ** (Upstash / Railway Redis) |
| Authentication / OTP | **Custom JWT (Access + Refresh) + MSG91 / 2Factor (DLT)** *(Mock OTP in dev)* |
| Push notifications | **Expo Push Notifications + FCM** |
| Maps | Google Maps / OpenStreetMap |
| Object / Media storage | **Cloudflare R2** (S3 API + Pre-signed URLs for private KYC & compressed images) |
| Payments | Razorpay (including Razorpay Route for marketplace splits when enabled) |
| Backend hosting | Railway / DigitalOcean (BLR) / Render Paid (always-on WebSockets) |
| API security | JWT + Zod validation + role-based authorization |

> Use a **modular monolith** for the MVP rather than microservices. It is easier to build, deploy, debug, and maintain with a small development team.

## High-Level System Architecture

```text
Customer App ──┐
Provider App ──┼── REST API / Socket.IO ── Backend Server (Modular Monolith)
Admin Panel  ──┘                                │
                                                ├── Authentication
                                                ├── User Management
                                                ├── Provider Management
                                                ├── Service & City/Zone Management
                                                ├── Booking Engine
                                                ├── Matching Engine
                                                ├── Quotation Engine
                                                ├── Pricing & Commission Ledger
                                                ├── Payment Management
                                                ├── Notifications
                                                └── Support & Disputes
                                                        │
                              ┌─────────────────────────┼───────────────────────┐
                              │                         │                       │
                    PostgreSQL + PostGIS         Cloudflare R2            External APIs
                       (+ Redis / BullMQ)                               Maps / Razorpay / Expo Push
```

---

# 6. Backend Folder Structure

```text
backend/
│
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
│
├── src/
│   ├── config/
│   │   ├── database.ts
│   │   ├── redis.ts
│   │   ├── r2.ts
│   │   ├── push.ts
│   │   └── payment.ts
│   │
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── providers/
│   │   ├── zones/
│   │   ├── categories/
│   │   ├── services/
│   │   ├── addresses/
│   │   ├── availability/
│   │   ├── bookings/
│   │   ├── matching/
│   │   ├── quotations/
│   │   ├── pricing/
│   │   ├── payments/
│   │   ├── commissions/
│   │   ├── payouts/
│   │   ├── reviews/
│   │   ├── notifications/
│   │   ├── auditLogs/
│   │   └── support/
│   │
│   ├── middleware/
│   │   ├── auth.ts
│   │   ├── roles.ts
│   │   ├── validation.ts
│   │   └── errorHandler.ts
│   │
│   ├── sockets/
│   │   ├── bookingSocket.ts
│   │   └── locationSocket.ts
│   │
│   ├── jobs/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
│
├── tests/
├── .env.example
├── tsconfig.json
└── package.json
```

Each module should contain its own `routes`, `controllers`, `services`, and `validators` (with shared Prisma models + Zod schemas).

---

# 7. Database Design (PostgreSQL + PostGIS + Prisma)

## Core Tables

| Table | Purpose |
|---|---|
| `users` | Customer and admin accounts |
| `providers` | Professional profiles & current status |
| `provider_documents` | Verification documents (R2 private keys + signed URL access) |
| `service_zones` | Active cities/clusters, PostGIS polygon geofences, and per-city configs |
| `categories` | Service categories |
| `services` | Individual service definitions |
| `addresses` | Customer saved addresses |
| `provider_availability` | Working hours and scheduled time slots |
| `bookings` | Booking records |
| `booking_offers` | Provider matching offer batches with `expires_at` |
| `quotations` | Provider price quotations / post-inspection estimates |
| `booking_events` | Immutable booking status & audit history |
| `payments` | Payment transactions |
| `commissions` | Platform revenue & provider commission ledger entries |
| `payouts` | Provider settlements |
| `reviews` | Customer feedback |
| `notifications` | Notification records |
| `support_tickets` | Complaints and disputes |
| `coupons` | Discount campaigns |
| `audit_logs` | Admin & critical system action logs |

## Key Schemas (Core Fields)

**`users`**
- `id` (UUID), `name`, `phone`, `email`, `role`, `profile_image_key`, `status`, `created_at`

**`providers`**
- `id` (UUID), `user_id` (FK), `active_city_id` (FK), `categories[]`, `skills[]`, `experience`, `verification_status`
- `service_area` (PostGIS `Polygon` or center + `max_radius_km`), `location` (PostGIS `Geography(Point, 4326)` + `GIST` index)
- `is_online`, `current_booking_id`, `rating`, `completed_jobs`
- `ledger_balance` (tracks commission owed from cash jobs / payable online earnings)
- `push_tokens[]`, `payout_account_reference`

**`bookings`**
- `id` (UUID), `customer_id` (FK), `provider_id` (FK), `city_id` (FK), `category_id` (FK), `service_id` (FK)
- `booking_type` (`INSTANT` | `SCHEDULED`), `pricing_type` (`FIXED` | `QUOTATION`)
- `scheduled_at`, `customer_address`, `coordinates` (PostGIS `Geography(Point, 4326)`)
- `description`, `photo_keys[]`, `start_otp`, `quoted_amount`, `final_amount`, `platform_commission`
- `payment_method` (`CASH` | `ONLINE`), `payment_status`, `booking_status`
- `cancelled_by`, `cancellation_fee`, `created_at`, `completed_at`

**`quotations`**
- `id` (UUID), `booking_id` (FK), `provider_id` (FK), `labour_amount`, `material_amount`, `total_amount`
- `estimated_duration`, `exclusions`, `status`, `expires_at`

> Store all timestamps in **UTC** (`timestamptz`) and display them in the user's local timezone (`Asia/Kolkata`). Use PostGIS `Geography(Point, 4326)` with `GIST` indexes for fast radius (`ST_DWithin`) and city-polygon (`ST_Contains`) queries.

---

# 8. API Design

**Base URL:** `/api/v1`

## Authentication
```text
POST /auth/send-otp
POST /auth/verify-otp
POST /auth/refresh
POST /auth/logout
GET  /auth/me
```

## Customer
```text
GET  /zones/active
GET  /services/categories
GET  /services
GET  /providers/nearby
GET  /providers/:id
POST /addresses
GET  /addresses
POST /bookings
GET  /bookings
GET  /bookings/:id
POST /bookings/:id/cancel
POST /bookings/:id/extra-work/respond
POST /bookings/:id/confirm-completion
POST /bookings/:id/review
```

## Provider
```text
POST  /providers/register
POST  /providers/documents
GET   /providers/profile
PATCH /providers/availability
PATCH /providers/location            (idle heartbeat only; use Socket.IO during active en-route)
GET   /providers/requests
POST  /offers/:offerId/accept
POST  /offers/:offerId/reject
POST  /bookings/:id/arrived
POST  /bookings/:id/start            (verifies 4-digit Start OTP)
POST  /bookings/:id/extra-work       (submit mid-job estimate revision)
POST  /bookings/:id/complete
POST  /bookings/:id/quotations
GET   /providers/earnings
GET   /providers/payouts
```

## Quotations
```text
GET  /bookings/:id/quotations
POST /quotations/:id/accept
POST /quotations/:id/reject
```

## Payments
```text
POST /payments/create-order
POST /payments/verify
POST /payments/webhook               (must preserve raw body for HMAC verification)
GET  /payments/history
```

## Admin
```text
GET   /admin/dashboard
GET   /admin/users
GET   /admin/providers
PATCH /admin/providers/:id/verify
GET   /admin/bookings
PATCH /admin/bookings/:id
POST  /admin/bookings/:id/assign     (manual dispatch fallback)
CRUD  /admin/zones
CRUD  /admin/categories
CRUD  /admin/services
CRUD  /admin/commissions
GET   /admin/transactions
GET   /admin/support-tickets
GET   /admin/audit-logs
```

> All endpoints must enforce authentication, role-based authorization, input validation, and resource ownership checks.

---

# 9. Booking Engine & Matching Algorithm

## Provider Eligibility

A provider can receive requests only when:
- Account is approved (`VERIFIED`).
- Required category/skill is enabled for the booking's `cityId`.
- Provider is online (`isOnline === true`).
- Provider is within the service coverage area.
- Provider is available for the requested time (and has no overlapping scheduled job within `estimatedDuration + travelBuffer`).
- Provider's cash-commission `ledgerBalance` is within allowed limits (for cash jobs).

## Matching Process

1. Receive booking request.
2. Find eligible providers using PostGIS geospatial queries (`ST_DWithin` / `ST_Contains`).
3. Rank by distance, availability, skill, rating, and workload.
4. Create `booking_offers` batch with `expires_at` scheduled in Redis/BullMQ.
5. Send request via Socket.IO + Expo Push / FCM fallback (plus optional ringing/WhatsApp alert).
6. Expand to the next batch via BullMQ delayed job if nobody accepts before `expires_at`.
7. Assign the booking atomically inside a PostgreSQL transaction (`SELECT ... FOR UPDATE`) to the first valid acceptance.
8. Notify the customer and expire remaining offers.

> Do not continuously broadcast every provider's location to every customer. Share live Socket.IO location only with the authorized customer for an active `PROVIDER_EN_ROUTE` booking.

## Booking Status Machine

### Standard Instant / Scheduled Flow
```text
REQUESTED -> MATCHING (or SCHEDULED) -> ACCEPTED -> PROVIDER_EN_ROUTE -> ARRIVED -> IN_PROGRESS -> COMPLETED -> PAYMENT_CONFIRMED -> CLOSED
```

### Quotation Flow
```text
REQUESTED -> QUOTATION_OPEN -> QUOTES_RECEIVED -> QUOTE_ACCEPTED -> SCHEDULED/ACCEPTED -> PROVIDER_EN_ROUTE -> ARRIVED -> IN_PROGRESS -> COMPLETED -> PAYMENT_CONFIRMED -> CLOSED
```

### Mid-Job Revision & Alternative States
- `REVISION_PENDING` (when provider requests extra work approval during `IN_PROGRESS`)
- `CANCELLED`
- `EXPIRED`
- `NO_PROVIDER_FOUND`
- `REJECTED`
- `DISPUTED`
- `REFUND_PENDING`
- `REFUNDED`

> Implement all state transitions strictly on the server. Clients must never be able to arbitrarily set booking status.

---

# 10. Security & Reliability

Mandatory requirements:
- OTP authentication and JWT + refresh token validation
- Role-based access control (RBAC)
- Provider identity verification (KYC docs never exposed publicly)
- HTTPS everywhere
- Rate limiting and strict request schema validation
- Payment gateway HMAC signature verification (on raw body) + idempotent webhooks
- Atomic booking assignment (PostgreSQL ACID transactions + row-level locks)
- Audit logs for all admin actions
- Automated database backups
- No hardcoded secrets; no storing raw card or UPI credentials
- Immutable `booking_events` timeline for dispute resolution

---

# 11. MVP Development Roadmap

1. **Phase 1 — Foundation:** Monorepo init, PostgreSQL + PostGIS + Prisma setup, Redis/BullMQ, auth, user/provider profiles, admin login, zones & categories.
2. **Phase 2 — Provider Management:** Registration, document upload, admin verification, service selection, coverage areas, online/offline controls.
3. **Phase 3 — Booking System:** Service discovery, nearby search, instant booking, scheduled booking, persistent matching engine, Start OTP, status machine.
4. **Phase 4 — Pricing & Ledger:** Fixed-price services, quotation/inspection estimate flow, commission calculation, cash-commission ledger limits, cancellation rules.
5. **Phase 5 — Payments & Notifications:** Cash tracking, Razorpay online payment + webhook verification, provider settlement records, Socket.IO + FCM notifications.
6. **Phase 6 — Testing & Launch:** Functional & security testing, provider onboarding, internal pilot, admin training, Bilaspur launch.

---

# 12. Launch Strategy — Chhattisgarh

- **Initial operational cluster:** Bilaspur city.
- **Expansion clusters (rollout candidates):** 1. Raipur, 2. Durg–Bhilai, 3. Korba, 4. Raigarh, 5. Jagdalpur, 6. Other districts based on supply & demand.

### Initial Supply Target (Bilaspur)
- 20–30 verified professionals
- 5–6 core service categories
- At least 3–5 active providers per key category
- Operational customer support + manual admin dispatch readiness
- Clearly defined geofenced service areas

---

# 13. MVP Success Metrics

Track from day one:
- **Booking conversion:** Search-to-booking rate
- **Acceptance rate:** Requests accepted by providers
- **Fulfilment rate:** Bookings successfully completed
- **Average matching time:** Time to find and assign a provider
- **Cancellation rate:** Cancelled bookings (split by customer vs. provider)
- **Repeat booking rate:** Returning customers
- **Average order value (AOV):** Average service transaction
- **Platform take rate:** Commission as % of booking value
- **Provider utilization:** Active working time vs. online time
- **Complaint rate:** Service quality issues per 100 bookings

---

# 14. Features to Keep Outside MVP

Avoid unnecessary complexity in v1:
- AI-based service recommendations
- Automated dynamic surge pricing
- Customer subscription memberships
- Provider advertisements
- Loyalty points
- Customer stored-value wallets
- Multi-language voice assistant
- Advanced BI analytics
- Franchise management
- Microservices infrastructure

---

# 15. Definition of MVP Completion

The MVP is ready for a controlled Bilaspur launch when:
1. A customer can register and book a service.
2. The system locates eligible nearby providers within active city zones.
3. A provider can accept an instant request without duplicate assignment.
4. A customer can schedule a future booking without provider double-booking.
5. Providers can submit quotations / post-inspection estimates and customers can approve them.
6. Start OTP and server-enforced booking statuses update accurately.
7. Online & cash payments, platform commissions, and provider ledger dues are recorded accurately.
8. Admin can verify providers, manually dispatch unassigned jobs, and resolve complaints.
9. Real-time updates and push notifications work reliably on both apps.
10. Security, webhook idempotency, and critical workflows pass testing.

---

# 16. Pre-Development Business & Technical Review (Critical Fixes)

Before writing code, align on these key operational and architectural safeguards:

1. **Solve the Cash + Commission Trap on Day 1:**
   If cash payments are allowed without a provider commission ledger cap (e.g., max ₹500 negative balance before cash jobs pause until UPI clearance), collecting commission from cash jobs will fail on the ground.
2. **Simplify Quotation Mode for Bilaspur v1:**
   Local technicians rarely type itemized multi-page quotations from photos. Prefer a **Paid Inspection / Visit Charge + In-App 1-Tap Estimate Approval** for v1, and add multi-provider blind bidding later if needed.
3. **Provider Language & Low-End Device Reliability:**
   Support **Hindi / Hinglish** in the Provider App, use loud ringing alerts for instant offers, and keep WhatsApp/IVR fallback ready because background Socket/FCM processes get killed on budget Android phones.
4. **Prevent App Bypass (Disintermediation):**
   Mask or hide raw customer/provider phone numbers after job completion and tie a **7-day service warranty** strictly to in-app bookings.
5. **No In-Memory Timers on Render:**
   Use BullMQ (Redis) or a DB-polled cron job with `expiresAt` for offer timeouts so server restarts never strand bookings in `MATCHING`.
6. **India SMS & Payment Compliance:**
   Evaluate **MSG91 / 2Factor (DLT-registered)** vs. Firebase Phone Auth for lower India OTP costs, and confirm **Razorpay Route** onboarding before automating marketplace split payouts under RBI Payment Aggregator rules.
7. **Recommended v1 Launch Order:**
   Backend foundation & zones → Provider onboarding & verification → Booking & matching engine → Fixed + single-estimate pricing & commission ledger → Apps + Admin → Razorpay + Notifications → Bilaspur pilot.
