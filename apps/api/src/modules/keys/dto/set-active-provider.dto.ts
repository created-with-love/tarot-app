import { IsIn, ValidateIf } from 'class-validator';
import { AI_PROVIDERS, type ProviderId } from '../../ai/providers/provider-adapter';

export class SetActiveProviderDto {
  /** null switches back to the app's shared key. */
  @ValidateIf((_, v) => v !== null) @IsIn(AI_PROVIDERS) provider!: ProviderId | null;
}
