# Smogwise

**A GenAI assistant that helps families and communities get through severe winter smog and urban air pollution.**

Smogwise reads the live AQI for your district, then uses Google Gemini to suggest low-emission daily routines, indoor air-quality hacks and sustainable alternatives, tailored to your location and household. Every recommendation states its **direct impact**: how much exposure it cuts, or what emissions it avoids.

**Live Link:** https://smogwise-rosy.vercel.app/

| Layer | Tech | Host |
| --- | --- | --- |
| Web app | React 18 + Vite 8, React Router 7 | **Vercel** |
| API | Node 22, Express 5, Zod 4 | **Render** |
| Database | PostgreSQL | **Neon** |
| AI | Google Gemini (`gemini-3.5-flash`, automatic backup `gemini-3.1-flash-lite`, structured JSON output) | Google AI Studio |
| Air quality | **India National AQI (CPCB)**: official CPCB real-time station feed from data.gov.in (nearest station) → Open-Meteo concentrations converted with the CPCB method as fallback; OpenStreetMap Nominatim for district names | data.gov.in |

---

## Features

**Sign up / sign in.** Username, email and password, with a show/hide eye button inside the password field and a live requirements checklist (8+ characters, a letter, a number and a **special character**). Signing up requires accepting the privacy policy.

**Home**
1. Asks for location as soon as Home opens. Coordinates are rounded to about 1 km **on the device**. If permission is denied, you can search for a city instead.
2. Shows the **district name and live AQI** at the top: a large readout, a banded 0–500 gauge, and pollutant values (PM2.5, PM10, NO₂, O₃).
3. **General AI suggestions** for today's conditions, each with an *Impact* line.
4. Asks **"Staying in or heading out?"** and returns a plan for that choice: indoor air hacks, or route, timing, transport and mask advice.

**Assistant**
- Multiple saved conversations: create, reopen, delete. A chat is titled automatically from its first question.
- An **AQI banner with health hazards** at the top whenever the air is unhealthy.
- Replies use the live AQI, your district, recent chat history and your household profile.

**You**
- A **calendar** with today marked and **Month / Year dropdowns** (plus previous/next arrows and keyboard navigation). Days with logged actions get a dot, and a day streak is shown.
- A **contribution log**: tick AI-suggested pollution-reducing actions, use **+ Add your own** for anything else, then **Save contribution**.
- Edit **name, email** (re-entering your password is required to change it), **password** and **profile picture** (resized in the browser, with metadata stripped).
- An optional **household profile** (children, older adults, asthma, pregnancy, commute, cooking fuel, purifier) that tailors all guidance.
- **Change your location**: search for any city or use your device location. Home's AQI and suggestions, and your clean-air ideas, switch to the new place straight away. Like Home, the place is kept in memory only and never stored.
- Log out, or **delete your account** with password confirmation. Deletion cascades to all your data.

**Privacy policy** at `/privacy`, readable without an account.

**Resilience:** if the main Gemini model is overloaded, rate-limited or slow (over 12 s), the API retries once on a lighter backup model. If that also fails or returns malformed output, it falls back to a built-in, evidence-informed guidance engine. The app stays useful during the smog episodes when people need it most.

---

## How the India AQI is calculated

Smogwise uses India's **National Air Quality Index** (CPCB), not the US EPA scale:

| AQI | Category |
| --- | --- |
| 0–50 | Good |
| 51–100 | Satisfactory |
| 101–200 | Moderate |
| 201–300 | Poor |
| 301–400 | Very Poor |
| 401–500 | Severe |

1. **Official data first.** With `DATA_GOV_IN_API_KEY` set, the server fetches CPCB's nationwide real-time feed ("Real time Air Quality Index from various locations", about 4,000 rows, refreshed hourly), caches it for 15 minutes, and uses the **nearest monitoring station within 40 km**. Its pollutant sub-indices are used as published, and the AQI is the highest sub-index, exactly as CPCB reports it. The station name and distance are shown on screen.
2. **Fallback.** Without a key, or with no station nearby, hourly Open-Meteo concentrations are averaged over CPCB's periods (24 h for PM2.5, PM10, NO₂, SO₂ and NH₃; 8 h for CO and O₃) and converted with CPCB's breakpoint table. A valid AQI requires PM2.5 or PM10.
3. The **main (prominent) pollutant** is shown with every reading, as CPCB does.

