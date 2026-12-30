# Архітектура «Аркани»

Як влаштовані фронтенд, бекенд і база даних: точки входу, ключові файли і шлях одного запиту від кліку до відповіді.

```
Браузер ──► Next.js (apps/web, :3000) ──/api/* проксі──► NestJS (apps/api, :4000) ──► PostgreSQL
                                                              │
                                                              └──► Google Gemini (тлумачення)
                        packages/shared — колода, розклади, типи, парсер (використовують обидва)
```

Монорепо на pnpm workspaces (`pnpm-workspace.yaml`). Команда `pnpm dev` у корені паралельно запускає `dev` у трьох пакетах: shared (tsc --watch), api і web.

---

## 1. Спільний пакет: `packages/shared`

Код, потрібний і фронту, і бекенду. Компілюється в `dist/` (CommonJS), щоб NestJS міг його підключити. Збирається автоматично під час `pnpm install` (postinstall).

| Файл | Що містить |
|---|---|
| `src/deck.ts` | Усі 78 карт: `id` (наприклад `major-00`, `cups-07`; це ж ім'я картинки `/cards/<id>.webp`), назви UA/EN, ключові значення в прямому та перевернутому положенні. Функція `getCard(id)`. |
| `src/spreads.ts` | Розклади `ONE`, `THREE`, `PATH` і службовий `CLARIFY` (одна карта для уточнення): назви і позиції двома мовами (`L10n = {uk, en}`). Кількість позицій визначає, скільки карт тягнути. `SPREAD_TYPES` — лише ті, що можна обрати для нового питання; `MAX_FOLLOW_UPS = 3`. |
| `src/lang.ts` | `Lang = 'uk' \| 'en'`, `LANG_COOKIE`, `isLang()`. |
| `src/types.ts` | Контракт API: `PublicUser`, `ReadingDto`, `DrawnCard`, `ReadingListItem`, `ReadingStreamEvent` (події SSE). |
| `src/interpretation.ts` | Формат відповіді моделі і `parseInterpretation()`. Модель пише текст із тегами `[1]`, `[2]`…, `[ВІДПОВІДЬ]`, `[ПІДСУМОК]` (англійською — `[ANSWER]`, `[SUMMARY]`; парсер приймає обидва варіанти). Парсер працює і з неповним текстом, тому фронт розбирає відповідь просто під час стріму. |
| `src/zodiac.ts` | `zodiacSign("YYYY-MM-DD")`: знак зодіаку за датою народження. |
| `src/birth-cards.ts` | Карта народження і карта року (сума дати → старший аркан), денне чи нічне народження за часом. |

Колода зберігається в коді, а не в БД: вона статична, а в базі лежать лише `cardId`.

---

## 2. База даних: PostgreSQL + Prisma 7

- **Схема:** `apps/api/prisma/schema.prisma`
- **Міграції:** `apps/api/prisma/migrations/` (створюються командою `pnpm --filter api db:migrate`)
- **Конфіг CLI:** `apps/api/prisma.config.ts` (бере `DATABASE_URL` з `.env`)
- **Згенерований клієнт:** `apps/api/src/generated/prisma/` (у `.gitignore`, генерується командою `prisma generate` під час install і build)

Prisma 7 підключається до Postgres через драйвер-адаптер `@prisma/adapter-pg` (див. `src/prisma/prisma.service.ts`).

### Таблиці

| Модель | Призначення | Важливі поля |
|---|---|---|
| `User` | користувач | `email` (унікальний), `passwordHash` (argon2), `name`, `birthDate?`, `birthTime?`, `zodiacSign?`, `role` (USER/ADMIN/GUEST), `onboardedAt?` (чи бачив правила), `tokenVersion` (збільшується, щоб анулювати всі refresh-токени), `invitedById` |
| `Invite` | запрошення | `token` (унікальний, випадковий), `maxUses`, `usedCount`, `expiresAt?` |
| `Reading` | одне гадання | `userId`, `question`, `spreadType`, `status` (enum `ReadingStatus`: `pending` → `streaming` → `done` / `failed`), `claimedAt?` (коли генерацію «забрав» запит), `interpretation` (JSON: `{cards:[{position,short}], answer}`), `summary` (назва для історії), `lang` (`uk`/`en`), `parentId?` (уточнення → кореневе гадання), `shareId?` |
| `ReadingCard` | карта в гаданні | `readingId`, `cardId`, `position`, `reversed`; пара (readingId, position) унікальна |

Зв'язки: `User 1─* Reading 1─* ReadingCard`, `Invite 1─* User` (хто за яким запрошенням зареєструвався). Якщо видалити гадання, каскадно видаляються і його карти.

---

## 3. Бекенд: NestJS (`apps/api`)

### Структура `src/`

```
src/
├── main.ts                    bootstrap: middleware, глобальні pipe/filter, порт
├── app.module.ts              кореневий модуль: конфіг, rate limit, підключення модулів
├── config/
│   └── env.validation.ts      перевірка змінних середовища на старті (+ дефолти чисел)
├── infrastructure/            адаптери до зовнішнього світу, без бізнес-логіки
│   ├── database/              PrismaModule, PrismaService, тип Tx (клієнт усередині транзакції)
│   └── monitoring/            Sentry: initMonitoring/reportError, ReportingExceptionFilter
├── common/                    наскрізні HTTP-утиліти, не прив'язані до жодного модуля
│   ├── http/                  proxy-gate.middleware.ts, trust-proxy.ts
│   └── i18n.ts                мова запиту (AsyncLocalStorage) і tr(uk, en)
├── modules/                   функціональні модулі, по одному на домен
│   ├── auth/                  вхід/реєстрація, JWT, guard, декоратори доступу
│   ├── users/                 профіль, видалення акаунта
│   ├── invites/               запрошення
│   ├── keys/                  власні ключі AI (шифрування — secret-box.ts)
│   ├── ai/                    тлумачення: AiService + адаптери провайдерів
│   ├── readings/              гадання: створення, ліміти, генерація (SSE), «поділитися»
│   └── health/                health-check (лоадер пробудження) і діагностика
└── generated/prisma/          клієнт Prisma (генерується, у .gitignore)
```

Домовленості, яких дотримується код:

- **Один клас — один файл**, назва за роллю: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.guard.ts`, `*.decorator.ts`, `*.middleware.ts`, `*.filter.ts`, `*.mapper.ts`, `*.adapter.ts`, DTO у `dto/*.dto.ts`, тести поруч як `*.spec.ts`.
- **Контролер — лише HTTP:** розбирає запит (DTO, параметри, cookie) і викликає сервіс. Бізнес-правила, транзакції та тексти помилок живуть у сервісах.
- **Мапери** (`users.mapper.ts`, `readings.mapper.ts`) перетворюють рядки БД на публічні DTO з `@tarot/shared`. Сутність Prisma ніколи не віддається назовні як є.
- **Залежності між модулями явні:** модуль імпортує той, чий сервіс використовує (`ReadingsModule` → `AiModule`, `KeysModule`), а експортує лише те, що потрібно іншим. Глобальні тільки `ConfigModule` і `PrismaModule`.
- **Конфіг лише через `ConfigService`**, провалідований на старті (`config/env.validation.ts`). Без обов'язкових змінних або з невалідним числом застосунок не стартує й показує зрозумілу помилку. `process.env` напряму читають тільки Sentry (він ініціалізується до Nest) і cookie-хелпер (`NODE_ENV`).

### Точка входу

**`src/main.ts`** створює застосунок з такими налаштуваннями:
- `setGlobalPrefix('api')`: усі маршрути починаються з `/api`;
- `cookieParser()`: токени приходять у cookie;
- глобальний `ValidationPipe`: DTO перевіряються декораторами `class-validator`, а зайві поля відхиляються;
- `trust proxy` з `TRUST_PROXY` (`common/http/trust-proxy.ts`): скільки проксі-хопів довіряти. Від цього залежить `req.ip`, за яким рахує rate limit. Порожньо = довіряти всьому `X-Forwarded-For` (його може підробити клієнт); значення підбирається через `GET /api/health/ip` (лише ADMIN). У продакшні: клієнт → Vercel → Cloudflare → Render, тобто `4`.
- `proxyGate` (`common/http/proxy-gate.middleware.ts`): якщо задано `PROXY_SECRET`, API приймає лише запити з заголовком `x-proxy-secret` (його додає Next), крім `/api/health*`. Без цього будь-хто міг би звертатися на URL Render напряму з вигаданим `X-Forwarded-For` і обходити rate limit.

**`src/app.module.ts`** — кореневий модуль. Він підключає `ConfigModule` (змінні з `.env`, перевірені `validateEnv`), `ThrottlerModule` (rate limit: 120 запитів на хвилину, для логіну й реєстрації окремо суворіше), `PrismaModule` і всі функціональні модулі.

### Модулі

| Модуль | Ключові файли | Що робить |
|---|---|---|
| `auth/` | `auth.controller.ts`, `auth.service.ts`, `tokens.service.ts`, `google-identity.service.ts`, `turnstile.service.ts`, `password.ts`, `guards/auth.guard.ts`, `decorators/*`, `auth-cookies.ts`, `auth.constants.ts` | Реєстрація, вхід (пароль і Google), оновлення токенів, вихід. Глобальний guard; `@Public()`, `@AdminOnly()`, `@CurrentUser()`. |
| `invites/` | `invites.service.ts`, `invites.controller.ts` | Перевірка і «витрачання» запрошень, створення запрошень (лише ADMIN). |
| `users/` | `users.controller.ts`, `users.service.ts`, `users.mapper.ts` | `GET/PATCH /api/users/me`: профіль, дата народження, позначка «онбординг пройдено». `DELETE /api/users/me`: видалення акаунта (підтвердження email). |
| `readings/` | `readings.service.ts` (створення, уточнення, історія), `reading-limits.service.ts` (денні ліміти + advisory lock), `reading-generation.service.ts` (генерація й SSE), `reading-sharing.service.ts` (публічні посилання), `readings.mapper.ts`, `draw-cards.ts` | Гадання від витягування карт до збереженого тлумачення. |
| `ai/` | `ai.service.ts`, `ai.errors.ts`, `prompt.ts`, `mock-interpretation.ts`, `providers/*.adapter.ts`, `providers/provider-errors.ts` | Тлумачення через спільний ключ Gemini або власний ключ користувача (Gemini / OpenAI / Claude); повтори, запасні моделі, мок без ключа. |
| `keys/` | `keys.controller.ts`, `keys.service.ts`, `secret-box.ts` | Власні ключі AI: перевірка (список моделей), шифроване збереження (`SecretBox`, AES-256-GCM), вибір моделі та активного провайдера. |
| `health/` | `health.controller.ts` | `GET /api/health` (його пінгує лоадер пробудження на сторінках), `/health/db`, `/health/ip` (лише ADMIN). |

### Автентифікація (як це працює)

1. **Реєстрація:** `POST /api/auth/register` (`AuthService.register`). В одній транзакції БД перевіряється, що email вільний, потім викликається `InvitesService.consume()`. Він атомарно робить `usedCount + 1` лише за умови `usedCount < maxUses`, тож два паралельні запити не використають одноразове запрошення двічі. Після цього створюється `User`.
2. Після реєстрації чи входу сервер ставить **три cookie** (`auth/auth-cookies.ts`, назви й TTL — в `auth/auth.constants.ts`), усі httpOnly:
   - `at`: access JWT на 15 хвилин, path `/`;
   - `rt`: refresh JWT на 30 днів, path `/api/auth` (браузер шле його лише на auth-ендпоінти);
   - `sess=1`: несекретний маркер, по якому Next middleware розуміє, що сесія є.
3. **`AuthGuard`** (`auth/guards/auth.guard.ts`) зареєстровано глобально через `APP_GUARD`, тобто він захищає всі маршрути, крім позначених `@Public()`. Guard перевіряє JWT із cookie `at` (через `TokensService`) і кладе `{id, role}` у `req.user`, а `@CurrentUser()` дістає його в контролері. Якщо в маршруту є `@AdminOnly()`, guard додатково перевіряє роль.
4. **Оновлення:** `POST /api/auth/refresh` перевіряє `rt` і `tokenVersion` користувача, після чого видає нову пару токенів.
5. `POST /api/auth/logout` чистить cookie. `logout-all` збільшує `tokenVersion`, і всі старі refresh-токени стають недійсними.

### Реєстрація, Google і захист від ботів

- **Режим реєстрації** задає `REGISTRATION_MODE`: `open` (за замовчуванням) — будь-хто; `invite` — лише за запрошенням. `GET /api/auth/config` віддає фронтенду режим, Google Client ID і ключ сайту Turnstile.
- **Вхід через Google:** фронтенд (Google Identity Services) отримує ID-токен і шле його на `POST /api/auth/google`. Сервер перевіряє токен (`google-auth-library`, audience = `GOOGLE_CLIENT_ID`), потім знаходить користувача за `googleId`, прив'язує наявний акаунт за підтвердженим email або створює новий. У таких акаунтів немає пароля (`passwordHash = null`).
- **Turnstile** (`auth/turnstile.service.ts`): якщо задано `TURNSTILE_SITE_KEY` і `TURNSTILE_SECRET_KEY`, реєстрація email+паролем вимагає токен перевірки. Без ключів перевірка вимкнена.
- **Паролі:** argon2id з 19 МіБ пам'яті (мінімум OWASP): дефолтні 64 МіБ могли вичерпати 512 МБ безкоштовного Render.
- Перший зареєстрований користувач стає адміном (гості не рахуються).

### Гостьове гадання (без реєстрації)

- **Навіщо:** відвідувач бачить продукт до реєстрації, але найцінніше (історія, уточнення, шеринг, 3 гадання на добу) лишається за акаунтом.
- **Старт:** кнопка «Спробувати одне гадання без реєстрації» на `/login` → `POST /api/auth/guest` (Turnstile, якщо увімкнено; 3 на годину з IP). `AuthService.guest` створює `User` з роллю `GUEST` і адресою `guest-…@guest.arcana.invalid` (домен `.invalid` зарезервований, зареєструватися з ним не можна) і ставить звичайні cookie сесії плюс два гостьові: `gst` (підписаний id гостя, path `/api/auth`, 7 днів, у production `SameSite=None`, щоб дійти до Google redirect) і маркер `guest` для middleware (гість може відкрити `/login` і `/register`). Якщо браузер уже гість, той самий гість відновлюється, а не створюється новий.
- **Обмеження:** `GUEST_DAILY_CAP` (100) гостей на 24 год на всіх; перевірка під `pg_advisory_xact_lock(hashtext('guest-sessions'))`. `0` або `REGISTRATION_MODE=invite` вимикає режим (`GET /api/auth/config` → `guest: false`). Гостю дозволено **одне** гадання за весь час (`GUEST_READING_LIMIT` у `ReadingLimitsService`). Ключі, уточнення і шеринг позначені `@MembersOnly()`: `AuthGuard` відповідає гостю 403 з порадою зареєструватися.
- **Перенесення:** `register`, `login`, `google` і `google/redirect` читають `gst`; `AuthService.claimGuest` у тій самій транзакції переносить гадання гостя на акаунт (`updateMany`) і видаляє гостя. Узяти можна лише користувача, який досі `GUEST`.
- **Прибирання:** гості старші 7 днів видаляються разом із гаданнями при кожному старті нового гостя (окремого планувальника немає).
- **Фронтенд:** `isGuest` в `AppContext`; замість уточнень і шерингу під відповіддю — `GuestCta.tsx` («Зберегти гадання» → `/register?from=guest`); сайдбар показує «Створити акаунт» і «Увійти» замість налаштувань, профілю й виходу.

### Власні ключі AI

- `POST /api/keys/check {provider, apiKey}` перевіряє ключ запитом списку моделей і повертає доступні текстові моделі (найкраща перша). Ключ при цьому не зберігається.
- `PUT /api/keys/:provider {apiKey?, model, activate?}` зберігає ключ, зашифрований `SecretBox` (AES-256-GCM, секрет — `KEY_ENCRYPTION_SECRET` лише в Render). Назовні видно тільки останні 4 символи. `PUT /api/keys {provider|null}` вибирає активний провайдер (`null` = спільний ключ Аркани). `DELETE /api/keys/:provider` видаляє ключ.
- **Ліміти:** зі спільним ключем `DAILY_READING_LIMIT` (3) гадань на 24 год, з власним — `OWN_KEY_DAILY_LIMIT` (100), щоб захистити сервер. `GET /api/readings/usage` віддає використання. Гадання запам'ятовує `ownKey`, `provider` і `model`.
- Помилки власного ключа (недійсний ключ, вичерпаний кредит, недоступна модель) показуються користувачу з порадою, що робити, і без повторів.
- Спільний ключ використовує насамперед **Flash-Lite**: на безкоштовному рівні вона дає ≈500 запитів на добу проти ≈20 у Flash.

### Гадання: шлях запиту

**Крок 1. Створення.** `POST /api/readings {question, spreadType}` → `ReadingsService.create`:
- перевіряє денний ліміт (`DAILY_READING_LIMIT`, гадань за останні 24 години). Перевірка і вставка йдуть в одній транзакції під `pg_advisory_xact_lock(hashtext(userId))`, тож паралельні запити одного користувача стають у чергу й не перевищать ліміт;
- `drawCards(n)` із `readings/draw-cards.ts`: частковий алгоритм Фішера–Єйтса на `crypto.randomInt`, кожна карта перевернута з імовірністю 50%;
- зберігає `Reading` (status `pending`) з картами й повертає `ReadingDto`. Карти вже відомі, а тлумачення ще немає.

**Крок 2. Тлумачення (SSE).** `GET /api/readings/:id/stream` (декоратор `@Sse`, Server-Sent Events) → `ReadingsService.stream`:
- якщо гадання вже `done`, одразу відправляє подію `done`;
- інакше атомарно «забирає» гадання (`updateMany` з умовою на статус → `streaming`, `claimedAt = now`), щоб дві вкладки не генерували його двічі. Друга вкладка в цей час чекає результату через `waitForOther()`. Якщо захоплення старше 2 хв (процес, що генерував, найімовірніше впав), його можна перехопити; вік рахується від `claimedAt`, а не від `createdAt`, інакше повтор давнього невдалого гадання перехопила б друга вкладка посеред генерації;
- `AiService.interpret()` (async-генератор) віддає шматки тексту, і кожен іде клієнту як подія `{type:'delta', text}`;
- в кінці `parseInterpretation()` розбирає текст, у БД зберігаються `interpretation` і `summary` зі статусом `done`, а клієнт отримує `{type:'done', reading}`;
- якщо сталася помилка, статус стає `failed` і йде подія `{type:'error'}`. Повторний запит до `/stream` пробує ще раз.
- Генерація не зупиняється, якщо клієнт закрив вкладку: гадання все одно збережеться в історії.

**Уточнююче питання.** `POST /api/readings/:id/follow-ups {question}` → `ReadingsService.followUp`: створює `Reading` з `parentId` (завжди кореневе гадання, тож гілка пласка), `spreadType = CLARIFY` і однією картою, якої ще немає на столі (`drawCards(1, rng, exclude)`). Не більше `MAX_FOLLOW_UPS` на гадання, рахується в денний ліміт; усі перевірки й вставка — під тим самим блокуванням користувача, що й у `create`. Стрім той самий (`/stream`); для уточнення `followUpContext()` додає в промпт попереднє питання, карти, відповідь і попередні уточнення. `GET /readings/:id` повертає кореневе гадання з `followUps`, а історія (`GET /readings`) показує лише кореневі.

**Мова.** `common/i18n.ts`: middleware кладе мову з cookie `lang` в `AsyncLocalStorage`, а `tr(uk, en)` читає її будь-де в межах запиту (сервіси, guard, повідомлення `class-validator` через `message: () => tr(...)`). Гадання зберігає `lang` (з тіла запиту або cookie); промпт (`systemPrompt(lang)`, `buildUserPrompt(..., lang)`) і повідомлення про помилки тлумачення беруть мову гадання.

**Інші маршрути:** `GET /api/readings` (історія, нові зверху), `GET /api/readings/:id`, `DELETE /api/readings/:id`. Усі запити фільтруються по `userId` поточного користувача, тож чужі гадання недоступні.

### AI (`ai/`)

- `prompt.ts`: `SYSTEM_PROMPT` задає роль таролога, українську мову, обмеження (без медичних, юридичних і фінансових вердиктів) і суворий формат із тегами. `buildUserPrompt()` збирає питання, розклад, карти з позиціями й орієнтацією, базові значення з `deck.ts`, дані про людину (`prompt-user.ts`) і закономірності розкладу (`spread-patterns.ts`).
- `prompt-user.ts`: ім'я, знак, карта народження, карта року, денне чи нічне народження і поточний період. Сама дата й час народження до AI-провайдера не йдуть (так обіцяє сторінка приватності).
- `period.ts` + `period-lines.ts`: період людини на обраний час (`Reading.horizon`: місяць, 3 місяці, рік). Доми сонячні: перший дім — знак людини, бо для справжніх потрібні точний час і місце народження. Положення Сонця, Юпітера й Сатурна рахує `astronomy-engine`, тему року — вік людини (профекція). Модель отримує готові доми й дати. Розділ `period` не потрапляє на публічну сторінку: він розкриває дані з дати народження.
- `spread-patterns.ts`: рахує масть, що переважає, старші аркани, перевернуті карти, повтори чисел і збіги з картами людини. Це робить код, бо малі моделі такі закономірності пропускають або вигадують.
- Розділи відповіді: `[РАЗОМ]` (як карти пов'язані, лише для п'яти карт), `[ВІДПОВІДЬ]`, `[ПЕРІОД]` (лише якщо є дата народження, не в уточненнях), `[КРОК]` (одна конкретна дія), `[ПІДСУМОК]`. У старих гаданнях `together` і `step` немає
- `ai.service.ts` + `providers/*.adapter.ts`: адаптери з одним інтерфейсом (`provider-adapter.ts`: `stream`, `listModels`, `classify`) для Gemini (`@google/genai`), OpenAI (`openai`, chat completions) і Claude (`@anthropic-ai/sdk`, `messages.stream`, effort `low`). Для Gemini: `generateContentStream` (модель із `GEMINI_MODEL`, за замовчуванням `gemini-3.8-flash`; для моделей 2.x вимикається thinking через `thinkingBudget: 0`, для 3.x+ ставиться `thinkingLevel: LOW`, бо `MINIMAL` модель 3.8-flash відхиляє). **Без `GEMINI_API_KEY`** працює мок (`mock-interpretation.ts`): збирає текст у тому ж форматі зі значень карт, тож усе можна розробляти офлайн.
- **Стійкість до збоїв Gemini.** Поки клієнту ще не відправлено жодного шматка тексту: 500/503/504 повторюються з паузою 1 → 2,5 с; 429 (вичерпана квота моделі) і 404 одразу ведуть до наступної моделі; якщо модель за 20 с не надіслала першого шматка, запит переривається і пробується наступна. Порядок моделей: `GEMINI_MODEL`, потім `GEMINI_FALLBACK_MODELS` або автоматично знайдені для ключа (лог `Gemini model order`). На 400 через `thinkingConfig` запит повторюється без нього (адаптери з `canDisableThinking`, зараз лише Gemini). Коли не вийшло ніде, кидається `AiBusyError`, і користувач бачить «карти перевантажені, спробуйте за хвилину». Тести: `ai.service.spec.ts`.
- **Тиша в потоці.** Модель може мовчати понад 30 с, а проксі (rewrites у Next) за цей час обриває з'єднання, не повідомляючи браузер. Тому `GET /api/readings/:id/stream` кожні 10 с шле іменовану подію `ping` (старі клієнти її не бачать). Якщо `useReadingStream` 45 с не чує нічого, він бере збережене гадання через `GET /api/readings/:id`; ще не готове — відкриває потік знову, до 3 разів.
- **Збій посеред тексту.** Gemini під навантаженням може віддати частину тексту, а потім 503 (`got status: UNAVAILABLE`) прямо в стрімі. Для тимчасових збоїв (503, 429, квота спільного ключа) генерація починається заново за тими самими правилами, але не більше 2 разів: `AiService` викликає `onRestart`, сервер шле клієнту SSE-подію `{ type: 'reset' }`, і `useReadingStream` очищає показаний текст. Інші помилки посеред тексту фатальні. Якщо перезапуски вичерпано, користувач бачить повідомлення `AiBusyError`, а не «туман згустився».
- **Охолодження моделей спільного ключа.** Модель, що щойно не відповіла через перевантаження, тайм-аут або rate limit, на 60 с переходить у кінець черги моделей, а при вичерпаній квоті на 15 хв. Інакше під час пікового навантаження кожне гадання спершу чекало б ретраїв на перевантаженій моделі. Якщо зламалися всі інші моделі, модель на охолодженні все одно пробується. Стан зберігається в пам'яті процесу й скидається після рестарту.

### Допоміжне

- `scripts/create-invite.ts` (`pnpm --filter api invite [maxUses] [днів] [нотатка]`) друкує посилання-запрошення.
- `src/readings/draw.spec.ts`: unit-тести тасування й парсера (`pnpm --filter api test`).

---

## 4. Фронтенд: Next.js 15 App Router (`apps/web`)

### Точки входу й інфраструктура

| Файл | Роль |
|---|---|
| `next.config.ts` | **Проксі** `/api/:path*` → `API_URL` (Nest). Завдяки цьому браузер бачить один домен: cookie first-party, CORS не потрібен. Також заголовок `X-Robots-Tag: noindex`. `compress: false`, щоб не буферизувати SSE. |
| `src/middleware.ts` | Ворота: без cookie `sess` будь-яка сторінка редіректить на `/login`. Публічні сторінки: `/login`, `/register`, `/invite/*`, `/privacy`, `/terms`, `/s/*`. Це лише UX-ворота; справжня перевірка доступу — `AuthGuard` в API. Для `/api/*` middleware лише виправляє заголовки до API: `X-Forwarded-For` = `x-real-ip` і `x-proxy-secret`. |
| `src/app/layout.tsx` | Кореневий layout: шрифти з кирилицею (Forum для заголовків, Lora для тексту; обидва з `@fontsource`, без мережі під час збірки), фон `Starfield`, `Providers` (MotionConfig з повагою до `prefers-reduced-motion`). |
| `src/app/globals.css` | Дизайн-токени (кольори, шрифти через `@theme` Tailwind 4), класи `.panel`, `.btn-gold`, `.field`, `.ornament`, ефект «фольги» `.card-foil`. |
| `src/lib/i18n.tsx`, `i18n-core.ts`, `i18n-server.ts` | Мова інтерфейсу: `I18nProvider` + `useI18n()` → `{lang, tr, setLang}` для клієнта, `getTr()` для серверних компонентів, `pick()`/`quote()` для будь-якого коду. Рядки пишуться поруч із кодом: `tr('укр', 'eng')`. Вибір зберігається в cookie `lang`; `src/middleware.ts` ставить її на першому візиті з `Accept-Language`. Перемикач — `components/LangSwitch.tsx` (меню, налаштування, сторінки входу і юридичні). |
| `src/lib/api.ts` | `api<T>(path, {json})`: fetch-обгортка. На 401 один раз викликає `/auth/refresh` (паралельні запити ділять один refresh) і повторює запит; якщо refresh не вдався, веде на `/login`. |

### Сторінки (маршрути)

Групи в дужках не впливають на URL, вони лише поділяють layout.

| URL | Файл | Що це |
|---|---|---|
| `/login` | `app/(auth)/login/page.tsx` | Вхід. |
| `/invite/[token]` | `app/(auth)/invite/[token]/page.tsx` | Перевіряє запрошення (`GET /api/invites/:token`) і показує форму реєстрації. |
| `/` | `app/(main)/page.tsx` | Нове гадання. |
| `/reading/[id]` | `app/(main)/reading/[id]/page.tsx` | Збережене гадання з історії. |
| `/register` | `app/(auth)/register/page.tsx` | Відкрита реєстрація: Google або email (форма `SignUpForm.tsx`, згода з умовами, Turnstile). |
| `/settings` | `app/(main)/settings/page.tsx` | Налаштування: вибір AI (спільний ключ або власний — `components/settings/AiSettings.tsx`), акаунт і видалення (`AccountSettings.tsx`). |
| `/privacy`, `/terms` | `app/(legal)/…` | Політика конфіденційності та умови (публічні). |

`app/(auth)/AuthFrame.tsx` — спільна містична рамка для входу та запрошення (віяло карт, панель).
`app/(main)/layout.tsx` загортає сторінки в `AppShell`. `app/(main)/OracleRoute.tsx` рендерить `Oracle` з `key`, який залежить від `resetKey` і `readingId`, щоб «Нове гадання» повністю перезапускало компонент.

### Оболонка (`src/components/shell/`)

- **`AppContext.tsx`** — глобальний стан: `user` (з `/users/me`), `history` (з `/readings`), `refreshHistory()`, `showRules`, `newReading()`. Якщо `user.onboarded === false`, автоматично відкриваються правила.
- **`AppShell.tsx`** — макет «як в AI-чаті»: `Sidebar` зліва + `<main>`. На мобільному сайдбар стає висувною панеллю з затемненням; на десктопі згортається до вузької смуги з іконками, і стан запам'ятовується в `localStorage`.
- **`Sidebar.tsx`** — кнопка «Нове гадання», історія, згрупована за датами (Сьогодні / Вчора / Цього тижня / Раніше), видалення, «Як питати карти», профіль, вихід.
- **`Onboarding.tsx`** — модалка з двох кроків: правила постановки питання (уперше — по одній карті, `RuleDeck.tsx`; з меню — списком), потім ім'я, дата й час народження (`PATCH /users/me`, можна пропустити). Цей самий компонент відкривається з сайдбару для редагування профілю.

### Гадання (`src/components/oracle/`)

**`Oracle.tsx`** — головний компонент і «диригент» усієї послідовності.

Стани `stage`: `idle` (привітання + поле вводу) → `table` (стіл з картами). Для `/reading/[id]` є ще `loading`.

Фази столу `phase`: `shuffling` → `dealing` → `revealing` → `settled`.

Що відбувається, коли користувач ставить питання (`ask()`):
1. Одразу `phase = shuffling`, на екрані тасується колода.
2. Паралельно йде `POST /api/readings`, і сервер повертає вже витягнуті карти.
3. Відразу відкривається `EventSource` на `/api/readings/:id/stream`: тлумачення починає готуватися, поки ще йде анімація. URL змінюється на `/reading/:id` через `history.pushState`, без перезавантаження.
4. Тасування триває щонайменше 2,2 с (`MIN_SHUFFLE_MS`), потім `phase = dealing`.
5. `Table` повідомляє `onPhaseDone('dealing')` → `revealing` → `onPhaseDone('revealing')` → `settled`, і з'являється текст.
6. Дельти SSE накопичуються в `raw`, на кожному рендері `parseInterpretation(raw)` дає тексти по картах і відповідь. Коли приходить подія `done`, використовується збережене `reading.interpretation`.
7. Якщо SSE обірвався (найімовірніше, протух access-токен), фронт один раз робить refresh і перепідключається.

Коли гадання відкривається з історії, `Oracle` завантажує `GET /readings/:id` і показує стіл одразу в стані `settled`. Якщо гадання ще не завершене, відкриває стрім. Посилання на уточнення перенаправляє на його кореневе гадання.

SSE-логіка винесена в хук `useReadingStream.ts`, бо нею користуються і основне гадання, і кожне уточнення. `FollowUps.tsx` — гілка уточнень під відповіддю: поле питання, кнопка «Уточнити», і для кожного уточнення власний `Table` з однією картою (тасування → роздача → розворот) та `ReadingText`.

| Файл | Що робить |
|---|---|
| `Table.tsx` | Стіл. `Deck` — стопка з 9 сорочок, що «тасується» (keyframe-анімації Motion). Витягнуті карти летять із позиції колоди на свої місця (spring, затримка 0,32 с між картами), потім по черзі розвертаються (`RevealDelay`, 0,55 с). Під картами підписи позицій, під столом пульсує світіння. |
| `layout.ts` | `computeLayout(count, width)`: розмір карт і координати слотів залежно від ширини (ResizeObserver). «Шлях» з 5 карт на вузьких екранах розкладається у два ряди, 3 + 2. |
| `ReadingText.tsx` | Панелі по кожній карті (позиція, назва, «перевернута», тлумачення) і блок «Відповідь карт». Абзаци з'являються з розмиттям (blur → чітко), поки тексту немає, показується shimmer-заглушка. |
| `QuestionInput.tsx` | Поле питання (росте разом із текстом, Enter відправляє), вибір розкладу, кнопка мікрофона, «Розкласти». |

### Інші компоненти

- `TarotCard.tsx` — карта з 3D-переворотом (`rotateY`, `backface-visibility`). Перевернута карта показується з поворотом зображення на 180°. Відблиск «фольги» йде за курсором через CSS-змінні `--mx`/`--my`.
- `CardBack.tsx` — SVG-сорочка: нічне небо, місяць, сакральна геометрія, золота рамка.
- `Starfield.tsx` — canvas із мерехтливими зірками на фоні.
- `lib/useSpeech.ts` — хук для Web Speech API (`uk-UA`, проміжні результати). Якщо браузер не підтримує розпізнавання, `supported = false` і кнопка мікрофона ховається.

### Статика

- `public/cards/*.webp`: 78 карт Rider–Waite–Smith 1909 року (суспільне надбання).
- `scripts/fetch-cards.mjs` завантажує скани з Wikimedia Commons, а `scripts/process-cards.mjs` стилізує їх через `sharp` (обрізка полів, теплий тон, віньєтка, WebP).

---

## 5. Повний шлях одного гадання

```
QuestionInput ─ask()─► Oracle: phase=shuffling
   │
   ├─ POST /api/readings ──(Next проксі)──► AuthGuard ─► ReadingsController.create
   │                                          └► ReadingsService.create: ліміт → drawCards → INSERT Reading + ReadingCard
   │◄──────────── ReadingDto { id, cards, status: pending }
   │
   ├─ EventSource GET /api/readings/:id/stream ─► ReadingsService.stream
   │                                              ├ UPDATE status=streaming (атомарно)
   │                                              ├ AiService.interpret → Gemini (стрім)
   │◄──── data: {type:'delta', text} … ◄──────────┤
   │                                              ├ parseInterpretation → UPDATE interpretation, summary, status=done
   │◄──── data: {type:'done', reading} ◄──────────┘
   │
   └─ Table: dealing → revealing → settled  →  ReadingText  →  refreshHistory() → Sidebar
```

---

## 6. Змінні середовища

**`apps/api/.env`** (шаблон: `.env.example`)

| Змінна | Призначення |
|---|---|
| `DATABASE_URL` | Підключення до Postgres (Neon у продакшні). |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Секрети для підпису токенів. |
| `GEMINI_API_KEY` | Ключ Gemini; без нього працює мок. |
| `GEMINI_MODEL` | Необов'язково. Порожньо = автоматично найновіша Flash-Lite, доступна ключу. |
| `GEMINI_FALLBACK_MODELS` | Необов'язково. Запасні моделі через кому. Якщо порожньо, сервер при старті сам бере до трьох найновіших «flash»-моделей, доступних ключу (див. лог `Gemini model order`). |
| `DAILY_READING_LIMIT` | Гадань на добу зі спільним ключем (3). |
| `GUEST_DAILY_CAP` | Гостьових сесій (одне гадання без акаунта) на 24 год на всіх (100); `0` вимикає гостьовий режим. |
| `OWN_KEY_DAILY_LIMIT` | Гадань на добу з власним ключем (100). |
| `KEY_ENCRYPTION_SECRET` | Шифрує власні ключі користувачів. Не змінювати після запуску. |
| `REGISTRATION_MODE` | `open` або `invite`. |
| `GOOGLE_CLIENT_ID` | Client ID для «Увійти через Google». |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile для реєстрації та входу. |
| `SENTRY_DSN` | Необов'язково: звіти про збої в Sentry (без тіл запитів, cookie і заголовків). |
| `PORT` | Порт API. |
| `TRUST_PROXY` | Скільки проксі-хопів довіряти (у продакшні `4`) або список підмереж. Порожньо = довіряти всьому ланцюжку. Див. `/api/health/ip`. |
| `PROXY_SECRET` | Спільний секрет із Vercel. Якщо задано, API відхиляє запити не через сайт. Порожньо = вимкнено. |
| `APP_URL` | Для скрипта інвайтів. |

**`apps/web/.env.local`**

| Змінна | Призначення |
|---|---|
| `API_URL` | Куди Next проксує `/api`. |
| `PROXY_SECRET` | Те саме значення, що на Render. Middleware додає його до запитів `/api`, а `X-Forwarded-For` замінює на `x-real-ip` від Vercel: сам Vercel пропускає клієнтський `X-Forwarded-For` без змін. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Контакт на сторінках «Конфіденційність» і «Умови». |
| `NEXT_PUBLIC_SENTRY_DSN` | Необов'язково: звіти про збої в браузері. |

## 7. Деплой (коротко)

- Vercel (`apps/web`) з `API_URL` → Render (`render.yaml`: збірка, `prisma migrate deploy`, старт `node apps/api/dist/main.js`) → Neon.
- **Міграція при деплої має дві повторні спроби** (`db:deploy`): сплячий Neon може прокидатися довше, ніж Prisma чекає на з'єднання (5 с), і тоді перша спроба падає з `P1001`. `migrate deploy` можна безпечно запускати повторно.
- **Keep-alive вимкнено** (ліміт годин безкоштовного Render): API засинає після 15 хв без запитів і прокидається 30–60 с. Щоб це не виглядало як зависання, `ServerWake` у кореневому layout пінгує `/api/health` при відкритті сторінки (і коли вкладка повертається після 10+ хв). Якщо відповіді немає за 1,5 с — повноекранний лоадер «Пробуджуємо сервер… N с» з поясненням; зникає, щойно API відповів, а через 3 хв зупиняється з повідомленням і кнопкою «Спробувати ще раз» (e2e `server-wake.spec.ts`). `/api/health` навмисно не звертається до БД: пробуджується лише API, а Neon може й далі засинати; для перевірки бази є `/api/health/db`. `/api/health/ip` (лише ADMIN) показує, яку IP-адресу бачить API, — для налаштування `TRUST_PROXY`.
- Покроково: див. `README.md`.
