# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Cursor, Copilot…) and for humans who want the short version.
`ARCHITECTURE.md` explains *how the system works*; this file explains *how to change it without breaking it*.

## Snapshot

**Arcana** — an AI tarot reader. Live in production, public portfolio repo.

| | |
|---|---|
| Monorepo | pnpm workspaces, Node ≥ 22 |
| `apps/api` | NestJS 11 · Prisma 7 (`@prisma/adapter-pg`) · PostgreSQL · Jest |
| `apps/web` | Next.js 15 App Router · React 19 · Tailwind 4 · Motion |
| `packages/shared` | `@tarot/shared`: DTO types, deck, spreads, `parseInterpretation` — the contract between api and web |
| `e2e/` | Playwright, desktop + Pixel 7, against a real Postgres and mock AI |
| Deploy | web → Vercel, api → Render, DB → Neon. Browser → Vercel → (`/api` rewrite) → Render |

## Commands

```bash
pnpm install                       # also builds @tarot/shared and runs prisma generate
pnpm dev                           # web :3000 · api :4000 (no GEMINI_API_KEY → mock interpretations)

pnpm --filter api typecheck        # tsc --noEmit
pnpm --filter api lint             # eslint (lint:fix to autofix)
pnpm --filter api test             # Jest unit tests
pnpm --filter web exec tsc --noEmit
pnpm --filter web lint
pnpm --filter web build
pnpm e2e                           # Playwright; starts dev servers unless already running

pnpm --filter api db:migrate       # prisma migrate dev (creates a migration)
pnpm --filter api exec prisma migrate deploy
```

CI (`.github/workflows/ci.yml`) runs exactly these. **A change is done only when all of them pass locally.**

## Map

```
apps/api/src/
  main.ts, app.module.ts
  config/env.validation.ts        every env var is validated here at boot
  infrastructure/database|monitoring   Prisma, Tx type, Sentry — no business logic
  common/http, common/i18n.ts     proxy gate, trust proxy, tr(uk, en)
  modules/<domain>/               auth, users, invites, keys, ai, readings, health
apps/web/src/
  app/(auth|main|legal)/          route groups; s/[shareId] is the public share page
  components/<area>/              oracle, shell, settings, auth, shared
  lib/                            api.ts (client fetch), server-api.ts (server-only), i18n
  middleware.ts                   session gate + header fix-up for /api
packages/shared/src/              types.ts, deck.ts, spreads.ts, interpretation.ts
```

## Invariants — never break these

