import { Controller, Post, Get, Body, UseGuards, Req, Query, Param, BadRequestException } from '@nestjs/common';
import { VipService } from './vip.service';
import { BuyVipDto } from './dto/buy-vip.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('vip')
@UseGuards(JwtAuthGuard)
export class VipController {
    constructor(private readonly vipService: VipService) { }

    @Get('pricing')
    async getPricing(@Req() req: any) {
        const pricing = await this.vipService.getVipPricing(req.user.userId);
        return {
            success: true,
            data: pricing,
        };
    }

    @Post('buy')
    async buyVip(@Req() req: any, @Body() buyVipDto: BuyVipDto) {
        const userId = req.user.userId;
        const purchase = await this.vipService.buyVip(userId, buyVipDto);
        return {
            success: true,
            message: 'VIP payment proof submitted. Your badge will activate after Admin approval.',
            data: purchase,
        };
    }


    @Get('admin/reviews')
    @UseGuards(RolesGuard)
    @Roles('admin')
    async listAdminReviews(@Query('status') status = 'pending', @Query('q') q = '') {
        const data = await this.vipService.listAdminReviews(status, q);
        return { success: true, data };
    }

    @Post('admin/:id/approve')
    @UseGuards(RolesGuard)
    @Roles('admin')
    async approveAdminReview(@Param('id') id: string, @Req() req: any) {
        const adminName = req.user?.name || req.user?.username || req.user?.email || 'Admin';
        const data = await this.vipService.reviewPurchase(id, 'approve', String(req.user?.userId || req.user?.sub || ''), adminName);
        return { success: true, message: 'VIP payment approved and badge activated.', data };
    }

    @Post('admin/:id/reject')
    @UseGuards(RolesGuard)
    @Roles('admin')
    async rejectAdminReview(@Param('id') id: string, @Req() req: any, @Body() body: { reason?: string }) {
        if (!body.reason?.trim()) throw new BadRequestException('A rejection reason is required.');
        const adminName = req.user?.name || req.user?.username || req.user?.email || 'Admin';
        const data = await this.vipService.reviewPurchase(id, 'reject', String(req.user?.userId || req.user?.sub || ''), adminName, body.reason);
        return { success: true, message: 'VIP payment rejected.', data };
    }

    @Get('status')
    async getStatus(@Req() req: any) {
        const userId = req.user.userId;
        const status = await this.vipService.getVipStatus(userId);
        return {
            success: true,
            data: status,
        };
    }

    @Get('history')
    async getHistory(@Req() req: any) {
        const userId = req.user.userId;
        const history = await this.vipService.getVipPurchaseHistory(userId);
        return {
            success: true,
            data: history,
        };
    }
}
