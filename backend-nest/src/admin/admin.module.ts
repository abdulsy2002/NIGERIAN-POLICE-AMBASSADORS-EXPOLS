import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { BoardManagementController } from './board-management.controller';
import { BoardManagementService } from './board-management.service';
import { BoardManagementGuard } from './board-management.guard';
import { AdminRoleGuard } from './admin-role.guard';
import { NationalAdminGuard } from './national-admin.guard';
import { SuperAdminGuard } from './super-admin.guard';
import { MailModule } from '../mail/mail.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [AdminController, BoardManagementController],
  providers: [AdminService, BoardManagementService, AdminRoleGuard, BoardManagementGuard, NationalAdminGuard, SuperAdminGuard],
  exports: [AdminRoleGuard, NationalAdminGuard, SuperAdminGuard, AdminService],
})
export class AdminModule {}
