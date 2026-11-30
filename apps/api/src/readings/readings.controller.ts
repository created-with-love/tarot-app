import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  MessageEvent,
  Module,
  Param,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { SPREAD_TYPES, type SpreadType } from '@tarot/shared';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { Observable } from 'rxjs';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ReadingsService } from './readings.service';

class CreateReadingDto {
  @IsString()
  @MinLength(3, { message: 'Сформулюйте питання трохи докладніше' })
  @MaxLength(500)
  question!: string;

  @IsIn(SPREAD_TYPES)
  spreadType!: SpreadType;
}

@Controller('readings')
export class ReadingsController {
  constructor(private readonly readings: ReadingsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReadingDto) {
    return this.readings.create(user.id, dto.question, dto.spreadType);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('cursor') cursor?: string) {
    return this.readings.list(user.id, 50, cursor);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.readings.get(user.id, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.readings.remove(user.id, id);
  }

  /** Server-Sent Events: interpretation text deltas, then the saved reading. */
  @Sse(':id/stream')
  stream(@CurrentUser() user: AuthUser, @Param('id') id: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((sub) => {
      void this.readings
        .stream(user.id, id, (event) => {
          if (!sub.closed) sub.next({ data: event });
        })
        .finally(() => sub.complete());
    });
  }
}

@Module({ controllers: [ReadingsController], providers: [ReadingsService] })
export class ReadingsModule {}
