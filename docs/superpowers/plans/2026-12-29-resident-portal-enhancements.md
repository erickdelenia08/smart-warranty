# Resident Portal Enhancements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement email recommendation alerts, desktop landscape resident layout, concise Web Push phone notifications, persistent QR home memory + PWA install, 4-device-per-unit access limit, bell notification feed, and resident email input on `/u/[token]`.

**Architecture:** Add `UnitDeviceAccess` (up to 4 resident devices per unit, storing deviceToken, optional label, recommendation email, and Web Push subscription) and `UnitNotification` (in-app notification feed) to Prisma/Neon PostgreSQL. Centralize email (`nodemailer`) and Web Push (`web-push`) dispatch inside `lib/notifications.ts`, wire triggers into `/api/iot/telemetry`, `/api/ai/analyze`, and `/api/reports/[id]`, and upgrade `/u/[token]` + `ResidentPortalClient.tsx` with responsive landscape layout, access guard, bell drawer, email/push settings, and PWA install/remember-home redirect.

**Tech Stack:** Next.js 16 (App Router), React 19, Prisma 7 + Neon PostgreSQL, Tailwind CSS v4, `web-push`, `nodemailer`, Zod.

**Spec:** `docs/superpowers/specs/2026-12-29-resident-portal-enhancements-design.md`

## Global Constraints

- Max resident access per unit: `MAX_DEVICES_PER_UNIT = 4` (logged-in `DEVELOPER`/`TEKNISI` bypass the limit and do not consume slots).
- Anomaly Web Push body MUST include concise sensor readings + `"1 rekomendasi baru (klik untuk melihat selengkapnya)"`.
- Never log or commit secrets (`.env`, VAPID private keys, SMTP passwords).
- Email dispatch MUST fail gracefully (log preview without crashing API responses) if SMTP env vars are not yet configured.
- Preserve existing light theme, Indonesian UI copy, and mobile-first ergonomics while upgrading desktop (`lg+`) to a 2-column landscape layout.

## Review Focus

- 5th resident device attempting to access `/u/[token]` must receive a clean Indonesian limit-reached UI (`403`) without leaking unit reports/sensor data.
- Re-visiting `/u/[token]` from an already-registered device must NOT create duplicate slots or hit the 4-device limit.
- Clicking a Web Push notification when the browser tab is closed must open `/u/[token]` cleanly via `public/sw.js`.
- Removing/leaving a device frees its slot immediately and clears `sw_last_unit_token` so `/` no longer redirects to the removed unit.
- Expired/410 Web Push endpoints must be cleared from `UnitDeviceAccess` without failing other devices or failing the telemetry/report API response.

---

### Task 1: Database Schema & Prisma Client (`UnitDeviceAccess`, `UnitNotification`)

**Files:**
- Modify: `prisma/schema.prisma`
- Modify: `prisma/seed.ts` (seed 1-2 sample `UnitNotification` items for Unit A-01)

- [ ] Add `NotificationType` enum (`SENSOR_ANOMALY`, `AI_RECOMMENDATION`, `REPORT_UPDATE`), `UnitDeviceAccess` model, and `UnitNotification` model to `prisma/schema.prisma` with relations on `Unit`.
- [ ] Run `npx prisma generate` and `npx prisma db push` against Neon PostgreSQL.
- [ ] Update `prisma/seed.ts` with 2 sample notifications for `A-01` and run `npx prisma db seed`.

### Task 2: Notification & Access Helpers (`lib/notifications.ts`, `lib/unit-access.ts`)

**Files:**
- Create: `lib/unit-access.ts`
- Create: `lib/notifications.ts`

- [ ] Implement `MAX_DEVICES_PER_UNIT = 4`, cookie constants (`sw_device_token`, `sw_last_unit_token`), and `registerOrVerifyUnitDevice(unitId, deviceToken, label?)` in `lib/unit-access.ts`.
- [ ] Implement `formatAnomalyPushBody(sensorLog)`, `sendRecommendationEmail(recipients, payload)`, `sendUnitWebPush(unitId, payload)`, `notifyUnitAnomalyAndRecommendation(unitId, sensorLog, aiRec)`, and `notifyUnitReportStatusUpdate(unitId, report)` in `lib/notifications.ts`.

### Task 3: Resident Public APIs, Triggers & Developer Slot Management

**Files:**
- Create: `app/api/public/units/[token]/access/route.ts` (POST register/verify + set cookies, DELETE leave device)
- Create: `app/api/public/units/[token]/preferences/route.ts` (PATCH save recommendation email & device label)
- Create: `app/api/public/units/[token]/push/route.ts` (POST subscribe push, DELETE unsubscribe, PUT send test push)
- Create: `app/api/public/units/[token]/notifications/route.ts` (GET list notifications, PATCH mark read)
- Create: `app/api/units/[id]/access/route.ts` (DELETE reset/remove resident device slots for DEVELOPER)
- Modify: `app/api/iot/telemetry/route.ts` (trigger `notifyUnitAnomalyAndRecommendation` on escalation)
- Modify: `app/api/ai/analyze/route.ts` (trigger `notifyUnitAnomalyAndRecommendation` on manual analysis)
- Modify: `app/api/reports/[id]/route.ts` (trigger `notifyUnitReportStatusUpdate` when status/repairNote updates)
- Modify: `app/api/public/units/[token]/route.ts` (include notifications & device access summary)

### Task 4: PWA Assets, Remember-Home Redirect & Layout Metadata

**Files:**
- Create: `public/manifest.json`
- Create: `public/sw.js`
- Create: `public/icon.svg`
- Modify: `app/layout.tsx` (add manifest & theme metadata)
- Modify: `proxy.ts` (redirect unauthenticated `/` to `/u/${sw_last_unit_token}` when cookie exists)
- Modify: `app/page.tsx` (check `sw_last_unit_token` cookie before redirecting to `/login`)
- Modify: `app/login/page.tsx` (show "Kembali ke Portal Rumah" banner if `localStorage` has saved unit)

### Task 5: Landscape Desktop UI, Bell Feed, Email Form, Push & 4-Device Guard on `/u/[token]`

**Files:**
- Create: `components/portal/NotificationBell.tsx`
- Create: `components/portal/ResidentPreferencesCard.tsx`
- Create: `components/portal/DeviceLimitReached.tsx`
- Modify: `app/u/[token]/page.tsx` (enforce 4-device access check, pass notifications & current device preferences)
- Modify: `components/portal/ResidentPortalClient.tsx` (landscape 2-column desktop layout, mobile tabs, remember-home + PWA install banner, bell icon, email input & push toggle)
- Modify: `app/dashboard/units/page.tsx` & `components/dashboard/UnitsTableManager.tsx` (display `X/4 Perangkat` badge + button to reset/free slots)

### Task 6: Verification, README Update, Commit & Push

- [ ] Run `npx tsc --noEmit` and automated verification script testing 4-device limit (slots 1..4 pass, 5th rejected, re-visit passes, leave frees slot), notification body format, and DB records.
- [ ] Run `npm run build` (or verify clean Next.js production build & live dev server).
- [ ] Update `README.md` with SMTP & VAPID env documentation.
- [ ] Commit all changes cleanly to `feat/resident-portal-notifications` and push to `origin`.
