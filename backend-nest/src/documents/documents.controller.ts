import {
    Controller, Get, Post, Body, Param, Res, UseGuards, Req,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

interface AuthRequest extends Request {
    user: {
        sub?: string;    // JWT standard field for user ID
        id?: string;     // Fallback if guard maps it
        role: string;
        email?: string;
    };
}

@Controller('documents')
export class DocumentsController {
    constructor(private svc: DocumentsService) { }
    private getUserId(req: AuthRequest): string {
        const userId = req.user.sub || req.user.id;
        if (!userId) {
            throw new Error('User ID not found in request');
        }
        return userId;
    }

    @UseGuards(JwtAuthGuard) @Get()
    list(@Req() req: AuthRequest) {
        return this.svc.listForUser(this.getUserId(req), req.user.role);
    }

    @UseGuards(JwtAuthGuard) @Post()
    create(@Req() req: AuthRequest, @Body() dto: any) {
        return this.svc.create(this.getUserId(req), req.user.role, dto);
    }

    @UseGuards(JwtAuthGuard) @Post(':id/:action')
    transition(@Req() req: AuthRequest, @Param('id') id: string, @Param('action') action: any) {
        return this.svc.transition(id, this.getUserId(req), req.user.role, action);
    }

    @UseGuards(JwtAuthGuard) @Get(':id/pdf')
    async pdf(@Param('id') id: string, @Res() res: Response) {
        const buf = await this.svc.buildPdf(id);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${id}.pdf"`);
        res.end(buf);
    }

    @Get('verify/:code')
    verify(@Param('code') code: string) {
        return this.svc.verify(code);
    }
}