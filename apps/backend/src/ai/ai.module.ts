import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIController } from './ai.controller';
import { AIService } from './ai.service';
import { PublicSupportAIController } from './public-support-ai.controller';
import { PublicSupportAIService } from './public-support-ai.service';
import { AIConversation, AIConversationSchema } from './schemas/ai-conversation.schema';
import { AIMessage, AIMessageSchema } from './schemas/ai-message.schema';
import { AIFile, AIFileSchema } from './schemas/ai-file.schema';
import { WalletModule } from '../wallet/wallet.module';
import { GeminiService } from '../common/services/gemini.service';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: AIConversation.name, schema: AIConversationSchema },
            { name: AIMessage.name, schema: AIMessageSchema },
            { name: AIFile.name, schema: AIFileSchema },
        ]),
        WalletModule,
    ],
    controllers: [AIController, PublicSupportAIController],
    providers: [AIService, GeminiService, PublicSupportAIService],
    exports: [AIService, GeminiService],
})
export class AIModule { }
