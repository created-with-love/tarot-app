"use client";

import { zodiacSign } from "@tarot/shared";
import { useId } from "react";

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
): { birthDate: string | null; birthTime: string | null } | { error: string } {
  const any = p.day || p.month || p.year;
  let birthDate: string | null = null;
  if (any) {
    const y = Number(p.year);
    const thisYear = new Date().getFullYear();
    if (!p.day || !p.month)
      return { error: "Вкажіть день і місяць народження" };
    if (!/^\d{4}$/.test(p.year) || y < 1900 || y > thisYear)
      return { error: `Рік — чотири цифри, від 1900 до ${thisYear}` };
    if (Number(p.day) > daysIn(Number(p.month), y))
      return { error: "У цьому місяці менше днів" };
    birthDate = `${p.year}-${p.month.padStart(2, "0")}-${p.day.padStart(2, "0")}`;
    if (new Date(birthDate) > new Date())
      return { error: "Дата народження не може бути в майбутньому" };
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

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1 font-display text-sm tracking-wide text-gold-dim">
          Дата народження
        </legend>
        <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
          <Select aria-label="День" value={value.day} onChange={set("day")}>
            <option value="">День</option>
            {Array.from({ length: maxDay }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                {i + 1}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Місяць"
            value={value.month}
            onChange={set("month")}
          >
            <option value="">Місяць</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </Select>
          <input
            id={`${id}-year`}
            aria-label="Рік"
            className="field text-center"
            inputMode="numeric"
            autoComplete="bday-year"
            placeholder="Рік"
            value={value.year}
            onChange={set("year")}
          />
        </div>
        <p className="mt-1.5 min-h-[1.4em] text-sm text-muted">
          {sign && (
            <>
              Ваш знак: <span className="text-gold">{sign}</span>
            </>
          )}
        </p>
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-display text-sm tracking-wide text-gold-dim">
          Час народження{" "}
          <span className="font-serif italic normal-case tracking-normal text-muted">
            (якщо знаєте, можна приблизно)
          </span>
        </legend>
        <div className="flex items-center gap-2">
          <div className="w-24">
            <Select
              aria-label="Година"
              value={value.hour}
              onChange={set("hour")}
            >
              <option value="">год</option>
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
              aria-label="Хвилини"
              value={value.minute}
              onChange={set("minute")}
              disabled={!value.hour}
            >
              <option value="">хв</option>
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
              Не знаю
            </button>
          )}
        </div>
      </fieldset>
    </div>
  );
}
