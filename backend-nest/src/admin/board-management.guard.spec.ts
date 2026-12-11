import { ForbiddenException } from '@nestjs/common';
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
import { BoardManagementGuard } from './board-management.guard';

describe('BoardManagementGuard', () => {
  const guard = new BoardManagementGuard({} as any, {} as any);

  const contextFor = (role: string, stateBaseCode?: string) => {
    const request = {
      adminRoleValidated: true,
      user: { role, stateBaseCode },
    };
    return {
      request,
      context: { switchToHttp: () => ({ getRequest: () => request }) } as any,
    };
  };

  it('allows a validated chapter administrator', async () => {
    const { context } = contextFor('STATE_ADMIN', 'KNC');
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('allows a validated Super Administrator', async () => {
    const { context } = contextFor('SUPER_ADMIN');
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rejects a national administrator and other roles', async () => {
    const { context } = contextFor('NATIONAL_ADMIN');
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
