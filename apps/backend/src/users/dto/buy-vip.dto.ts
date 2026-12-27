import { IsNotEmpty, IsNumber, IsEnum, IsString, Min, Max, IsOptional, IsArray, ArrayNotEmpty, ArrayMaxSize } from 'class-validator';

export class BuyVipDto {
    @IsNotEmpty()
    @IsEnum(['card', 'stripe', 'paypal', 'crypto', 'wallet', 'bank-transfer', 'payoneer', 'binance', 'skrill', 'google'])
    paymentMethod: string;

    @IsNotEmpty()
    @IsNumber()
    @Min(1)
    @Max(1)
    durationMonths: number;

    @IsString()
    @IsNotEmpty()
    transactionId: string;

    @IsString()
    @IsNotEmpty()
    proofUrl: string;

    @IsOptional()
    @IsArray()
    @ArrayNotEmpty()
    @ArrayMaxSize(20)
    @IsString({ each: true })
    accountIds?: string[];
}
