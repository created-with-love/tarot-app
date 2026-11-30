import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, ThinkingLevel, type ThinkingConfig } from '@google/genai';
import { ANSWER_TAG, getCard, SUMMARY_TAG, type DrawnCard, type SpreadType } from '@tarot/shared';
import { buildUserPrompt, PromptUser, SYSTEM_PROMPT } from './prompt';

export interface InterpretRequest {
  question: string;
  spreadType: SpreadType;
  cards: DrawnCard[];
  user: PromptUser;
}

@Injectable()
export class AiService {
  private readonly log = new Logger(AiService.name);
  private readonly client: GoogleGenAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('GEMINI_API_KEY');
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;
    this.model = config.get<string>('GEMINI_MODEL') || 'gemini-3.8-flash';
    if (!this.client) this.log.warn('GEMINI_API_KEY not set — using offline mock interpretations');
  }

  /** Yields text chunks of the interpretation as they arrive. */
  async *interpret(req: InterpretRequest): AsyncGenerator<string> {
    if (!this.client) {
      yield* this.mock(req);
      return;
    }
    const stream = await this.client.models.generateContentStream({
      model: this.model,
      contents: buildUserPrompt(req.question, req.spreadType, req.cards, req.user),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.9,
        maxOutputTokens: 6144,
        // Minimal "thinking" keeps the first token fast and saves free-tier quota.
        thinkingConfig: this.thinkingConfig(),
      },
    });
    let finish: string | undefined;
    for await (const chunk of stream) {
      if (chunk.text) yield chunk.text;
      finish = chunk.candidates?.[0]?.finishReason ?? finish;
    }
    if (finish && finish !== 'STOP') this.log.warn(`Gemini finished with ${finish} (model ${this.model})`);
  }

  /** Gemini 2.x takes a token budget; Gemini 3+ takes a thinking level instead. */
  private thinkingConfig(): ThinkingConfig {
    return /^gemini-2\./.test(this.model)
      ? { thinkingBudget: 0 }
      : { thinkingLevel: ThinkingLevel.MINIMAL };
  }

  /** Offline fallback so the app is fully usable in development without a key. */
  private async *mock(req: InterpretRequest): AsyncGenerator<string> {
    const parts: string[] = [];
    for (const d of req.cards) {
      const c = getCard(d.cardId)!;
      parts.push(
        `[${d.position + 1}]\n${c.name}${d.reversed ? ' у перевернутому положенні' : ''} говорить про ${
          d.reversed ? c.reversed : c.upright
        }.`,
      );
    }
    parts.push(
      `${ANSWER_TAG}\nКарти радять поглянути на ваше питання «${req.question}» спокійно і чесно. ` +
        'Це тестове тлумачення: додайте GEMINI_API_KEY, щоб отримати справжню відповідь.',
      `${SUMMARY_TAG}\n${req.question.slice(0, 40)}`,
    );
    for (const word of parts.join('\n').split(/(?<=\s)/)) {
      await new Promise((r) => setTimeout(r, 15));
      yield word;
    }
  }
}

@Global()
@Module({ providers: [AiService], exports: [AiService] })
export class AiModule {}
