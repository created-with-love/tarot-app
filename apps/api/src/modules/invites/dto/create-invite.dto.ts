import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateInviteDto {
  /** How many sign-ups the link allows (default 1). */
  @IsOptional() @IsInt() @Min(1) @Max(1000) maxUses?: number;
  /** Omit for a link that never expires. */
  @IsOptional() @IsInt() @Min(1) @Max(365) expiresInDays?: number;
  /** Admin's own reminder of who the invite is for. */
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
