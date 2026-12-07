import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class GoogleLoginDto {
  /** The Google ID token from Google Identity Services. */
  @IsString()
  @MinLength(20)
  @MaxLength(8192)
  credential!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  inviteToken?: string;
}
