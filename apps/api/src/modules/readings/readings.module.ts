import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { KeysModule } from '../keys/keys.module';
import { ReadingGenerationService } from './reading-generation.service';
import { ReadingLimitsService } from './reading-limits.service';
import { ReadingSharingService } from './reading-sharing.service';
import { ReadingsController } from './readings.controller';
import { ReadingsService } from './readings.service';
import { SharedReadingsController } from './shared-readings.controller';

@Module({
  imports: [AiModule, KeysModule],
  controllers: [ReadingsController, SharedReadingsController],
  providers: [ReadingsService, ReadingLimitsService, ReadingGenerationService, ReadingSharingService],
})
export class ReadingsModule {}
