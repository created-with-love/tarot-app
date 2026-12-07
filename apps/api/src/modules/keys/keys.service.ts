import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { tr } from '../../common/i18n';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AiService } from '../ai/ai.service';
import type { OwnKey } from '../ai/ai.types';
import type { ProviderId } from '../ai/providers/provider-adapter';
import { SaveKeyDto } from './dto/save-key.dto';
import { keyCheckMessage } from './key-check-messages';
import { SecretBox } from './secret-box';

/** The check returns at most this many models (the settings page shows them in a select). */
const MAX_MODELS = 40;

/**
 * Users' own AI keys: validation against the provider, encrypted storage (SecretBox),
 * model choice and which provider is active for readings.
 */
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
    if (!this.box)
      throw new ServiceUnavailableException(
        tr('Збереження власних ключів зараз недоступне', 'Saving your own keys is unavailable right now'),
      );
    return this.box;
  }

  /** Validates a key by listing its models. Never logs the key. */
  async check(provider: ProviderId, apiKey: string) {
    let models: string[];
    try {
      models = await this.ai.listModels(provider, apiKey.trim());
    } catch (e) {
      throw new BadRequestException(keyCheckMessage(this.ai.classify(provider, e)));
    }
    if (!models.length)
      throw new BadRequestException(
        tr('З цим ключем не знайдено жодної текстової моделі', 'No text models are available with this key'),
      );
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
      if (!models.includes(dto.model))
        throw new BadRequestException(
          tr('Цієї моделі немає серед доступних для ключа', 'This model isn’t available for the key'),
        );
      const data = { encrypted: box.encrypt(apiKey), last4: apiKey.slice(-4), model: dto.model };
      await this.prisma.apiKey.upsert({
        where: { userId_provider: { userId, provider } },
        create: { userId, provider, ...data },
        update: data,
      });
    } else {
      const { count } = await this.prisma.apiKey.updateMany({
        where: { userId, provider },
        data: { model: dto.model },
      });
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
