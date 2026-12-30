import type { Metadata } from 'next';
import { getLang, getTr } from '@/lib/i18n-server';
import { CONTACT_EMAIL, PRIVACY_UPDATED } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getTr();
  return { title: tr('Конфіденційність — Аркана', 'Privacy — Arcana') };
}

export default async function PrivacyPage() {
  return (await getLang()) === 'en' ? <PrivacyPageEn /> : <PrivacyPageUk />;
}

function PrivacyPageUk() {
  return (
    <>
      <h1>Політика конфіденційності</h1>
      <p className="meta">Оновлено: {PRIVACY_UPDATED.uk}</p>

      <p>
        «Аркана» — безкоштовний некомерційний застосунок для гадання на картах таро. Тут коротко і чесно описано, які
        дані ми зберігаємо, навіщо і хто ще їх обробляє.
      </p>

      <h2>Які дані ми зберігаємо</h2>
      <ul>
        <li><b>Акаунт:</b> email, ім’я, хеш пароля (сам пароль ми не знаємо) або ідентифікатор Google, якщо ви входите через Google.</li>
        <li><b>Профіль (необов’язково):</b> дата і приблизний час народження та обчислений з них знак зодіаку.</li>
        <li><b>Гадання:</b> ваші питання, обраний час, витягнуті карти й тлумачення, щоб ви бачили історію.</li>
        <li><b>Власний ключ AI (якщо додасте):</b> зберігається зашифрованим (AES-256-GCM); вам і нам у застосунку видно лише останні 4 символи.</li>
      </ul>
      <p>Ми не продаємо дані, не показуємо рекламу і не використовуємо аналітику чи трекери.</p>

      <h2>Хто обробляє дані</h2>
      <ul>
        <li><b>Google Gemini:</b> для тлумачення ми надсилаємо ваше питання, карти, ім’я (якщо вказане) і те, що обчислили з дати й часу народження: знак зодіаку, карту народження, карту року, денне чи нічне народження та ваш поточний період (астрологічні доми, якими зараз ідуть Сонце, Юпітер і Сатурн, і дім вашого року життя). Саму дату й час ми не надсилаємо. На безкоштовному ключі Аркани Google може використовувати такі запити для покращення своїх продуктів, тому <b>не пишіть у питаннях паролів, номерів документів, медичних чи інших чутливих даних</b>.</li>
        <li><b>Ваш провайдер AI</b> (Google, OpenAI або Anthropic), якщо ви підключили власний ключ: запити йдуть за умовами вашого акаунта в цього провайдера.</li>
        <li><b>Google</b>: якщо ви входите через Google, ми отримуємо ваше ім’я та email.</li>
        <li><b>Cloudflare Turnstile</b>: перевірка на бота під час реєстрації та входу.</li>
        <li><b>Sentry</b>: технічні звіти про збої (тип помилки, сторінка, браузер) — без ваших питань, паролів, cookie і ключів.</li>
        <li><b>Хостинг:</b> Vercel (сайт), Render (сервер, ЄС — Франкфурт), Neon (база даних, ЄС — Франкфурт).</li>
      </ul>

      <h2>Cookies</h2>
      <p>Лише технічно необхідні cookie для входу (httpOnly), обраної мови інтерфейсу і збереження стану меню у вашому браузері. Сторонніх cookie немає.</p>

      <h2>Скільки зберігаємо</h2>
      <p>
        Поки існує ваш акаунт. Окреме гадання можна видалити з історії, а весь акаунт — у <a href="/settings">налаштуваннях</a>:
        тоді одразу і безповоротно видаляються профіль, історія гадань і збережені ключі.
      </p>

      <h2>Ваші права</h2>
      <p>
        Ви можете переглянути, змінити або видалити свої дані в застосунку.
        {CONTACT_EMAIL ? (
          <>
            {' '}З будь-яких питань щодо даних пишіть на <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </>
        ) : null}
      </p>

      <h2>Вік</h2>
      <p>Застосунок призначений для людей від 16 років.</p>
    </>
  );
}

function PrivacyPageEn() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="meta">Updated: {PRIVACY_UPDATED.en}</p>

      <p>
        Arcana is a free, non-commercial tarot reading app. This page explains, briefly and honestly, what data we keep,
        why, and who else processes it.
      </p>

      <h2>What we store</h2>
      <ul>
        <li><b>Account:</b> email, name, a password hash (we never know the password itself), or a Google ID if you sign in with Google.</li>
        <li><b>Profile (optional):</b> date and approximate time of birth, and the zodiac sign derived from them.</li>
        <li><b>Readings:</b> your questions, the time span you chose, the cards drawn and the interpretations, so you can see your history.</li>
        <li><b>Your own AI key (if you add one):</b> stored encrypted (AES-256-GCM); only its last 4 characters are visible to you and to us in the app.</li>
      </ul>
      <p>We don’t sell data, show ads, or use analytics or trackers.</p>

      <h2>Who processes the data</h2>
      <ul>
        <li><b>Google Gemini:</b> to interpret a reading we send your question, the cards, your name (if given) and what we derive from your date and time of birth: zodiac sign, birth card, card of the year, whether it was a day or night birth, and your current period (the astrological houses the Sun, Jupiter and Saturn are passing through, and the house of your year of life). The date and time themselves are never sent. On Arcana’s free key Google may use such requests to improve its products, so <b>don’t put passwords, document numbers, medical or other sensitive data in your questions</b>.</li>
        <li><b>Your AI provider</b> (Google, OpenAI or Anthropic) if you connected your own key: requests go under the terms of your account with that provider.</li>
        <li><b>Google</b>: if you sign in with Google, we receive your name and email.</li>
        <li><b>Cloudflare Turnstile</b>: the bot check at sign-up and sign-in.</li>
        <li><b>Sentry</b>: technical crash reports (error type, page, browser) — without your questions, passwords, cookies or keys.</li>
        <li><b>Hosting:</b> Vercel (website), Render (server, EU — Frankfurt), Neon (database, EU — Frankfurt).</li>
      </ul>

      <h2>Cookies</h2>
      <p>Only technically necessary cookies: for sign-in (httpOnly), your interface language, and the menu state in your browser. No third-party cookies.</p>

      <h2>How long we keep it</h2>
      <p>
        As long as your account exists. You can delete a single reading from your history, and the whole account in{' '}
        <a href="/settings">settings</a>: your profile, reading history and saved keys are then deleted immediately and for good.
      </p>

      <h2>Your rights</h2>
      <p>
        You can view, change or delete your data in the app.
        {CONTACT_EMAIL ? (
          <>
            {' '}For any questions about your data, write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </>
        ) : null}
      </p>

      <h2>Age</h2>
      <p>The app is meant for people aged 16 and over.</p>
    </>
  );
}
