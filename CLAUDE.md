# CLAUDE.md

@AGENTS.md

The import above is the source of truth for the stack, commands, invariants and patterns.
This file adds how to work in this repo: the working loop and the skills.

## Working loop

1. **Understand before editing.** Read the module and its spec, then `ARCHITECTURE.md` for the flow you touch. Find the existing pattern and follow it; don't invent a second one.
2. **Plan non-trivial changes** (more than one module, a schema change, anything in auth/limits/generation) as a short list: files, invariants at risk, tests to add.
3. **Smallest correct diff.** No drive-by refactors in a bug fix. If something nearby is wrong, mention it instead of fixing it silently.
4. **Prove it.** Run the checks from AGENTS.md → Commands. UI change: look at it on desktop and mobile width. Bug fix: write the failing test first.
5. **Report honestly.** What changed, what was verified and how, and what wasn't (e.g. "real Gemini not tested locally — no key").

Ground rules:
- Never kill or restart a dev server you didn't start. Run your own on other ports (`PORT=4100 pnpm --filter api dev`, `API_URL=http://localhost:4100 pnpm --filter web exec next dev -p 3100`).
- Never read or print `.env` values; ask if a secret is needed.
- Production is real users: no destructive DB commands, no `migrate reset` outside a local database.

## Skills

Each skill has a **trigger** (when to use it), **steps** and a **done when** list.

### `add-api-endpoint`

**Trigger:** a new route or a new action on an existing resource.

1. Put the shared request/response types in `packages/shared/src/types.ts` if the web uses them.
2. DTO in `modules/<domain>/dto/<action>.dto.ts` with `class-validator` decorators and `tr()` messages.
3. Service method holds the logic and filters by `userId`. A check-then-write goes inside a transaction (with `withUserLock` if it touches limits).
4. Controller method: decorator, DTO, `@CurrentUser()`, one service call. `@Public()` only if the route really is public. Add `@Throttle` if it's expensive or abusable.
5. Return through a mapper, never the Prisma row.
6. Call it from the web through `api<T>()`.

**Done when:** a unit test covers the rules (or an e2e test covers the flow), and another user's id gets a `404`.

### `prisma-migration`

**Trigger:** any change to `schema.prisma`.

1. Edit the schema; `pnpm --filter api db:migrate --name <snake_case_what>`.
2. Read the generated SQL. A `NOT NULL` column without a default, a type change or a drop on a populated table is a multi-step migration: add → backfill → tighten in a later PR.
3. Add indexes for the new query patterns.
4. Update `ARCHITECTURE.md §2` if the model changed meaningfully.

**Done when:** `prisma migrate deploy` applies on a fresh DB (CI does this) and on a copy of current data.

### `ai-output-format`

**Trigger:** a change to the prompt, the tags, or a model "losing" a section.

1. The format is produced in `modules/ai/prompt.ts` and parsed in `packages/shared/src/interpretation.ts`. Change both together.
2. Card numbering in the prompt must match what the model should answer. Context (earlier cards, earlier answers) is never numbered like cards to interpret.
3. Keep the closing format reminder at the end of the user prompt — models follow the last instruction best.
4. For a provider issue, log `finishReason` / `stop_reason` and the head and tail of the output. Never log the user's question.
5. Add cases to `prompt.spec.ts` and to the parser tests (markdown-wrapped, partial, untagged output).

**Done when:** unit tests pass and a real reading plus a follow-up succeed with the shared key on a preview or local env with a key.

### `add-ai-provider`

**Trigger:** support for a new LLM vendor or model family.

1. Implement `AiProviderAdapter` in `modules/ai/providers/<name>.adapter.ts`: `stream` as an async generator of text chunks, `listModels`, `classify` (map vendor errors to `AiErrorKind`).
2. Add its id to `AI_PROVIDERS` (`provider-adapter.ts`) and to the provider enum in `schema.prisma` (a migration). Wire the adapter into the `adapters` record in `AiService`. Add key-check messages in `keys/key-check-messages.ts`.
3. Retries, fallbacks and timeouts stay in `AiService`; extend `ai.service.spec.ts` with the new error kinds.
4. Settings UI: `components/settings/AiSettings.tsx`.

**Done when:** check key → save → reading → invalid key message all work, and no key material is logged.

### `debug-production`

**Trigger:** a user-visible failure on prod (Render logs, Sentry, a screenshot).

1. Reproduce the request path from the log: route → service → provider. Note the reading id and status.
2. Check the deploy: `gh api repos/created-with-love/tarot-app/deployments`, then `/statuses` for the latest one, to confirm which commit is live.
3. Find out whether the bug is new (`git log -p` on the files involved) or older code reached through a new path.
4. Fix it with a regression test. If the root cause can't be proven, add the logging that would prove it next time and say so.
5. After merge, verify on prod: `/api/health`, `/api/health/db`, then the affected flow.

### `review-pr`

**Trigger:** asked to review a branch or PR.

Check in this order and report findings ranked by severity, each with a concrete failure scenario:
1. Invariants from AGENTS.md: auth, `userId` filtering, limits under lock, the generation claim, secrets.
2. Correctness: races, error paths, partial failures, what happens on a retry.
3. Contract: `@tarot/shared` types and the tag format changed on both sides.
4. Tests: is the new behaviour pinned down?
5. Then style and naming — briefly.

### `ship`

**Trigger:** work is ready.

1. All checks from AGENTS.md → Commands are green, including `pnpm e2e` if any flow changed.
2. Branch, commit (imperative subject, body with the why), push, `gh pr create` with: summary, root cause (for fixes), how it was verified, what wasn't verified.
3. Watch CI with `gh pr checks`. Never merge — the owner merges.
