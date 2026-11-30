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
import { LANGS, SPREAD_TYPES, type Lang, type SpreadType } from '@tarot/shared';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { currentLang, tr } from '../common/i18n';
import { Observable } from 'rxjs';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, Public } from '../common/decorators';
import { KeysModule } from '../keys/keys.module';
import { ReadingsService } from './readings.service';

class CreateReadingDto {
  @IsString()
  @MinLength(3, { message: () => tr('Сформулюйте питання трохи докладніше', 'Please phrase the question in a bit more detail') })
  @MaxLength(500)
  question!: string;

  @IsIn(SPREAD_TYPES)
  spreadType!: SpreadType;

  /** Language of the interpretation; defaults to the UI language (the `lang` cookie). */
  @IsOptional()
  @IsIn(LANGS)
  lang?: Lang;
}

class FollowUpDto {
  @IsString()
  @MinLength(3, { message: () => tr('Сформулюйте питання трохи докладніше', 'Please phrase the question in a bit more detail') })
  @MaxLength(500)
  question!: string;
}

@Controller('readings')
export class ReadingsController {
  constructor(private readonly readings: ReadingsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReadingDto) {
    return this.readings.create(user.id, dto.question, dto.spreadType, dto.lang ?? currentLang());
  }

  /** A follow-up question to a finished reading: one more card, with the reading as context. */
  @Post(':id/follow-ups')
  followUp(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: FollowUpDto) {
    return this.readings.followUp(user.id, id, dto.question);
  }

  /** Must be declared before ':id'. */
  @Get('usage')
  usage(@CurrentUser() user: AuthUser) {
    return this.readings.usage(user.id);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('cursor') cursor?: string) {
    return this.readings.list(user.id, 50, cursor);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.readings.get(user.id, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':id/share')
  share(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.readings.share(user.id, id);
  }

  @Delete(':id/share')
  @HttpCode(204)
  unshare(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.readings.unshare(user.id, id);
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

/** Public, read-only access to readings their owners chose to share. */
@Controller('shared')
export class SharedReadingsController {
  constructor(private readonly readings: ReadingsService) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get(':shareId')
  get(@Param('shareId') shareId: string) {
    return this.readings.getShared(shareId);
  }
}

@Module({
  imports: [KeysModule],
  controllers: [ReadingsController, SharedReadingsController],
  providers: [ReadingsService],
})
export class ReadingsModule {}
