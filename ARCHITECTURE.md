# TrackIt — System Architecture & Engineering Guide

This document defines the architectural patterns, security model, and structural guidelines of **TrackIt**. Any future developer or AI assistant must adhere strictly to these conventions.

---

## 1. Architectural Philosophy: The Monolithic MVC in Next.js

TrackIt is built as **ONE cohesive, monolithic Next.js App Router application**. There is no separate NestJS or Express backend, and no third-party database-as-a-service abstraction layer (e.g. Supabase). All backend routes and business logic execute inside Next.js Route Handlers.

```
┌────────────────────────────────────────────────────────┐
│                   Next.js App Router                   │
│                                                        │
│  ┌────────────────────┐      ┌──────────────────────┐  │
│  │   Client UI / PWA  │      │  API Route Handlers  │  │
│  │  (Apple Dark Theme)│◄────►│  (Thin Controllers)  │  │
│  └────────────────────┘      └──────────┬───────────┘  │
│                                         │              │
│                              ┌──────────▼───────────┐  │
│                              │    Services Layer    │  │
│                              │   (Business Logic)   │  │
│                              └──────────┬───────────┘  │
│                                         │              │
│                              ┌──────────▼───────────┐  │
│                              │     Models Layer     │  │
│                              │  (Data & Compact DB) │  │
│                              └──────────┬───────────┘  │
└─────────────────────────────────────────┼──────────────┘
                                          │
                     ┌────────────────────┴────────────────────┐
                     ▼                                         ▼
            MongoDB Atlas (M0)                         External Services
      (Cached Connection Pool)                   (TMDB, Gemini, Brevo, ntfy)
```

### Directory Structure & Layers

- `app/`: Next.js App Router pages, layout, and API route handlers.
  - `app/api/`: **Thin Controllers** — parse query/body, validate using Zod, invoke the appropriate Service, return standardized JSON.
- `lib/models/`: **Data Layer** — TypeScript interfaces, MongoDB schema definitions, index initialization.
- `lib/services/`: **Business Logic Layer** — pure domain logic decoupled from HTTP request objects.
- `lib/validations/`: **Validation Schemas** — centralized Zod schemas for all API payloads and environment variables.
- `lib/errors/`: **Centralized Error Handling** — typed operational error classes (`AppError`, `ValidationError`, `NotFoundError`) and API response serializers.
- `lib/db/`: **Database Connection** — serverless-optimized MongoDB Atlas connection singleton.
- `components/`: UI components (Apple iOS style, glassmorphism, responsive navigation, PWA offline handling).

---

## 2. Serverless Database Connection Strategy (MongoDB Atlas Free M0)

### The Challenge
MongoDB Atlas Free Tier provides **512 MB storage** and a hard ceiling of **500 concurrent connections** with **~100 operations/sec burst limit**. Naive MongoDB connections created on every serverless function invocation would quickly exhaust Atlas connections.

### The Solution: Global Singleton Connection Reuse
- In `lib/db/mongodb.ts`, we store `_mongoClientPromise` on `globalThis`.
- In local development and across warm Vercel serverless lambda containers, `getMongoClientPromise()` returns the existing cached promise.
- Connection pooling parameters:
  - `maxPoolSize: 10`: limits connections per warm lambda.
  - `minPoolSize: 0`: allows idle sockets to spin down cleanly.
  - `serverSelectionTimeoutMS: 5000`: fast fail instead of indefinite request hangs.

---

## 3. Storage Minimization: Compact Season Ranges

To allow thousands of titles and tens of thousands of episodes per user without exceeding the 512 MB free tier:
- Watched episodes are **never stored as individual documents**.
- Episodes are stored compactly within the `tracked_items` document as **contiguous numerical ranges per season**:
  ```typescript
  // Represents episodes 1 through 10, 12, and 15 through 20 watched in Season 1
  {
    season: 1,
    ranges: [[1, 10], [12, 12], [15, 20]]
  }
  ```
- This reduces storage footprint by over 95% compared to individual episode records.

- A title that was stopped in the middle in Forgaya also has `positions`: the season, the episode, the second, the length and when that was. A movie has neither a season nor an episode there. Marking a video as watched removes its place, so the list stays short.

---

## 4. Security & Privacy Model

### Zero Cross-User Leakage
- Every database query in the service layer is strictly scoped by `userId: session.userId`.
- No route or API endpoint may ever expose another user's document or ID.

