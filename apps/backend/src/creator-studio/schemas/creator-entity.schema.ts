import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CreatorEntityDocument = CreatorEntity & Document;

@Schema({ _id: false })
export class CreatorEntityMember {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) userId: Types.ObjectId;
  @Prop({ enum: ['owner', 'admin', 'member', 'subscriber', 'author'], default: 'member' }) role: string;
  @Prop({ enum: ['active', 'pending'], default: 'active' }) status: string;
  @Prop({ default: Date.now }) joinedAt: Date;
}

@Schema({ timestamps: true })
export class CreatorEntity {
  @Prop({ required: true, trim: true, maxlength: 80 }) name: string;
  @Prop({ required: true, enum: ['page', 'group', 'channel'], index: true }) type: string;
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true }) ownerId: Types.ObjectId;
  @Prop({ required: true, unique: true, index: true }) slug: string;
  @Prop({ default: '', maxlength: 10000 }) description: string;
  @Prop({ default: '', maxlength: 1200 }) bio: string;
  @Prop({ default: '' }) avatarUrl: string;
  @Prop({ default: '' }) coverUrl: string;
  @Prop({ enum: ['public', 'private', 'hidden'], default: 'public', index: true }) visibility: string;
  @Prop({ type: [String], default: [] }) targetCountries: string[];
  @Prop({ type: [String], default: [] }) authorIds: string[];
  @Prop({ type: Object, default: {} }) socialLinks: Record<string, string>;
  @Prop({ type: [CreatorEntityMember], default: [] }) members: CreatorEntityMember[];
  @Prop({ type: Object, default: { followersCount: 0, membersCount: 0, subscribersCount: 0 } }) stats: Record<string, number>;
  @Prop() nameChangedAt?: Date;
  @Prop({ default: false }) verified: boolean;
  @Prop({ default: 'active', enum: ['active', 'suspended', 'deleted'], index: true }) status: string;
}
export const CreatorEntitySchema = SchemaFactory.createForClass(CreatorEntity);
