import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../prisma.service';

export interface AuthenticatedRequest extends Request {
  adminRoleValidated?: boolean;
  boardAccessScopes?: Array<{
    scopeType: 'NATIONAL' | 'CHAPTER';
    stateBaseCode?: string;
  }>;
  user: {
    sub: string;
    email: string;
    role: string;
    sessionId: string;
    stateBaseCode?: string;
    stateBaseName?: string;
  };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;

    if (!token) throw new UnauthorizedException('Access token is required');

    try {
      request.user = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or inactive access token. Please sign in again.');
    }

    if (!request.user.sessionId) throw new UnauthorizedException('Session is no longer active. Please sign in again.');
    const session = await this.prisma.refreshSession.findUnique({
      where: { id: request.user.sessionId },
      select: { revokedAt: true, user: { select: { memberStatus: true } } },
    });
    if (!session || session.revokedAt) {
      throw new UnauthorizedException('Session is no longer active. Please sign in again.');
    }
    if (session.user.memberStatus !== 'ACTIVE') {
      throw new UnauthorizedException(
        session.user.memberStatus === 'SUSPENDED'
          ? 'Your account has been suspended. Please contact an administrator.'
          : 'Your account has been deleted. Please contact an administrator if you believe this is an error.',
      );
    }
    return true;
  }
}
