import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreatorEntity, CreatorEntityDocument } from './schemas/creator-entity.schema';

@Injectable()
export class CreatorStudioService {
  constructor(@InjectModel(CreatorEntity.name) private readonly entityModel: Model<CreatorEntityDocument>) {}

  private slugify(value: string) {
    return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55);
  }

  async create(userId: string, type: string, body: any) {
    if (!Types.ObjectId.isValid(userId)) throw new BadRequestException('Invalid user account');
    if (!['page', 'group', 'channel'].includes(type)) throw new BadRequestException('Unsupported creator space type');
    const name = String(body?.name || '').trim();
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Name must contain 2–80 characters');
    const slug = this.slugify(name) + '-' + new Types.ObjectId().toString().slice(-7);
    const entity = await this.entityModel.create({
      name, type, ownerId: new Types.ObjectId(userId), slug,
      description: String(body.description || '').trim(), bio: String(body.bio || '').trim(),
      avatarUrl: String(body.avatarUrl || ''), coverUrl: String(body.coverUrl || ''),
      visibility: body.visibility || (type === 'group' ? 'private' : 'public'),
      targetCountries: Array.isArray(body.targetCountries) ? body.targetCountries.slice(0, 1) : [],
      authorIds: Array.isArray(body.authorIds) ? body.authorIds.filter((id: any) => Types.ObjectId.isValid(String(id))).slice(0, 5) : [],
      members: [{ userId: new Types.ObjectId(userId), role: 'owner', status: 'active' }],
      stats: { followersCount: 0, membersCount: 1, subscribersCount: 0 },
    });
    return entity;
  }

  async mine(userId: string) {
    return this.entityModel.find({ ownerId: userId, status: { $ne: 'deleted' } }).sort({ createdAt: -1 }).lean().exec();
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Creator space not found');
    const entity = await this.entityModel.findOne({ _id: id, status: { $ne: 'deleted' } })
      .populate('ownerId', 'username femoId femoMail profile')
      .populate('members.userId', 'username femoId profile').lean().exec();
    if (!entity) throw new NotFoundException('Creator space not found');
    return entity;
  }

  async adminList(type?: string) {
    const filter: any = { status: { $ne: 'deleted' } };
    if (type && ['page', 'group', 'channel'].includes(type)) filter.type = type;
    return this.entityModel.find(filter)
      .populate('ownerId', 'username email femoMail femoId profile roles isCreatorCertified')
      .populate('members.userId', 'username femoId profile')
      .sort({ createdAt: -1 }).lean().exec();
  }

  async update(userId: string, id: string, body: any) {
    const entity = await this.entityModel.findById(id);
    if (!entity || entity.status === 'deleted') throw new NotFoundException('Creator space not found');
    if (String(entity.ownerId) !== userId) throw new ForbiddenException('Only the owner can manage this creator space');
    const allowed = ['description', 'bio', 'avatarUrl', 'coverUrl', 'visibility', 'socialLinks', 'targetCountries'];
    for (const key of allowed) if (body[key] !== undefined) (entity as any)[key] = body[key];
    if (body.name !== undefined && body.name.trim() && body.name.trim() !== entity.name) {
      if (entity.nameChangedAt && Date.now() < entity.nameChangedAt.getTime() + 120 * 86400000) throw new BadRequestException('Name changes are limited to once every 120 days');
      entity.name = body.name.trim().slice(0, 80); entity.nameChangedAt = new Date();
    }
    await entity.save();
    return this.findOne(id);
  }

  async join(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Creator space not found');
    const entity = await this.entityModel.findById(id);
    if (!entity || entity.status !== 'active') throw new NotFoundException('Creator space not found');
    if (String(entity.ownerId) === userId) return { entity, pending: false };
    const pending = entity.type === 'group' && entity.visibility !== 'public';
    const existing = entity.members.find((member: any) => String(member.userId) === userId);
    if (existing) {
      existing.status = pending ? 'pending' : 'active';
    } else {
      entity.members.push({ userId: new Types.ObjectId(userId), role: entity.type === 'channel' ? 'subscriber' : 'member', status: pending ? 'pending' : 'active', joinedAt: new Date() } as any);
    }
    await entity.save();
    return { entity: await this.findOne(id), pending };
  }

  async leave(userId: string, id: string) {
    const entity = await this.entityModel.findById(id);
    if (!entity) throw new NotFoundException('Creator space not found');
    if (String(entity.ownerId) === userId) throw new BadRequestException('The owner cannot leave their own creator space');
    entity.members = entity.members.filter((member: any) => String(member.userId) !== userId) as any;
    await entity.save();
    return { success: true };
  }
}
