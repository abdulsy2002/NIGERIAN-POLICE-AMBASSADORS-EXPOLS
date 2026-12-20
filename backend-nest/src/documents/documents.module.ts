import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { AuthModule } from '../auth/auth.module'; // Import AuthModule for JwtService

@Module({
  imports: [AuthModule], // This provides JwtService to JwtAuthGuard
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}