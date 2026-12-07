import { IsString, MaxLength, MinLength } from 'class-validator';
import { tr } from '../../../common/i18n';

export class FollowUpDto {
  @IsString()
  @MinLength(3, {
    message: () => tr('Сформулюйте питання трохи докладніше', 'Please phrase the question in a bit more detail'),
  })
  @MaxLength(500)
  question!: string;
}