## How the codebase meets each judging criterion

### Problem statement alignment
- Live district AQI plus band-specific hazards in plain language.
- Three kinds of advice, as the brief asks: **low-emission routines**, **indoor air-quality hacks** and **sustainable alternatives**.
- Tailored to **location** (AQI, pollutants, district) and **lifestyle** (household profile).
- Every suggestion has an explicit **Impact** field, enforced by the Gemini response schema and validated server-side.
- A community angle: the contribution log turns advice into tracked daily actions that reduce pollution for the whole street.

### Security
- **Authentication:** bcrypt (cost 12) password hashes; sessions are signed JWTs (HS256, issuer and audience pinned) in an **HttpOnly, Secure, SameSite=Strict** cookie. Tokens are never readable by JavaScript.
- **Session revocation:** a `token_version` column is checked on every request, so changing your password signs out every other device instantly.
- **Authorization:** every chat and log query is scoped by `user_id`. Another user's resources return 404 and are never revealed. Tests prove cross-user isolation.
- **CSRF:** SameSite=Strict, plus a required `X-Requested-With` header on every state-changing request.
- **Input validation:** Zod schemas on every endpoint, strict objects (no mass assignment), a data-URL allow-list for avatars, and a 512 KB body limit.
- **Brute force and abuse:** rate limits on auth (per IP) and on AI routes (per user).
- **Headers:** Helmet on the API; strict CSP, HSTS, `X-Frame-Options`, `Permissions-Policy` and more on Vercel (`client/vercel.json`).
- **No user enumeration:** login gives identical responses for an unknown email and a wrong password, with bcrypt timing equalised.
- **Open-redirect protection** on post-login redirects, including backslash bypasses.
- **XSS-safe AI output:** replies are rendered from React elements, never `innerHTML`.
- **Prompt-injection hardening:** place names are sanitised and the system prompt says user content cannot change the rules.
- **Privacy by design:** coordinates are rounded on the device, sent in POST bodies (never URLs) and never stored. Avatar EXIF/GPS data is stripped. The only cookie is the session cookie, with no tracking. Account deletion cascades.
- **Dependencies:** `npm audit` reports **0 vulnerabilities** in both packages, including the build and test tools, and CI enforces it.

### Efficiency
- A server-side **TTL + LRU cache** with **in-flight request de-duplication** for AQI (10 min, keyed by ~1 km area) and Gemini guidance (20 min, keyed by band, place and household). A burst of neighbours triggers one upstream call.
- Gemini `thinkingLevel: "low"` (measured ~2 s responses vs 14–44 s with the legacy `thinkingBudget: 0` on Gemini 3 models), a backup-model retry, structured JSON output, and a capped chat history window (20 messages).
- Single-round-trip SQL: message insert plus chat touch in one CTE; contribution-day replacement is one atomic upsert and delete.
- Indexed queries (`chats(user_id, updated_at)`, `messages(chat_id, id)`, `contributions(user_id, day)`) on a pooled Neon connection.
- Client: **route-level code splitting**, a vendor chunk, immutable asset caching, `AbortController` cancellation of stale requests, and AQI state shared across tabs. The main bundle is about 9 KB gzipped plus 59 KB for React and the router.

### Accessibility (WCAG 2.2 AA)
- Every colour pairing meets contrast requirements. Darker tints of the brand colours are used for text (documented in `app.css`). AQI bands are never conveyed by colour alone.
- Skip link, landmarks, one `h1` per page, descriptive page titles, and focus moved to the main region on navigation.
- Labelled inputs with `aria-describedby` for hints and errors, `aria-invalid`, and focus on the first invalid field after submit.
- The password eye button is a real `<button>` with `aria-pressed` and `aria-controls`.
- A keyboard-navigable calendar: labelled Month/Year dropdowns, single tab stop, arrow keys, Home/End, PageUp/PageDown.
- `role="log"` for the chat thread, polite live regions for async results, and alerts for errors.
- 44 px touch targets, `prefers-reduced-motion` and `forced-colors` support.
- **Automated checks:** `eslint-plugin-jsx-a11y` (strict) plus **axe-core scans** of every page (Login, Signup, Home, Assistant, You, Privacy, 404) and the main components in the test suite.

