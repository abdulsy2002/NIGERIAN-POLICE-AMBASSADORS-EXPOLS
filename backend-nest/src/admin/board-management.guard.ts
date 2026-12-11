import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { AdminRoleGuard } from './admin-role.guard';

@Injectable()
export class BoardManagementGuard extends AdminRoleGuard implements CanActivate {
  async canActivate(context: ExecutionContext) {
    const authenticated = await super.canActivate(context);
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!['SUPER_ADMIN', 'STATE_ADMIN'].includes(request.user.role)) {
      throw new ForbiddenException('Board management is available to Super Administrators and chapter administrators');
    }
    return authenticated;
  }
}
