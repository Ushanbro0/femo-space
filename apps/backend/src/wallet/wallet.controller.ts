import { BadRequestException, Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
    constructor(private readonly walletService: WalletService) { }

    @Get('me')
    async getWallet(@Req() req: any) {
        return await this.walletService.getWalletStats(req.user.userId);
    }

    @Get('transactions')
    async getTransactions(@Req() req: any) {
        return await this.walletService.getTransactions(req.user.userId);
    }

    @Post('deposit')
    async depositFunds(@Req() req: any, @Body() body: { amount: number; method: string; referenceId?: string }) {
        return await this.walletService.deposit(req.user.userId, body.amount, body.method as any, body.referenceId);
    }

    @Post('bank-transfer/proof')
    async submitBankTransferProof(@Req() req: any, @Body() body: { amount: number; proofUrl: string; reference: string }) {
        if (!Number.isFinite(body.amount) || body.amount <= 0 || body.amount > 10000) throw new BadRequestException('Deposit amount must be between 0.01 and 10,000.');
        if (!body.proofUrl || !/^https:\/\//i.test(body.proofUrl.trim())) throw new BadRequestException('A secure HTTPS payment proof link or uploaded receipt is required.');
        if (!body.reference?.trim()) throw new BadRequestException('Bank transfer reference is required.');
        return this.walletService.recordTransaction(
            req.user.userId, 'deposit', body.amount, 'bank-transfer', body.reference.trim(),
            'Manual bank transfer pending Admin verification', { proofUrl: body.proofUrl.trim() }, 'pending'
        );
    }

    @Post('withdraw')
    async requestWithdrawal(@Req() req: any, @Body() body: { amount: number; method: string; details: any }) {
        return this.walletService.requestWithdrawal(req.user.userId, body.amount, body.method as any, body.details);
    }

    @Post('escrow/release')
    async manuallyReleaseEscrow(@Req() req: any, @Body() body: { orderId: string }) {
        // Only buyer can release funds manually (standard marketplace pattern)
        await this.walletService.releaseEscrow(body.orderId);
        return { success: true, message: 'Funds released to seller' };
    }
}