### AES-256-GCM User Key Encryption
- Users supply their own TMDB and Google Gemini keys.
- Keys are encrypted before writing to MongoDB using **AES-256-GCM**:
  - `MASTER_ENCRYPTION_KEY`: 32-byte secret stored in environment variables.
  - Unique random 12-byte IV per record.
  - Authentication tag stored alongside the ciphertext.
  - `keyVersion` field stored for zero-downtime key rotation.
- Plaintext keys **never leave the server** and are **never logged or sent back to the browser**. Settings UI displays only the last 4 characters.

### Revocable Sessions & Authentication
- Password hashing using secure scrypt with high work factor.
- Random session tokens stored **hashed (SHA-256)** in MongoDB with a TTL index on `expiresAt`.
- Session cookies configured as:
  `httpOnly: true`, `secure: true`, `sameSite: "lax"`, `path: "/"`.
- Rate limiting implemented directly via MongoDB collections with TTL counters (`rate_limits`) — no paid Redis required.
- Each user receives **8-10 one-time recovery backup codes** at signup as a guaranteed fallback to recover accounts if email deliverability fails.
- `POST /api/auth/recovery-codes` with the password makes ten new codes and ends the old ones. A wrong password is `403 WRONG_PASSWORD`, not `401`, so that an app does not end a sign-in that is still good.

---

## 5. PWA Shell & Apple iOS Design System

- **Dark Theme ONLY**: Strict dark mode with deep black `#000000` system background and `#161618` card surfaces. No light mode permitted.
- **Glassmorphism**: Apple-style translucent blurred bars (`backdrop-filter: blur(24px) saturate(190%)`).
- **Responsive Navigation**:
  - Phone: Translucent 5-tab bottom navigation bar with safe-area insets (`env(safe-area-inset-bottom)`) and minimum 44px touch targets.
  - PC / Desktop: Fixed left sidebar with brand badge and TMDB attribution.
- **Top Header**: Translucent blurred header with unread notification bell badge.
- **Service Worker (`public/sw.js`)**: Caches App Shell assets for instant launch. Detects offline state, rendering an iOS-style translucent amber banner and disabling write actions (read-only offline in v1).

---

## 6. Daily Background Cron Job (Vercel Cron)

- Route: `GET /api/cron/daily`
- Authentication: Protected by `Authorization: Bearer <CRON_SECRET>`
- Idempotent and resumable in batches to remain under Vercel serverless execution limits and Atlas ~100 ops/sec.
- Deduplicates tracked series across users, fetching TMDB updates with one user's decrypted key and updating in-app notifications and ntfy.sh pushes.
- What counts as a new episode is in `lib/utils/new-episode.ts`. The first check of a series only remembers its last episode, unless it aired since the series was added. Watched episodes, specials and series that are dropped or on hold are never announced.
- Performs automated cleanup of unverified accounts (>7 days), read notifications (>30 days), and expired tokens.

---

## 7. Sync with Forgaya

[Forgaya](https://github.com/KhaledAhmedElmasry/forgaya) is the Windows app that plays the user's own files. It signs in with the same account through `/api/auth/*` and then uses two calls. It never opens the database.

- `GET /api/sync` gives the whole account: each title with its watched marks, its places, when it was added and when it last changed.
- `POST /api/sync` takes what changed, at most 100 titles and 2,000 videos. It **sets** `watched` to a value and never toggles it, so sending the same thing twice changes nothing.

Rules that hold for both sides:

- **The state of a title** comes from `statusOf` in `lib/utils/progress.ts`, for the site's buttons, the import and the sync alike. A title with a place in an unfinished video is *currently watching*. A special does not bring a finished series back.
- **Only episodes that exist count.** An account can hold marks for episodes that a series does not have, because Home once offered episode 13 of a season with 12. They stay saved. `lib/utils/real-episodes.ts` leaves them out of every count, and Home (`lib/services/next-episodes.ts`) offers only what TMDB lists. New marks for such episodes are refused.
- **The number of episodes is looked up on the server** (`lib/services/series-info.ts`), in the shared cache or at TMDB, and never taken from the page. When TMDB can not say it, a finished series stays finished.
- **The newest place wins.** An older one is ignored.
- **The site sets marks too.** `PUT /api/tracking/episode` and `PUT /api/tracking/movie` set a value, so a press can be sent again. `POST` on both still toggles, only for pages that were open before.
- **No change is lost.** Watched marks and places are written through `TrackingService.changeTitle`. It writes only if the title is still as it was read, and otherwise starts again.
- **A short outage signs nobody out.** These calls, and those behind the site's buttons, use `requireSession`, which answers 503 when the database can not be reached, and 401 only when there is no session.
- **A sign-in stays while the app is used.** A session with less than 15 of its 30 days left gets the 30 days again. The site itself does not do this.
