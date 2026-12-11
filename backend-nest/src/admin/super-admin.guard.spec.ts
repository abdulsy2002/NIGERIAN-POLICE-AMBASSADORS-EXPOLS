import { ForbiddenException } from '@nestjs/common';
jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
import { SuperAdminGuard } from './super-admin.guard';

describe('SuperAdminGuard', () => {
  const jwtService = {} as any;
  const prisma = {} as any;
  const guard = new SuperAdminGuard(jwtService, prisma);

  const contextFor = (role: string) => {
    const request = {
      adminRoleValidated: true,
      user: { role },
    };
    return {
      request,
      context: { switchToHttp: () => ({ getRequest: () => request }) } as any,
    };
  };

  it('rejects non-super-admin administrator roles', async () => {
    const { context } = contextFor('NATIONAL_ADMIN');
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows only a validated super administrator', async () => {
    const { context } = contextFor('SUPER_ADMIN');
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
