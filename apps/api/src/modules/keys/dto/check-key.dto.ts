import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { AI_PROVIDERS, type ProviderId } from '../../ai/providers/provider-adapter';

export class CheckKeyDto {
  @IsIn(AI_PROVIDERS) provider!: ProviderId;
  @IsString() @MinLength(10) @MaxLength(400) apiKey!: string;
}
