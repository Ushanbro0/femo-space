import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Wallet, WalletSchema } from './schemas/wallet.schema';
import { Transaction, TransactionSchema } from './schemas/transaction.schema';
import { Escrow, EscrowSchema } from './schemas/escrow.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { AdminWalletController } from './admin-wallet.controller';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: Wallet.name, schema: WalletSchema },
            { name: Transaction.name, schema: TransactionSchema },
            { name: Escrow.name, schema: EscrowSchema },
            { name: User.name, schema: UserSchema },
        ]),
    ],
    providers: [WalletService],
    controllers: [WalletController, AdminWalletController],
    exports: [WalletService],
})
export class WalletModule { }
