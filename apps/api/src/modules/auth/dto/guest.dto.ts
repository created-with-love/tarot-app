import { IsOptional, IsString, MaxLength } from 'class-validator';

export class GuestDto {
  /** Cloudflare Turnstile token (required when Turnstile is configured). */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captcha?: string;
}
