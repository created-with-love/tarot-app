import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { tr } from '../common/i18n';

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

export class RegisterDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  inviteToken?: string;

  /** Cloudflare Turnstile token (required when Turnstile is configured). */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captcha?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8, { message: () => tr('Пароль має містити щонайменше 8 символів', 'The password must be at least 8 characters long') })
  @MaxLength(128)
  password!: string;
}

export class GoogleLoginDto {
  @IsString()
  @MinLength(20)
  @MaxLength(8192)
  credential!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  inviteToken?: string;
}
