import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { Chat, ChatSchema, Message, MessageSchema } from './schemas/chat.schema';
import { AISession, AISessionSchema } from './schemas/ai-session.schema';
import { ChatGateway } from './chat.gateway';
import { Call, CallSchema } from './schemas/call.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
    imports: [
        NotificationsModule,
        MongooseModule.forFeature([
            { name: Chat.name, schema: ChatSchema },
            { name: Message.name, schema: MessageSchema },
            { name: AISession.name, schema: AISessionSchema },
            { name: Call.name, schema: CallSchema },
            { name: User.name, schema: UserSchema },
        ]),
    ],
    controllers: [ChatController],
    providers: [ChatService, ChatGateway],
    exports: [ChatService],
})
export class ChatModule { }
