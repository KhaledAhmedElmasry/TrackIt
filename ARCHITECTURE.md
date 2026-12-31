# Trackema — System Architecture & Engineering Guide

This document defines the architectural patterns, security model, and structural guidelines of **Trackema**. Any future developer or AI assistant must adhere strictly to these conventions.

---

## 1. Architectural Philosophy: The Monolithic MVC in Next.js

Trackema is built as **ONE cohesive, monolithic Next.js App Router application**. There is no separate NestJS or Express backend, and no third-party database-as-a-service abstraction layer (e.g. Supabase). All backend routes and business logic execute inside Next.js Route Handlers.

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
      (Cached Connection Pool)                   (TMDB, Brevo)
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
- Users supply their own TMDB key.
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

### What Older Accounts Still Hold
- Picks, the Gemini key and the phone alerts are gone, and `/recommendations` opens Home. What accounts saved for them is still in `users`: `keys.gemini`, `keys.barkKey`, `barkKey`, `ntfyTopic` and `recommendationsCache`. The owner has not decided yet to delete it. Nothing uses it, and new accounts do not get it.
- So write single fields of an account and never the whole document. `tests/integration/kept-fields.test.ts` checks that a new TMDB key, a new name and a visit leave them as they are.

---

## 5. The Look and the Frame

- **One palette**, Deep water, shared with Forgaya. The colors live in `app/styles/tokens.css` and nowhere else. Tailwind's own colors are removed, and `tests/palette` fails for a color outside the palette and for text that is too close to its background. `lib/brand.ts` repeats a few of them for the emails, the manifest and the icons, and a test keeps both the same.
- **Amber and red** have one meaning each, a warning and a mistake or a delete. They are a small icon or an outline, never a filled area.
- **One name.** Everything a visitor reads takes the name from `lib/brand.ts`. The names of the cookie, the database and the browser cache stay as they were.
- **One mark.** `components/brand/mark.ts` is drawn in the menu, and `scripts/generate-icons.ts` makes the icons from it.
- **Two frames.** `app/(main)` has the menu. `app/(auth)` has only the logo. A wide window has a panel of glass at the side, with the search in it. A phone has a bar at the bottom, and its buttons for notifications and settings at the top of the page (`phone-top.tsx`).
- **The search** is in the menu of a wide window. A phone has a button for it beside the bar at the bottom. Typing opens `/search`, and the address follows what is typed.
- **The glass look**, shared with Forgaya, is in `app/styles/look.css`. Each layer has a meaning: `glass` floats over something, `raised` can be pressed or holds something, and `pressed` is where the viewer types or chooses, with `chosen` on what is chosen. The very soft picture behind a page comes from `components/layout/behind.tsx`.
- **Movement** has the speeds and curves of Forgaya, all in `app/styles/feel.css`. The light mark in a menu glides from the page before (`marker.tsx`), and the page comes in from the side of its place in the menu (`page-motion.tsx`). Nothing moves for somebody who asked for less motion.
- **Letters** have a few sizes, in `tokens.css`, and titles their own font (Mona Sans) in the `title-` utilities of `look.css`. `tests/palette/look.test.ts` keeps other sizes out, and keeps the main color for the main button, a switch that is on, and progress.
- **Sizes.** The browser test opens every page in five windows: a computer, an Android phone, an iPhone, a tablet and a very wide screen. It fails when something leaves the window, is cut off, breaks in the middle of a word, is too small to press, or leaves a wide window empty.
- **Building blocks** are in `components/ui`. A page is made of those.
- **Service worker (`public/sw.js`)**: keeps the pages for a start without a connection. A note at the top then says that changes can not be saved.

---

## 6. Daily Background Cron Job (Vercel Cron)

- Route: `GET /api/cron/daily`
- Authentication: Protected by `Authorization: Bearer <CRON_SECRET>`
- Idempotent and resumable in batches to remain under Vercel serverless execution limits and Atlas ~100 ops/sec.
- Deduplicates tracked series across users, fetching TMDB updates with one user's decrypted key and adding a notification on the site for each new episode. Nothing is sent to a phone.
- It also runs for one viewer when they open the site or Forgaya syncs, at most every 6 hours, after the answer was sent (`lib/services/check-in-passing.ts`). So a daily run that did not happen loses nothing.
- What counts as a new episode is in `lib/utils/new-episode.ts`. The first check of a series only remembers its last episode, unless it aired since the series was added. Watched episodes, specials and series that are dropped or on hold are never announced.
- Performs automated cleanup of read notifications (>30 days) and expired tokens. Unverified accounts (>7 days) are only deleted with `?accounts=delete`.

**Backup** (`GET /api/cron/backup`, the same secret): one file with every account, list and notification (`lib/backup/backup-file.ts`), as lines of Extended JSON, packed with gzip and closed with AES-256-GCM. It goes to a private Vercel Blob storage once a week (`lib/backup/backup-store.ts`) and is deleted there after 90 days. `scripts/restore-backup.ts` writes a file beside the old collections and swaps them only when everything is there.

---

## 7. Sync with Forgaya

[Forgaya](https://github.com/KhaledAhmedElmasry/forgaya) is the Windows app that plays the user's own files. It signs in with the same account through `/api/auth/*` and then uses the calls below. It never opens the database.

- **Signing in** goes through the viewer's own browser, as RFC 8252 says for desktop apps. Forgaya opens `/connect` with a PKCE challenge and an address on `127.0.0.1` where it listens. After the viewer agrees, the browser takes a code there, and Forgaya changes it at `POST /api/auth/app/session` for a session of its own. A code is good once, for two minutes, for one address, and only together with Forgaya's secret. Only its hash is kept, in `app_sign_ins`. Somebody who is signed in already has to press *Continue*, because any program on the computer can open the page.
- **Notifications** are the same ones on the site and in Forgaya: `/api/notifications` for the list, and `notify` of each series in `/api/sync` for the switch.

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
