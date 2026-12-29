<div align="center">

# ✦ Arkana

**An AI tarot reader with a hand-crafted mystical UI, real-time streamed interpretations and bring-your-own-model support.**

[**Live demo →**](https://tarot-app-beta-seven.vercel.app) &nbsp;·&nbsp; [Architecture (UA)](./ARCHITECTURE.md)

[![CI](https://github.com/created-with-love/tarot-app/actions/workflows/ci.yml/badge.svg)](https://github.com/created-with-love/tarot-app/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-e0234e?logo=nestjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169e1?logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Playwright](https://img.shields.io/badge/E2E-Playwright-2ead33?logo=playwright&logoColor=white)

<img src="docs/screenshots/reading.png" alt="A three-card reading: The Star, Eight of Pentacles, The Sun" width="100%">

</div>

---

## About

Arkana is a full-stack web app for tarot readings in Ukrainian. You ask a question (typed or spoken), the server draws cards with a cryptographically secure RNG, the deck is shuffled and dealt on an animated table, and an LLM interprets each card *in its position and in the context of your question*, streaming the text as it is generated. Readings are saved to a ChatGPT-style history.

It is a personal project I built end-to-end: product, UI/UX, frontend, backend, data model, infrastructure and deployment. The whole stack runs on **free tiers** (Vercel, Render, Neon, Gemini). That was a real constraint, and it shaped several of the engineering decisions described below.

<img src="docs/screenshots/animation.png" alt="Animation storyboard: shuffle, deal, 3D reveal, reading" width="100%">

## Features

- **Readings:** 1-card, 3-card (past / present / future) and a 5-card "Path" spread. 78-card Rider–Waite–Smith deck (1909, public domain), upright and reversed meanings.
- **Animated table:** the deck shuffles, cards fly to layout-computed slots and flip in 3D one by one. A holographic glint follows the cursor. Every animation respects `prefers-reduced-motion`.
- **Streaming interpretations:** each card's meaning, then a synthesized answer, appear progressively over Server-Sent Events. While the model is still thinking, the cards' classic meanings are already shown.
- **Follow-up questions:** under a finished reading you can ask up to three follow-ups. Each draws one more card — never one already on the table — and the model gets the earlier spread, its answer and previous follow-ups as context, so it adds to the reading instead of starting over.
- **Ukrainian and English:** the whole UI, the card meanings, the AI prompt and the API's messages are bilingual. The first visit picks the language from `Accept-Language`, a switch changes it, and each reading remembers the language it was written in.
- **Voice input:** speech-to-text in the UI language through the Web Speech API. The control is hidden where the browser doesn't support it.
- **Accounts:** open sign-up with email/password or **Sign in with Google**, bot protection with Cloudflare Turnstile, an optional invite-only mode, and an onboarding flow (how to ask good questions, optional birth date → zodiac sign, birth card and card of the year that the readings draw on).
- **Bring your own model:** use the free shared key (Gemini Flash-Lite, 3 readings/day) or connect your own **Google Gemini, OpenAI or Anthropic Claude** key. The key is validated against the provider, you pick a model from the ones it can access, and it is stored encrypted. You can delete it at any time.
- **Share a reading:** one click creates a public link (`/s/<id>`) with a server-rendered page and a generated Open Graph image, so it previews nicely in messengers. The owner's name is never shown, and the link can be revoked at any time.
- **Privacy & control:** privacy policy and terms pages, account deletion with all data, sign-out on every device, no trackers or analytics.

| Desktop | Mobile |
|---|---|
| <img src="docs/screenshots/home.png" alt="Home: ask a question" width="100%"> | <img src="docs/screenshots/mobile-home.png" alt="Mobile home" width="260"> |
| <img src="docs/screenshots/reading-text.png" alt="Interpretation" width="100%"> | <img src="docs/screenshots/mobile-reading.png" alt="Mobile reading" width="260"> |
| <img src="docs/screenshots/settings.png" alt="Settings: own AI key" width="100%"> | <img src="docs/screenshots/mobile-text.png" alt="Mobile interpretation" width="260"> |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js client] -- "/api/* (same origin,<br/>httpOnly cookies)" --> V[Vercel<br/>Next.js 15]
  V -- rewrite proxy --> A[Render<br/>NestJS 11 API]
  A -- Prisma 7 + pg adapter --> D[(Neon<br/>PostgreSQL)]
  A -- "shared key<br/>(Flash-Lite first)" --> G[Google Gemini]
  A -- "user's own key<br/>(AES-256-GCM at rest)" --> P[Gemini / OpenAI / Claude]
  B -. ID token .-> GI[Google Identity]
  B -. widget token .-> T[Cloudflare Turnstile]
```

A **pnpm monorepo** with three packages:

| Package | Responsibility |
|---|---|
| `apps/web` | Next.js 15 App Router, React 19, Tailwind CSS 4, Motion. UI, animations, SSE client, auth pages, settings. |
| `apps/api` | NestJS 11 REST + SSE API. Auth, readings, AI providers, encrypted key storage, rate limiting. Prisma 7 on PostgreSQL. |
| `packages/shared` | Code used by both apps: the 78-card deck, spreads, DTO types and the streaming interpretation parser. |

The full request flow, module map, data model and env reference are in [ARCHITECTURE.md](./ARCHITECTURE.md) (Ukrainian).

## Engineering highlights

### Streaming that survives real-world conditions
- **End-to-end SSE.** NestJS `@Sse` → Next.js rewrite → `EventSource`. Compression is disabled on the proxy so events aren't buffered.
- **One tolerant parser for server and client.** The model writes a lightly tagged format (`[1]…[ВІДПОВІДЬ]…[ПІДСУМОК]`). The parser in `packages/shared` runs on every chunk in the browser and once more on the server before saving. It accepts what LLMs actually produce: markdown-wrapped tags, text on the tag line, `ВІДПОВІДЬ:` headings, and plain untagged prose.
- **Generation is decoupled from the connection.** It runs to completion and persists even if the user closes the tab.
- **No duplicate generation across tabs.** A conditional `updateMany` atomically claims a reading, and a second tab waits for the in-flight result instead of generating a second answer.

### Provider-agnostic, failure-aware AI layer
- **Adapters for Gemini, OpenAI and Anthropic** behind one interface: `stream`, `listModels`, `classify`. Every SDK error is mapped to a small taxonomy (`auth`, `quota`, `ratelimit`, `busy`, `notfound`, `bad`), so the retry policy is written once.
- **Before the first byte reaches the client:**
  - overload (`5xx`) is retried with backoff;
  - an exhausted quota (`429`) or a missing model (`404`) moves straight to the next model;
  - a model that stays silent past a **first-chunk timeout** is aborted via `AbortController`.

  After the first byte, nothing is retried, so the user never sees duplicated text.
- **Model discovery instead of hard-coded names.** The server lists the models the key can actually use and ranks them: on the shared key it prefers **Flash-Lite**, whose free daily quota is roughly 25× that of Flash. This came straight from production logs: the original model was retired for new API users, then hit `503 high demand` and `429` quota errors.
- **Problems with a user's own key surface as short, actionable messages**; the provider's own reason (keys redacted) goes to the server log. A per-minute rate limit waits out `Retry-After` and retries; exhausted credit (OpenAI `insufficient_quota`, Gemini `limit: 0`, Claude low balance) is reported at once.

### Security
- **Cookies and tokens:**
  - auth cookies are `httpOnly`, `SameSite=Lax`, and `Secure` in production;
  - a short-lived access JWT plus a refresh JWT whose cookie is path-scoped to `/api/auth`;
  - a per-user `tokenVersion` for "sign out everywhere".
- **First-party proxy:** the browser only talks to its own origin, so there's no CORS to get wrong and no third-party-cookie issues.
- **Encrypted own keys:**
  - AES-256-GCM with a random IV per value and an auth tag that detects tampering;
  - the encryption secret lives only in the server environment, so a database dump alone reveals nothing;
  - the API exposes only the last 4 characters and never logs keys.
- **Passwords:** argon2id, tuned to OWASP's minimum (19 MiB). The library default of 64 MiB could exhaust a 512 MB free instance under a burst of sign-ins.
- **Google sign-in:** the server verifies the ID token's audience and links accounts only by a *verified* email.
- **Rate limits and roles:** per-route rate limits (stricter on sign-up and login), daily reading quotas, and Turnstile on sign-up and login. Admin routes check the role in the database, not in a possibly stale token.
- **Security headers:**
  - a strict Content-Security-Policy that allows only the third parties we embed (Google Identity, Cloudflare Turnstile, Sentry ingest);
  - `frame-ancestors 'none'`, HSTS and `nosniff`;
  - a Permissions-Policy that allows only the microphone, for voice input.

  Verified in a browser test with zero CSP violations.
- **Error monitoring:** optional Sentry on both API and web. Since Sentry 11 collects request bodies, cookies and headers by default, all of that is switched off explicitly: questions, passwords and keys never leave the app. Styled error and 404 pages replace blank crashes.

### Fair randomness
Cards are drawn **on the server** with a partial Fisher–Yates shuffle over `crypto.randomInt`, and each card is reversed with 50% probability. Unit tests check uniqueness, spread sizes and the distribution over 20,000 draws.

### Built for free tiers
- **No keep-alive; a wake-up loader instead.** The free Render instance sleeps after 15 idle minutes (pinging it all day would use up the free hours). Pages ping `/api/health` on load; if it is slow, a full-screen loader says the server is waking up and counts the seconds, disappears as soon as the API answers, and gives up with a "Try again" after 3 minutes. `/api/health` doesn't touch the database, so Neon still scales to zero.
- **The build needs no network for fonts.** They are self-hosted via `@fontsource` after a flaky Google Fonts fetch failed a production build.
- **Card art is processed once by a `sharp` pipeline:** trimming, a warm aged tone, a vignette, WebP output.

### Internationalization without a framework
- **Two languages, strings next to the code.** Components call `tr('укр', 'eng')`; for two languages this is type-safe and simpler than a keyed dictionary. Long texts (legal pages, onboarding rules) have a component per language.
- **One cookie for everyone.** The `lang` cookie is set by the Next.js middleware on the first visit (from `Accept-Language`) and passed on to that same request, so even the first server render is in the right language. The API sees the same cookie through the first-party proxy.
- **`AsyncLocalStorage` in the API.** A middleware stores the request's language, and `tr()` reads it anywhere in the call chain — services, guards and even `class-validator` messages — without threading a parameter through every method.
- **Readings keep their language.** The interpretation's language is saved with the reading; switching the UI later doesn't mix languages inside an old reading.

### UX details
- **Mobile-first layout.** The 5-card spread reflows into 3+2 rows on narrow screens, the sidebar becomes a drawer, and the layout handles safe areas.
- **Accessibility:** ARIA roles on custom radios and dialogs, keyboard support, a pointer cursor on everything clickable, readable typography (Lora for text, Forum for display), sufficient contrast.
- **Native-feeling forms:** native date pickers were replaced with day / month (localized month names) / year fields with live zodiac preview and validation.

## Testing

| Layer | Tooling | What is covered |
|---|---|---|
| Unit (47) | Jest | Card draw (uniqueness, distribution, bounds), interpretation parser (strict, markdown-wrapped, partial and untagged output), AI orchestration (retry/backoff, 429 skip, 404 fallback, first-chunk timeout, restart after a mid-stream 503, model cooldown, model discovery, own-key errors), AES-GCM round-trip / tamper / wrong-secret |
| E2E | Playwright, desktop + Pixel 7 | Invite → onboarding → reading with animation → history → reopen; open sign-up → daily limit → invalid own key → account deletion; saving and deleting an own key verified directly in the database |

```bash
pnpm --filter api test   # unit
pnpm e2e                 # end-to-end (starts the dev servers if needed)
```

Both run in [GitHub Actions](./.github/workflows/ci.yml) on every push and pull request. E2E runs against a real PostgreSQL service container with mock AI responses. Dependabot keeps dependencies up to date.

## Getting started

**Requirements:** Node 22+, pnpm, PostgreSQL.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env       # DATABASE_URL, JWT secrets, KEY_ENCRYPTION_SECRET
cp apps/web/.env.example apps/web/.env.local
pnpm --filter api db:migrate
pnpm dev                                     # web :3000 · api :4000
```

Without `GEMINI_API_KEY`, the API serves deterministic mock interpretations, so the whole app works offline.

## Deployment

| Piece | Host | Notes |
|---|---|---|
| Frontend | Vercel (Hobby) | Root `apps/web`; `API_URL` points to the API |
| API | Render (free) | Blueprint in [`render.yaml`](./render.yaml); migrations run during the build |
| Database | Neon (free) | Use the **direct** (non-pooled) connection string for migrations |
| Cold starts | — | no keep-alive; the wake-up loader explains the 30–60 s start |
| Optional | Google OAuth, Cloudflare Turnstile, Sentry | `GOOGLE_CLIENT_ID`, `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`, `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` |

Every environment variable is documented in [`apps/api/.env.example`](./apps/api/.env.example) and [ARCHITECTURE.md](./ARCHITECTURE.md#6-змінні-середовища).

## Project structure

```
apps/
  api/                 NestJS
    src/config/        env validation (fails fast on a bad environment)
    src/infrastructure/ database (Prisma) · monitoring (Sentry)
    src/common/        cross-cutting HTTP: proxy gate, trust proxy, i18n
    src/modules/       one folder per domain:
      auth/            JWT cookies, guard, Google, Turnstile
      readings/        draw, daily limits, SSE generation, sharing
      ai/              AiService + providers/{gemini,openai,anthropic}.adapter.ts
      keys/            own-key validation & encrypted storage
      users/ invites/ health/
    prisma/            schema + migrations
  web/                 Next.js
    src/app/           (auth) · (main) · (legal) route groups
    src/components/    oracle/ (table, cards, streaming text) · shell/ · settings/
    scripts/           card fetch + sharp processing
packages/shared/       deck, spreads, types, interpretation parser
e2e/                   Playwright specs
```

## Roadmap

- [ ] "Sign in with ChatGPT" (OpenAI's subscription-backed OAuth): the provider layer is ready, pending OpenAI's approval for server-side apps
- [ ] Celtic Cross spread and per-card pages with meanings
- [ ] PWA: installable app, offline history

## Credits

- Card images: the Rider–Waite–Smith deck (1909), illustrated by Pamela Colman Smith. Public domain, sourced from Wikimedia Commons.
- Fonts: Forum and Lora (SIL Open Font License).

## License

[MIT](./LICENSE) © Volodymyr Ivanchenko. Card images are public domain.
