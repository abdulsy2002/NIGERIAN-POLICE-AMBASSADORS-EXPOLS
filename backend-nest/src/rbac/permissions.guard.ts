import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma.service';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

@Injectable()
export class PermissionsGuard extends JwtAuthGuard implements CanActivate {
  constructor(
    jwtService: JwtService,
    private readonly database: PrismaService,
    private readonly reflector: Reflector,
  ) {
    super(jwtService, database);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.adminRoleValidated) {
      await super.canActivate(context);
    }

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredPermissions?.length) {
      throw new ForbiddenException('Required permissions are not configured for this endpoint');
    }

    const now = new Date();
    const account = await this.database.user.findUnique({
      where: { id: request.user.sub },
      select: {
        role: true,
        memberStatus: true,
        appointments: {
          where: {
            status: 'ACTIVE',
            startDate: { lte: now },
            OR: [{ endDate: null }, { endDate: { gt: now } }],
          },
          select: {
            scopeType: true,
            stateBaseCode: true,
            role: {
              select: {
                permissions: {
                  select: { permission: { select: { name: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!account || account.memberStatus !== 'ACTIVE') {
      throw new ForbiddenException('Active account required');
    }
    if (account.role === 'SUPER_ADMIN') {
      request.boardAccessScopes = [{ scopeType: 'NATIONAL' }];
      return true;
    }

    const authorizedAppointments = account.appointments.filter((appointment) => {
      const granted = new Set(appointment.role.permissions.map(({ permission }) => permission.name));
      return requiredPermissions.every((permission) => granted.has(permission));
    });
    if (authorizedAppointments.length === 0) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }

    request.boardAccessScopes = authorizedAppointments.map(({ scopeType, stateBaseCode }) => ({
      scopeType,
      ...(stateBaseCode ? { stateBaseCode } : {}),
    }));
    return true;
  }
}
