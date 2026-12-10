import { IsOptional, IsString, IsBoolean, IsArray, IsObject, MaxLength } from 'class-validator';

export class UpdateProfileDto {
    @IsOptional() @IsString() 'profile.firstName'?: string;
    @IsOptional() @IsString() 'profile.lastName'?: string;
    @IsOptional() @IsString() username?: string;
    @IsOptional() @IsString() 'profile.country'?: string;
    @IsOptional() @IsString() 'profile.bio'?: string;
    @IsOptional() @IsString() 'profile.city'?: string;
    @IsOptional() @IsString() 'profile.avatarUrl'?: string;
    @IsOptional() @IsString() 'profile.coverImage'?: string;
    @IsOptional() @IsArray() 'profile.skills'?: string[];
    @IsOptional() @IsObject() 'profile.socials'?: Record<string, string>;
    @IsOptional() @IsBoolean() 'profile.skillsPublic'?: boolean;
    @IsOptional() @IsBoolean() isOnboardingCompleted?: boolean;
    @IsOptional() @IsString() website?: string;
    @IsOptional() @IsString() 'preferences.languageCode'?: string;
    @IsOptional() @IsString() 'preferences.timezone'?: string;
}
