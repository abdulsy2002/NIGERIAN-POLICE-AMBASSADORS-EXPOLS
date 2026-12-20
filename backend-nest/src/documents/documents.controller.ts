import {
    Controller, Get, Post, Body, Param, Res, UseGuards, Req,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

interface AuthRequest extends Request {
    user: { id: string; role: string; email?: string };
}

@Controller('documents')
export class DocumentsController {
    constructor(private svc: DocumentsService) { }

    @UseGuards(JwtAuthGuard) @Get()
    list(@Req() req: AuthRequest) {
        return this.svc.listForUser(req.user.id, req.user.role);
    }

    @UseGuards(JwtAuthGuard) @Post()
    create(@Req() req: AuthRequest, @Body() dto: any) {
        return this.svc.create(req.user.id, req.user.role, dto);
    }

    @UseGuards(JwtAuthGuard) @Post(':id/:action')
    transition(@Req() req: AuthRequest, @Param('id') id: string, @Param('action') action: any) {
        return this.svc.transition(id, req.user.id, req.user.role, action);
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