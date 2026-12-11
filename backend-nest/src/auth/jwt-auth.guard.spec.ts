import { UnauthorizedException } from '@nestjs/common';
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard member status enforcement', () => {
  const jwtService = { verifyAsync: jest.fn() } as any;
  const prisma = { refreshSession: { findUnique: jest.fn() } } as any;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new JwtAuthGuard(jwtService, prisma);
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'member-1',
      sessionId: 'session-1',
      role: 'ALUMNI',
    });
    prisma.refreshSession.findUnique.mockResolvedValue({
      revokedAt: null,
      user: { memberStatus: 'ACTIVE' },
    });
  });

  const getContext = () => ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization: 'Bearer access-token' } }),
    }),
  }) as any;

  it('allows active accounts with an active session', async () => {
    await expect(guard.canActivate(getContext())).resolves.toBe(true);
    expect(prisma.refreshSession.findUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      select: { revokedAt: true, user: { select: { memberStatus: true } } },
    });
  });

  it('blocks suspended accounts immediately', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({
      revokedAt: null,
      user: { memberStatus: 'SUSPENDED' },
    });

    await expect(guard.canActivate(getContext())).rejects.toThrow(
      'Your account has been suspended',
    );
  });

  it('blocks revoked sessions even when the access token has not expired', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({ revokedAt: new Date(), user: { memberStatus: 'ACTIVE' } });

    await expect(guard.canActivate(getContext())).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
