import { IsBoolean, IsISO8601, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class UpdateMeDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) name?: string;

  /** "YYYY-MM-DD", or null to clear. */
  @IsOptional() @IsISO8601({ strict: true }) birthDate?: string | null;

  /** "HH:mm" (approximate), or null to clear. */
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) birthTime?: string | null;

  /** true marks onboarding as finished; there is no way back. */
  @IsOptional() @IsBoolean() onboarded?: boolean;
}
