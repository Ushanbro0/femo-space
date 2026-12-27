import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { VipPurchase, VipPurchaseDocument } from './schemas/vip-purchase.schema';
import { BuyVipDto } from './dto/buy-vip.dto';

@Injectable()
export class VipService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        @InjectModel(VipPurchase.name) private vipPurchaseModel: Model<VipPurchaseDocument>,
    ) {}

    async getVipPricing(userId: string) {
        const completed = await this.vipPurchaseModel.countDocuments({ userId: new Types.ObjectId(userId), status: 'completed' });
        const eligible = completed === 0;
        return {
            totalMonthlyPrice: 8,
            totalFirstMonthPrice: eligible ? 0.99 : 8,
            isFirstPurchaseEligible: eligible,
            offerPending: await this.vipPurchaseModel.exists({ userId: new Types.ObjectId(userId), status: 'pending' }).then(Boolean),
            currency: 'USD',
            durationMonths: 1,
        };
    }

    async buyVip(userId: string, dto: BuyVipDto): Promise<VipPurchaseDocument> {
        if (!Types.ObjectId.isValid(userId)) throw new BadRequestException('Invalid user account');
        const user = await this.userModel.findById(userId);
        if (!user) throw new NotFoundException('User not found');
        if (dto.durationMonths !== 1) throw new BadRequestException('VIP purchases are monthly only.');
        if (!dto.proofUrl || !/^https:\/\//i.test(dto.proofUrl.trim())) {
            throw new BadRequestException('A secure HTTPS payment proof link or uploaded receipt is required.');
        }
        if (!dto.transactionId?.trim()) throw new BadRequestException('Payment reference is required.');
        const pending = await this.vipPurchaseModel.exists({ userId: new Types.ObjectId(userId), status: 'pending' });
        if (pending) throw new BadRequestException('You already have a VIP payment awaiting Admin review.');
        const completed = await this.vipPurchaseModel.countDocuments({ userId: new Types.ObjectId(userId), status: 'completed' });
        const amount = completed === 0 ? 0.99 : 8;
        const accountIds = Array.from(new Set((dto.accountIds || ['profile']).filter(Boolean)));
        if (!accountIds.length) accountIds.push('profile');

        const purchase = new this.vipPurchaseModel({
            userId: new Types.ObjectId(userId),
            amount,
            paymentMethod: dto.paymentMethod,
            transactionId: dto.transactionId.trim(),
            proofUrl: dto.proofUrl.trim(),
            accountIds,
            durationMonths: 1,
            status: 'pending',
        });
        await purchase.save();
        return purchase;
    }

    async listAdminReviews(status = 'pending', q = '') {
        const filter: any = {};
        if (status === 'pending') filter.status = 'pending';
        else if (status === 'approved') filter.status = 'completed';
        else if (status === 'rejected') filter.status = 'failed';
        const items: any[] = await this.vipPurchaseModel.find(filter)
            .sort({ createdAt: -1 })
            .limit(500)
            .populate('userId', 'username femoId femoMail email phone profile.firstName profile.lastName profile.avatarUrl')
            .lean()
            .exec();
        const term = q.trim().toLowerCase();
        if (!term) return items;
        return items.filter((p) => {
            const u = p.userId || {};
            const name = [u.profile?.firstName, u.profile?.lastName].filter(Boolean).join(' ');
            const phone = [u.phone?.countryCode, u.phone?.number].filter(Boolean).join('');
            return [p._id, p.transactionId, p.proofUrl, p.createdAt, u.username, u.femoId, u.femoMail, u.email, phone, name]
                .some((v) => String(v ?? '').toLowerCase().includes(term));
        });
    }

    async reviewPurchase(id: string, decision: 'approve' | 'reject', adminId: string, adminName: string, reason = '') {
        if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid VIP payment record');
        const purchase = await this.vipPurchaseModel.findOne({ _id: id, status: 'pending' });
        if (!purchase) throw new BadRequestException('VIP payment is no longer pending or has already been reviewed.');
        if (decision === 'approve') {
            const user = await this.userModel.findById(purchase.userId);
            if (!user) throw new NotFoundException('VIP purchaser no longer exists');
            const base = user.vipExpiresAt && user.vipExpiresAt > new Date() ? user.vipExpiresAt : new Date();
            const expiresAt = new Date(base);
            expiresAt.setMonth(expiresAt.getMonth() + purchase.durationMonths);
            user.isVip = true;
            user.vipExpiresAt = expiresAt;
            await user.save();
            purchase.expiresAt = expiresAt;
            purchase.status = 'completed';
        } else {
            purchase.status = 'failed';
            purchase.reviewReason = reason.trim();
        }
        purchase.reviewedById = adminId;
        purchase.reviewedByName = adminName;
        purchase.reviewedAt = new Date();
        await purchase.save();
        return purchase;
    }

    async getVipStatus(userId: string) {
        const user = await this.userModel.findById(userId);
        if (!user) throw new NotFoundException('User not found');
        if (user.isVip && user.vipExpiresAt && new Date() > user.vipExpiresAt) {
            user.isVip = false;
            await user.save();
        }
        return {
            isVip: user.isVip,
            vipExpiresAt: user.vipExpiresAt,
            daysRemaining: user.vipExpiresAt
                ? Math.ceil((user.vipExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                : 0,
        };
    }

    async getVipPurchaseHistory(userId: string): Promise<VipPurchaseDocument[]> {
        return this.vipPurchaseModel.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).exec();
    }
}
