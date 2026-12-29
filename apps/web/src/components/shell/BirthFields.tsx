"use client";

import { birthCardId, cardMeaning, cardName, getCard, zodiacName, zodiacSign, type Lang } from "@tarot/shared";
import { useId } from "react";
import { useI18n } from "@/lib/i18n";

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const MONTHS = [
  "січня",
  "лютого",
  "березня",
  "квітня",
  "травня",
  "червня",
  "липня",
  "серпня",
  "вересня",
  "жовтня",
  "листопада",
  "грудня",
];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, "0"),
);

export interface BirthParts {
  day: string; // "1".."31" or ""
  month: string; // "1".."12" or ""
  year: string; // free text, digits
  hour: string; // "00".."23" or ""
  minute: string; // "00".."55" or ""
}

export function partsFromValues(
  date: string | null | undefined,
  time: string | null | undefined,
): BirthParts {
  const [y = "", m = "", d = ""] = date ? date.split("-") : [];
  const [hh = "", mm = ""] = time ? time.split(":") : [];
  return {
    day: d ? String(Number(d)) : "",
    month: m ? String(Number(m)) : "",
    year: y,
    hour: hh,
    minute: mm
      ? String((Math.round(Number(mm) / 5) * 5) % 60).padStart(2, "0")
      : "",
  };
}

const daysIn = (month: number, year: number) =>
  new Date(year || 2000, month, 0).getDate();

/** Validates the parts. Returns API values, or an error message. */
export function toValues(
  p: BirthParts,
  lang: Lang = "uk",
): { birthDate: string | null; birthTime: string | null } | { error: string } {
  const any = p.day || p.month || p.year;
  let birthDate: string | null = null;
  if (any) {
    const y = Number(p.year);
    const thisYear = new Date().getFullYear();
    if (!p.day || !p.month)
      return { error: lang === "en" ? "Enter the day and month of birth" : "Вкажіть день і місяць народження" };
    if (!/^\d{4}$/.test(p.year) || y < 1900 || y > thisYear)
      return {
        error: lang === "en" ? `The year is four digits, 1900 to ${thisYear}` : `Рік — чотири цифри, від 1900 до ${thisYear}`,
      };
    if (Number(p.day) > daysIn(Number(p.month), y))
      return { error: lang === "en" ? "That month has fewer days" : "У цьому місяці менше днів" };
    birthDate = `${p.year}-${p.month.padStart(2, "0")}-${p.day.padStart(2, "0")}`;
    if (new Date(birthDate) > new Date())
      return { error: lang === "en" ? "The birth date can’t be in the future" : "Дата народження не може бути в майбутньому" };
  }
  const birthTime = p.hour ? `${p.hour}:${p.minute || "00"}` : null;
  return { birthDate, birthTime };
}

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={`field select ${props.className ?? ""}`} />
  );
}

export function BirthFields({
  value,
  onChange,
}: {
  value: BirthParts;
  onChange: (v: BirthParts) => void;
}) {
  const id = useId();
  const { tr, lang } = useI18n();
  const set =
    (k: keyof BirthParts) =>
    (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
      onChange({
        ...value,
        [k]:
          k === "year"
            ? e.target.value.replace(/\D/g, "").slice(0, 4)
            : e.target.value,
      });

  const maxDay = value.month
    ? daysIn(Number(value.month), Number(value.year))
    : 31;
  const sign =
    value.day && value.month
      ? zodiacSign(
          `2000-${value.month.padStart(2, "0")}-${value.day.padStart(2, "0")}`,
        )
      : null;

  const values = toValues(value, lang);
  const birthCard =
    "birthDate" in values && values.birthDate
      ? getCard(birthCardId(values.birthDate)!)
      : undefined;

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1 font-display text-sm tracking-wide text-gold-dim">
          {tr("Дата народження", "Date of birth")}
        </legend>
        <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
          <Select aria-label={tr("День", "Day")} value={value.day} onChange={set("day")}>
            <option value="">{tr("День", "Day")}</option>
            {Array.from({ length: maxDay }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                {i + 1}
              </option>
            ))}
          </Select>
          <Select
            aria-label={tr("Місяць", "Month")}
            value={value.month}
            onChange={set("month")}
          >
            <option value="">{tr("Місяць", "Month")}</option>
            {(lang === "en" ? MONTHS_EN : MONTHS).map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </Select>
          <input
            id={`${id}-year`}
            aria-label={tr("Рік", "Year")}
            className="field text-center"
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder={tr("Рік", "Year")}
            value={value.year}
            onChange={set("year")}
          />
        </div>
        <p className="mt-1.5 min-h-[1.4em] text-sm text-muted">
          {sign && (
            <>
              {tr("Ваш знак:", "Your sign:")} <span className="text-gold">{zodiacName(sign, lang)}</span>
            </>
          )}
        </p>
        {birthCard && (
          <div className="mt-2 flex items-center gap-4 rounded-xl border border-gold/25 bg-gold/5 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/cards/${birthCard.id}.webp`} alt="" className="h-24 rounded-md" />
            <div>
              <div className="text-sm text-muted">{tr("Ваша карта народження", "Your birth card")}</div>
              <div className="font-display text-xl text-gold-bright">{cardName(birthCard, lang)}</div>
              <p className="text-sm text-text/85">{cardMeaning(birthCard, false, lang)}</p>
            </div>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-display text-sm tracking-wide text-gold-dim">
          {tr("Час народження", "Time of birth")}{" "}
          <span className="font-serif italic normal-case tracking-normal text-muted">
            {tr("(якщо знаєте, можна приблизно)", "(if you know it, roughly is fine)")}
          </span>
        </legend>
        <div className="flex items-center gap-2">
          <div className="w-24">
            <Select
              aria-label={tr("Година", "Hour")}
              value={value.hour}
              onChange={set("hour")}
            >
              <option value="">{tr("год", "hh")}</option>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </Select>
          </div>
          <span className="text-gold-dim">:</span>
          <div className="w-24">
            <Select
              aria-label={tr("Хвилини", "Minutes")}
              value={value.minute}
              onChange={set("minute")}
              disabled={!value.hour}
            >
              <option value="">{tr("хв", "mm")}</option>
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          {value.hour && (
            <button
              type="button"
              className="btn-ghost whitespace-nowrap text-sm"
              onClick={() => onChange({ ...value, hour: "", minute: "" })}
            >
              {tr("Не знаю", "Don’t know")}
            </button>
          )}
        </div>
        <p className="mt-1.5 text-sm text-muted">
          {tr(
            "Денне чи нічне народження підкаже, яка порада вам ближча: діяти відкрито чи спершу розібратися наодинці.",
            "A day or night birth hints which advice suits you: act openly or first sort it out alone.",
          )}
        </p>
      </fieldset>
    </div>
  );
}
