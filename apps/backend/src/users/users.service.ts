import { Injectable, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { CreateUserDto } from './dto/create-user.dto';
import { LegalService } from '../legal/legal.service';

@Injectable()
export class UsersService {
    constructor(
        @InjectModel(User.name) private userModel: Model<UserDocument>,
        private legalService: LegalService,
    ) { }

    async create(createUserDto: CreateUserDto, passwordHash: string): Promise<UserDocument> {
        const existingUser = await this.userModel.findOne({ email: createUserDto.email });
        if (existingUser) throw new ConflictException('Email already exists');
        const createdUser = new this.userModel({
            email: createUserDto.email, passwordHash,
            profile: {
                firstName: createUserDto.firstName, lastName: createUserDto.lastName,
                birthday: new Date(createUserDto.birthday), gender: createUserDto.gender, country: createUserDto.country,
            },
            security: { loginAttempts: 0 }, termsAccepted: createUserDto.termsAccepted,
            privacyAccepted: createUserDto.privacyAccepted, username: this.generateHandle(createUserDto),
            roles: ['user'], isUnder18: this.calculateIsUnder18(new Date(createUserDto.birthday)),
        });
        const user = await createdUser.save();
        await this.legalService.acceptLegal({
            userId: user._id.toString(), termsVersion: '1.0.0', privacyVersion: '1.0.0',
            language: 'en', ip: 'unknown', device: 'unknown',
        });
        return user;
    }

    async findByEmail(email: string): Promise<UserDocument | null> {
        return this.userModel.findOne({ email }).exec();
    }

    async findById(id: string): Promise<UserDocument | null> {
        // System identities (for example "sys-admin") are not MongoDB ObjectIds.
        // Return null rather than allowing Mongoose to throw a CastError.
        if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) return null;
        return this.userModel.findById(id).exec();
    }

    async findByUsername(username: string): Promise<UserDocument | null> {
        const normalized = username.trim().replace(/^@/, '').toLowerCase();
        return this.userModel.findOne({ username: { $in: [normalized, `@${normalized}`] } }).exec();
    }

    async findByIdentifier(filter: { femoId: number } | { femoMail: string }): Promise<UserDocument | null> {
        return this.userModel.findOne(filter).exec();
    }

    async update(id: string, updateData: Partial<User>): Promise<UserDocument | null> {
        if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid user ID');
        const updates: Record<string, any> = { ...(updateData as Record<string, any>) };
        if (typeof updates.username === 'string') {
            const username = updates.username.trim().replace(/^@/, '').toLowerCase();
            if (!/^[a-z0-9_]{3,30}$/.test(username)) {
                throw new BadRequestException('Username must be 3–30 characters and contain only letters, numbers or underscores');
            }
            const existing = await this.userModel.findOne({
                _id: { $ne: id }, username: { $in: [username, `@${username}`] },
            }).select('_id').lean().exec();
            if (existing) throw new ConflictException('Username is already taken');
            updates.username = username;
        }
        return this.userModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true }).exec();
    }

    private generateHandle(dto: CreateUserDto): string {
        const base = (dto.firstName + dto.lastName).toLowerCase().replace(/[^a-z0-9]/g, '');
        const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
        return `@${base}${random}`;
    }

    private calculateIsUnder18(birthday: Date): boolean {
        const ageDifMs = Date.now() - birthday.getTime();
        const ageDate = new Date(ageDifMs);
        return Math.abs(ageDate.getUTCFullYear() - 1970) < 18;
    }
}
