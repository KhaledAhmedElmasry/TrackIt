# Trackema

Track every film and episode you watch. Keep a watchlist, tick off episodes as you go, and get a notification on the site when a new one airs.

**Live:** [track-itt.vercel.app](https://track-itt.vercel.app)

[![CI](https://github.com/KhaledAhmedElmasry/TrackIt/actions/workflows/ci.yml/badge.svg)](https://github.com/KhaledAhmedElmasry/TrackIt/actions/workflows/ci.yml)

Trackema (TrackIt until December 2026) is a single Next.js App Router app (UI and API in one codebase) that runs entirely on free tiers and installs on your phone or desktop as a PWA.

---

## Features

- **Films and series in one place.** Search TMDB, add titles to *Want to watch*, and lists update themselves: a series moves to *Watching* when you tick an episode and to *Watched* when you finish it. Mark titles *On hold* or *Dropped* by hand.
- **Episode checklist.** Season tabs with progress, one-tap tick boxes, *Watched up to here*, *Mark season watched*, locked unaired episodes, and specials kept out of your totals.
- **Home knows what is next.** The large card offers the next episode of a series in progress, and slides to the next series. *Watching* shows how far each of them is, and *Coming soon* the dates of new episodes, which also have a page of their own.
- **New-episode notifications.** A daily job checks your series and adds a notification on the site. Nothing is sent to your phone, and each series has its own switch.
- **Ratings** from 0 to 10, with up to two decimals.
- **One sign-in, one bell.** Forgaya signs in through the website, without a password of its own, and shows the same notifications and switches.
- **In sync with [Forgaya](https://github.com/KhaledAhmedElmasry/forgaya)**, the Windows app for your own movies and series. Sign in there with the same account: what you watch on your PC is marked here, and what you tick here is marked there. A title you stopped in the middle is under *Watching*.
- **Accounts without lock-in.** Email verification and password reset by email, plus 10 one-time recovery codes in case email never arrives. Export and import your whole library as JSON.
- **Fast and installable.** Installs as a PWA; pages render instantly from an on-device cache and refresh in the background; read-only offline mode.
- **Private by design.** Every query is scoped to the signed-in user, sessions are server-side and revocable, and each user's TMDB key is encrypted at rest with AES-256-GCM.

## Stack

| Part | Technology | Free tier |
| :--- | :--- | :--- |
| App and API | Next.js 16 (App Router), React 19, TypeScript | |
| Styling | Tailwind CSS v4 | |
| Database | MongoDB Atlas | M0 cluster (512 MB) |
| Hosting | Vercel | Hobby plan |
| Film and TV data | [TMDB API](https://developer.themoviedb.org/) | Free key per user |
| Email | [Brevo](https://www.brevo.com/) | 300 emails/day |
| Backups | Vercel Blob, private | 1 GB |
| CI | GitHub Actions | Free for public repositories |

Each user brings their own free TMDB key, entered in the app's Settings.

---

## Getting started

### Prerequisites

- Node.js 20.9 or newer (CI uses Node 24)
- A MongoDB Atlas connection string (see [SETUP.md](SETUP.md))

### Install and run

```bash
git clone https://github.com/KhaledAhmedElmasry/TrackIt.git
cd TrackIt
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and add your TMDB key when prompted.

Generate the three secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # MASTER_ENCRYPTION_KEY, SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"   # CRON_SECRET
```

[SETUP.md](SETUP.md) walks through creating every free account (Atlas, TMDB, Brevo, Vercel) step by step.

### Environment variables

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `MONGODB_URI` | Yes | Atlas connection string |
| `MONGODB_DB_NAME` | No | Database name. Defaults to `watchtrack`, the name kept from before the rename so existing data stays put |
| `MASTER_ENCRYPTION_KEY` | Yes | 64 hex characters; encrypts users' TMDB keys. Changing it makes stored keys unreadable |
| `SESSION_SECRET` | Yes | At least 32 characters |
| `CRON_SECRET` | Yes | Protects `/api/cron/daily` and `/api/cron/backup` (sent as `Authorization: Bearer <secret>`) |
| `APP_URL` | In production | Public URL used in the links of emails, e.g. `https://track-itt.vercel.app` |
| `BREVO_API_KEY` | For email | Without it, emails are only logged to the console (handy locally) |
| `BREVO_SENDER_EMAIL` | With Brevo | Must be a sender verified in Brevo. A domain you own delivers far better than a Gmail address |
| `BREVO_SENDER_NAME` | No | Defaults to `Trackema` |

---

## Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm test` | Unit tests (Vitest). The tests with a real database run too when `TEST_MONGODB_URI` is set |
| `npm run type-check` | TypeScript, no emit |
| `npm run lint` | ESLint |
| `node scripts/generate-icons.ts` | Make the icons again from `components/brand/mark.ts` |

The tests in `tests/integration/` need a MongoDB on your own computer. They refuse any other address, make a database of their own and remove it at the end:

```bash
docker run -d --rm --name trackit-test-db -p 127.0.0.1:27017:27017 mongo:8
TEST_MONGODB_URI=mongodb://localhost:27017/ npm test
```

The browser tests in `e2e/` open the built site as a computer, an Android phone and an iPhone, and press the buttons. They use made-up titles, a pretend TMDB and the same kind of database, and block every address outside your computer. On GitHub they run on every pull request, and the newest pictures are on the branch [`browser-pictures`](https://github.com/KhaledAhmedElmasry/TrackIt/tree/browser-pictures):

```bash
npx playwright install chromium webkit
npm run build
TEST_MONGODB_URI=mongodb://localhost:27017/ npm run test:browser
```

CI runs lint, type-check, tests and a production build on every push and pull request to `master` and `develop`.

---

## Project structure

```
app/
  api/                 Route handlers: auth, tracking, tmdb, notifications,
                       user (export/import/username), keys, sync (Forgaya), cron, health
  (main)/              Pages with the menu and the search: Home, search, lists,
                       notifications, profile, title/[type]/[id]
  (auth)/              login, signup, verify-email, forgot-password, reset-password
  styles/tokens.css    The palette, the only place with colors
  styles/look.css      The glass look and the titles, made from the palette
  styles/feel.css      How it moves and gives way under a press, as in Forgaya
  globals.css          What holds for every page
  manifest.ts          PWA manifest
components/
  ui/                  Building blocks of every page: buttons, dialogs, posters, icons
  layout/              The menu of a wide window and of a phone, the bar at the top
  search/              The search bar and its results
  home/ lists/ notifications/  What these pages are made of
  title/               Title page (actions, episode checklist, franchise list)
  auth/ pwa/ brand/
lib/
  services/            Business logic: auth, tracking, sync, tmdb, email, notification, keys, rate limits
  auth/session.ts      Server-side sessions
  security/            Password hashing (scrypt), AES-256-GCM key encryption
  db/                  MongoDB client and indexes
  client/              Browser-only helpers: response cache, API error messages
  validations/         Zod schemas
public/                Service worker, icons
scripts/               Icon generator
tests/unit/            Vitest suite
tests/integration/     Tests with a real MongoDB
e2e/                   Tests in real browsers
```

[ARCHITECTURE.md](ARCHITECTURE.md) explains the layering, security model and conventions.

---

## Deployment

1. Import the repository into Vercel.
2. Add the environment variables above under **Settings → Environment Variables** (Production).
3. Set the production branch to `master`. Every push to `master` then deploys automatically.

### Daily job

`GET /api/cron/daily` checks followed series for newly aired episodes, adds the notifications, and cleans up (read notifications older than 30 days, expired sessions and tokens). [vercel.json](vercel.json) has Vercel call it once a day, between 08:00 and 09:00 UTC, with the `CRON_SECRET` of the project. **Settings → Cron Jobs** in Vercel shows it and its last runs.

With `?accounts=delete` it also deletes accounts that were not confirmed within 7 days, with everything in them. The daily run does not do that.

The same check also runs for a viewer who comes by, at most every 6 hours, so nothing is lost when a daily run does not happen.

To run it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://track-itt.vercel.app/api/cron/daily
```

---

## Backups

`GET /api/cron/backup` is called every day between 03:00 and 04:00 UTC. When the last backup is a week old, it saves a new one in a **private** Vercel Blob storage. So a day that failed is made up for on the next. Each file is deleted by itself after 90 days.

A backup holds the accounts, the lists and the notifications. It is encrypted with `MASTER_ENCRYPTION_KEY` before it leaves the site. Sign-ins and copies of TMDB's answers are not in it.

[SETUP.md](SETUP.md#step-6-automated-weekly-backups-vercel-blob) says how to connect the storage and how to bring a backup back.

---

## Install as an app

- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.
- **Android (Chrome):** menu → **Install app**.
- **Desktop (Chrome / Edge):** the install icon in the address bar.

---

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

---

## License

Copyright (C) 2026 Khaled Elmasry

Trackema is free software: you can redistribute it and change it under the terms of the [GNU Affero General Public License, version 3](LICENSE) only (`AGPL-3.0-only`). It comes without any warranty.

If you run a changed version as a website, its users have to be able to get your source code. The link *Source code* at the bottom of every page is there for that: point `source` in `lib/brand.ts` at your own code.

The TMDB logo, and the titles, texts and pictures that come from TMDB, belong to their owners and are not under this license.
