import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CreatorStudioController } from './creator-studio.controller';
import { CreatorStudioService } from './creator-studio.service';
import { CreatorEntity, CreatorEntitySchema } from './schemas/creator-entity.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: CreatorEntity.name, schema: CreatorEntitySchema }])],
  controllers: [CreatorStudioController],
  providers: [CreatorStudioService],
  exports: [CreatorStudioService],
})
export class CreatorStudioModule {}
