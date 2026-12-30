import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { HORIZONS, LANGS, SPREAD_TYPES, type Horizon, type Lang, type SpreadType } from '@tarot/shared';
import { tr } from '../../../common/i18n';

export class CreateReadingDto {
  @IsString()
  @MinLength(3, {
    message: () => tr('Сформулюйте питання трохи докладніше', 'Please phrase the question in a bit more detail'),
  })
  @MaxLength(500)
  question!: string;

  @IsIn(SPREAD_TYPES)
  spreadType!: SpreadType;

  /** The stretch of time the question is about; the coming month by default. */
  @IsOptional()
  @IsIn(HORIZONS)
  horizon?: Horizon;

  /** Language of the interpretation; defaults to the UI language (the `lang` cookie). */
  @IsOptional()
  @IsIn(LANGS)
  lang?: Lang;
}
