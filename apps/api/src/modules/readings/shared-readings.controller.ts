import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { SharedReadingDto } from '@tarot/shared';
import { Public } from '../auth/decorators/public.decorator';
import { ReadingSharingService } from './reading-sharing.service';

/** Public, read-only access to readings their owners chose to share. */
@Controller('shared')
export class SharedReadingsController {
  constructor(private readonly sharing: ReadingSharingService) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get(':shareId')
  get(@Param('shareId') shareId: string): Promise<SharedReadingDto> {
    return this.sharing.getShared(shareId);
  }
}
