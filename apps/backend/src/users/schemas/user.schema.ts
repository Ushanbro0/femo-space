import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document & { createdAt: Date; updatedAt: Date };

@Schema({ _id: false })
export class Profile {
    @Prop({ required: true }) firstName: string;
    @Prop({ required: true }) lastName: string;
    @Prop() avatarUrl: string;
    @Prop() coverImage: string;
    @Prop() bio: string;
    @Prop() city: string;
    @Prop({ type: [String], default: [] }) skills: string[];
    @Prop({ type: Object, default: {} }) socials: Record<string, string>;
    @Prop({ default: true }) skillsPublic: boolean;
    @Prop({ required: true }) birthday: Date;
    @Prop({ required: true, enum: ['Male', 'Female', 'Non-binary', 'Other', 'Prefer not to say'] }) gender: string;
    @Prop({ required: true }) country: string;
}

@Schema({ _id: false })
export class Preferences {
    @Prop({ default: 'en' }) languageCode: string;
    @Prop({ default: 'light', enum: ['light', 'dark', 'auto'] }) theme: string;
    @Prop({ default: true }) emailNotifications: boolean;
    @Prop({ default: true }) pushNotifications: boolean;
}

@Schema({ _id: false })
export class Security {
    @Prop() refreshTokenHash: string;
    @Prop() lastLoginAt: Date;
    @Prop() lastLoginIp: string;
    @Prop() passwordChangedAt: Date;
    @Prop({ default: 0 }) loginAttempts: number;
    @Prop() lockoutUntil: Date;
    @Prop({ default: false }) mfaEnabled: boolean;
    @Prop() mfaSecret: string;
    @Prop({ type: [String] }) backupCodes: string[];
    @Prop({ default: 0 }) trustScore: number;
    @Prop({ default: false }) isSuspicious: boolean;
    @Prop({ type: [String], default: [] }) knownIPs: string[];
    @Prop({ type: [String], default: [] }) knownDevices: string[];
}

@Schema({ _id: false })
export class PhoneInfo {
    @Prop() countryCode: string;
    @Prop() number: string;
    @Prop({ default: false }) verified: boolean;
}

@Schema({ timestamps: true })
export class User {
    @Prop({ required: true, unique: true, index: true }) femoId: number;
    @Prop({ required: true, unique: true, index: true }) email: string;
    @Prop({ required: true }) passwordHash: string;
    @Prop({ required: true }) username: string;
    @Prop({ required: true, unique: true, index: true }) femoMail: string;
    @Prop({ type: Profile, required: true }) profile: Profile;
    @Prop({ type: Preferences, default: () => ({ languageCode: 'en', theme: 'light' }) }) preferences: Preferences;
    @Prop({ type: Security, default: () => ({}) }) security: Security;
    @Prop({ type: PhoneInfo }) phone: PhoneInfo;
    @Prop({ default: false }) isEmailVerified: boolean;
    @Prop({ default: false }) isPhoneVerified: boolean;
    @Prop({ type: [String], default: ['user'] }) roles: string[];
    @Prop({ default: 'active', enum: ['active', 'suspended', 'deleted'] }) status: string;
    @Prop({ type: [{ deviceId: String, name: String, lastActive: Date }], default: [] }) deviceList: Record<string, any>[];
    @Prop({ default: false }) termsAccepted: boolean;
    @Prop({ default: false }) privacyAccepted: boolean;
    @Prop({ default: false }) isOnboardingCompleted: boolean;
    @Prop({ default: false }) isVip: boolean;
    @Prop() vipExpiresAt: Date;
    @Prop({ default: false }) isCreatorCertified: boolean;
    @Prop({ default: false }) isUnder18: boolean;
}

export const UserSchema = SchemaFactory.createForClass(User);
