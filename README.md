# Аркана — гадання на таро

Приватний веб-додаток для гадання на таро. Доступ лише за інвайт-посиланням.

| Частина | Технології |
|---|---|
| `apps/web` | Next.js 15, Tailwind 4, Motion (анімації), Web Speech API (голос) |
| `apps/api` | NestJS 11, Prisma 7 + PostgreSQL, JWT у httpOnly-cookie, Gemini |
| `packages/shared` | колода (78 карт), розклади, типи, парсер тлумачення |

Next проксує `/api/*` на Nest (`next.config.ts`), тому cookie лишаються first-party і CORS не потрібен.

## Локальний запуск

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # заповніть DATABASE_URL і секрети
cp apps/web/.env.example apps/web/.env.local
pnpm --filter api db:migrate                 # створює таблиці
pnpm dev                                     # web :3000, api :4000
pnpm --filter api invite 1                   # друкує посилання-запрошення
```

Без `GEMINI_API_KEY` API віддає тестові (мок) тлумачення, тож усе можна розробляти офлайн.

Щоб зробити себе адміном (тоді зможете створювати інвайти через `POST /api/invites`):
```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'you@example.com';
```

## Тести

```bash
pnpm --filter api test   # unit: тасування, парсер
pnpm e2e                 # Playwright: інвайт → онбординг → гадання → історія (desktop + mobile)
```

## Деплой (усе безкоштовно)

1. **Neon** (neon.tech): створіть проєкт і скопіюйте connection string (`...?sslmode=require`).
2. **Google AI Studio** (aistudio.google.com): створіть API-ключ.
3. **Render**: New → Blueprint → оберіть цей репозиторій (`render.yaml`). Вкажіть `DATABASE_URL` і `GEMINI_API_KEY`. Міграції запускаються під час збірки.
4. **Vercel**: імпортуйте репозиторій, Root Directory `apps/web`, змінна `API_URL=https://<ваш-сервіс>.onrender.com`.
5. **Keep-alive**: на cron-job.org (безкоштовно) створіть задачу, яка кожні 10 хвилин відкриває `https://<ваш-сервіс>.onrender.com/api/health`, щоб безкоштовний Render не засинав. GitHub cron не використовуємо: у приватному репозиторії він з'їв би безкоштовні хвилини Actions.
6. **Перше запрошення.** Поки в базі немає жодного користувача, API при старті сам створює запрошення і пише його в лог: Render → ваш сервіс → **Logs**, рядок `FIRST INVITE (becomes admin): …/invite/<token>`. Хто зареєструється за ним, той стане адміном. Усі наступні запрошення: кнопка **«Запросити»** у боковому меню (її бачить лише адмін).

## Публічний запуск (необов'язкові сервіси)

- **Вхід через Google:** Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → Web application. Authorized JavaScript origins: адреса сайту на Vercel. Client ID вставте в Render як `GOOGLE_CLIENT_ID`. На OAuth consent screen потрібні лише базові дозволи (email, profile), перевірка Google для них не потрібна.
- **Захист від ботів:** Cloudflare → Turnstile → Add widget (домен сайту на Vercel). Site key і Secret key вставте в Render як `TURNSTILE_SITE_KEY` і `TURNSTILE_SECRET_KEY`.
- **Контакт** на сторінках «Конфіденційність» і «Умови»: Vercel → `NEXT_PUBLIC_CONTACT_EMAIL`.
- `REGISTRATION_MODE=invite` повертає режим «лише за запрошенням».

## Зображення карт

Колода Rider–Waite–Smith 1909 року (ілюстрації Памели Колман Сміт) є суспільним надбанням. Як оновити зображення:
```bash
node apps/web/scripts/fetch-cards.mjs /tmp/cards-raw              # завантажити з Wikimedia Commons
node apps/web/scripts/process-cards.mjs /tmp/cards-raw apps/web/public/cards   # стилізувати → WebP
```
