import { IsString } from 'class-validator';

export class DeleteMeDto {
  /** The user types their email to confirm. */
  @IsString() confirmEmail!: string;
}
