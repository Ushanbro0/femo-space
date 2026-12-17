import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type ProviderResult = { content: string; provider: string };

@Injectable()
export class PublicSupportAIService {
  constructor(private readonly config: ConfigService) {}

  async reply(message: string, history: Array<{ role: 'user' | 'assistant'; content: string }> = []): Promise<ProviderResult> {
    const cleanHistory = history.slice(-8).map(item => ({
      role: item.role,
      content: String(item.content || '').slice(0, 3000),
    }));
    const system = 'You are FemoSpace Support AI, the official support assistant for FemoSpace. Help visitors with account registration, login, profiles, posts, videos, live streaming, VIP subscriptions, payments, verification, privacy, safety and troubleshooting. Be friendly, concise and accurate. Never claim to have accessed or changed an account. Never ask for passwords, one-time codes, payment card details or API keys. If a request requires account-specific action or a human decision, explain that the visitor can sign in and contact the FemoSpace Support team. Reply in the language used by the visitor.';
    const messages = [{ role: 'system', content: system }, ...cleanHistory, { role: 'user', content: message }];

    const geminiKey = this.config.get<string>('GEMINI_API_KEY');
    if (geminiKey) {
      try {
        const model = this.config.get<string>('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
        const contents = [...cleanHistory, { role: 'user' as const, content: message }].map(item => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: item.content }],
        }));
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: 900, temperature: 0.4 } }),
        });
        if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);
        const data: any = await response.json();
        const content = data.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('').trim();
        if (content) return { content, provider: 'Gemini' };
        throw new Error('Gemini returned an empty response');
      } catch (error) { /* try the next configured provider */ }
    }

    const groqKey = this.config.get<string>('GROQ_API_KEY');
    if (groqKey) {
      try {
        const content = await this.openAICompatible('https://api.groq.com/openai/v1/chat/completions', groqKey, this.config.get<string>('GROQ_MODEL') || 'llama-3.1-8b-instant', messages);
        if (content) return { content, provider: 'Groq' };
      } catch (error) { /* try OpenRouter */ }
    }

    const openRouterKey = this.config.get<string>('OPENROUTER_API_KEY');
    if (openRouterKey) {
      try {
        const content = await this.openAICompatible('https://openrouter.ai/api/v1/chat/completions', openRouterKey, this.config.get<string>('OPENROUTER_MODEL') || 'openrouter/free', messages);
        if (content) return { content, provider: 'OpenRouter' };
      } catch (error) { /* report provider outage below */ }
    }

    throw new ServiceUnavailableException('FemoSpace AI support is temporarily unavailable. Please try again shortly.');
  }

  private async openAICompatible(url: string, key: string, model: string, messages: Array<{ role: string; content: string }>): Promise<string> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(url.includes('openrouter') ? { 'HTTP-Referer': 'https://femospace.space', 'X-Title': 'FemoSpace Support' } : {}) },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 900 }),
    });
    if (!response.ok) throw new Error(`AI provider HTTP ${response.status}`);
    const data: any = await response.json();
    return String(data.choices?.[0]?.message?.content || '').trim();
  }
}
