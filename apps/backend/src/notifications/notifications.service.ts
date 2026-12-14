import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument, NotificationSettings } from './schemas/notification.schema';
import { User } from '../users/schemas/user.schema';

export interface CreateNotificationInput {
    userId: string;
    type: string;
    category: string;
    title: string;
    message: string;
    senderId?: string;
    senderName?: string;
    senderUsername?: string;
    senderAvatarUrl?: string;
    entityType?: string;
    entityId?: string;
    priority?: 'low' | 'medium' | 'high' | 'critical';
}

@Injectable()
export class NotificationsService {
    constructor(
        @InjectModel(Notification.name) private notificationModel: Model<NotificationDocument>,
        @InjectModel(NotificationSettings.name) private settingsModel: Model<NotificationSettings>,
        @InjectModel(User.name) private userModel: Model<any>,
    ) {}

    async createNotification(input: CreateNotificationInput) {
        if (!input.userId || !input.type || !input.category || !input.title || !input.message) return null;
        const settings = await this.settingsModel.findOne({ userId: input.userId }).lean().exec();
        const categories: any = settings?.categories;
        if (categories && (categories instanceof Map ? categories.get(input.category) : categories[input.category]) === false) return null;
        return this.notificationModel.create({ ...input, isRead: false, deliveryChannels: ['in-app'] });
    }

    async createMany(inputs: CreateNotificationInput[]) {
        const valid = inputs.filter(item => item.userId && item.type && item.category && item.title && item.message);
        if (!valid.length) return [];
        const settings = await this.settingsModel.find({ userId: { $in: valid.map(item => item.userId) } }).lean().exec();
        const disabled = new Set<string>();
        for (const setting of settings) {
            const categories: any = setting.categories;
            if (categories) {
                for (const item of valid) if (item.userId === setting.userId && (categories instanceof Map ? categories.get(item.category) : categories[item.category]) === false) disabled.add(item.userId);
            }
        }
        const allowed = valid.filter(item => !disabled.has(item.userId));
        return allowed.length ? this.notificationModel.insertMany(allowed.map(item => ({ ...item, isRead: false, deliveryChannels: ['in-app'] }))) : [];
    }

    async findAll(userId: string, category?: string) {
        const query: any = { userId };
        if (category && category !== 'all') query.category = category;
        const notifications = await this.notificationModel.find(query).sort({ createdAt: -1 }).limit(100).lean().exec();
        const senderIds = [...new Set(notifications.map((item: any) => item.senderId).filter((id: any) => id && Types.ObjectId.isValid(String(id))).map((id: any) => String(id)))];
        if (!senderIds.length) return notifications;
        const senders = await this.userModel.find({ _id: { $in: senderIds } }).select('isVip vipExpiresAt isCreatorCertified').lean().exec();
        const senderMap = new Map(senders.map((sender: any) => [String(sender._id), sender]));
        return notifications.map((item: any) => {
            const sender: any = senderMap.get(String(item.senderId));
            return {
                ...item,
                senderIsVip: Boolean(sender?.isVip && (!sender.vipExpiresAt || new Date(sender.vipExpiresAt).getTime() > Date.now())),
                senderIsCreatorCertified: Boolean(sender?.isCreatorCertified),
            };
        });
    }

    async getUnreadCount(userId: string) {
        return this.notificationModel.countDocuments({ userId, isRead: false }).exec();
    }

    async markAsRead(userId: string, id: string) {
        return this.notificationModel.findOneAndUpdate({ _id: id, userId }, { isRead: true }, { new: true }).exec();
    }

    async markAllAsRead(userId: string) {
        return this.notificationModel.updateMany({ userId, isRead: false }, { $set: { isRead: true } }).exec();
    }

    async deleteOne(userId: string, id: string) {
        return this.notificationModel.findOneAndDelete({ _id: id, userId }).exec();
    }

    async getSettings(userId: string) {
        return this.settingsModel.findOneAndUpdate(
            { userId }, { $setOnInsert: { userId } }, { new: true, upsert: true, setDefaultsOnInsert: true }
        ).exec();
    }

    async updateSettings(userId: string, data: any) {
        const allowed = ['categories', 'channels', 'quietHoursEnabled', 'quietHoursStart', 'quietHoursEnd'];
        const update: any = {};
        for (const key of allowed) if (data && Object.prototype.hasOwnProperty.call(data, key)) update[key] = data[key];
        return this.settingsModel.findOneAndUpdate({ userId }, { $set: update, $setOnInsert: { userId } }, { new: true, upsert: true }).exec();
    }
}
