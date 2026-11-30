import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { AiService, type OwnKey } from '../ai/ai.service';
import type { ProviderId } from '../ai/providers/types';
import { AuthUser, CurrentUser } from '../common/decorators';
import { SecretBox } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { tr } from '../common/i18n';

const PROVIDERS: ProviderId[] = ['GEMINI', 'OPENAI', 'ANTHROPIC'];
const MAX_MODELS = 40;

class CheckKeyDto {
  @IsIn(PROVIDERS) provider!: ProviderId;
  @IsString() @MinLength(10) @MaxLength(400) apiKey!: string;
}

class SaveKeyDto {
  /** Omit to keep the stored key and only change the model. */
  @IsOptional() @IsString() @MinLength(10) @MaxLength(400) apiKey?: string;
  @IsString() @MinLength(2) @MaxLength(120) model!: string;
  @IsOptional() @IsBoolean() activate?: boolean;
}

class ActiveDto {
  @ValidateIf((_, v) => v !== null) @IsIn(PROVIDERS) provider!: ProviderId | null;
}

const KEY_ERRORS: Record<string, () => string> = {
  auth: () =>
    tr('Ключ недійсний або не має доступу. Перевірте, що скопіювали його повністю', 'The key is invalid or has no access. Check that you copied all of it'),
  quota: () =>
    tr(
      'Ключ прийнято, але на ньому вичерпано ліміт або кредит. Перевірте баланс у кабінеті провайдера',
      'The key works, but its quota or credit is used up. Check the balance in the provider’s console',
    ),
  ratelimit: () =>
    tr('Провайдер тимчасово обмежив запити для цього ключа. Спробуйте за хвилину', 'The provider is rate-limiting this key. Try again in a minute'),
  busy: () => tr('Провайдер зараз не відповідає. Спробуйте за хвилину', 'The provider isn’t responding. Try again in a minute'),
};

@Injectable()
export class KeysService {
  private readonly log = new Logger(KeysService.name);
  private readonly box: SecretBox | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    config: ConfigService,
  ) {
    const secret = config.get<string>('KEY_ENCRYPTION_SECRET');
    this.box = secret ? new SecretBox(secret) : null;
    if (!this.box) this.log.warn('KEY_ENCRYPTION_SECRET not set — users cannot save their own API keys');
  }

  private requireBox() {
    if (!this.box) throw new ServiceUnavailableException(tr('Збереження власних ключів зараз недоступне', 'Saving your own keys is unavailable right now'));
    return this.box;
  }

  /** Validates a key by listing its models. Never logs the key. */
  async check(provider: ProviderId, apiKey: string) {
    let models: string[];
    try {
      models = await this.ai.listModels(provider, apiKey.trim());
    } catch (e) {
      const kind = this.ai.classify(provider, e);
      throw new BadRequestException(
        KEY_ERRORS[kind]?.() ?? tr('Не вдалося перевірити ключ. Перевірте його і спробуйте ще раз', 'Could not verify the key. Check it and try again'),
      );
    }
    if (!models.length) throw new BadRequestException(tr('З цим ключем не знайдено жодної текстової моделі', 'No text models are available with this key'));
    return { models: models.slice(0, MAX_MODELS), suggested: models[0] };
  }

  async list(userId: string) {
    const [keys, user] = await Promise.all([
      this.prisma.apiKey.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { aiProvider: true } }),
    ]);
    return {
      enabled: !!this.box,
      active: user?.aiProvider ?? null,
      keys: keys.map((k) => ({ provider: k.provider, last4: k.last4, model: k.model, updatedAt: k.updatedAt })),
    };
  }

  async save(userId: string, provider: ProviderId, dto: SaveKeyDto) {
    const box = this.requireBox();
    if (dto.apiKey) {
      const apiKey = dto.apiKey.trim();
      const { models } = await this.check(provider, apiKey);
      if (!models.includes(dto.model)) throw new BadRequestException(tr('Цієї моделі немає серед доступних для ключа', 'This model isn’t available for the key'));
      const data = { encrypted: box.encrypt(apiKey), last4: apiKey.slice(-4), model: dto.model };
      await this.prisma.apiKey.upsert({
        where: { userId_provider: { userId, provider } },
        create: { userId, provider, ...data },
        update: data,
      });
    } else {
      const { count } = await this.prisma.apiKey.updateMany({ where: { userId, provider }, data: { model: dto.model } });
      if (!count) throw new NotFoundException(tr('Спершу додайте ключ', 'Add a key first'));
    }
    if (dto.activate) await this.prisma.user.update({ where: { id: userId }, data: { aiProvider: provider } });
    return this.list(userId);
  }

  async remove(userId: string, provider: ProviderId) {
    await this.prisma.$transaction([
      this.prisma.apiKey.deleteMany({ where: { userId, provider } }),
      this.prisma.user.updateMany({ where: { id: userId, aiProvider: provider }, data: { aiProvider: null } }),
    ]);
    return this.list(userId);
  }

  async setActive(userId: string, provider: ProviderId | null) {
    if (provider && !(await this.prisma.apiKey.findUnique({ where: { userId_provider: { userId, provider } } }))) {
      throw new BadRequestException(tr('Спершу додайте ключ цього провайдера', 'Add a key for this provider first'));
    }
    await this.prisma.user.update({ where: { id: userId }, data: { aiProvider: provider } });
    return this.list(userId);
  }

  /** The decrypted key to use for this user's readings, or null for the shared key. */
  async ownKeyFor(userId: string): Promise<OwnKey | null> {
    if (!this.box) return null;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { aiProvider: true } });
    if (!user?.aiProvider) return null;
    const key = await this.prisma.apiKey.findUnique({
      where: { userId_provider: { userId, provider: user.aiProvider } },
    });
    if (!key) return null;
    try {
      return { provider: key.provider, apiKey: this.box.decrypt(key.encrypted), model: key.model };
    } catch {
      this.log.error(`Cannot decrypt ${key.provider} key of user ${userId} (KEY_ENCRYPTION_SECRET changed?)`);
      return null;
    }
  }
}

@Controller('keys')
export class KeysController {
  constructor(private readonly keys: KeysService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.keys.list(user.id);
  }

  /** Validate a key and list its models without saving it. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('check')
  check(@Body() dto: CheckKeyDto) {
    return this.keys.check(dto.provider, dto.apiKey);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Put(':provider')
  save(
    @CurrentUser() user: AuthUser,
    @Param('provider', new ParseEnumPipe(PROVIDERS)) provider: ProviderId,
    @Body() dto: SaveKeyDto,
  ) {
    return this.keys.save(user.id, provider, dto);
  }

  @Delete(':provider')
  remove(@CurrentUser() user: AuthUser, @Param('provider', new ParseEnumPipe(PROVIDERS)) provider: ProviderId) {
    return this.keys.remove(user.id, provider);
  }

  @Put()
  setActive(@CurrentUser() user: AuthUser, @Body() dto: ActiveDto) {
    return this.keys.setActive(user.id, dto.provider);
  }
}

@Module({ controllers: [KeysController], providers: [KeysService], exports: [KeysService] })
export class KeysModule {}
