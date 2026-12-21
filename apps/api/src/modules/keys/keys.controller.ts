import { Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AI_PROVIDERS, type ProviderId } from '../ai/providers/provider-adapter';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MembersOnly } from '../auth/decorators/roles.decorator';
import { CheckKeyDto } from './dto/check-key.dto';
import { SaveKeyDto } from './dto/save-key.dto';
import { SetActiveProviderDto } from './dto/set-active-provider.dto';
import { KeysService } from './keys.service';

/** Each check calls the provider's API; keep a user from hammering it through us. */
const PROVIDER_CALL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };
const providerParam = new ParseEnumPipe(AI_PROVIDERS);

/** Own AI keys are for members: a guest's single reading always uses the shared key. */
@MembersOnly()
@Controller('keys')
export class KeysController {
  constructor(private readonly keys: KeysService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.keys.list(user.id);
  }

  /** Validate a key and list its models without saving it. */
  @Throttle(PROVIDER_CALL_THROTTLE)
  @HttpCode(200)
  @Post('check')
  check(@Body() dto: CheckKeyDto) {
    return this.keys.check(dto.provider, dto.apiKey);
  }

  @Throttle(PROVIDER_CALL_THROTTLE)
  @Put(':provider')
  save(@CurrentUser() user: AuthUser, @Param('provider', providerParam) provider: ProviderId, @Body() dto: SaveKeyDto) {
    return this.keys.save(user.id, provider, dto);
  }

  @Delete(':provider')
  remove(@CurrentUser() user: AuthUser, @Param('provider', providerParam) provider: ProviderId) {
    return this.keys.remove(user.id, provider);
  }

  /** Chooses which saved key readings use (null = the app's shared key). */
  @Put()
  setActive(@CurrentUser() user: AuthUser, @Body() dto: SetActiveProviderDto) {
    return this.keys.setActive(user.id, dto.provider);
  }
}