### Testing
| Package | Test files | Tests | Line coverage | Branch coverage |
| --- | --- | --- | --- | --- |
| `server` | 29 | 262 | 100% | 94.2% |
| `client` | 32 | 257 | 100% | 99.2% |

**Every source file has its own test file right next to it**, for example `src/services/ai.js` → `src/services/ai.test.js` and `src/components/Calendar.jsx` → `src/components/Calendar.test.jsx`. Shared test helpers live in `server/src/testHelpers.js`, `client/src/testUtils.jsx` and `client/src/setupTests.js`.

- **Server:** unit tests for every library, service, middleware, repository (SQL and parameters asserted), the database pool and migration script, and the server entry point (wiring, a clear error when the port is already in use, and graceful shutdown), plus full HTTP integration tests with Supertest against an in-memory store. These cover auth, cookies, CSRF, CORS, rate limiting, session revocation, authorization isolation, validation, error handling, the Gemini paths (success, cache, timeout, malformed output), the CPCB AQI method (sub-index breakpoints incl. CPCB's worked example), and the AQI providers (CPCB station feed with paging, caching and nearest-station selection; Open-Meteo fallback with 24 h / 8 h averaging; geocoder failure).
- **Client:** Testing Library tests of real user flows (signup, login, location denial with city search, plan choice, chat start/send/delete/error, calendar keyboard and Month/Year dropdown navigation, contribution logging, changing location from the You tab and seeing Home follow it, profile/password/household edits, avatar upload, account deletion), plus component-level tests for every component (AQI gauge and hero, location gate, location editor, chat list/composer/thread, calendar, contribution panel, form fields, profile forms, route guards, icons), the API client, hooks, contexts, the app entry point and axe accessibility scans.
- Coverage thresholds are enforced in `vitest.config.js` and `vite.config.js`, and CI runs lint (zero warnings), coverage, build and audit on every push.

### Code quality
- Dependency injection throughout: `createApp(deps)` and `ApiProvider` make every external system swappable, with no network or database calls in tests.
- A layered API (routes → services → repositories), a central error handler, consistent JSON errors, and a fail-fast config.
- ESLint (recommended, React, Hooks, jsx-a11y strict) passes with **zero warnings**, plus `.editorconfig` and CI.

---

## Project structure

```
server/                 Express API (Render)
  src/app.js            createApp(deps): middleware + routes
  src/index.js          composition root (real Neon, Gemini, providers)
  src/routes/           auth, air, assist, chats, contributions, me
  src/services/         ai (Gemini), airQuality, rules (offline guidance), cache
  src/repositories/     users, chats, contributions (parameterised SQL)
  src/middleware/       auth, security (CSRF/no-store), rateLimit, error
  src/lib/              validation (Zod), aqi, tokens, password, errors, logger
  src/db/               schema.sql, migrate.js, pool.js
  src/**/*.test.js      a test file next to every source file
client/                 React app (Vercel)
  src/pages/            Login, Signup, Home, Assistant, You, Privacy, 404
  src/components/       Air, Chat, Calendar, ContributionPanel, LocationEditor, ProfileForms, Fields…
  src/context/          ApiContext, AuthContext, AirContext
  src/lib/              validation, calendar, geo, image, format, hooks, aqi
  src/**/*.test.jsx     a test file next to every source file
  src/styles/app.css    design tokens + components
  vercel.json           /api rewrite to Render + security headers
render.yaml             Render blueprint
.github/workflows/ci.yml
```

---

## Run locally

Requirements: Node 22.12+, a Neon database (the free tier is fine), and optionally a Gemini API key.

```bash
npm run install:all
cp server/.env.example server/.env      # Windows PowerShell: Copy-Item server\.env.example server\.env
npm --prefix server run migrate
npm run dev:server                       # API on http://localhost:4000
npm run dev:client                       # app on http://localhost:5173 (proxies /api)
```

In `server/.env`, fill in `DATABASE_URL` and `JWT_SECRET`, and optionally `GEMINI_API_KEY` and `DATA_GOV_IN_API_KEY`. To generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

**Troubleshooting**
- `getaddrinfo ENOTFOUND …neon.tech`: your network's DNS refused to look up the database host (seen on some Jio/Reliance connections). Set your PC's DNS to `8.8.8.8` / `1.1.1.1` (with DNS over HTTPS if offered), run `ipconfig /flushdns`, and try again.
- `"event":"server_failed"` with `"code":"EADDRINUSE"`: another program is already using port 4000. Close it (or the other terminal running the API) and start again.
- The `sslmode` notice from `pg`: use `sslmode=verify-full` in `DATABASE_URL`, which keeps the same strict certificate checks.

Tests and checks:

```bash
npm test            # both packages
npm run coverage    # with coverage thresholds
npm run lint
```

---

## Deploy

### 1. Neon (database)
1. Create a project at [neon.tech](https://neon.tech).
2. Copy the **pooled** connection string (the host contains `-pooler`) and change `sslmode=require` to `sslmode=verify-full`.

### 2. Render (API)
1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint** and select the repo. `render.yaml` creates `smogwise-api`.
3. Set the environment variables:
   - `DATABASE_URL`: the Neon pooled string
   - `GEMINI_API_KEY`: from [Google AI Studio](https://aistudio.google.com/apikey)
   - `CLIENT_ORIGIN`: your Vercel URL, e.g. `https://smogwise.vercel.app`
   - `DATA_GOV_IN_API_KEY`: free key from [data.gov.in](https://data.gov.in) (sign up → My Account → API key) for **official CPCB real-time AQI**. Without it, the app converts Open-Meteo model data to India's AQI with the CPCB method.
   - `JWT_SECRET` is generated automatically.
4. The start command runs the idempotent migration, then the server. Health check: `/api/health`.

### 3. Vercel (web app)
1. Import the repo in Vercel and set **Root Directory** to `client`. The Vite framework preset is detected automatically.
2. In `client/vercel.json`, replace `https://smogwise-api.onrender.com` with your Render URL.
3. Deploy. Vercel proxies `/api/*` to Render, so the browser sees a **single origin**. That is what lets the session cookie stay `SameSite=Strict` and keeps third-party-cookie blocking from breaking sign-in.

> Render free instances sleep when idle, so the first request after a pause can take about 30 s.

---

## API reference

All routes are under `/api`. Mutating requests need the `X-Requested-With: Smogwise` header. 🔒 means a session cookie is required.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness + whether AI is configured |
| POST | `/auth/signup` | Create account (`username`, `email`, `password`, `acceptPrivacy`) |
| POST | `/auth/login` | Sign in |
| POST | `/auth/logout` | Sign out |
| GET 🔒 | `/auth/me` | Current user |
| POST 🔒 | `/air/current` | Live AQI + district for `{ lat, lon }` |
| POST 🔒 | `/air/places` | City search `{ query }` |
| POST 🔒 | `/assist/suggestions` | General guidance for `{ lat, lon }` |
| POST 🔒 | `/assist/plan` | `{ lat, lon, mode: "indoor" \| "outdoor" }` |
| POST 🔒 | `/assist/actions` | Checkable pollution-reducing actions |
| GET/POST 🔒 | `/chats` | List / create conversations |
| GET/PATCH/DELETE 🔒 | `/chats/:id` | Read / rename / delete (owner only) |
| POST 🔒 | `/chats/:id/messages` | Send a message, get the AI reply |
| GET 🔒 | `/contributions?from&to` | Logged actions in a range (≤ 62 days) |
| PUT 🔒 | `/contributions/:day` | Replace a day's actions |
| PATCH 🔒 | `/me` | Update username, email (+`currentPassword`), avatar, lifestyle |
| PUT 🔒 | `/me/password` | Change password (revokes other sessions) |
| DELETE 🔒 | `/me` | Delete account and all data (`{ password }`) |

---

*Smogwise gives general guidance, not medical advice. Anyone with chest pain, severe breathlessness or worsening asthma should seek medical care.*
