import { Body, Controller, Delete, Get, HttpCode, MessageEvent, Param, Post, Query, Sse } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { ReadingDto, ReadingListItem, Usage } from '@tarot/shared';
import { Observable } from 'rxjs';
import { currentLang } from '../../common/i18n';
import { reportError } from '../../infrastructure/monitoring/sentry';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MembersOnly } from '../auth/decorators/roles.decorator';
import { CreateReadingDto } from './dto/create-reading.dto';
import { FollowUpDto } from './dto/follow-up.dto';
import { interpretationErrorMessage } from './interpretation-error-message';
import { ReadingGenerationService } from './reading-generation.service';
import { ReadingLimitsService } from './reading-limits.service';
import { ReadingSharingService } from './reading-sharing.service';
import { ReadingsService } from './readings.service';

const HISTORY_PAGE_SIZE = 50;
/**
 * How often an open stream shows it is alive. The model can think for a minute before its first word,
 * and proxies on the way drop a silent connection (Next's rewrites after 30 s) without telling the browser.
 */
const PING_MS = 10_000;

@Controller('readings')
export class ReadingsController {
  constructor(
    private readonly readings: ReadingsService,
    private readonly limits: ReadingLimitsService,
    private readonly generation: ReadingGenerationService,
    private readonly sharing: ReadingSharingService,
  ) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReadingDto): Promise<ReadingDto> {
    return this.readings.create(user.id, {
      question: dto.question,
      spreadType: dto.spreadType,
      horizon: dto.horizon ?? 'NOW',
      lang: dto.lang ?? currentLang(),
    });
  }

  /** A follow-up question to a finished reading: one more card, with the reading as context. */
  @MembersOnly()
  @Post(':id/follow-ups')
  followUp(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: FollowUpDto): Promise<ReadingDto> {
    return this.readings.followUp(user.id, id, dto.question);
  }

  /** Declared before ':id' so "usage" isn't taken for a reading id. */
  @Get('usage')
  usage(@CurrentUser() user: AuthUser): Promise<Usage> {
    return this.limits.usage(user.id);
  }

  /** History, newest first. `cursor` is the id of the last reading on the previous page. */
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('cursor') cursor?: string): Promise<ReadingListItem[]> {
    return this.readings.list(user.id, HISTORY_PAGE_SIZE, cursor);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<ReadingDto> {
    return this.readings.get(user.id, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    return this.readings.remove(user.id, id);
  }

  @MembersOnly()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':id/share')
  share(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sharing.share(user.id, id);
  }

  @MembersOnly()
  @Delete(':id/share')
  @HttpCode(204)
  unshare(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    return this.sharing.unshare(user.id, id);
  }

  /** Server-Sent Events: interpretation text deltas, then the saved reading (or an error). */
  @Sse(':id/stream')
  stream(@CurrentUser() user: AuthUser, @Param('id') id: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      // A named event, so `onmessage` of a web client that doesn't know it never fires. The data can't be
      // empty: browsers don't dispatch such events.
      const ping = setInterval(() => subscriber.next({ type: 'ping', data: '1' }), PING_MS);
      void this.generation
        .stream(user.id, id, (event) => {
          if (!subscriber.closed) subscriber.next({ data: event });
        })
        // stream() handles AI failures itself; this catches the rest (a database error before or after
        // generation), so the client gets a real error event and the rejection is never left unhandled.
        .catch((err: unknown) => {
          reportError(err, { area: 'reading-stream' });
          if (!subscriber.closed) {
            subscriber.next({ data: { type: 'error', message: interpretationErrorMessage(err, currentLang()) } });
          }
        })
        .finally(() => subscriber.complete());
      // Runs on completion and when the client leaves; the generation itself goes on.
      return () => clearInterval(ping);
    });
  }
}
