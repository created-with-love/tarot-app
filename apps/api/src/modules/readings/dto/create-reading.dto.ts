import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { LANGS, SPREAD_TYPES, type Lang, type SpreadType } from '@tarot/shared';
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

  /** Language of the interpretation; defaults to the UI language (the `lang` cookie). */
  @IsOptional()
  @IsIn(LANGS)
  lang?: Lang;
}
