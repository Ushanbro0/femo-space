import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Wallet } from './schemas/wallet.schema';
import { Transaction, TransactionType, PaymentMethod } from './schemas/transaction.schema';
import { Escrow } from './schemas/escrow.schema';

@Injectable()
export class WalletService {
    constructor(
        @InjectModel(Wallet.name) private walletModel: Model<Wallet>,
        @InjectModel(Transaction.name) private transactionModel: Model<Transaction>,
        @InjectModel(Escrow.name) private escrowModel: Model<Escrow>,
    ) { }

    async getOrCreateWallet(userId: string): Promise<Wallet> {
        if (!userId) throw new BadRequestException('User ID is required');

        // Ensure we use ObjectId if it's a valid hex string, 
        // otherwise try plain string (for flexibility/testing)
        const id = Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : userId;

        let wallet = await this.walletModel.findOne({ userId: id });
        if (!wallet) {
            wallet = new this.walletModel({ userId: id });
            try {
                await wallet.save();
            } catch (err) {
                // Handle duplicate key if multiple requests hit at once
                if (err.code === 11000) {
                    const existing = await this.walletModel.findOne({ userId: id });
                    if (!existing) throw new NotFoundException('Wallet creation conflict');
                    return existing;
                }
                throw err;
            }
        }
        return wallet;
    }

    async recordTransaction(
        userId: string,
        type: TransactionType,
        amount: number,
        method: PaymentMethod,
        referenceId?: string,
        description?: string,
        metadata?: any,
        status: 'pending' | 'completed' | 'failed' = 'completed'
    ): Promise<Transaction> {
        const id = Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : userId;
        const transaction = new this.transactionModel({
            userId: id,
            type,
            amount,
            method,
            referenceId,
            description,
            metadata,
            status,
        });
        return await transaction.save();
    }

    /**
     * Deposit logic: In a real system, this would be called AFTER gateway verification (webhook)
     * For the manual Bank Transfer, it will start with 'pending' status.
     */
    async deposit(userId: string, amount: number, method: PaymentMethod, referenceId?: string): Promise<any> {
        if (!Number.isFinite(amount) || amount <= 0 || amount > 10000) {
            throw new BadRequestException('Deposit amount must be greater than zero and no more than 10,000');
        }
        // Direct API calls must never credit balances without a verified provider event.
        // Bank transfer remains pending until an administrator verifies the submitted proof.
        if (method !== 'bank-transfer') {
            throw new BadRequestException('External payment deposits can only be credited after verified provider webhook processing.');
        }
        const wallet = await this.getOrCreateWallet(userId);
        const transaction = await this.recordTransaction(
            userId, 'deposit', amount, method, referenceId,
            'Manual bank transfer awaiting admin verification', {}, 'pending'
        );
        return { wallet, transaction };
    }


    async requestWithdrawal(userId: string, amount: number, method: PaymentMethod, details: any): Promise<Transaction> {
        if (!Number.isFinite(amount) || amount <= 0 || amount > 5000) {
            throw new BadRequestException('Withdrawal amount must be greater than zero and no more than 5,000.');
        }
        if (method !== 'bank-transfer') {
            throw new BadRequestException('Only verified bank-transfer payout requests are currently enabled.');
        }
        if (!details?.bankName?.trim() || !details?.accountName?.trim() || !details?.accountNumber?.trim()) {
            throw new BadRequestException('Bank name, account holder and account number are required.');
        }
        const wallet = await this.getOrCreateWallet(userId);
        const id = Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : userId;
        const reserved = await this.walletModel.updateOne(
            { _id: wallet._id, availableBalance: { $gte: amount }, withdrawableBalance: { $gte: amount } },
            { $inc: { availableBalance: -amount, withdrawableBalance: -amount, pendingBalance: amount } },
        );
        if (!reserved.modifiedCount) throw new BadRequestException('Insufficient withdrawable balance.');
        try {
            return await this.recordTransaction(
                userId, 'withdraw', amount, method, '', 'Bank withdrawal awaiting Admin payout review',
                { payoutDetails: details, fundsReserved: true }, 'pending',
            );
        } catch (error) {
            await this.walletModel.updateOne({ userId: id }, { $inc: { availableBalance: amount, withdrawableBalance: amount, pendingBalance: -amount } });
            throw error;
        }
    }

    /**
     * Marketplace Escrow: Holds buyer funds when an order is placed.
     */
    async holdInEscrow(buyerId: string, sellerId: string, amount: number, orderId: string): Promise<Escrow> {
        if (!Types.ObjectId.isValid(buyerId) || !Types.ObjectId.isValid(sellerId) || !Number.isFinite(amount) || amount <= 0 || !orderId?.trim()) throw new BadRequestException('Valid buyer, seller, amount and order are required');
        const buyerWallet = await this.getOrCreateWallet(buyerId);

        if (buyerWallet.availableBalance < amount) {
            throw new BadRequestException('Insufficient wallet balance');
        }

        // Move from available to escrow balance
        buyerWallet.availableBalance -= amount;
        buyerWallet.escrowBalance += amount;
        await buyerWallet.save();

        // Create Escrow Record
        const escrow = new this.escrowModel({
            orderId,
            buyerId,
            sellerId,
            amount,
            status: 'held',
            releaseDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Auto-release in 7 days
        });

        await escrow.save();
        await this.recordTransaction(buyerId, 'escrow', amount, 'femo-wallet', orderId, 'Purchase held in escrow');

        return escrow;
    }

    /**
     * Release Escrow: Buyer confirms delivery or auto-release timer is hit.
     */
    async releaseEscrow(orderId: string): Promise<void> {
        if (!orderId?.trim()) throw new BadRequestException('Order ID is required');
        const escrow = await this.escrowModel.findOne({ orderId, status: 'held' });
        if (!escrow) throw new NotFoundException('No active escrow found for this order');

        const sellerWallet = await this.getOrCreateWallet(escrow.sellerId.toString());
        const buyerWallet = await this.getOrCreateWallet(escrow.buyerId.toString());

        // Update Buyer Balance (Remove from escrow)
        buyerWallet.escrowBalance -= escrow.amount;
        await buyerWallet.save();

        // Update Seller Balance (Add to pending first, move to withdrawable after review if needed)
        sellerWallet.availableBalance += escrow.amount;
        await sellerWallet.save();

        // Update Escrow Status
        escrow.status = 'released';
        await escrow.save();

        // Log release transaction for both
        await this.recordTransaction(escrow.buyerId.toString(), 'release', escrow.amount, 'femo-wallet', orderId, 'Funds released to seller');
        await this.recordTransaction(escrow.sellerId.toString(), 'purchase', escrow.amount, 'femo-wallet', orderId, 'Sales profit received');
    }

    /**
     * AI Credits logic: Deduct small amounts based on tool use.
     */
    async deductAICredits(userId: string, amount: number, toolName: string): Promise<void> {
        if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('AI credit amount must be greater than zero');
        const wallet = await this.getOrCreateWallet(userId);
        if (wallet.availableBalance < amount) {
            throw new BadRequestException(`Insufficient balance for AI Tool: ${toolName}`);
        }

        wallet.availableBalance -= amount;
        await wallet.save();

        await this.recordTransaction(userId, 'ai-credit', amount, 'femo-wallet', toolName, `AI Usage: ${toolName}`);
    }

    async getTransactions(userId: string): Promise<Transaction[]> {
        const id = Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : userId;
        return await this.transactionModel.find({ userId: id }).sort({ createdAt: -1 });
    }

    async getWalletStats(userId: string): Promise<Wallet> {
        return await this.getOrCreateWallet(userId);
    }
}
