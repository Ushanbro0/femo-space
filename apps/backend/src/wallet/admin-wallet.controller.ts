import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { InjectConnection } from '@nestjs/mongoose';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Wallet } from './schemas/wallet.schema';
import { Transaction } from './schemas/transaction.schema';
import { User } from '../users/schemas/user.schema';

@Controller('wallet/admin')
@UseGuards(JwtAuthGuard)
export class AdminWalletController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Wallet.name) private readonly wallets: Model<Wallet>,
    @InjectModel(Transaction.name) private readonly transactions: Model<Transaction>,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  private async assertAdmin(req: any) {
    const id = req.user?.userId || req.user?.sub || req.user?.id;
    if (!id || !Types.ObjectId.isValid(id)) throw new ForbiddenException('Admin access required');
    const user = await this.users.findById(id).select('roles profile.firstName profile.lastName username').lean();
    const roles = (user?.roles || []).map((r: string) => String(r).toLowerCase().replace(/[_ ]/g, '-'));
    if (!roles.some((r: string) => ['admin','super-admin','superadmin','owner','ceo','manager'].includes(r))) {
      throw new ForbiddenException('Admin access required');
    }
    return user;
  }

  @Get('overview')
  async overview(@Req() req: any) {
    await this.assertAdmin(req);
    const [walletCount, transactionCount, totals, statuses, recent] = await Promise.all([
      this.wallets.countDocuments(),
      this.transactions.countDocuments(),
      this.transactions.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: { currency: '$currency', type: '$type' }, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      this.transactions.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.transactions.find().sort({ createdAt: -1 }).limit(20).populate('userId', 'username femoId femoMail email profile.firstName profile.lastName').lean(),
    ]);
    return { success: true, data: { walletCount, transactionCount, totals, statuses, recent } };
  }

  @Get('transactions')
  async listTransactions(@Req() req: any, @Query('status') status = 'all', @Query('type') type = 'all', @Query('q') q = '', @Query('page') page = '1', @Query('limit') limit = '25') {
    await this.assertAdmin(req);
    const p = Math.max(1, Number(page) || 1);
    const take = Math.min(100, Math.max(1, Number(limit) || 25));
    const filter: any = {};
    if (status !== 'all') filter.status = status;
    if (type !== 'all') filter.type = type;
    const search = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = search ? await this.users.find({ $or: [{ username: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }, { femoMail: new RegExp(search, 'i') }] }).select('_id').limit(100).lean() : [];
    if (search) {
      const clauses: any[] = [{ referenceId: new RegExp(search, 'i') }, { description: new RegExp(search, 'i') }];
      if (users.length) clauses.push({ userId: { $in: users.map(u => u._id) } });
      if (Types.ObjectId.isValid(search)) clauses.push({ _id: new Types.ObjectId(search) });
      filter.$or = clauses;
    }
    const [items, total] = await Promise.all([
      this.transactions.find(filter).sort({ createdAt: -1 }).skip((p - 1) * take).limit(take).populate('userId', 'username femoId femoMail email profile.firstName profile.lastName').lean(),
      this.transactions.countDocuments(filter),
    ]);
    return { success: true, data: items, pagination: { page: p, limit: take, total, pages: Math.ceil(total / take) } };
  }

  @Get('wallets')
  async listWallets(@Req() req: any, @Query('q') q = '', @Query('page') page = '1') {
    await this.assertAdmin(req);
    const p = Math.max(1, Number(page) || 1);
    const take = 25;
    const userFilter: any = {};
    if (q.trim()) { const meta = String.fromCharCode(46,43,42,63,94,36,123,125,40,41,124,91,93,92); const search = q.trim().split('').map(char => meta.includes(char) ? String.fromCharCode(92) + char : char).join(''); userFilter.$or = [{ username: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }, { femoMail: new RegExp(search, 'i') }, { femoId: Number(q) || -1 }]; }
    const matching = q.trim() ? await this.users.find(userFilter).select('_id').limit(250).lean() : null;
    const filter = matching ? { userId: { $in: matching.map(u => u._id) } } : {};
    const [items, total] = await Promise.all([
      this.wallets.find(filter).sort({ updatedAt: -1 }).skip((p - 1) * take).limit(take).populate('userId', 'username femoId femoMail email profile.firstName profile.lastName').lean(),
      this.wallets.countDocuments(filter),
    ]);
    return { success: true, data: items, pagination: { page: p, limit: take, total, pages: Math.ceil(total / take) } };
  }

  @Post('transactions/:id/review')
  async reviewTransaction(@Req() req: any, @Param('id') id: string, @Body() body: { decision: 'approve'|'reject'; reason?: string }) {
    const admin = await this.assertAdmin(req);
    if (!Types.ObjectId.isValid(id) || !['approve','reject'].includes(body.decision)) throw new BadRequestException('Invalid review request');
    const adminName = [admin?.profile?.firstName, admin?.profile?.lastName].filter(Boolean).join(' ') || admin?.username || 'Admin';
    const session = await this.connection.startSession();
    let result: any;
    try {
      await session.withTransaction(async () => {
        const transaction = await this.transactions.findOneAndUpdate(
          { _id: id, status: 'pending' },
          { $set: { status: 'on-hold' } },
          { new: true, session },
        );
        if (!transaction) throw new BadRequestException('Transaction is no longer pending or is already being reviewed');
        if (body.decision === 'approve' && transaction.type === 'deposit') {
          await this.wallets.updateOne(
            { userId: transaction.userId },
            { $inc: { availableBalance: transaction.amount, withdrawableBalance: transaction.amount } },
            { upsert: true, session },
          );
        } else if (transaction.type === 'withdraw' && transaction.metadata?.fundsReserved === true) {
          const change = body.decision === 'approve'
            ? { $inc: { pendingBalance: -transaction.amount } }
            : { $inc: { pendingBalance: -transaction.amount, availableBalance: transaction.amount, withdrawableBalance: transaction.amount } };
          const walletUpdate = await this.wallets.updateOne(
            { userId: transaction.userId, pendingBalance: { $gte: transaction.amount } },
            change,
            { session },
          );
          if (!walletUpdate.modifiedCount) throw new BadRequestException('Reserved withdrawal funds could not be reconciled.');
        } else if (body.decision === 'approve' && transaction.type === 'withdraw') {
          const debit = await this.wallets.updateOne(
            { userId: transaction.userId, availableBalance: { $gte: transaction.amount }, withdrawableBalance: { $gte: transaction.amount } },
            { $inc: { availableBalance: -transaction.amount, withdrawableBalance: -transaction.amount } },
            { session },
          );
          if (!debit.modifiedCount) throw new BadRequestException('Insufficient available/withdrawable balance for this withdrawal');
        } else if (body.decision === 'approve' && !['deposit', 'withdraw'].includes(transaction.type)) {
          throw new BadRequestException('This transaction type cannot be approved through wallet review');
        }
        result = await this.transactions.findOneAndUpdate(
          { _id: id, status: 'on-hold' },
          { $set: {
            status: body.decision === 'approve' ? 'completed' : 'failed',
            metadata: { ...(transaction.metadata || {}), review: { decision: body.decision, reason: body.reason || '', reviewedById: String((admin as any)._id), reviewedByName: adminName, reviewedAt: new Date() } },
          } },
          { new: true, session },
        );
        if (!result) throw new BadRequestException('Transaction review state changed unexpectedly');
      });
      return { success: true, data: result };
    } finally {
      await session.endSession();
    }
  }

  @Post('wallets/:userId/adjust')
  async adjustWallet(@Req() req: any, @Param('userId') userId: string, @Body() body: { amount: number; direction: 'credit'|'debit'; reason: string }) {
    const admin = await this.assertAdmin(req);
    if (!Types.ObjectId.isValid(userId) || !Number.isFinite(body.amount) || body.amount <= 0 || body.amount > 1000000 || !['credit','debit'].includes(body.direction) || !body.reason?.trim()) throw new BadRequestException('Valid amount, direction and reason are required');
    const adminName = [admin?.profile?.firstName, admin?.profile?.lastName].filter(Boolean).join(' ') || admin?.username || 'Admin';
    const session = await this.connection.startSession();
    let result: any;
    try {
      await session.withTransaction(async () => {
        const inc = body.direction === 'credit' ? body.amount : -body.amount;
        const wallet = await this.wallets.findOneAndUpdate(
          body.direction === 'credit' ? { userId: new Types.ObjectId(userId) } : { userId: new Types.ObjectId(userId), availableBalance: { $gte: body.amount }, withdrawableBalance: { $gte: body.amount } },
          { $inc: { availableBalance: inc, withdrawableBalance: inc } },
          { new: true, upsert: body.direction === 'credit', setDefaultsOnInsert: true, session },
        );
        if (!wallet) throw new BadRequestException('Insufficient withdrawable balance');
        const [transaction] = await this.transactions.create([{
          userId: new Types.ObjectId(userId), type: body.direction === 'credit' ? 'deposit' : 'withdraw', amount: body.amount,
          method: 'femo-wallet', status: 'completed', description: 'Admin wallet adjustment: ' + body.reason.trim(),
          metadata: { adminAdjustment: true, direction: body.direction, reason: body.reason.trim(), reviewedById: String((admin as any)._id), reviewedByName: adminName, reviewedAt: new Date() },
        }], { session });
        result = { wallet, transaction };
      });
      return { success: true, data: result };
    } finally {
      await session.endSession();
    }
  }
}
