# Chhattisgarh Home Services Marketplace (Bilaspur v1 Pilot)

Hyperlocal on-demand & scheduled home services marketplace built as a TypeScript monorepo for a 3-developer peer team.

## Monorepo Structure

```text
├── packages/shared/   # Shared enums, state-machine transitions, constants, DTOs
├── backend/           # Node.js + Express + TypeScript + Prisma (PostgreSQL/PostGIS) + Socket.IO + BullMQ
├── admin/             # React + Vite + TypeScript + Tailwind Admin Operations Dashboard
├── customer-app/      # React Native (Expo + Expo Router + TypeScript) Customer App
├── provider-app/      # React Native (Expo + Expo Router + TypeScript) Bilingual EN/HI Provider App
├── BLUEPRINT.md       # Full Business & Technical Specification
└── PROGRESS.md        # 3-Dev Shared Progress Tracker & Active Tasks Board
```

## 4 GB RAM Friendly Setup (Zero Docker / Zero Emulator)

1. **Database (Free Cloud):** Create a free **Neon** (recommended: supports DB branches for each of the 3 devs) or **Supabase** PostgreSQL database.
2. **Redis (Optional in Dev):** Create a free **Upstash** Redis instance for BullMQ persistent offer expiry timers (`REDIS_URL`). Without `REDIS_URL`, backend falls back to in-memory timers in dev.
3. **Object Storage:** Create a free **Cloudflare R2** bucket for KYC & completion photos (without R2 keys, backend returns mock dev upload URLs).
4. **Mobile Testing:** Install **Expo Go** on your physical Android phone instead of running Android Studio Emulator.

## Quickstart Commands

### 1. Root & Shared Types + Backend + Admin
```powershell
npm install
npm run build:shared
npm --workspace=backend run prisma:generate
```

### 2. Configure Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` (Neon/Supabase Postgres URI), then push schema & seed Bilaspur sample data:
```powershell
npm --workspace=backend run prisma:push
npm --workspace=backend run prisma:seed
```

### 3. Run Apps (Run only what you are working on)
- **Backend API + Socket.IO (`:4000`):** `npm run dev:backend`
- **Admin Dashboard (`:5173`):** `npm run dev:admin`
- **Customer App:** `cd customer-app; npm install; npx expo start`
- **Provider App:** `cd provider-app; npm install; npx expo start`

> **Dev Login Tip:** When `OTP_MODE=mock` in `backend/.env`, use OTP `123456` for any phone number.
> Seeded Admin phone: `+919999900000` | Seeded Bilaspur Providers: `+919876543210`, `+919876543211` | Seeded Customer: `+919111122222`.

### 4. Tests & Builds
```powershell
npm run test:backend
npm run build:backend
npm run build:admin
```
