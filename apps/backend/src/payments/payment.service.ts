import { Injectable, InternalServerErrorException, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WalletService } from '../wallet/wallet.service';
import Stripe from 'stripe';

@Injectable()
export class PaymentService {
    private readonly stripePublicKey: string;
    private readonly stripeSecretKey: string;
    private readonly stripeWebhookSecret: string;
    private readonly stripe: Stripe | null;

    constructor(
        private readonly walletService: WalletService,
        private readonly configService: ConfigService
    ) {
        this.stripePublicKey = this.configService.get<string>('STRIPE_PUBLISHABLE_KEY') || '';
        this.stripeSecretKey = this.configService.get<string>('STRIPE_SECRET_KEY') || '';
        this.stripeWebhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET') || '';
        this.stripe = this.stripeSecretKey ? new Stripe(this.stripeSecretKey, { apiVersion: '2025-02-24-preview' as any }) : null;
    }

    getBankDetails() {
        const bankName = this.configService.get<string>('FEMO_BANK_NAME') || '';
        const accountName = this.configService.get<string>('FEMO_BANK_ACCOUNT_NAME') || '';
        const accountNumber = this.configService.get<string>('FEMO_BANK_ACCOUNT_NUMBER') || '';
        const configured = !!(bankName && accountName && accountNumber);
        return { configured, bankName: configured ? bankName : null, accountName: configured ? accountName : null, accountNumber: configured ? accountNumber : null, branch: this.configService.get<string>('FEMO_BANK_BRANCH') || null, swiftCode: this.configService.get<string>('FEMO_BANK_SWIFT') || null, instructions: configured ? 'Include your Femo ID or transaction reference when making the transfer.' : 'Bank transfer details are awaiting secure configuration.' };
    }

    getSupportedMethods() {
        const bank = this.getBankDetails();
        return [
            { id: 'stripe', name: 'Visa / Mastercard', icon: 'credit-card', enabled: !!this.stripeSecretKey, setupRequired: !this.stripeSecretKey },
            { id: 'paypal', name: 'PayPal', icon: 'paypal', enabled: false, setupRequired: true },
            { id: 'binance', name: 'Binance Pay', icon: 'bitcoin', enabled: false, setupRequired: true },
            { id: 'skrill', name: 'Skrill', icon: 'wallet', enabled: false, setupRequired: true },
            { id: 'bank-transfer', name: 'Direct Bank Transfer', icon: 'bank', enabled: bank.configured, setupRequired: !bank.configured },
            { id: 'payoneer', name: 'Payoneer', icon: 'check-circle', enabled: false, setupRequired: true },
        ];
    }

    /**
     * Stripe Checkout Session creation structure.
     */
    async createStripeSession(userId: string, amount: number) {
        if (!Number.isFinite(amount) || amount < 1 || amount > 5000) throw new BadRequestException('Deposit amount must be between 1 and 5,000 USD');
        if (!this.stripe || !this.stripeSecretKey || !this.stripeWebhookSecret) throw new ServiceUnavailableException('Stripe requires API credentials and a webhook signing secret before card payments can be enabled.');
        try {
            const session = await this.stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                line_items: [
                    {
                        price_data: {
                            currency: 'usd',
                            product_data: {
                                name: 'Femo Wallet Deposit',
                                description: `Funding account for user ${userId}`,
                            },
                            unit_amount: Math.round(amount * 100), // Stripe uses cents
                        },
                        quantity: 1,
                    },
                ],
                mode: 'payment',
                success_url: `${this.configService.get('FRONTEND_URL')}/wallet?deposit=success`,
                cancel_url: `${this.configService.get('FRONTEND_URL')}/wallet?deposit=cancelled`,
                metadata: {
                    userId,
                    amount: amount.toString(),
                    type: 'wallet_deposit',
                },
            });

            return {
                url: session.url,
                sessionId: session.id,
            };
        } catch (error) {
            throw new InternalServerErrorException(`Stripe Session Error: ${error.message}`);
        }
    }

    /**
     * PayPal Order creation.
     */
    async createPayPalOrder(userId: string, amount: number) {
        throw new ServiceUnavailableException('PayPal requires API credentials and verified webhook configuration before activation.');
    }

    /**
     * Binance Pay Order creation.
     */
    async createBinanceOrder(userId: string, amount: number) {
        throw new ServiceUnavailableException('Binance Pay requires API credentials and verified webhook configuration before activation.');
    }

    /**
     * Handle Webhooks (Stripe/PayPal/Binance)
     * This is where funds are actually added to the wallet once payment is verified.
     */
    async handleWebhook(provider: string, payload: any) {
        throw new ServiceUnavailableException(provider + ' webhook processing is not enabled until signature verification and idempotent event handling are configured.');
    }
}
