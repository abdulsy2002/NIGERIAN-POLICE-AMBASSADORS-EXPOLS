import {
    Controller, Get, Post, Body, Param, Res, UseGuards, Req,
} from '@nestjs/common';
import { Response } from 'express';
import { DocumentsService } from './documents.service';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('documents')
export class DocumentsController {
    constructor(private svc: DocumentsService) { }

    @UseGuards(JwtAuthGuard) @Get()
    list(@Req() req: AuthenticatedRequest) {
        return this.svc.listForUser(req.user.sub, req.user.role);
    }

    @UseGuards(JwtAuthGuard) @Post()
    create(@Req() req: AuthenticatedRequest, @Body() dto: any) {
        return this.svc.create(req.user.sub, req.user.role, dto);
    }

    @UseGuards(JwtAuthGuard) @Post(':id/:action')
    transition(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('action') action: any) {
        return this.svc.transition(id, req.user.sub, req.user.role, action);
    }

    @UseGuards(JwtAuthGuard) @Get(':id/pdf')
    async pdf(@Param('id') id: string, @Res() res: Response) {
        const buf = await this.svc.buildPdf(id);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${id}.pdf"`);
        res.end(buf);
    }

    // Public verification — no auth needed
    @Get('verify/:code')
    verify(@Param('code') code: string) {
        return this.svc.verify(code);
    }
}