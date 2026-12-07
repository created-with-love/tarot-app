import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SaveKeyDto {
  /** Omit to keep the stored key and only change the model. */
  @IsOptional() @IsString() @MinLength(10) @MaxLength(400) apiKey?: string;
  @IsString() @MinLength(2) @MaxLength(120) model!: string;
  /** Also make this provider the one used for readings. */
  @IsOptional() @IsBoolean() activate?: boolean;
}
