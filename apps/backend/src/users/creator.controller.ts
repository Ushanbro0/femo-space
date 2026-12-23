import { Controller, Post, Get, Body, UseGuards, Req, Param, Query } from '@nestjs/common';
import { CreatorService } from './creator.service';
import { ApplyCreatorDto } from './dto/apply-creator.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('creator')
export class CreatorController {
    constructor(private readonly creatorService: CreatorService) {}

    @Post('apply')
    @UseGuards(JwtAuthGuard)
    async apply(@Req() req: any, @Body() dto: ApplyCreatorDto) {
        const application = await this.creatorService.applyForCreatorCertification(req.user.userId, dto);
        return { success: true, message: 'Application submitted successfully! Our team will review it soon.', data: application };
    }

    @Get('my-application')
    @UseGuards(JwtAuthGuard)
    async getMyApplication(@Req() req: any, @Query('accountId') accountId = 'profile') {
        const application = await this.creatorService.getMyApplication(req.user.userId, accountId || 'profile');
        return { success: true, data: application };
    }

    @Get('admin/applications')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    async getAllApplications(@Query('status') status?: string) {
        return { success: true, data: await this.creatorService.getAllApplications(status) };
    }

    @Post('admin/approve/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    async approveApplication(@Param('id') id: string, @Req() req: any) {
        return { success: true, message: 'Application approved successfully!', data: await this.creatorService.approveApplication(id, req.user.userId) };
    }

    @Post('admin/reject/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    async rejectApplication(@Param('id') id: string, @Req() req: any, @Body('reason') reason?: string) {
        return { success: true, message: 'Application rejected.', data: await this.creatorService.rejectApplication(id, req.user.userId, reason) };
    }
}
