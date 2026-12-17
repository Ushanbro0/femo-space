import { Body, Controller, HttpCode, Post, BadRequestException } from '@nestjs/common';
import { PublicSupportAIService } from './public-support-ai.service';

@Controller('public-ai')
export class PublicSupportAIController {
  constructor(private readonly supportAI: PublicSupportAIService) {}

  @Post('chat')
  @HttpCode(200)
  async chat(@Body() body: { message?: string; history?: Array<{ role: 'user' | 'assistant'; content: string }> }) {
    const message = String(body?.message || '').trim();
    if (!message || message.length > 2000) throw new BadRequestException('Message must contain 1–2000 characters.');
    const history = Array.isArray(body?.history)
      ? body.history.filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string').slice(-8)
      : [];
    return this.supportAI.reply(message, history);
  }
}
