import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;

  /** Cloudflare Turnstile token (required when Turnstile is configured). */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captcha?: string;
}
