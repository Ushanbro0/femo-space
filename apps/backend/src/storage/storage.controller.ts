import { BadRequestException, Controller, Post, UseInterceptors, UploadedFile, UseGuards, Get, Param, Res, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import * as fs from 'fs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Response } from 'express';

@Controller('upload')
export class StorageController {

    @Post('payment-proof')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: (req, file, cb) => {
                const destination = './uploads/payment-proofs';
                fs.mkdirSync(destination, { recursive: true });
                cb(null, destination);
            },
            filename: (req: any, file: any, cb: any) => {
                const randomName = Array(48).fill(null).map(() => Math.floor(Math.random() * 16).toString(16)).join('');
                cb(null, `${randomName}${extname(file.originalname).toLowerCase()}`);
            },
        }),
        limits: { fileSize: 5 * 1024 * 1024, files: 1 },
        fileFilter: (req, file, cb) => {
            const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
            if (!allowed.includes(file.mimetype)) return cb(new BadRequestException('Payment proof must be JPG, PNG, WebP or PDF.'), false);
            cb(null, true);
        },
    }))
    uploadPaymentProof(@UploadedFile() file: any, @Req() req: any) {
        if (!file) throw new BadRequestException('Select a payment proof file to upload.');
        const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
        const baseUrl = (process.env.BACKEND_URL || `${forwardedProto}://${req.get('host')}`).replace(/\\/$/, '');
        return {
            url: `${baseUrl}/uploads/payment-proofs/${file.filename}`,
            originalName: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
        };
    }

    @Post('file')
    @UseGuards(JwtAuthGuard)
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './uploads',
            filename: (req: any, file: any, cb: any) => {
                const randomName = Array(32).fill(null).map(() => (Math.round(Math.random() * 16)).toString(16)).join('');
                return cb(null, `${randomName}${extname(file.originalname)}`);
            }
        })
    }))
    uploadFile(@UploadedFile() file: any) {
        const baseUrl = process.env.BACKEND_URL || 'http://localhost:3000';
        return {
            url: `${baseUrl}/uploads/${file.filename}`,
            originalName: file.originalname,
            mimetype: file.mimetype,
            size: file.size
        };
    }

    @Get(':filename')
    seeUploadedFile(@Param('filename') filename: string, @Res() res: Response) {
        return res.sendFile(filename, { root: './uploads' });
    }
}
