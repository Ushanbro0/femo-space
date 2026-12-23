import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { CreatorApplication, CreatorApplicationDocument } from './schemas/creator-application.schema';
import { ApplyCreatorDto } from './dto/apply-creator.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CreatorService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        @InjectModel(CreatorApplication.name) private creatorApplicationModel: Model<CreatorApplicationDocument>,
        private readonly notificationsService: NotificationsService,
    ) {}

    async applyForCreatorCertification(userId: string, dto: ApplyCreatorDto): Promise<CreatorApplicationDocument> {
        if (!Types.ObjectId.isValid(userId)) throw new BadRequestException('Invalid user account');
        const user = await this.userModel.findById(userId);
        if (!user) throw new NotFoundException('User not found');
        const accountId = dto.accountId || 'profile';
        if (accountId === 'profile' && user.isCreatorCertified) {
            throw new BadRequestException('You are already a certified creator');
        }
        const accountFilter = accountId === 'profile' ? { $or: [{ accountId: 'profile' }, { accountId: { $exists: false } }] } : { accountId };
        const existingApplication = await this.creatorApplicationModel.findOne({
            userId: new Types.ObjectId(userId),
            ...accountFilter,
            status: 'pending',
        });
        if (existingApplication) throw new BadRequestException('You already have a pending application for this account');

        const application = await new this.creatorApplicationModel({
            userId: new Types.ObjectId(userId),
            accountId,
            fullName: dto.fullName,
            reason: dto.reason,
            portfolioLinks: dto.portfolioLinks,
            femoEmailOrId: dto.femoEmailOrId,
            mobileNumber: dto.mobileNumber,
            creatorAccountName: dto.creatorAccountName,
            accountType: dto.accountType,
            creationDate: new Date(dto.creationDate),
            currentStatus: dto.currentStatus,
            status: 'pending',
        }).save();

        await this.notificationsService.createNotification({
            userId: String(user._id),
            type: 'creator_certification_submitted',
            category: 'business',
            title: 'Creator certification application received',
            message: 'Your Creator Certification application for "' + application.creatorAccountName + '" has been received and is waiting for review.',
            entityType: 'creator_certification',
            entityId: String(application._id),
            priority: 'medium',
        });
        return application;
    }

    async getMyApplication(userId: string, accountId = 'profile'): Promise<CreatorApplicationDocument | null> {
        const accountFilter = accountId === 'profile' ? { $or: [{ accountId: 'profile' }, { accountId: { $exists: false } }] } : { accountId };
        return this.creatorApplicationModel.findOne({ userId: new Types.ObjectId(userId), ...accountFilter })
            .sort({ createdAt: -1 }).exec();
    }

    async getAllApplications(status?: string): Promise<CreatorApplicationDocument[]> {
        const filter: any = {};
        if (status && ['pending', 'approved', 'rejected'].includes(status)) filter.status = status;
        return this.creatorApplicationModel.find(filter)
            .populate('userId', 'username email femoMail femoId profile isCreatorCertified roles')
            .populate('reviewedBy', 'username email femoMail femoId profile')
            .sort({ createdAt: -1 }).exec();
    }

    async approveApplication(applicationId: string, adminId: string): Promise<CreatorApplicationDocument> {
        const application = await this.creatorApplicationModel.findById(applicationId);
        if (!application) throw new NotFoundException('Application not found');
        if (application.status !== 'pending') throw new BadRequestException('Application is not pending');
        if (!Types.ObjectId.isValid(adminId)) throw new BadRequestException('Invalid administrator account');

        application.status = 'approved';
        application.reviewedBy = new Types.ObjectId(adminId);
        application.reviewedAt = new Date();
        await application.save();

        const user = await this.userModel.findById(application.userId);
        if (user) {
            if ((application.accountId || 'profile') === 'profile') user.isCreatorCertified = true;
            await user.save();
            await this.notificationsService.createNotification({
                userId: String(user._id),
                type: 'creator_certification_approved',
                category: 'business',
                title: 'Creator certification approved',
                message: 'Congratulations! Your Creator Certification application for "' + application.creatorAccountName + '" has been approved.',
                entityType: 'creator_certification',
                entityId: String(application._id),
                senderId: adminId,
                priority: 'high',
            });
        }
        return application;
    }

    async rejectApplication(applicationId: string, adminId: string, reason?: string): Promise<CreatorApplicationDocument> {
        const application = await this.creatorApplicationModel.findById(applicationId);
        if (!application) throw new NotFoundException('Application not found');
        if (application.status !== 'pending') throw new BadRequestException('Application is not pending');
        if (!Types.ObjectId.isValid(adminId)) throw new BadRequestException('Invalid administrator account');

        application.status = 'rejected';
        application.reviewedBy = new Types.ObjectId(adminId);
        application.reviewedAt = new Date();
        application.rejectionReason = (reason || '').trim();
        await application.save();

        const user = await this.userModel.findById(application.userId);
        if (user) {
            await this.notificationsService.createNotification({
                userId: String(user._id),
                type: 'creator_certification_rejected',
                category: 'business',
                title: 'Creator certification application update',
                message: 'Your Creator Certification application for "' + application.creatorAccountName + '" was not approved.' + (application.rejectionReason ? ' Reason: ' + application.rejectionReason : ' Please review your details before applying again.'),
                entityType: 'creator_certification',
                entityId: String(application._id),
                senderId: adminId,
                priority: 'high',
            });
        }
        return application;
    }
}
