import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Body,
    Param,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    NotFoundException,
    BadRequestException,
    Req,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

@Controller('users')
export class UsersController {
    constructor(private readonly usersService: UsersService) { }

    @Put('update')
    @UseGuards(JwtAuthGuard)
    async updateProfile(@Req() req: any, @Body() updateData: UpdateProfileDto) {
        const userId = req.user.userId || req.user.sub || req.user.id;
        const user = await this.usersService.update(userId, updateData);
        if (!user) throw new NotFoundException('User not found');
        return { success: true, data: user };
    }

    @Put('me/profile')
    @UseGuards(JwtAuthGuard)
    async updateMyProfile(@Req() req: any, @Body() updateData: UpdateProfileDto) {
        const userId = req.user.userId || req.user.sub || req.user.id;
        const user = await this.usersService.update(userId, updateData);
        if (!user) throw new NotFoundException('User not found');
        return { success: true, data: user };
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    async getMe(@Req() req: any) {
        const userId = req.user.userId || req.user.sub || req.user.id;
        const user = await this.usersService.findById(userId);
        if (!user) throw new NotFoundException('User not found');
        return { success: true, user };
    }

    @Post('avatar')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(
        FileInterceptor('file', {
            storage: memoryStorage(),
            limits: { fileSize: 5 * 1024 * 1024 },
            fileFilter: (req, file, cb) => {
                if (!file.mimetype?.startsWith('image/')) return cb(new BadRequestException('Only image files are allowed'), false);
                cb(null, true);
            },
        }),
    )
    async uploadAvatar(@Req() req: any, @UploadedFile() file: any) {
        if (!file?.buffer) throw new BadRequestException('Profile image is required');
        const userId = req.user.userId || req.user.sub || req.user.id;
        const avatarUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const user = await this.usersService.update(userId, { 'profile.avatarUrl': avatarUrl } as any);
        return { success: true, data: { avatarUrl, user } };
    }

    @Post('cover')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(
        FileInterceptor('file', {
            storage: memoryStorage(),
            limits: { fileSize: 5 * 1024 * 1024 },
            fileFilter: (req, file, cb) => {
                if (!file.mimetype?.startsWith('image/')) return cb(new BadRequestException('Only image files are allowed'), false);
                cb(null, true);
            },
        }),
    )
    async uploadCover(@Req() req: any, @UploadedFile() file: any) {
        if (!file?.buffer) throw new BadRequestException('Cover image is required');
        const userId = req.user.userId || req.user.sub || req.user.id;
        const coverUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
        const user = await this.usersService.update(userId, { 'profile.coverImage': coverUrl } as any);
        return { success: true, data: { coverUrl, user } };
    }
    @Patch('me/profile')
    @UseGuards(JwtAuthGuard)
    async patchMyProfile(@Req() req: any, @Body() updateData: UpdateProfileDto) {
        const userId = req.user.userId || req.user.sub || req.user.id;
        const user = await this.usersService.update(userId, updateData);
        if (!user) throw new NotFoundException('User not found');
        return { success: true, data: user };
    }

    @Get('profile/:username')
    async getProfileByUsername(@Param('username') username: string) {
        const user = await this.usersService.findByUsername(username);
        if (!user) throw new NotFoundException('Profile not found');
        return user;
    }

    @Get(':username/full')
    async getProfile(@Param('username') username: string) {
        const user = await this.usersService.findByUsername(username);
        if (!user) throw new NotFoundException('Profile not found');
        return user;
    }
}