1. **Auth is enforced in the API, not in Next.** `AuthGuard` is global (`APP_GUARD`); a route is public only with `@Public()`. `middleware.ts` is a UX redirect, not security.
2. **Every query for user data filters by the current user's id** (`where: { id, userId }`). A missing row is `404`, never `403` — don't leak existence.
3. **Daily limits are checked and consumed under `ReadingLimitsService.withUserLock`** (`pg_advisory_xact_lock(hashtext(userId))`). Never check a limit outside the transaction that inserts the reading.
4. **One generator per reading.** `ReadingGenerationService.claim()` is an atomic `updateMany` on status; a second tab waits. Don't add code paths that write `interpretation` without holding the claim.
5. **Generation finishes even if the client disconnects** — the reading must land in history.
6. **Never return a Prisma entity.** Map through `*.mapper.ts` to a DTO type from `@tarot/shared`.
7. **The response format is a contract**: tags `[1]…[N]`, `[РАЗОМ]`/`[TOGETHER]` (five cards only), `[ВІДПОВІДЬ]`/`[ANSWER]`, `[ПЕРІОД]`/`[PERIOD]` (only with a birth date, not in follow-ups), `[КРОК]`/`[STEP]`, `[ПІДСУМОК]`/`[SUMMARY]` are produced by `ai/prompt.ts` and parsed by `parseInterpretation` in `@tarot/shared`. Change both sides together, with tests.
8. **Users' AI keys are encrypted** with `SecretBox` (AES-256-GCM, `KEY_ENCRYPTION_SECRET`). Only the last 4 chars ever leave the API. Never log a key, a token, a cookie or a request body.
9. **All config comes through `ConfigService`**, validated in `config/env.validation.ts`. Add new variables there and to `apps/api/.env.example`. Empty string = unset (that's how Render and `.env` behave).
10. **Secrets never reach the browser.** `PROXY_SECRET` is added by `middleware.ts` / `server-api.ts` on the server side only.

## Backend patterns (NestJS)

- **Feature modules.** One folder per domain under `modules/`. A module imports the modules whose services it uses and exports only what others need. Only `ConfigModule` and `PrismaModule` are global.
- **One class per file, named by role:** `*.module|controller|service|guard|decorator|middleware|filter|mapper|adapter.ts`, DTOs in `dto/*.dto.ts`, tests next to the code as `*.spec.ts`.
- **Thin controllers.** A controller parses the request (DTO, params, `@CurrentUser()`) and calls one service method. Business rules, transactions and user-facing error texts live in services.
- **Split services by responsibility, not by size alone:** `ReadingsService` (CRUD), `ReadingLimitsService` (quotas + lock), `ReadingGenerationService` (AI + SSE), `ReadingSharingService` (public links).
- **Transactions take a `Tx`** (`infrastructure/database/transaction.ts`) so helpers compose inside one `$transaction`. Prefer conditional `updateMany`/`count` checks over read-then-write.
- **Validation** with `class-validator` DTOs; the global `ValidationPipe` uses `whitelist` + `forbidNonWhitelisted`. Messages are localized: `message: () => tr('…', '…')`.
- **Errors**: throw Nest HTTP exceptions with a `tr(uk, en)` message for expected cases; let unexpected errors bubble to `ReportingExceptionFilter` (Sentry). Domain errors from the AI layer are typed (`AiBusyError`, `AiKeyError`, `FirstChunkTimeoutError`) and mapped to messages in one place.
- **AI providers** implement `AiProviderAdapter` (`stream`, `listModels`, `classify`). `AiService` owns retries, fallbacks and timeouts; adapters stay dumb. After the first chunk reached the client, retry only through `onRestart` (it sends a `reset` event so the client drops the partial text) and only for temporary failures.
- **Logging**: `new Logger(Class.name)`. Log ids and lengths, not content.

## Frontend patterns (Next.js)

- **Server Components by default**; `'use client'` only where there is state, effects or browser APIs. Keep the client boundary as low in the tree as possible.
- **Same-origin API.** The browser only calls `/api/*` (rewritten to Nest), so cookies are first-party and there is no CORS. Client code uses `lib/api.ts` (`api<T>(path, { json })`) — it refreshes the session once on `401` and shares that refresh between parallel requests. Server code uses `lib/server-api.ts` (`import 'server-only'`).
- **Types come from `@tarot/shared`** — never redeclare a DTO on the web side.
- **i18n**: strings live next to the code as `tr('укр', 'eng')` (`useI18n()` on the client, `getTr()` on the server). No string keys, no translation files.
- **Streaming**: SSE is consumed by `useReadingStream`; the UI re-parses the accumulated text with `parseInterpretation` on each render. `compress: false` in `next.config.ts` keeps SSE unbuffered — don't remove it.
- **Motion respects `prefers-reduced-motion`** (`MotionConfig` in `Providers`). Animations must not block content: text can arrive before the deal animation ends.
- **Security headers / CSP** live in `next.config.ts`. A new third-party script, frame or `connect-src` must be added there explicitly.
- **Accessibility**: real `<button>`s, labels on inputs, focus visible, layout works from 360 px.

## Data (Prisma + PostgreSQL)

- Schema: `apps/api/prisma/schema.prisma`; generated client in `src/generated/prisma` (gitignored).
- Every schema change is a migration (`pnpm --filter api db:migrate --name <what>`). Never edit an applied migration. Migrations must be safe on a live table: add nullable/defaulted columns first, backfill, then tighten.
- Index what you filter by (`userId, createdAt`). Use enums for statuses.

## Testing

- **Unit (Jest)** for pure logic and orchestration: parsers, card draw, prompt building, AI retry/fallback, crypto. `@nestjs/config` is ESM-only — specs mock `ConfigService`.
- **E2E (Playwright)** for user flows through the real UI, API and DB with mock AI. A bug in a flow gets a regression test at the lowest level that can catch it.
- Tests describe behaviour (`'in a follow-up, numbers only the new card'`), not implementation.

## Code style

- TypeScript strict; no `any` (use `unknown` and narrow). Prettier `printWidth: 120`, single quotes.
- Comments explain **why**, not what. JSDoc on public service methods and non-obvious constants.
- Code and comments in English; user-facing text in Ukrainian + English via `tr`. Project docs (`ARCHITECTURE.md`) are in Ukrainian.
- Small, named functions over clever one-liners. No dead code, no commented-out code.

## Git & PRs

- Branch from `main` (`feat/…`, `fix/…`, `refactor/…`, `docs/…`), open a PR, CI must be green. **Agents never merge and never push to `main`.**
- Commit messages: imperative subject that says what changed and where (`Follow-ups: stop the model re-reading the earlier spread`), body explains why.
- Never commit `.env*` (except `.env.example`), keys or tokens.

## Playbooks

Step-by-step workflows (add an endpoint, change the AI format, write a migration, debug prod, review a PR) are in [`CLAUDE.md`](./CLAUDE.md#skills). They are plain Markdown and apply to any agent.
