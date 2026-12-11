import { ForbiddenException } from '@nestjs/common';
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
import { PermissionsGuard } from './permissions.guard';
import { REQUIRED_PERMISSIONS } from './permissions.decorator';

describe('PermissionsGuard', () => {
  const jwtService = { verifyAsync: jest.fn() } as any;
  const database = {
    refreshSession: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
  } as any;
  const reflector = { getAllAndOverride: jest.fn() } as any;
  let guard: PermissionsGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new PermissionsGuard(jwtService, database, reflector);
    reflector.getAllAndOverride.mockReturnValue(['members.read']);
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'member-1',
      sessionId: 'session-1',
      role: 'ALUMNI',
    });
    database.refreshSession.findUnique.mockResolvedValue({
      revokedAt: null,
      user: { memberStatus: 'ACTIVE' },
    });
    database.user.findUnique.mockResolvedValue({
      role: 'ALUMNI',
      memberStatus: 'ACTIVE',
      appointments: [{
        scopeType: 'CHAPTER',
        stateBaseCode: 'KNC',
        role: { permissions: [{ permission: { name: 'members.read' } }] },
      }],
    });
  });

  const getContext = () => {
    const request = { headers: { authorization: 'Bearer access-token' } };
    return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => 'handler',
    getClass: () => 'controller',
    } as any;
  };

  it('allows the required permission and exposes appointment scope', async () => {
    const context = getContext();
    const request = context.switchToHttp().getRequest();

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      REQUIRED_PERMISSIONS,
      ['handler', 'controller'],
    );
    expect(request.boardAccessScopes).toEqual([{ scopeType: 'CHAPTER', stateBaseCode: 'KNC' }]);
    const query = database.user.findUnique.mock.calls[0][0];
    expect(query.select.appointments.where).toEqual(expect.objectContaining({
      status: 'ACTIVE',
      startDate: { lte: expect.any(Date) },
      OR: [{ endDate: null }, { endDate: { gt: expect.any(Date) } }],
    }));
  });

  it('rejects accounts with no appointment granting the required permission', async () => {
    database.user.findUnique.mockResolvedValue({
      role: 'ALUMNI',
      memberStatus: 'ACTIVE',
      appointments: [],
    });

    await expect(guard.canActivate(getContext())).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires all permissions declared on an endpoint', async () => {
    reflector.getAllAndOverride.mockReturnValue(['members.read', 'payments.read']);

    await expect(guard.canActivate(getContext())).rejects.toThrow('You do not have permission');
  });

  it('allows the active Super Administrator and grants national scope', async () => {
    const context = getContext();
    const request = context.switchToHttp().getRequest();
    database.user.findUnique.mockResolvedValue({
      role: 'SUPER_ADMIN',
      memberStatus: 'ACTIVE',
      appointments: [],
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.boardAccessScopes).toEqual([{ scopeType: 'NATIONAL' }]);
  });
});
