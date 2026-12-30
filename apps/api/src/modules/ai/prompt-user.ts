import { birthCardId, bornBy, yearCardId, type Horizon } from '@tarot/shared';
import { personPeriod, type Period } from './period';

/**
 * What the model may know about the person. Deliberately without the birth date and time:
 * they stay on our server, only what is derived from them goes to the AI provider (see the privacy page).
 */
export interface PromptUser {
  name?: string | null;
  zodiacSign?: string | null;
  birthCardId?: string | null;
  yearCardId?: string | null;
  born?: 'day' | 'night' | null;
  period?: Period | null;
}

interface Profile {
  name: string;
  zodiacSign: string | null;
  birthDate: Date | null;
  birthTime: string | null;
}

/** @param at When the reading was made; decides the card of the year and the period, so a retry tells the same story. */
export function toPromptUser(profile: Profile, at: Date, horizon: Horizon): PromptUser {
  const date = profile.birthDate?.toISOString().slice(0, 10);
  return {
    name: profile.name,
    zodiacSign: profile.zodiacSign,
    birthCardId: date ? birthCardId(date) : null,
    yearCardId: date ? yearCardId(date, at.getUTCFullYear()) : null,
    born: profile.birthTime ? bornBy(profile.birthTime) : null,
    period: personPeriod(profile.zodiacSign, profile.birthDate, at, horizon),
  };
}
