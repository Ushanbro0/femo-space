import { Controller, Get, Post, Body, Req, UseGuards, Param, Query, BadRequestException } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('payments')
export class PaymentController {
    constructor(private readonly paymentService: PaymentService) { }

    @Get('bank-details')
    @UseGuards(JwtAuthGuard)
    async getBankDetails() {
        return this.paymentService.getBankDetails();
    }

    @Get('methods')
    async getSupportedMethods() {
        return this.paymentService.getSupportedMethods();
    }

    @Post('create-session/:provider')
    @UseGuards(JwtAuthGuard)
    async createPaymentSession(@Req() req: any, @Param('provider') provider: string, @Body() body: { amount: number }) {
        if (provider === 'stripe') {
            return this.paymentService.createStripeSession(req.user.userId, body.amount);
        } else if (provider === 'paypal') {
            return this.paymentService.createPayPalOrder(req.user.userId, body.amount);
        } else if (provider === 'binance') {
            return this.paymentService.createBinanceOrder(req.user.userId, body.amount);
        }
        throw new BadRequestException('Unsupported payment provider');
    }

    /**
     * Unified Webhook endpoint for all providers.
     * In a real system, you'd use raw body for signature verification.
     */
    @Post('webhook/:provider')
    async handleProviderWebhook(@Param('provider') provider: string, @Body() payload: any) {
        return this.paymentService.handleWebhook(provider, payload);
    }
}
